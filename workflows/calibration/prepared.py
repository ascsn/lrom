"""Prepare repeated elastic likelihood evaluations at the measured angles."""
from __future__ import annotations

from dataclasses import dataclass
from hashlib import sha256
from operator import index
from time import perf_counter

import numpy as np

from lrom.backends import get_runtime
from lrom.observables import ElasticCrossSectionKernel

from .data import DATA_FIELDS, validate_points
from .likelihood import ElasticLogLikelihood, model_predictor


@dataclass(frozen=True)
class _MeasuredCase:
    target: tuple[int, int, float]
    rows: np.ndarray
    angular_kernel: ElasticCrossSectionKernel


class PreparedElasticLikelihood:
    """A fixed data and model plan evaluated one parameter block at a time."""

    def __init__(self, points, model_for_case, parameters_for_case, error_scales,
                 *, backend, draw_batch_size, model_batch_size, compound_fraction, valid_draw):
        self.score = ElasticLogLikelihood.from_points(points, compound_fraction=compound_fraction)
        self.parameters_for_case = parameters_for_case
        self.error_scales = error_scales
        self.valid_draw = valid_draw
        self.draw_batch_size = index(draw_batch_size)
        self.model_batch_size = index(model_batch_size)
        if min(self.draw_batch_size, self.model_batch_size) < 1:
            raise ValueError("Batch sizes must be positive integers")
        if backend not in ("cpu", "gpu"):
            raise ValueError("Use backend='cpu' or backend='gpu'")
        self.backend = backend
        self.points_digest = sha256(points.loc[:, list(DATA_FIELDS)].to_csv(
            index=False, lineterminator="\n", float_format="%.17g"
        ).encode()).hexdigest()
        self.compound_fraction = compound_fraction
        model_groups = {}
        models_by_case = {}
        for (a, z, energy), table in points.groupby(["A", "Z", "energy_MeV"], sort=False):
            target = int(a), int(z), float(energy)
            model = model_for_case(*target)
            models_by_case[target] = model
            if not model.supports_batched_partial_waves:
                raise ValueError(f"Model for {target} needs an equal-size or padded layout. "
                                 "Use model.repack('padded') for a trained grouped model.")
            kernel = ElasticCrossSectionKernel.build(table.angle_cm_deg.to_numpy(), 1., model.problem.l_max)
            _, cases = model_groups.setdefault(id(model), (model, []))
            cases.append(_MeasuredCase(target, table.index.to_numpy(), kernel))
        self._groups = tuple(model_groups.values())
        self._runtime = None
        self._reference_predict = model_predictor(
            points, lambda *target: models_by_case[target], parameters_for_case
        )

    @property
    def runtime(self):
        """Initialize the chosen double-precision linear solver on first use."""
        if self._runtime is None:
            self._runtime = get_runtime(self.backend, precision="double")
        return self._runtime

    def _prediction_block(self, draws):
        result = np.empty((len(draws), len(self.score.log_observed)))
        linear_solve = self.runtime.solve if self.backend == "gpu" else None
        for model, cases in self._groups:
            case_count = len(cases)
            sample_count = len(draws) * case_count
            width = model.problem.l_max + 1
            plus = np.empty((sample_count, width), complex)
            minus = np.empty_like(plus)
            k = np.empty(sample_count)
            for start in range(0, sample_count, self.model_batch_size):
                stop = min(start + self.model_batch_size, sample_count)
                samples = []
                for position in range(start, stop):
                    draw, case = divmod(position, case_count)
                    a, z, energy = cases[case].target
                    parameters = self.parameters_for_case(draws[draw], a, z, energy)
                    samples.append(dict(parameters, A=a, Z=z, E=energy))
                plus[start:stop], minus[start:stop], k[start:stop] = model.partial_wave_s_matrices(
                    samples, linear_solver=linear_solve
                )
            for i, case in enumerate(cases):
                indices = slice(i, None, case_count)
                result[:, case.rows] = case.angular_kernel.evaluate(
                    plus[indices], minus[indices]
                ) / k[indices, None]**2
        return result

    def predict(self, draws):
        """Return cross sections in input row order, shaped (draws, measured_points)."""
        draws = np.asarray(draws, dtype=float)
        if draws.ndim != 2:
            raise ValueError("Pass a parameter array of shape (draws, parameters)")
        result = np.empty((len(draws), len(self.score.log_observed)))
        for start in range(0, len(draws), self.draw_batch_size):
            block = slice(start, start + self.draw_batch_size)
            result[block] = self._prediction_block(draws[block])
        return result

    def __call__(self, draws):
        """Score one parameter vector or return one log likelihood per matrix row."""
        draws = np.asarray(draws, dtype=float)
        single = draws.ndim == 1
        draws = np.atleast_2d(draws)
        if draws.ndim != 2:
            raise ValueError("Pass a parameter vector or a matrix with one draw per row")
        result = np.full(len(draws), -np.inf)
        for start in range(0, len(draws), self.draw_batch_size):
            block = slice(start, start + self.draw_batch_size)
            rows = draws[block]
            indices = np.flatnonzero(np.isfinite(rows).all(axis=-1))
            if self.valid_draw is not None:
                indices = np.array([i for i in indices if self.valid_draw(rows[i])], dtype=int)
            if not indices.size:
                continue
            scales = np.asarray([self.error_scales(q) for q in rows[indices]], float)
            if scales.shape != (len(indices), 2):
                raise ValueError("error_scales(q) must return two scalars, gamma and width")
            valid = np.isfinite(scales).all(axis=-1) & (scales >= 0).all(axis=-1)
            if valid.any():
                gamma, width = scales[valid].T
                selected = rows[indices[valid]]
                try:
                    predictions = self._prediction_block(selected)
                except np.linalg.LinAlgError:
                    # A singular proposal must not discard other draws in its block.
                    predictions = np.full((len(selected), len(self.score.log_observed)), np.nan)
                    for i, q in enumerate(selected):
                        try:
                            predictions[i] = self._prediction_block(q[None])[0]
                        except np.linalg.LinAlgError:
                            continue
                result[start + indices[valid]] = self.score.score_batch(
                    predictions, gamma=gamma, width=width
                )
        return float(result[0]) if single else result

    def preflight(self, probes, *, repeats=3, curve_rtol=1e-8, curve_atol=1e-7, score_atol=1e-6):
        """Compare with single-case predictions and time the complete likelihood."""
        probes = np.asarray(probes, dtype=float)
        repeats = index(repeats)
        if probes.ndim != 2 or not len(probes) or repeats < 1:
            raise ValueError("Pass a nonempty probe matrix and a positive repeat count")
        start = perf_counter()
        obtained = self(probes)
        first_seconds = perf_counter() - start
        start = perf_counter()
        expected_curves = np.stack([self._reference_predict(q) for q in probes])
        expected = []
        for q, curve in zip(probes, expected_curves):
            gamma, width = self.error_scales(q)
            expected.append(self.score(curve, gamma=gamma, width=width))
        reference_seconds = perf_counter() - start
        obtained_curves = self.predict(probes)
        if not (np.isfinite(expected).all() and np.isfinite(obtained).all()):
            raise ValueError("Use physically valid preflight probes with finite likelihoods")
        np.testing.assert_allclose(obtained_curves, expected_curves, rtol=curve_rtol, atol=curve_atol)
        np.testing.assert_allclose(obtained, expected, rtol=0, atol=score_atol)
        start = perf_counter()
        for _ in range(repeats):
            self(probes)
        warm_seconds = (perf_counter() - start) / repeats
        return dict(backend=self.runtime.name, device=self.runtime.device,
                    precision=self.runtime.precision, points=obtained_curves.shape[1],
                    point_table_sha256=self.points_digest, probe_draws=len(probes),
                    draw_batch_size=self.draw_batch_size, model_batch_size=self.model_batch_size,
                    first_seconds=first_seconds, warm_seconds=warm_seconds,
                    scalar_reference_seconds=reference_seconds,
                    likelihoods_per_second=len(probes) / warm_seconds,
                    curve_rtol=curve_rtol, curve_atol=curve_atol, score_atol=score_atol,
                    max_cross_section_difference=float(np.max(abs(obtained_curves - expected_curves))),
                    max_log_likelihood_difference=float(np.max(abs(obtained - expected))))


def prepare_elastic_likelihood(points, model_for_case, parameters_for_case, error_scales,
                               *, backend="cpu", draw_batch_size=16, model_batch_size=256,
                               compound_fraction=.3, valid_draw=None):
    """Build reusable angle kernels, model groups, and covariance inputs.

    The three callbacks follow the same contracts as the scalar workflow. The
    caller passes only calibration rows. valid_draw optionally checks physical
    support before a model is evaluated. GPU delegates batched linear solves
    to JAX and keeps potential generation and scoring in NumPy.
    """
    points = validate_points(points).reset_index(drop=True)
    return PreparedElasticLikelihood(
        points, model_for_case, parameters_for_case, error_scales, backend=backend,
        draw_batch_size=draw_batch_size, model_batch_size=model_batch_size,
        compound_fraction=compound_fraction, valid_draw=valid_draw,
    )
