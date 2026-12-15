"""User-facing learned emulator and reusable prediction objects."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

import numpy as np

from .channels import Channel, elastic_channels
from .data import TrainingData
from .fom import matching_index, scaled_derivative_at, s_matrix_from_scaled_boundary
from .observables import ElasticCrossSectionKernel, assemble_elastic_cross_sections
from .problem import ScatteringProblem
# Keep these names importable here for trusted historical model pickles.
from ._packed import _ChannelModel, _PackedOnlineModel, _RaggedPackedOnlineModel
from .reduced import LearnedROM, ReducedBasis


@dataclass(frozen=True)
class BasisConfig:
    """Choose a fixed basis size or a wavefunction-compression tolerance."""

    size: int | None = None
    relative_svd_tolerance: float | None = None
    relative_l2_tolerance: float | None = None
    max_size: int | None = None
    allowed_sizes: tuple[int, ...] | None = None
    snapshot_scaling: str = "none"

    def __post_init__(self) -> None:
        """Require exactly one unambiguous basis-selection rule."""
        choices = (
            self.size is not None,
            self.relative_svd_tolerance is not None,
            self.relative_l2_tolerance is not None,
        )
        if sum(choices) != 1:
            raise ValueError(
                "specify exactly one of size, relative_svd_tolerance, or "
                "relative_l2_tolerance"
            )
        for value in (self.relative_svd_tolerance, self.relative_l2_tolerance):
            if value is not None and not 0 < float(value) < 1:
                raise ValueError("relative tolerances must lie between zero and one")

    def scale(
        self, snapshots: np.ndarray, coordinate: np.ndarray
    ) -> np.ndarray:
        """Apply the requested snapshot convention without modifying input data.

        ``"rose"`` reproduces ROSE's optional scaling ``phi / integral|phi|^2``.
        It is useful when one basis spans energies or nuclei because arbitrary
        shooting amplitudes otherwise dominate the SVD. ``"none"`` preserves
        the raw positive-derivative shooting normalization.
        """
        values = np.asarray(snapshots, dtype=complex).copy()
        if self.snapshot_scaling == "none":
            return values
        if self.snapshot_scaling == "rose":
            rows = np.atleast_2d(values)
            norms = np.trapezoid(np.abs(rows) ** 2, coordinate, axis=1)
            return rows / norms[:, None]
        raise ValueError("snapshot_scaling must be 'none' or 'rose'")

    def choose_size(self, snapshots: np.ndarray, reference: np.ndarray) -> int:
        """Return the reduced size implied by this configuration."""
        available = min(np.asarray(snapshots).shape)
        if self.size is not None:
            size = int(self.size)
        elif (self.relative_svd_tolerance is not None
              or self.relative_l2_tolerance is not None):
            _, singular, vh = np.linalg.svd(
                np.asarray(snapshots) - np.asarray(reference)[None, :],
                full_matrices=False,
            )
            if self.relative_svd_tolerance is not None:
                return self.choose_size_from_singular_values(singular)
            return self.choose_size_from_reconstruction(
                snapshots, reference, np.arange(np.asarray(snapshots).shape[1]), vh
            )
        else:
            raise ValueError("specify size or relative_svd_tolerance")
        return self._constrain_size(size, available)

    def choose_size_from_reconstruction(
        self,
        snapshots: np.ndarray,
        reference: np.ndarray,
        coordinate: np.ndarray,
        right_singular_vectors: np.ndarray,
    ) -> int:
        """Choose the smallest size meeting every relative-L2 training error.

        Size zero is tested explicitly and represents the unchanged reference
        wavefunction.  The SVD vectors define nested trial spaces, while the
        error and projections use trapezoid-weighted L2 norms.
        """
        if self.relative_l2_tolerance is None:
            raise ValueError("relative_l2_tolerance is not configured")
        snapshots = np.atleast_2d(np.asarray(snapshots, dtype=complex))
        reference = np.asarray(reference, dtype=complex).reshape(-1)
        coordinate = np.asarray(coordinate, dtype=float).reshape(-1)
        vectors = np.asarray(right_singular_vectors, dtype=complex).T
        available = min(vectors.shape[1], snapshots.shape[0], snapshots.shape[1])
        if self.max_size is not None:
            available = min(available, int(self.max_size))

        widths = np.diff(coordinate)
        weights = np.empty_like(coordinate)
        weights[0], weights[-1] = widths[0] / 2, widths[-1] / 2
        weights[1:-1] = (widths[:-1] + widths[1:]) / 2
        centered = snapshots - reference[None, :]
        centered_norm2 = np.sum(np.abs(centered) ** 2 * weights[None, :], axis=1)
        snapshot_norm2 = np.maximum(
            np.sum(np.abs(snapshots) ** 2 * weights[None, :], axis=1), 1.0e-300
        )
        tolerance2 = float(self.relative_l2_tolerance) ** 2
        if np.max(centered_norm2 / snapshot_norm2) <= tolerance2:
            return self._constrain_size(0, max(available, 0))

        weighted_vectors = vectors[:, :available] * np.sqrt(weights)[:, None]
        weighted_centered = centered * np.sqrt(weights)[None, :]
        cross = weighted_vectors.conj().T @ weighted_centered.T
        selected_size = available
        for size in range(1, available + 1):
            left = weighted_vectors[:, :size]
            gram = left.conj().T @ left
            coefficients = np.linalg.solve(gram, cross[:size])
            captured = np.real(np.sum(coefficients.conj() * cross[:size], axis=0))
            residual2 = np.maximum(centered_norm2 - captured, 0.0)
            if np.max(residual2 / snapshot_norm2) <= tolerance2:
                selected_size = size
                break
        return self._constrain_size(selected_size, available)

    def choose_size_from_singular_values(self, singular_values: np.ndarray) -> int:
        """Choose a size from a decomposition already needed by the basis."""
        singular = np.asarray(singular_values, dtype=float).reshape(-1)
        if not len(singular):
            raise ValueError("singular_values cannot be empty")
        if self.size is not None:
            size = int(self.size)
        elif self.relative_svd_tolerance is not None:
            total = np.sum(singular**2)
            if total == 0:
                size = 1
            else:
                discarded = np.sqrt(
                    np.maximum(0.0, total - np.cumsum(singular**2)) / total
                )
                acceptable = np.flatnonzero(discarded <= self.relative_svd_tolerance)
                size = int(acceptable[0] + 1) if len(acceptable) else len(singular)
        else:
            raise ValueError("specify size or relative_svd_tolerance")
        return self._constrain_size(size, len(singular))

    def _constrain_size(self, size: int, available: int) -> int:
        """Apply caps and optional packing buckets to one raw size."""
        if self.max_size is not None:
            size = min(size, int(self.max_size))
        allow_zero = self.relative_l2_tolerance is not None
        if self.allowed_sizes is not None:
            allowed = tuple(sorted({int(value) for value in self.allowed_sizes}))
            if not allowed or allowed[0] < (0 if allow_zero else 1):
                raise ValueError("allowed basis sizes are outside the permitted range")
            candidates = [value for value in allowed if value >= size]
            if not candidates:
                raise ValueError("allowed basis sizes do not reach the requested size")
            size = candidates[0]
        minimum = 0 if allow_zero else 1
        if not minimum <= size <= available:
            raise ValueError(
                f"basis size must lie between {minimum} and {available}"
            )
        return size


@dataclass(frozen=True)
class MaxVol:
    """Configuration for max-volume predictor selection on the scaled mesh."""

    count: int
    minimum_s: float = 0.1
    ridge: float = 0.0

    def __post_init__(self) -> None:
        if self.count < 1:
            raise ValueError("predictor count must be positive")
        if self.ridge < 0.0:
            raise ValueError("ridge must be nonnegative")


class Prediction:
    """Lazy, reusable LROM prediction for one named input selection."""

    def __init__(self, emulator: "ScatteringLROM", sample: Mapping[str, float | int]):
        self.emulator = emulator
        self.sample = dict(sample)
        self._coordinates: dict[Channel, np.ndarray] = {}
        self._s_matrices: dict[Channel, complex] = {}

    def coordinates(self, channel: Channel) -> np.ndarray:
        """Return and cache the reduced coordinates for one channel."""
        if channel not in self._coordinates:
            model = self.emulator.channel_models[channel]
            self._coordinates[channel] = model.coordinates(
                self.emulator.problem, self.sample
            )
        return self._coordinates[channel].copy()

    def s_matrix(self, channel: Channel) -> complex:
        """Return S from the reduced boundary value and derivative only."""
        if channel not in self._s_matrices:
            model = self.emulator.channel_models[channel]
            value, derivative = model.boundary_values(self.coordinates(channel))
            self._s_matrices[channel] = s_matrix_from_scaled_boundary(
                model.matching_s, value, derivative, model.ell
            )
        return self._s_matrices[channel]

    def condition_number(self, channel: Channel) -> float:
        """Return the condition number of one learned implicit system."""
        model = self.emulator.channel_models[channel]
        if model.learned.basis.vectors.shape[1] == 0:
            return 1.0
        features = model.features(self.emulator.problem, self.sample)
        identity = np.eye(model.learned.basis.vectors.shape[1], dtype=complex)
        matrix = identity + np.einsum("j,jab->ab", features, model.learned.matrices)
        return float(np.linalg.cond(matrix))

    def cross_section(self, angles: np.ndarray) -> np.ndarray:
        """Evaluate the complete curve for this selection through the packed route.

        The curve uses all required channels. The per-channel cache supports
        inspecting wavefunctions and S matrices for specific channels.
        """
        return self.emulator._fast_cross_section(self.sample, angles)

    def wavefunction(self, channel: Channel) -> np.ndarray:
        """Reconstruct the full wavefunction on the emulator's ``s`` mesh."""
        model = self.emulator.channel_models[channel]
        return model.wavefunction(self.coordinates(channel))

    def physical_wavefunction(self, channel: Channel) -> tuple[np.ndarray, np.ndarray]:
        """Return ``(r, phi)`` by mapping the shared ``s`` mesh through this k."""
        system = self.emulator.problem.system(self.sample)
        return system.radius, self.wavefunction(channel)


class ScatteringLROM:
    """Train learned radial models and predict wavefunctions or observables.

    A model trained on selected channels can return their radial solutions.
    An elastic curve requires the complete channel set through ``l_max``.
    """

    def __init__(
        self,
        problem: ScatteringProblem,
        basis: BasisConfig,
        predictors: MaxVol,
        control_inputs: tuple[str, ...] = (),
        packing_strategy: str = "grouped",
    ):
        self.problem = problem
        self.basis_config = basis
        self.predictor_config = predictors
        self.control_inputs = tuple(control_inputs)
        self.packing_strategy = self._validate_packing_strategy(packing_strategy)
        self.channel_models: dict[Channel, _ChannelModel] = {}
        self.training_data: TrainingData | None = None
        self._packed_online: _PackedOnlineModel | _RaggedPackedOnlineModel | None = None
        self._angular_kernels: dict[bytes, ElasticCrossSectionKernel] = {}

    def train(
        self,
        data: TrainingData,
        *,
        precomputed_bases: Mapping[Channel, ReducedBasis] | None = None,
    ) -> "ScatteringLROM":
        """Fit every channel from a reusable full-order training database.

        ``precomputed_bases`` may be supplied when comparing alternative
        learned equations on exactly the same reduced spaces. This avoids
        repeating wavefunction SVDs and isolates changes in predictor design.
        """
        if tuple(data.channels) != tuple(self.problem.channels):
            raise ValueError("training channels do not match the problem")
        if precomputed_bases is not None:
            missing_bases = set(data.channels).difference(precomputed_bases)
            if missing_bases:
                raise ValueError(
                    f"precomputed bases are missing channels: {sorted(missing_bases)}"
                )
        models = {}
        missing_controls = set(self.control_inputs).difference(data.reference_sample)
        if missing_controls:
            raise ValueError(f"unknown control inputs: {sorted(missing_controls)}")
        additional = (
            np.asarray([[sample[name] for name in self.control_inputs]
                        for sample in data.samples], dtype=float)
            if self.control_inputs else None
        )
        reference_additional = (
            np.asarray([data.reference_sample[name] for name in self.control_inputs], float)
            if self.control_inputs else None
        )
        wave_cache = getattr(data, "_wave_svd_cache", {})
        predictor_cache = getattr(data, "_predictor_index_cache", {})
        for channel in data.channels:
            training_waves = self.basis_config.scale(
                data.wavefunctions[channel], data.s_mesh
            )
            reference_wave = self.basis_config.scale(
                data.reference_wavefunctions[channel][None, :], data.s_mesh
            )[0]
            precomputed_basis = (
                None if precomputed_bases is None
                else precomputed_bases[channel]
            )
            if precomputed_basis is not None:
                basis_size = precomputed_basis.vectors.shape[1]
            elif (self.basis_config.relative_svd_tolerance is not None
                    or self.basis_config.relative_l2_tolerance is not None):
                centered = training_waves - reference_wave[None, :]
                requested_vectors = min(
                    centered.shape[0], centered.shape[1],
                    int(self.basis_config.max_size)
                    if self.basis_config.max_size is not None
                    else min(centered.shape),
                )
                cache_key = (channel, self.basis_config.snapshot_scaling)
                cached = wave_cache.get(cache_key)
                if cached is None or cached[1].shape[0] < requested_vectors:
                    _, singular_values, full_vh = np.linalg.svd(
                        centered, full_matrices=False
                    )
                    vh = full_vh[:requested_vectors]
                    wave_cache[cache_key] = (singular_values, vh)
                else:
                    singular_values, vh = cached
                if self.basis_config.relative_svd_tolerance is not None:
                    basis_size = self.basis_config.choose_size_from_singular_values(
                        singular_values
                    )
                else:
                    basis_size = self.basis_config.choose_size_from_reconstruction(
                        training_waves, reference_wave, data.s_mesh, vh
                    )
                precomputed_basis = ReducedBasis(
                    reference_wave,
                    vh[:basis_size].T,
                    np.asarray(data.s_mesh),
                    singular_values,
                )
            else:
                basis_size = self.basis_config.choose_size(
                    training_waves, reference_wave
                )
            predictor_key = (
                channel, self.predictor_config.count,
                float(self.predictor_config.minimum_s),
            )
            learned = LearnedROM.fit(
                reference_wave, training_waves,
                data.s_mesh, data.reference_potentials[channel],
                data.potentials[channel], basis_size,
                self.predictor_config.count,
                self.predictor_config.minimum_s,
                additional_features=additional,
                reference_additional_features=reference_additional,
                precomputed_basis=precomputed_basis,
                preselected_indices=predictor_cache.get(predictor_key),
                ridge=self.predictor_config.ridge,
            )
            predictor_cache[predictor_key] = learned.selected_indices.copy()
            match = matching_index(data.s_mesh, self.problem.matching_s)
            reference_derivative = scaled_derivative_at(
                data.s_mesh, learned.basis.reference, match
            )
            vector_derivatives = scaled_derivative_at(
                data.s_mesh, learned.basis.vectors, match
            )
            models[channel] = _ChannelModel(
                learned, channel[0], channel[1],
                float(data.s_mesh[match]),
                learned.basis.reference[match],
                learned.basis.vectors[match, :],
                reference_derivative,
                vector_derivatives,
                self.control_inputs,
            )
        self.channel_models = models
        data._wave_svd_cache = wave_cache
        data._predictor_index_cache = predictor_cache
        self.training_data = data
        model_shapes = {
            (model.learned.matrices.shape, model.learned.vectors.shape)
            for model in models.values()
        }
        self._build_online_model(model_shapes)
        self._angular_kernels.clear()
        return self

    @staticmethod
    def _validate_packing_strategy(strategy: str) -> str:
        """Validate the online layout used for variable channel bases."""
        if strategy not in {"grouped", "padded"}:
            raise ValueError("packing_strategy must be 'grouped' or 'padded'")
        return strategy

    def _build_online_model(self, model_shapes=None) -> None:
        """Pack trained channels using the selected online layout."""
        if self.problem.channels != elastic_channels(self.problem.l_max):
            # A radial-wave study can train only selected channels.
            self._packed_online = None
            return
        if model_shapes is None:
            model_shapes = {
                (model.learned.matrices.shape, model.learned.vectors.shape)
                for model in self.channel_models.values()
            }
        if len(model_shapes) == 1:
            self._packed_online = _PackedOnlineModel.build(
                self.problem, self.channel_models
            )
        elif self.packing_strategy == "padded":
            self._packed_online = _PackedOnlineModel.build_padded(
                self.problem, self.channel_models
            )
        else:
            self._packed_online = _RaggedPackedOnlineModel.build(
                self.problem, self.channel_models
            )

    def repack(self, strategy: str) -> "ScatteringLROM":
        """Switch the online layout without retraining the channel models."""
        if not self.channel_models:
            raise RuntimeError("train the emulator before repacking")
        self.packing_strategy = self._validate_packing_strategy(strategy)
        self._build_online_model()
        self._angular_kernels.clear()
        return self

    def _fast_cross_section(
        self, sample: Mapping[str, float | int], angles: np.ndarray
    ) -> np.ndarray:
        """Evaluate the packed predictor-to-cross-section online route."""
        if not self.channel_models:
            raise RuntimeError("train the emulator before prediction")
        if self._packed_online is None:
            prediction = Prediction(self, sample)
            s_by_channel = {
                channel: np.asarray([prediction.s_matrix(channel)])
                for channel in self.problem.channels
            }
            wave_number = self.problem.system(sample).wave_number
            return assemble_elastic_cross_sections(
                s_by_channel, angles, wave_number
            )[0]
        s_channels, wave_number = self._packed_online.s_matrices(
            self.problem, sample, self.control_inputs
        )
        return self._assemble_packed_cross_sections(
            s_channels, angles, wave_number**2
        )

    def _assemble_packed_cross_sections(
        self, s_channels: np.ndarray, angles: np.ndarray, wave_number_squared
    ) -> np.ndarray:
        """Reuse one angular kernel for scalar and batched partial waves."""
        angle_values = np.ascontiguousarray(np.asarray(angles, dtype=float).reshape(-1))
        key = angle_values.tobytes()
        kernel = self._angular_kernels.get(key)
        if kernel is None:
            kernel = ElasticCrossSectionKernel.build(
                angle_values, 1.0, self.problem.l_max
            )
            self._angular_kernels[key] = kernel
        s_plus = s_channels[..., self._packed_online.plus_indices]
        s_minus = s_channels[..., self._packed_online.minus_indices]
        return kernel.evaluate(s_plus, s_minus) / wave_number_squared

    def predict(self, sample: Mapping[str, float | int]) -> Prediction:
        """Create a lazy prediction object for one input selection."""
        if not self.channel_models:
            raise RuntimeError("train the emulator before prediction")
        return Prediction(self, sample)

    def cross_section(
        self, sample: Mapping[str, float | int], angles: np.ndarray
    ) -> np.ndarray:
        """Return one curve, shaped ``(angles,)``, for a single parameter set.

        The scalar solve avoids setting up a sample batch for an interactive
        query. Use :meth:`cross_sections` for multiple samples on a common grid.
        """
        return self._fast_cross_section(sample, angles)

    def cross_sections(
        self,
        samples: list[Mapping[str, float | int]],
        angles: np.ndarray,
        linear_solver=None,
    ) -> np.ndarray:
        """Return one curve per sample on a common angle grid.

        Equal-size or padded models solve the sample and channel stack
        together, optionally using a supplied batch linear solver. Other
        layouts evaluate each sample individually.
        """
        if isinstance(self._packed_online, _PackedOnlineModel):
            s_channels, wave_numbers = self._packed_online.s_matrices_batch(
                self.problem, samples, self.control_inputs,
                linear_solver=linear_solver,
            )
            return self._assemble_packed_cross_sections(
                s_channels, angles, wave_numbers[:, None] ** 2
            )
        return np.asarray([
            self._fast_cross_section(sample, angles) for sample in samples
        ])

    @property
    def supports_batched_partial_waves(self) -> bool:
        """Whether the trained model can evaluate one dense stack of channels."""
        return isinstance(self._packed_online, _PackedOnlineModel)

    def partial_wave_s_matrices(
        self, samples: list[Mapping[str, float | int]], *, linear_solver=None,
    ) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Return batched S+, S−, and k before applying experimental angle grids.

        Each S array has shape (samples, l_max + 1). Equal-size and padded
        models support an optional batched linear solver.
        """
        if not self.supports_batched_partial_waves:
            raise RuntimeError("Batched partial waves require a trained equal-size or padded model")
        packed = self._packed_online
        channels, wave_numbers = packed.s_matrices_batch(
            self.problem, samples, self.control_inputs, linear_solver=linear_solver
        )
        return channels[:, packed.plus_indices], channels[:, packed.minus_indices], wave_numbers

    def matrices(self, channel: Channel | None = None):
        """Return learned implicit matrices and vectors for inspection."""
        def values(key: Channel):
            learned = self.channel_models[key].learned
            return {"matrices": learned.matrices.copy(),
                    "vectors": learned.vectors.copy(),
                    "fit_residual": learned.fit_residual}
        return values(channel) if channel is not None else {
            key: values(key) for key in self.channel_models
        }
