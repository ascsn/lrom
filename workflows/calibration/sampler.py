"""Calibrate an elastic forward model with pocoMC or random-walk Metropolis."""
from __future__ import annotations

from dataclasses import dataclass
from operator import index
import os
from pathlib import Path
import tempfile

import numpy as np

from .likelihood import ElasticLogLikelihood


@dataclass
class MetropolisRun:
    """One random-walk chain, with rejected proposals retained as repeat states."""

    samples: np.ndarray
    log_likelihood: np.ndarray
    log_prior: np.ndarray
    acceptance_rate: float

    def posterior(self):
        """Return samples, uniform weights, log likelihoods, and log priors."""
        weights = np.full(len(self.samples), 1 / len(self.samples))
        return self.samples, weights, self.log_likelihood, self.log_prior


def _random_walk(prior, likelihood, *, seed, total, initial, proposal_scale, warmup=0):
    warmup = index(warmup)
    if warmup < 0:
        raise ValueError("Warmup must be nonnegative")
    q = np.asarray(initial, dtype=float)
    if q.ndim != 1 or not q.size or not np.isfinite(q).all():
        raise ValueError("Initial state must be a nonempty, finite parameter vector")
    scale = np.asarray(proposal_scale, dtype=float)
    if scale.shape not in ((), q.shape) or not np.isfinite(scale).all() or np.any(scale <= 0):
        raise ValueError("Proposal scale must be positive and finite, one number or one per parameter")

    def evaluate(state):
        lp = float(np.asarray(prior.logpdf(state)).item())
        return (float(likelihood(state)), lp) if np.isfinite(lp) else (-np.inf, lp)

    current_ll, current_lp = evaluate(q)
    if not np.isfinite(current_ll + current_lp):
        raise ValueError("Initial state must have a finite log posterior")
    samples = np.empty((total, len(q)))
    log_likelihood = np.empty(total)
    log_prior = np.empty(total)
    rng = np.random.default_rng(seed)
    accepted = 0
    for step in range(warmup + total):
        trial = q + rng.normal(scale=scale, size=q.shape)
        trial_ll, trial_lp = evaluate(trial)
        trial_score = trial_ll + trial_lp
        difference = trial_score - (current_ll + current_lp)
        # The proposal is symmetric. Its density cancels in the Metropolis ratio.
        log_uniform = np.log1p(-rng.random())  # log of a draw in (0, 1]
        moved = np.isfinite(trial_score) and log_uniform <= difference
        if moved:
            q, current_ll, current_lp = trial, trial_ll, trial_lp
        if step >= warmup:
            draw = step - warmup
            accepted += moved
            samples[draw], log_likelihood[draw], log_prior[draw] = q, current_ll, current_lp
    return MetropolisRun(samples, log_likelihood, log_prior, accepted / total)


def sample_elastic(points, prior, predict, error_scales, *, seed, total, output,
                   sampler="pocomc", likelihood=None, **options):
    """Sample the posterior of an elastic-scattering model on measured angles.

    points holds the observations included in the fit. predict(q) must return
    the same rows in the same order. prior describes the joint density of q.
    error_scales(q) returns (gamma, width), or a caller can supply a custom
    likelihood(prediction, gamma=gamma, width=width) that uses those scales.

    seed controls the random stream. total is the requested posterior size and
    output is a new NPZ filename. The default pocoMC path forwards extra
    options to its constructor. The Metropolis path takes initial (a 1-D
    vector), proposal_scale (positive scalar or per-coordinate values), and
    optional warmup (discarded steps). With Metropolis, total counts exactly
    the retained steps, including repeated states after rejections.

    Both write samples, normalized weights, log_likelihood, and log_prior.
    Return the pocoMC Sampler instance or a MetropolisRun.
    """
    total = index(total)
    if total <= 0:
        raise ValueError("The requested posterior size must be positive")
    if sampler not in ("pocomc", "metropolis"):
        raise ValueError("Sampler must be 'pocomc' or 'metropolis'")
    path = Path(output)
    if path.exists():
        raise FileExistsError(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    score = ElasticLogLikelihood.from_points(points) if likelihood is None else likelihood

    def one_log_likelihood(q):
        gamma, width = error_scales(q)
        return score(predict(q), gamma=gamma, width=width)

    def log_likelihood(q):
        if np.ndim(q) == 1:
            return one_log_likelihood(q)
        return np.asarray([one_log_likelihood(row) for row in q])

    if sampler == "pocomc":
        from pocomc import Sampler

        options.setdefault("output_dir", str(path.parent / "states"))
        run = Sampler(prior, log_likelihood, random_state=seed, **options)
        run.run(n_total=total, n_evidence=0, progress=False)
        q, weights, ll, lp = run.posterior(trim_importance_weights=False)
    else:
        run = _random_walk(prior, one_log_likelihood, seed=seed, total=total, **options)
        q, weights, ll, lp = run.posterior()
    write_posterior(path, q, weights, ll, lp)
    return run


def write_posterior(path, q, weights, ll, lp):
    """Atomically write the common weighted posterior format."""
    path = Path(path)
    keep = weights > 0
    weights = weights[keep]
    weights /= weights.sum()
    with tempfile.NamedTemporaryFile(suffix=".npz", dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
        try:
            np.savez_compressed(stream, samples=q[keep], weights=weights,
                                log_likelihood=ll[keep], log_prior=lp[keep])
            stream.close()
            os.replace(temp, path)
        finally:
            temp.unlink(missing_ok=True)
