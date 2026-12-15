"""Log-Gaussian likelihood for direct elastic angular distributions."""
from __future__ import annotations

from dataclasses import dataclass
from functools import cached_property

import numpy as np

from .covariance import marginal_score
from .data import validate_points


@dataclass(frozen=True)
class ElasticLogLikelihood:
    """Marginalize independent CE and normalization shifts for each curve.

    The covariance for one record is D + c cᵀ + width² 1 1ᵀ with
    D = diag((pre-compound error / observed)² + gamma²) and
    c = compound_fraction * abs(compound elastic) / observed.
    Pass predictions at the measured angles, in the original input order.
    """

    log_observed: np.ndarray
    relative_variance: np.ndarray
    compound_mode: np.ndarray
    record: np.ndarray
    record_count: int

    @classmethod
    def from_points(cls, points, *, compound_fraction=.3):
        frame = validate_points(points)
        if not np.isfinite(compound_fraction) or compound_fraction < 0:
            raise ValueError("Compound-elastic fraction must be finite and nonnegative")
        y = frame.observed.to_numpy(dtype=float)
        record, ids = frame.record_id.factorize(sort=True)
        relative_variance = (frame.pre_compound_error_mb_sr.to_numpy(dtype=float) / y)**2
        compound_mode = compound_fraction * abs(frame.compound_elastic_mb_sr.to_numpy(dtype=float)) / y
        return cls(np.log(y), relative_variance, compound_mode, record, len(ids))

    def __call__(self, prediction, *, gamma, width):
        prediction = np.asarray(prediction, dtype=float)
        if prediction.shape != self.log_observed.shape:
            raise ValueError(f"Expected an observable vector of shape {self.log_observed.shape}")
        if not np.isfinite(prediction).all() or np.any(prediction <= 0):
            return -np.inf
        if not np.isfinite([gamma, width]).all() or gamma < 0 or width < 0:
            return -np.inf
        def by_record(values):
            return np.bincount(self.record, weights=values, minlength=self.record_count)
        return float(marginal_score(prediction, gamma, width, log_y=self.log_observed,
                                   stat=self.relative_variance, compound=self.compound_mode,
                                   total=by_record, xp=np))

    @cached_property
    def _record_segments(self):
        order = np.argsort(self.record, kind="stable")
        starts = np.r_[0, np.flatnonzero(np.diff(self.record[order])) + 1]
        return order, starts

    def score_batch(self, prediction, *, gamma, width):
        """Score arrays of shape (draws, measured_points) against the same data."""
        prediction = np.asarray(prediction, dtype=float)
        if prediction.ndim != 2 or prediction.shape[1:] != self.log_observed.shape:
            raise ValueError("Expected predictions shaped (draws, measured_points)")
        gamma = np.broadcast_to(np.asarray(gamma, float), (len(prediction),))
        width = np.broadcast_to(np.asarray(width, float), (len(prediction),))
        good = (np.isfinite(prediction).all(axis=-1) & (prediction > 0).all(axis=-1) &
                np.isfinite(gamma) & np.isfinite(width) & (gamma >= 0) & (width >= 0))
        result = np.full(len(prediction), -np.inf)
        if good.any():
            order, starts = self._record_segments

            def by_record(values):
                return np.add.reduceat(values[..., order], starts, axis=-1)

            scores = marginal_score(prediction[good], gamma[good, None], width[good, None],
                                    log_y=self.log_observed, stat=self.relative_variance,
                                    compound=self.compound_mode, total=by_record, xp=np)
            result[good] = np.where(np.isfinite(scores), scores, -np.inf)
        return result


def model_predictor(points, model_for_case, parameters_for_case):
    """Adapt release-core LROMs to a likelihood's measured angular grid.

    model_for_case(A, Z, energy_MeV) returns an object with cross_section.
    parameters_for_case(q, A, Z, energy_MeV) returns local optical inputs
    accepted by that model. Evaluate one complete case at a time, including
    records with different angle grids at the same isotope and energy.
    """
    frame = validate_points(points).reset_index(drop=True)
    cases = []
    for (a, z, energy), group in frame.groupby(["A", "Z", "energy_MeV"], sort=False):
        case = int(a), int(z), float(energy)
        indices = group.index.to_numpy()
        angles = group.angle_cm_deg.to_numpy(dtype=float)
        cases.append((case, model_for_case(*case), indices, angles))

    def predict(q):
        result = np.empty(len(frame))
        for case, model, indices, angles in cases:
            a, z, energy = case
            params = dict(parameters_for_case(q, *case), A=a, Z=z, E=energy)
            result[indices] = model.cross_section(params, angles)
        return result
    return predict
