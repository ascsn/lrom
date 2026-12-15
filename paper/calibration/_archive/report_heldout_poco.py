"""Render the paper stack and score held-out pointwise coverage."""

import argparse
from pathlib import Path

import jax
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
import numpy as np
import pandas as pd

from jax_kd_target import build_target
from plot_full_kduq_paper_stack import CASES, canonical_kd
from report_five_curve_heldout_corpus import ANGLES, COUNT, mixture_quantile, predict_cases
from run_heldout_poco import partition
from run_pocomc_convergence import write_json
from signed_full_chain import load_groups


def at_measured_angles(frame, states):
    predict, _ = build_target(load_groups(frame), len(frame), None)
    batched = jax.jit(jax.vmap(predict))
    blocks = []
    for start in range(0, len(states), 8):
        curve, valid = batched(states[start:start + 8])
        blocks.append(np.where(np.asarray(valid)[:, None], np.asarray(curve), np.nan))
    return np.concatenate(blocks)


def error_scales(rows):
    y = rows.observed.to_numpy()
    return (rows.pre_compound_error_mb_sr.to_numpy() / y,
            0.3 * np.abs(rows.compound_elastic_mb_sr.to_numpy()) / y)


def fitted_shift(rows, prediction, gamma, width):
    stat, compound = error_scales(rows)
    residual = np.log(rows.observed.to_numpy() / prediction)
    inverse = 1 / (stat**2 + gamma[:, None]**2)
    coupling = np.sum(compound * inverse, axis=1) / (1 + np.sum(compound**2 * inverse, axis=1))
    inverse_ones = inverse * (1 - coupling[:, None] * compound)
    variance = width**2 / (1 + width**2 * inverse_ones.sum(axis=1))
    return variance * (inverse_ones * residual).sum(axis=1), np.sqrt(variance)


def coverage(output, frame, states, gamma, width):
    heldout = frame.loc[frame.role.eq("held-out")].reset_index(drop=True)
    predictions = at_measured_angles(heldout, states)
    summaries = []
    for key, rows in heldout.groupby("record_id", sort=False):
        values = predictions[:, rows.index]
        # Report band coverage alongside emulator support. The pooled summary below
        # includes only records for which all selected posterior draws are valid.
        valid = np.isfinite(values).all(axis=1) & (values > 0).all(axis=1)
        result = dict(record_id=key, target=rows.target.iloc[0], energy_MeV=rows.energy_MeV.iloc[0],
                      points=len(rows), valid_draw_fraction=valid.mean())
        if valid.any():
            stat, compound = error_scales(rows)
            sigma = np.sqrt(gamma[valid, None]**2 + width[valid, None]**2 + stat**2 + compound**2)
            for level in (68, 95):
                tail = (1 - level / 100) / 2
                limits = np.array([np.asarray(mixture_quantile(value[:, None], sd, (tail, 1 - tail))).ravel()
                                   for value, sd in zip(values[valid].T, sigma.T)]).T
                result[f"covered_{level}"] = int(((rows.observed >= limits[0]) &
                                                  (rows.observed <= limits[1])).sum())
        summaries.append(result)
    scores = pd.DataFrame(summaries)
    scores.to_csv(output / "heldout_coverage.csv", index=False)
    scored = scores.loc[scores.valid_draw_fraction.eq(1)]
    write_json(output / "predictive_summary.json", dict(
        normalization_width_quantiles=np.quantile(width, [.025, .5, .975]).tolist(),
        discrepancy_quantiles=np.quantile(gamma, [.025, .5, .975]).tolist(),
        heldout_curves=len(scores), curves_with_all_draws_valid=len(scored),
        points_with_all_draws_valid=int(scored.points.sum()),
        covered_68_points=int(scored.get("covered_68", pd.Series(dtype=float)).sum()),
        covered_95_points=int(scored.get("covered_95", pd.Series(dtype=float)).sum()),
    ))


def render(output, frame, states, gamma, width):
    order = (0, 2, 1, 3, 4)
    cases = [CASES[i] for i in order]
    records = [frame.loc[frame.record_id.eq(key)].reset_index(drop=True) for key, *_ in cases]
    assert [record.role.iloc[0] for record in records] == [
        "held-out", "training", "held-out", "training", "held-out",
    ]
    kinematics = [tuple(record[["A", "Z", "energy_MeV"]].iloc[0]) for record in records]
    grid, _ = predict_cases(kinematics, states[:, :37].reshape(-1, COUNT, 37))
    grid = grid.reshape(len(states), len(cases), len(ANGLES))
    plt.rcParams.update({"font.size": 8, "pdf.fonttype": 42, "axes.labelsize": 9})
    fig, ax = plt.subplots(figsize=(3.55, 5.15), layout="constrained")
    for i, ((_, symbol, _, color), rows, (a, z, energy)) in enumerate(zip(cases, records, kinematics)):
        a, z = int(a), int(z)
        fitting = rows.role.iloc[0] == "training"
        values = grid[:, i]
        valid = np.isfinite(values).all(axis=1) & (values > 0).all(axis=1)
        if not valid.all():
            raise ValueError(f"Unsupported posterior draws for {symbol}-{a} at {energy:g} MeV")
        shift, shift_sd = (fitted_shift(rows, at_measured_angles(rows, states), gamma, width)
                           if fitting else (np.zeros(len(states)), width))
        scale = 10. ** (8 - 2 * i)
        values = values * np.exp(shift[:, None])
        median = scale * mixture_quantile(values, shift_sd, [.5])[0]
        lo95, lo68, hi68, hi95 = scale * np.array(
            mixture_quantile(values, np.hypot(gamma, shift_sd), [.025, .16, .84, .975])
        )
        ax.fill_between(ANGLES, lo95, hi95, color=color, alpha=.16, lw=0)
        ax.fill_between(ANGLES, lo68, hi68, color=color, alpha=.40, lw=0)
        ax.plot(ANGLES, median, color=color, lw=1.05)
        ax.plot(ANGLES, scale * canonical_kd(a, z, energy), color=".22", lw=.75, ls="--")
        ax.errorbar(rows.angle_cm_deg, scale * rows.observed, yerr=scale * rows.sigma,
                    fmt="o", ms=2.05, color=".07", ecolor=".38", lw=.55, zorder=5)
        ax.annotate(rf"$\times 10^{{{8 - 2 * i}}}$", (3, hi95[0]), xytext=(1, 4),
                    textcoords="offset points", color=color)
        label = "Train" if fitting else "Test"
        ax.annotate(rf"$^{{{a}}}\mathrm{{{symbol}}}$, {energy:g} MeV ({label})",
                    (177, hi95[163:].max()), xytext=(0, 4), textcoords="offset points",
                    color=color, ha="right", va="bottom")
    ax.set(yscale="log", xlim=(0, 180), xticks=np.arange(0, 181, 20),
           xlabel=r"$\theta_{\mathrm{cm}}$ [deg]", ylabel=r"Scaled $d\sigma/d\Omega$ [mb/sr]")
    handles = [
        Line2D([], [], color=".22", lw=.75, ls="--", label="Canonical KD (full order)"),
        Line2D([], [], color=".25", lw=1.05, label="LROM median"),
        Line2D([], [], color=".07", ls="", marker="o", ms=2.5, label="Curated data"),
        Patch(facecolor=".35", alpha=.40, label="68% posterior predictive"),
        Patch(facecolor=".35", alpha=.16, label="95% posterior predictive"),
    ]
    ax.legend(handles=handles, loc="upper center", bbox_to_anchor=(.5, -.105),
              ncols=2, fontsize=6.4, frameon=False)
    for suffix in ("pdf", "png"):
        fig.savefig(output / f"figure_04_heldout_poco.{suffix}", dpi=450)
    plt.close(fig)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    output = parser.parse_args().output
    with np.load(output / "posterior.npz", allow_pickle=False) as posterior:
        cdf = np.cumsum(posterior["weights"])
        rng = np.random.default_rng(20261207)
        count = COUNT * 4
        pick = np.searchsorted(cdf / cdf[-1], (np.arange(count) + rng.random()) / count)
        states = posterior["optical_and_discrepancy"][pick]
        width = posterior["normalization_width"][pick]
    gamma = np.exp(states[:, 37])
    frame = partition()
    coverage(output, frame, states, gamma, width)
    render(output, frame, states, gamma, width)


if __name__ == "__main__":
    main()
