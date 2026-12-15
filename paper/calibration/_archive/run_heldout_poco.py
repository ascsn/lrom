"""Refit the paper calibration with an EXFOR holdout and learned normalization."""

import argparse
import os
from pathlib import Path
from time import monotonic, time

import jax
import jax.numpy as jnp
import numpy as np
import pandas as pd

from jax_kd_target import build_target
from reduced_elastic_target import FREE, embed
import run_pocomc_comparison as checkpointing
from run_pocomc_convergence import ConvergenceSampler, write_json
from run_pruned_five_curve_poco import prior_offset
from run_small_elastic_study import build_prior
from signed_full_chain import ROOT, load_groups
from smoke_calibration import atomic_npz
from workflows.calibration.covariance import marginal_score


LEAD_ENTRY = "13685"
WIDTH_CENTER = 0.05
LOG_WIDTH_SD = 1.0
BATCH = 8
DIM = len(FREE) + 1
SCORE_BATCH = None


class Prior:
    dim = DIM
    bounds = np.tile([-np.inf, np.inf], (DIM, 1))

    def __init__(self, optical, offset):
        self.optical = optical
        self.offset = offset

    def rvs(self, size=1):
        return np.column_stack((self.optical.rvs(size), np.random.normal(size=size)))

    def logpdf(self, q):
        q = np.asarray(q)
        return (self.optical.logpdf(q[..., :-1]) - self.offset
                - 0.5 * (q[..., -1] ** 2 + np.log(2 * np.pi)))


def normalization_width(q):
    return WIDTH_CENTER * np.exp(LOG_WIDTH_SD * q[..., -1])


def likelihood(q):
    q = np.atleast_2d(q)
    result = np.empty(len(q))
    buffer = np.zeros((BATCH, DIM))
    for start in range(0, len(q), BATCH):
        rows = q[start:start + BATCH]
        buffer[:len(rows)] = rows
        result[start:start + len(rows)] = np.asarray(SCORE_BATCH(buffer))[:len(rows)]
    return result


def partition():
    frame = pd.read_csv(ROOT / "data.csv", dtype={"exfor_entry": str})
    frame = frame.loc[frame.observable.eq("elastic")].copy()
    frame.loc[frame.exfor_entry.eq(LEAD_ENTRY), "role"] = "held-out"
    splits = frame.groupby("role").record_id.nunique().to_dict()
    if len(frame) != 6351 or splits != {"training": 180, "held-out": 41}:
        raise ValueError(f"Unexpected data partition: {splits}")
    if frame.groupby("exfor_entry").role.nunique().max() != 1:
        raise ValueError("An EXFOR entry crosses the split")
    return frame


def build_likelihood(frame):
    global SCORE_BATCH
    predict, _ = build_target(load_groups(frame), len(frame), None)
    codes, records = pd.factorize(frame.record_id, sort=True)
    y = frame.observed.to_numpy()
    stat = (frame.pre_compound_error_mb_sr.to_numpy() / y) ** 2
    compound = 0.3 * np.abs(frame.compound_elastic_mb_sr.to_numpy()) / y
    np.testing.assert_allclose(frame.measured_mb_sr - frame.compound_elastic_mb_sr,
                               y, rtol=1e-7, atol=1e-8)
    log_y = np.log(y)

    def total(v):
        return jax.ops.segment_sum(v, codes, num_segments=len(records))

    def score(prediction, gamma, width):
        return marginal_score(prediction, gamma, width, log_y=log_y, stat=stat,
                              compound=compound, total=total, xp=jnp)

    residual = 0.08 * np.cos(np.deg2rad(frame.angle_cm_deg.to_numpy()))
    for gamma, width in ((0.1, 0.05), (0.2, 0.12)):
        dense = 0.
        for i in range(len(records)):
            idx = codes == i
            mode = compound[idx]
            cov = np.diag(stat[idx] + gamma**2) + np.outer(mode, mode) + width**2
            chol = np.linalg.cholesky(cov)
            white = np.linalg.solve(chol, residual[idx])
            dense -= 0.5 * (white @ white + idx.sum() * np.log(2 * np.pi))
            dense -= np.log(np.diag(chol)).sum()
        np.testing.assert_allclose(score(y * np.exp(-residual), gamma, width), dense, atol=1e-9)

    from kd_physics_prior import CENTER, WIDTH

    def point(q):
        state = CENTER + WIDTH * jnp.zeros(39, dtype=q.dtype).at[FREE].set(q[:-1])
        prediction, valid = predict(state)
        value = score(prediction, jnp.exp(state[37]), WIDTH_CENTER * jnp.exp(LOG_WIDTH_SD * q[-1]))
        return jnp.where(valid & (prediction > 0).all() & jnp.isfinite(value), value, -jnp.inf)

    SCORE_BATCH = jax.jit(jax.vmap(point))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--seconds", type=int, default=8 * 60 * 60)
    parser.add_argument("--total", type=int, default=8192,
                        help="Target posterior effective sample size before the time limit.")
    parser.add_argument("--preflight", action="store_true")
    args = parser.parse_args()
    began = monotonic()
    checkpointing.DEADLINE = time() + args.seconds
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    seed = 91657
    np.random.seed(seed)
    frame = partition()
    cols = ["record_id", "exfor_entry", "target", "energy_MeV", "role"]
    frame[cols].drop_duplicates().to_csv(output / "split.csv", index=False)
    training = frame.loc[frame.role.eq("training")].reset_index(drop=True)
    build_likelihood(training)
    cases = training[["A", "Z", "energy_MeV"]].drop_duplicates().to_numpy().T
    optical, _ = build_prior(cases)
    reference = likelihood(np.zeros((1, DIM)))[0]
    probe = Prior(optical, 0.).rvs(32)
    probe_values = likelihood(probe)
    if not np.isfinite(np.r_[reference, probe_values]).all():
        raise ValueError("Preflight found a nonfinite likelihood")
    start = monotonic()
    for _ in range(4):
        likelihood(probe)
    throughput = 4 * len(probe) / (monotonic() - start)
    write_json(output / "preflight.json", dict(
        device=str(jax.devices()[0]), train_curves=180, test_curves=41,
        train_points=len(training), test_points=len(frame) - len(training),
        dimensions=DIM, likelihood_per_second=throughput,
        reference_log_likelihood=float(reference), covariance_check="dense Cholesky passed",
        log_normalization_width_prior_center=float(np.log(WIDTH_CENTER)),
        log_normalization_width_prior_sd=LOG_WIDTH_SD,
    ))
    print(f"Preflight passed on {jax.devices()[0]}: {throughput:.1f} likelihoods/s", flush=True)
    if args.preflight:
        atomic_npz(output / "preflight_probe.npz", samples=probe, log_likelihood=probe_values,
                   reference=np.asarray(reference))
        return

    offset, _ = prior_offset(optical, extra_dimensions=0)
    prior = Prior(optical, offset)
    active, total = 504, args.total
    settings = dict(n_active=active, n_effective=2 * active, n_steps=20, flow="nsf6",
                    sample="tpcn", n_prior=4 * active, vectorize=True, pytorch_threads=2,
                    random_state=seed, output_dir=str(output))
    write_json(output / "settings.json", dict(**settings, n_total=total, n_evidence=0))
    (output / "run.pid").write_text(f"{os.getpid()}\n")
    sampler = ConvergenceSampler(prior, likelihood, **settings)
    restart = output / "latest.state"
    paused = False
    try:
        sampler.run(n_total=total, n_evidence=0, progress=False,
                    resume_state_path=restart if restart.exists() else None)
    except checkpointing.Paused:
        paused = True
    beta = float(sampler.current_particles["beta"])
    summary = dict(beta=beta, calls=int(sampler.calls), stages=int(sampler.t),
                   paused=paused, seconds=monotonic() - began)
    if beta >= 1:
        q, weights, ll, lp = sampler.posterior(trim_importance_weights=False)
        keep = weights > 0
        q, weights, ll, lp = q[keep], weights[keep], ll[keep], lp[keep]
        weights /= weights.sum()
        np.testing.assert_allclose(likelihood(q[:12]), ll[:12], atol=3e-4, rtol=2e-8)
        atomic_npz(output / "posterior.npz", samples=q, weights=weights,
                   optical_and_discrepancy=embed(q[:, :-1]), normalization_width=normalization_width(q),
                   log_likelihood=ll, log_prior=lp)
        summary.update(ess=float(1 / (weights @ weights)), rows=len(q))
    write_json(output / "summary.json", summary)


if __name__ == "__main__":
    main()
