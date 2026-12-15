"""Render the paper's accuracy–cost panel from the locked benchmark inputs."""
import json
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib import patheffects
from matplotlib.lines import Line2D
from matplotlib.ticker import FixedLocator, NullFormatter, ScalarFormatter
import numpy as np


ASSETS = Path(__file__).resolve().parent / "assets"


def _projections(filename):
    metrics = json.loads((ASSETS / filename).read_text(encoding="utf-8"))
    return {key: row["ls_projection_median"] for key, row in metrics.items()}


def render_accuracy_cost(output):
    """Use the measured timing arrays and both archived basis-projection floors."""
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    stem = "ca40_accuracy_cost"
    with (np.load(ASSETS / f"{stem}_metrics.npz", allow_pickle=False) as lrom,
          np.load(ASSETS / f"{stem}_rose_l10_metrics.npz", allow_pickle=False) as rose,
          plt.style.context("default"),
          plt.rc_context({"font.size": 10, "axes.labelsize": 11, "pdf.fonttype": 42})):
        return _render(output, lrom, rose)


def _render(output, lrom, rose):
    lrom_projection = _projections("figure3-ls-projection.json")
    rose_projection = _projections("figure3-rose-ls-projection.json")
    fig, (ax, ref) = plt.subplots(
        2, 1, figsize=(3.55, 5.55), layout="constrained",
        gridspec_kw={"height_ratios": (4.8, 1.3)},
    )
    configurations = [(4, 8), (6, 12), (8, 16)]
    markers = ("o", "^", "D")
    blues = plt.cm.Blues(np.linspace(.48, .88, 4))
    reds = plt.cm.OrRd(np.linspace(.48, .85, 4))
    lowest_error = np.inf
    for (nphi, k), marker, blue, red in zip(configurations, markers, blues, reds):
        tag = f"{nphi}_{k}"
        lowest_error = min(lowest_error, lrom[f"lrom_error_{tag}"].min(), rose[f"rose_error_{tag}"].min(),
                           lrom_projection[tag], rose_projection[tag])
        ax.scatter(1e3 * lrom[f"lrom_seconds_{tag}"], lrom[f"lrom_error_{tag}"],
                   s=13, marker=marker, c=[blue], alpha=.62, linewidths=0)
        ax.scatter(1e3 * rose[f"rose_seconds_{tag}"], rose[f"rose_error_{tag}"],
                   s=16, marker=marker, facecolors="none", edgecolors=[red], alpha=.68, linewidths=.7)
        for median, color, left, right, column in (
            (lrom_projection[tag], "#2764a6", 0, 1/3, .35),
            (rose_projection[tag], "#aa472c", 2/3, 1, .705),
        ):
            ax.axhline(median, xmin=left, xmax=right, color=color, ls=(0, (3, 3)), lw=.75, zorder=1)
            ax.annotate(f"({nphi})", (column, median), xycoords=ax.get_yaxis_transform(),
                        xytext=(0, 2.1), textcoords="offset points", color=color, fontsize=8, ha="center",
                        path_effects=[patheffects.withStroke(linewidth=2, foreground="white")])

    ax.set(xscale="log", yscale="log", ylim=(lowest_error * .75, 2.8),
           xlabel="Online time per cross section [ms]", ylabel="Maximum relative error")
    ax.xaxis.set_major_locator(FixedLocator([.2, .5]))
    ax.xaxis.set_major_formatter(ScalarFormatter())
    ax.xaxis.set_minor_formatter(NullFormatter())
    legend = [
        Line2D([], [], marker="o", ls="", color=blues[-2], label="LROM"),
        Line2D([], [], marker="o", ls="", markeredgecolor=reds[-2], markerfacecolor="none", label="ROSE"),
    ]
    symbols = [
        Line2D([], [], color=".35", ls="", marker=m, ms=4, label=rf"$({n},{k})$")
        for m, (n,k) in zip(markers, configurations)
    ]
    ax.legend(handles=[*legend, *symbols],
              ncols=3, loc="lower center", bbox_to_anchor=(.5, 1.01), frameon=False,
              fontsize=9, columnspacing=1., handletextpad=.4)

    timings = (
        ("LROM", lrom["lrom_seconds_8_16"], "#2764a6", .82, "center"),
        ("ROSE", rose["rose_seconds_8_16"], "#aa472c", .18, "center"),
        ("Numerov", lrom["numerov_fom_seconds"], "#505867", .18, "center"),
        ("Runge–Kutta", rose["rose_fom_seconds"], "#704e82", .82, "right"),
    )
    ref.set(xscale="log", xlim=(.095, 1100), ylim=(0, 1),
            xlabel="Time per cross section [ms]", yticks=[])
    ref.xaxis.set_major_locator(FixedLocator([.1, 1, 10, 100, 1000]))
    ref.set_xticklabels(["0.1", "1", "10", "100", "1000"])
    ref.grid(axis="x", alpha=.42)
    ref.axhline(.5, lw=.8, color=".76")
    for label, values, color, y, align in timings:
        median = 1e3 * np.median(values)
        ref.vlines(median, .33, .67, lw=2.7, color=color)
        ref.text(median, y, label, ha=align, va="center", color=color, fontsize=9.5)
    ref.spines[["left", "right", "top"]].set_visible(False)
    name = "ca40_accuracy_cost_three_configurations"
    fig.savefig(output / f"{name}.pdf")
    fig.savefig(output / f"{name}.png", dpi=300)
    plt.close(fig)
    return output / f"{name}.pdf"
