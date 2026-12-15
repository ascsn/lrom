"""Packed channel inference, separate from fitting and the public emulator API."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Mapping

import numpy as np

from .channels import Channel
from .fom import matched_s_matrix, matching_functions
from .problem import ScatteringProblem
from .reduced import LearnedROM


def _control_values(
    problem: ScatteringProblem,
    sample: Mapping[str, float | int],
    names: tuple[str, ...],
) -> np.ndarray:
    """Return scalar controls, including derived values supplied by a sample."""
    missing = [
        name for name in names
        if name not in sample and name not in problem.reference_sample
    ]
    if missing:
        raise KeyError(f"sample is missing control inputs: {missing}")
    return np.asarray([
        sample[name] if name in sample else problem.reference_sample[name]
        for name in names
    ], dtype=float)


def _packed_features(block, problem, sample, control_inputs):
    """Evaluate the same normalized features for scalar and batched inference."""
    system = problem.system(sample)
    radii = block.selected_s / system.wave_number
    selected = problem.potential.evaluate(
        radii, problem.omega(sample), block.spins[:, None]
    ) / system.com_energy
    features = selected - block.selected_reference
    if control_inputs:
        controls = _control_values(problem, sample, control_inputs)
        features = np.concatenate(
            [features, controls[None, :] - block.auxiliary_reference], axis=1
        )
    return features / block.feature_scales, system.wave_number


@dataclass
class _ChannelModel:
    """One channel model with precomputed value/derivative boundary maps."""

    learned: LearnedROM
    ell: int
    spin: float
    matching_s: float
    boundary_reference: complex
    boundary_vectors: np.ndarray
    derivative_reference: complex
    derivative_vectors: np.ndarray
    control_inputs: tuple[str, ...]

    def features(
        self, problem: ScatteringProblem, sample: Mapping[str, float | int]
    ) -> np.ndarray:
        """Return normalized potential and optional scalar control features."""
        values = problem.scaled_potential(
            sample, self.spin, self.learned.selected_coordinates
        )
        controls = _control_values(problem, sample, self.control_inputs)
        return self.learned.features_from_selected_values(
            values, controls if len(controls) else None
        )[0]

    def coordinates(
        self, problem: ScatteringProblem, sample: Mapping[str, float | int]
    ) -> np.ndarray:
        """Predict reduced coordinates using only selected online features."""
        return self.learned.coordinates_from_features(
            self.features(problem, sample)
        )[0]

    def boundary_values(self, coordinates: np.ndarray) -> tuple[complex, complex]:
        """Return ``phi(s0)`` and ``dphi/ds(s0)`` from reduced coordinates."""
        value = self.boundary_reference + self.boundary_vectors @ coordinates
        derivative = self.derivative_reference + self.derivative_vectors @ coordinates
        return value, derivative

    def wavefunction(self, coordinates: np.ndarray) -> np.ndarray:
        """Explicitly reconstruct the full radial wavefunction when requested."""
        return self.learned.basis.reconstruct(coordinates)[0]


@dataclass
class _PackedOnlineModel:
    """Contiguous channel data used by the fast observable-only path."""

    channels: tuple[Channel, ...]
    spins: np.ndarray
    selected_s: np.ndarray
    selected_reference: np.ndarray
    feature_scales: np.ndarray
    auxiliary_reference: np.ndarray
    matrices: np.ndarray
    vectors: np.ndarray
    boundary_reference: np.ndarray
    boundary_vectors: np.ndarray
    derivative_reference: np.ndarray
    derivative_vectors: np.ndarray
    h_minus: np.ndarray
    h_plus: np.ndarray
    dh_minus: np.ndarray
    dh_plus: np.ndarray
    plus_indices: np.ndarray
    minus_indices: np.ndarray

    @classmethod
    def build(
        cls,
        problem: ScatteringProblem,
        models: Mapping[Channel, _ChannelModel],
        channels: tuple[Channel, ...] | None = None,
    ) -> "_PackedOnlineModel":
        """Pack equally sized channel models and cache matching functions.

        ``channels`` may select one equal-shape block from a larger ragged
        collection. Observable indices are populated only for the complete
        problem channel ordering.
        """
        channels = tuple(problem.channels) if channels is None else tuple(channels)
        ordered = [models[channel] for channel in channels]
        shapes = {
            (model.learned.matrices.shape, model.learned.vectors.shape)
            for model in ordered
        }
        if len(shapes) != 1:
            raise ValueError(
                "the fast cross-section route requires equal reduced sizes "
                "and predictor counts in every channel"
            )
        return cls._assemble(
            problem, channels, ordered,
            np.asarray([m.learned.matrices for m in ordered]),
            np.asarray([m.learned.vectors for m in ordered]),
            np.asarray([m.boundary_vectors for m in ordered]),
            np.asarray([m.derivative_vectors for m in ordered]),
        )

    @classmethod
    def build_padded(
        cls,
        problem: ScatteringProblem,
        models: Mapping[Channel, _ChannelModel],
    ) -> "_PackedOnlineModel":
        """Pad variable channel bases with exact zero coordinates.

        Every channel is embedded in the largest active reduced space.  The
        inactive rows retain the identity from ``I + sum(p_j M_j)`` and have
        zero right-hand sides, so their coordinates are exactly zero.  This
        preserves the smaller learned models while enabling one batched solve.
        """
        channels = tuple(problem.channels)
        ordered = [models[channel] for channel in channels]
        feature_counts = {model.learned.matrices.shape[0] for model in ordered}
        predictor_counts = {
            len(model.learned.selected_coordinates) for model in ordered
        }
        if len(feature_counts) != 1 or len(predictor_counts) != 1:
            raise ValueError(
                "zero-padded packing requires equal feature and predictor "
                "counts in every channel"
            )

        maximum_size = max(
            model.learned.basis.vectors.shape[1] for model in ordered
        )
        feature_count = next(iter(feature_counts))
        matrices = np.zeros(
            (len(channels), feature_count, maximum_size, maximum_size),
            dtype=complex,
        )
        vectors = np.zeros(
            (len(channels), feature_count, maximum_size), dtype=complex
        )
        boundary_vectors = np.zeros(
            (len(channels), maximum_size), dtype=complex
        )
        derivative_vectors = np.zeros_like(boundary_vectors)
        for index, model in enumerate(ordered):
            size = model.learned.basis.vectors.shape[1]
            matrices[index, :, :size, :size] = model.learned.matrices
            vectors[index, :, :size] = model.learned.vectors
            boundary_vectors[index, :size] = model.boundary_vectors
            derivative_vectors[index, :size] = model.derivative_vectors

        return cls._assemble(problem, channels, ordered, matrices, vectors,
                             boundary_vectors, derivative_vectors)

    @classmethod
    def _assemble(cls, problem, channels, ordered, matrices, vectors,
                  boundary_vectors, derivative_vectors):
        """Pack metadata and matching arrays once for both layouts."""
        ells = np.asarray([channel[0] for channel in channels], dtype=int)
        spins = np.asarray([channel[1] for channel in channels], dtype=float)
        matching_s = np.asarray([model.matching_s for model in ordered])
        h_minus, h_plus, dh_minus, dh_plus = matching_functions(ells, matching_s)
        plus: list[int] = []
        minus: list[int] = []
        if channels == tuple(problem.channels):
            lookup = {channel: index for index, channel in enumerate(channels)}
            plus = [lookup[(0, 0.0)]]
            minus = [lookup[(0, 0.0)]]
            for ell in range(1, problem.l_max + 1):
                plus.append(lookup[(ell, float(ell))])
                minus.append(lookup[(ell, float(-(ell + 1)))])
        return cls(
            channels=channels,
            spins=spins,
            selected_s=np.asarray([
                model.learned.selected_coordinates for model in ordered
            ]),
            selected_reference=np.asarray([
                model.learned.potential_reference[model.learned.selected_indices]
                for model in ordered
            ]),
            feature_scales=np.asarray([
                model.learned.feature_scales for model in ordered
            ]),
            auxiliary_reference=np.asarray([
                model.learned.auxiliary_reference for model in ordered
            ]),
            matrices=matrices,
            vectors=vectors,
            boundary_reference=np.asarray([
                model.boundary_reference for model in ordered
            ]),
            boundary_vectors=boundary_vectors,
            derivative_reference=np.asarray([
                model.derivative_reference for model in ordered
            ]),
            derivative_vectors=derivative_vectors,
            h_minus=h_minus,
            h_plus=h_plus,
            dh_minus=dh_minus,
            dh_plus=dh_plus,
            plus_indices=np.asarray(plus),
            minus_indices=np.asarray(minus),
        )

    def s_matrices(
        self,
        problem: ScatteringProblem,
        sample: Mapping[str, float | int],
        control_inputs: tuple[str, ...],
    ) -> tuple[np.ndarray, float]:
        """Evaluate all channel predictors and reduced systems in one batch."""
        features, wave_number = _packed_features(self, problem, sample, control_inputs)
        return self.s_matrices_from_features(features), wave_number

    def s_matrices_batch(
        self,
        problem: ScatteringProblem,
        samples: list[Mapping[str, float | int]],
        control_inputs: tuple[str, ...],
        linear_solver=None,
    ) -> tuple[np.ndarray, np.ndarray]:
        """Evaluate a sample batch while sharing channel contractions.

        Potential construction remains sample-local because each case has its
        own kinematics and optical parameters.  The expensive learned-equation
        contractions and solves are assembled once over the combined
        ``(sample, channel)`` stack, eliminating the Python loop around four
        small einsums and one angular-kernel evaluation per case.
        """
        feature_rows, wave_numbers = self.feature_batch(
            problem, samples, control_inputs
        )
        return self.s_matrices_from_feature_batch(
            feature_rows, linear_solver=linear_solver
        ), wave_numbers

    def feature_batch(
        self,
        problem: ScatteringProblem,
        samples: list[Mapping[str, float | int]],
        control_inputs: tuple[str, ...],
    ) -> tuple[np.ndarray, np.ndarray]:
        """Build normalized online features without solving reduced systems."""
        if not samples:
            return (
                np.empty(
                    (0, len(self.channels), self.matrices.shape[1]),
                    dtype=complex,
                ),
                np.empty(0, dtype=float),
            )
        feature_rows = np.empty(
            (len(samples), len(self.channels), self.matrices.shape[1]),
            dtype=complex,
        )
        wave_numbers = np.empty(len(samples), dtype=float)
        for index, sample in enumerate(samples):
            feature_rows[index], wave_numbers[index] = _packed_features(
                self, problem, sample, control_inputs
            )
        return feature_rows, wave_numbers

    def s_matrices_from_features(self, features: np.ndarray) -> np.ndarray:
        """Solve this packed block from already normalized feature rows."""
        features = np.asarray(features)
        size = self.matrices.shape[-1]
        if size:
            systems = np.eye(size, dtype=complex)[None, :, :] + np.einsum(
                "cf,cfij->cij", features, self.matrices, optimize=False
            )
            right_sides = np.einsum(
                "cf,cfi->ci", features, self.vectors, optimize=False
            )
            # The explicit final axis keeps NumPy 2.x from interpreting a stacked
            # collection of right-hand sides as a matrix shared by every channel.
            coordinates = np.linalg.solve(systems, right_sides[..., None])[..., 0]
        else:
            coordinates = np.empty((len(self.channels), 0), dtype=complex)
        values = self.boundary_reference + np.einsum(
            "ci,ci->c", self.boundary_vectors, coordinates, optimize=False
        )
        derivatives = self.derivative_reference + np.einsum(
            "ci,ci->c", self.derivative_vectors, coordinates, optimize=False
        )
        return matched_s_matrix(values, derivatives, self.h_minus, self.h_plus,
                                self.dh_minus, self.dh_plus)

    def s_matrices_from_feature_batch(
        self, features: np.ndarray, linear_solver=None
    ) -> np.ndarray:
        """Solve samples and channels in one stacked learned-equation batch."""
        features = np.asarray(features)
        if features.ndim != 3 or features.shape[1:] != self.matrices.shape[:2]:
            raise ValueError(
                "batched features must have shape "
                "(samples, channels, feature_count)"
            )
        sample_count = len(features)
        size = self.matrices.shape[-1]
        if size:
            identity = np.eye(size, dtype=complex)
            if sample_count == 1:
                # Avoid the contraction planner's fixed cost for one query.
                systems = identity[None, None, :, :] + np.einsum(
                    "bcf,cfij->bcij", features, self.matrices,
                    optimize=False,
                )
                right_sides = np.einsum(
                    "bcf,cfi->bci", features, self.vectors,
                    optimize=False,
                )
                system_batch = systems.reshape(-1, size, size)
                rhs_batch = right_sides.reshape(-1, size)
                if linear_solver is None:
                    coordinates = np.linalg.solve(
                        system_batch, rhs_batch[..., None]
                    )[..., 0]
                else:
                    coordinates = linear_solver(system_batch, rhs_batch)
                coordinates = coordinates.reshape(
                    sample_count, len(self.channels), size
                )
            else:
                # Channel-major matrix products produce contiguous solve blocks.
                # The superficially simpler optimized einsum returns a layout
                # that NumPy must copy twice before calling the batched solver.
                channel_features = features.transpose(1, 0, 2)
                channel_count = len(self.channels)
                systems = identity[None, None, :, :] + np.matmul(
                    channel_features,
                    self.matrices.reshape(
                        channel_count, self.matrices.shape[1], size * size
                    ),
                ).reshape(channel_count, sample_count, size, size)
                right_sides = np.matmul(channel_features, self.vectors)
                system_batch = systems.reshape(-1, size, size)
                rhs_batch = right_sides.reshape(-1, size)
                if linear_solver is None:
                    coordinates = np.linalg.solve(
                        system_batch, rhs_batch[..., None]
                    )[..., 0]
                else:
                    coordinates = linear_solver(system_batch, rhs_batch)
                coordinates = coordinates.reshape(
                    channel_count, sample_count, size
                ).transpose(1, 0, 2)
        else:
            coordinates = np.empty(
                (sample_count, len(self.channels), 0), dtype=complex
            )
        values = self.boundary_reference[None, :] + np.einsum(
            "ci,bci->bc", self.boundary_vectors, coordinates, optimize=False
        )
        derivatives = self.derivative_reference[None, :] + np.einsum(
            "ci,bci->bc", self.derivative_vectors, coordinates, optimize=False
        )
        return matched_s_matrix(values, derivatives, self.h_minus, self.h_plus,
                                self.dh_minus, self.dh_plus)


@dataclass
class _RaggedPackedOnlineModel:
    """Equal-shape channel blocks for fast variable-basis evaluation."""

    channels: tuple[Channel, ...]
    blocks: tuple[_PackedOnlineModel, ...]
    block_indices: tuple[np.ndarray, ...]
    plus_indices: np.ndarray
    minus_indices: np.ndarray
    spins: np.ndarray | None
    selected_s: np.ndarray | None
    selected_reference: np.ndarray | None
    feature_scales: np.ndarray | None
    auxiliary_reference: np.ndarray | None

    @classmethod
    def build(
        cls, problem: ScatteringProblem, models: Mapping[Channel, _ChannelModel]
    ) -> "_RaggedPackedOnlineModel":
        """Group channels by learned-system shape and pack each group."""
        channels = tuple(problem.channels)
        grouped: dict[tuple[tuple[int, ...], tuple[int, ...]], list[Channel]] = {}
        for channel in channels:
            model = models[channel]
            shape = (model.learned.matrices.shape, model.learned.vectors.shape)
            grouped.setdefault(shape, []).append(channel)

        channel_lookup = {channel: index for index, channel in enumerate(channels)}
        block_channels = tuple(tuple(group) for group in grouped.values())
        blocks = tuple(
            _PackedOnlineModel.build(problem, models, group)
            for group in block_channels
        )
        block_indices = tuple(
            np.asarray([channel_lookup[channel] for channel in group], dtype=int)
            for group in block_channels
        )
        plus = [channel_lookup[(0, 0.0)]]
        minus = [channel_lookup[(0, 0.0)]]
        for ell in range(1, problem.l_max + 1):
            plus.append(channel_lookup[(ell, float(ell))])
            minus.append(channel_lookup[(ell, float(-(ell + 1)))])
        ordered = [models[channel] for channel in channels]
        predictor_counts = {
            len(model.learned.selected_coordinates) for model in ordered
        }
        if len(predictor_counts) == 1:
            spins = np.asarray([channel[1] for channel in channels], dtype=float)
            selected_s = np.asarray([
                model.learned.selected_coordinates for model in ordered
            ])
            selected_reference = np.asarray([
                model.learned.potential_reference[model.learned.selected_indices]
                for model in ordered
            ])
            feature_scales = np.asarray([
                model.learned.feature_scales for model in ordered
            ])
            auxiliary_reference = np.asarray([
                model.learned.auxiliary_reference for model in ordered
            ])
        else:
            spins = selected_s = selected_reference = None
            feature_scales = auxiliary_reference = None
        return cls(
            channels, blocks, block_indices,
            np.asarray(plus, dtype=int), np.asarray(minus, dtype=int),
            spins, selected_s, selected_reference,
            feature_scales, auxiliary_reference,
        )

    def s_matrices(
        self,
        problem: ScatteringProblem,
        sample: Mapping[str, float | int],
        control_inputs: tuple[str, ...],
    ) -> tuple[np.ndarray, float]:
        """Evaluate every equal-size block and restore channel order."""
        values = np.empty(len(self.channels), dtype=complex)
        if self.selected_s is not None:
            features, wave_number = _packed_features(self, problem, sample, control_inputs)
            for block, indices in zip(self.blocks, self.block_indices):
                values[indices] = block.s_matrices_from_features(features[indices])
            return values, wave_number

        wave_number = problem.system(sample).wave_number
        for block, indices in zip(self.blocks, self.block_indices):
            block_values, wave_number = block.s_matrices(
                problem, sample, control_inputs
            )
            values[indices] = block_values
        return values, wave_number
