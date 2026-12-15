"""Inspect a weighted posterior archive without unpickling a sampler."""
from __future__ import annotations

import numpy as np


def posterior_summary(path):
    with np.load(path, allow_pickle=False) as saved:
        samples, weights = np.asarray(saved["samples"]), np.array(saved["weights"], dtype=float)
        if samples.ndim != 2 or weights.shape != (len(samples),) or not len(samples):
            raise ValueError("Expected (draw, parameter) samples and one weight per draw")
        if not np.isfinite(samples).all() or not np.isfinite(weights).all() or np.any(weights < 0):
            raise ValueError("Posterior must have finite samples and nonnegative finite weights")
        positive = weights > 0
        if not positive.any():
            raise ValueError("Posterior contains no positive weights")
        weights = weights[positive] / weights[positive].max()
        weights /= weights.sum()
        result = dict(rows=len(samples), positive_rows=int(positive.sum()),
                      dimensions=samples.shape[1], weight_ess=float(1 / (weights @ weights)),
                      maximum_weight=float(weights.max()), quantities={})
        for name in ("normalization_width", "log_likelihood", "log_prior"):
            if name in saved:
                values = saved[name]
                if values.shape != positive.shape or not np.isfinite(values[positive]).all():
                    raise ValueError(f"Invalid posterior values in {name}")
                values = values[positive]
                order = np.argsort(values)
                positions = np.minimum(
                    np.searchsorted(np.cumsum(weights[order]), [.025, .5, .975]),
                    len(weights)-1)
                result["quantities"][name] = values[order][positions].tolist()
    return result
