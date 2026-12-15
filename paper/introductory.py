"""Paper Figures 1 and 2, using one shared 15-snapshot scattering example.

The layouts follow the manuscript figure design. All scattering and fitting
operations are in the shared library, exercised through woods_saxon.py.
"""
from pathlib import Path

import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.image import BboxImage
from matplotlib.lines import Line2D
from matplotlib.ticker import AutoMinorLocator
import numpy as np

from lrom.physics import real_woods_saxon
from .woods_saxon import (
    BASIS_SIZE, DEPTH_LABEL, PAPER_DEPTHS, Study, build_paper_study,
    coordinate_grid, evaluate, rows_from_grid,
)

CMAP = ListedColormap(plt.get_cmap("inferno")(np.linspace(0.10, 0.88, 256)))


def save(fig, stem, directory):
    directory.mkdir(parents=True, exist_ok=True)
    for suffix in ("png", "pdf"):
        fig.savefig(directory / f"{stem}.{suffix}", bbox_inches="tight")
    plt.close(fig)


def _figure_one(study: Study, directory):
    """Plot the paper's reference potential, wavefunctions and reduced basis."""
    depths = np.asarray(PAPER_DEPTHS)
    font_scale = 1.4  # Figure 1 is inserted at column width.
    rows = rows_from_grid(depths, study.omega0[1] * np.array([0.94, 1.00, 1.06]), study.omega0[2])
    waves, _, _ = evaluate(study, rows)
    potentials = np.asarray([
        real_woods_saxon(study.system.radius, row).real for row in rows
    ])
    norm = plt.Normalize(depths.min(), depths.max())

    fig, axes = plt.subplots(
        3, 1, figsize=(7.4, 8.9), sharex=True, layout="constrained",
        gridspec_kw={"height_ratios": [0.78, 1.10, 0.92]},
    )
    fig.get_layout_engine().set(h_pad=0, hspace=0)
    potential_axis, wave_axis, basis_axis = axes

    for (depth, _, _), potential, wave in zip(rows, potentials, waves):
        color = CMAP(norm(depth))
        potential_axis.plot(study.system.radius, potential, color=color, lw=1.35, alpha=0.92)
        wave_axis.plot(study.system.radius, wave.real, color=color, lw=1.35, alpha=0.92)

    radial_limit = 10.0
    potential_axis.set(
        xlim=(0, radial_limit), ylabel=r"$V(r)$ [MeV]",
    )
    wave_axis.set(
        xlim=(0, radial_limit), ylabel=r"$\phi(r)$",
    )
    integer_radii = np.arange(0, radial_limit + 1)
    for axis in axes:
        axis.axhline(0, color="0.5", ls="--", lw=0.7, zorder=1)
        axis.plot(integer_radii, np.zeros_like(integer_radii), ls="none", marker="|",
                  markersize=4, markeredgewidth=0.75, color="0.35", zorder=3)
    predictor_r = study.model.selected_coordinates / study.system.wave_number
    for predictor_index, location in enumerate(predictor_r):
        potential_axis.axvline(
            location, color="#C62828", ls="--", lw=1.4, alpha=0.9,
            label="Predictor locations" if predictor_index == 0 else None,
        )
    potential_axis.legend(loc="lower right", frameon=False, fontsize=12 * font_scale)

    mode_colors = ["#2864B7", "#2A9D8F", "#E09F3E", "#A23B72"]
    phi0 = study.model.basis.reference.real
    phi0_amplitude = np.max(np.abs(phi0))
    basis_axis.plot(
        study.system.radius, phi0, color="0.20", lw=2.2,
        label=r"$\phi_0$",
    )
    for mode in range(BASIS_SIZE):
        raw_mode = study.model.basis.vectors[:, mode].real
        display_mode = raw_mode * phi0_amplitude / np.max(np.abs(raw_mode))
        basis_axis.plot(
            study.system.radius, display_mode,
            color=mode_colors[mode], lw=1.8, label=rf"$\phi_{mode+1}$",
        )
    basis_axis.set(
        xlim=(0, radial_limit), xlabel=r"$r$ [fm]", ylabel="Reduced basis",
        ylim=(-0.82, 0.82),
    )
    basis_axis.legend(
        loc="upper center", bbox_to_anchor=(0.5, -0.25), ncol=5,
        frameon=False, fontsize=12 * font_scale, columnspacing=0.9,
    )

    for axis, panel_label in zip(axes, ("(a)", "(b)", "(c)")):
        axis.text(
            0.035, 0.94, panel_label, transform=axis.transAxes,
            ha="left", va="top", fontsize=14 * font_scale, fontweight="bold",
        )
        axis.set_ylabel(axis.get_ylabel(), fontsize=14 * font_scale)
        axis.tick_params(axis="both", labelsize=11 * font_scale)
        axis.set_xticks(np.arange(0, radial_limit + 0.1, 2.0))
    basis_axis.xaxis.set_minor_locator(AutoMinorLocator(2))
    for axis in axes:
        axis.tick_params(axis="x", which="major", bottom=axis is basis_axis,
                         labelbottom=axis is basis_axis, direction="out", length=3, width=0.7)
        axis.tick_params(axis="x", which="minor", bottom=axis is basis_axis,
                         direction="out", length=2, width=0.6)
    basis_axis.set_xlabel(r"$r$ [fm]", fontsize=14 * font_scale)

    colorbar = fig.colorbar(
        plt.cm.ScalarMappable(norm=norm, cmap=CMAP), ax=axes,
        orientation="vertical", location="right", shrink=0.91,
        fraction=0.028, pad=0.018,
        aspect=42, ticks=depths, format="%g",
    )
    colorbar.set_label(DEPTH_LABEL, fontsize=14 * font_scale)
    colorbar.ax.tick_params(labelsize=11 * font_scale)
    mark_displayed_depths(colorbar, depths)
    for axis in axes:
        axis.grid(False)
    save(fig, "lrom_manifold", directory)


def shade_extrapolation(axis, grid):
    tint = "#edf2f7"
    left, right = axis.get_xlim()
    axis.axvspan(left, grid["train_x"][0], color=tint, lw=0, zorder=0)
    axis.axvspan(grid["train_x"][1], right, color=tint, lw=0, zorder=0)
    for boundary in grid["train_x"]:
        axis.axvline(boundary, color="#788697", ls=":", lw=0.8, zorder=1)


def method_handles():
    return [
        Line2D([], [], marker="o", ls="none", mfc="white", mec="0.25", label="LS projection"),
        Line2D([], [], color="0.25", lw=2.0, label="LROM"),
        Line2D([], [], color="0.25", lw=1.4, ls="--", label="Galerkin"),
    ]


def panel_label_background():
    x, y = np.meshgrid(np.linspace(-1, 1, 96), np.linspace(-1, 1, 72))
    radius = (x**4 + y**4)**0.25
    feather = np.clip((radius - 0.45) / 0.55, 0, 1)
    rgba = np.ones((*radius.shape, 4))
    rgba[..., 3] = 0.32 * (1 + np.cos(np.pi * feather))
    return rgba


def mark_displayed_depths(colorbar, depths):
    ink = "#344e68"
    for depth in depths:
        x, y = (depth, 0.5) if colorbar.orientation == "horizontal" else (0.5, depth)
        colorbar.ax.plot(x, y, marker="D", ms=4.8,
                         markerfacecolor="white", markeredgecolor=ink,
                         mew=0.8, ls="none", clip_on=False, zorder=4)


def annotate_depth_colorbar(colorbar, depths, training_limits, font_scale):
    """Mark the plotted depths and their relation to the training interval."""
    bar = colorbar.ax
    first, last = depths[0], depths[-1]
    lower, upper = training_limits
    ink = "#344e68"
    rail = bar.inset_axes([0, 1.22, 1, 1.62])
    rail.set(xlim=(first, last), ylim=(0, 1))
    rail.set_axis_off()
    boundary_color = "#788697"
    for boundary in training_limits:
        bar.axvline(boundary, color="white", lw=1.3, zorder=2)
        bar.axvline(boundary, color=ink, lw=0.75, ls=":", zorder=3)
        rail.axvline(boundary, color=boundary_color, lw=0.75, ls=":")

    mark_displayed_depths(colorbar, depths)

    ends = ((first, lower), (upper, last))
    label_y = 0.69
    for start, tip in ((lower - 0.16, first + 0.16), (upper + 0.16, last - 0.16)):
        rail.annotate("", (tip, 0.22), (start, 0.22),
                      arrowprops=dict(arrowstyle="-|>", lw=0.9, color=ink, shrinkA=0, shrinkB=0))

    for left, right in ends:
        rail.text((left + right) / 2, label_y, "Extrapolation",
                  ha="center", va="center", color=ink, fontsize=8.8 * font_scale)
    rail.text((lower + upper) / 2, label_y, "Training interval",
              ha="center", va="center", color=ink, fontsize=8.8 * font_scale)


def annotate_radius_intervals(axis, training_limits, font_scale, *, top_margin=0.0):
    bottom, top = axis.get_ylim()
    ticks = axis.get_yticks()
    axis.set_yticks(ticks[(ticks >= bottom) & (ticks <= top)])
    span = top - bottom
    axis.set_ylim(bottom - 0.16 * span, top + top_margin * span)

    left, right = axis.get_xlim()
    lower, upper = training_limits
    inset = 0.015 * (right - left)
    transform = axis.get_xaxis_transform()
    ink = "#344e68"
    for start, tip in ((lower - inset, left + inset), (upper + inset, right - inset)):
        axis.annotate(
            "", (tip, 0.044), (start, 0.044), xycoords=transform,
            arrowprops=dict(arrowstyle="-|>", color=ink, lw=0.9, shrinkA=0, shrinkB=0),
        )
        axis.text((start + tip) / 2, 0.065, "Extrapolation", transform=transform,
                  ha="center", va="bottom", color=ink, fontsize=9.1 * font_scale)
    axis.text((lower + upper) / 2, 0.065, "Training interval", transform=transform,
              ha="center", va="bottom", color=ink, fontsize=9.1 * font_scale)


def _figure_two(study: Study, directory):
    """Plot coordinates 1 and 4 and their errors against the projections."""
    grid = coordinate_grid(study)
    font_scale = 1.14  # Figure 2 spans the paper's two columns.
    coordinate_numbers = (1, 4)
    norm = plt.Normalize(grid["colors"].min(), grid["colors"].max())
    log_floor = 1.0e-15
    fig, axes = plt.subplots(
        2, 2, figsize=(10.8, 6.5), sharex="col",
        gridspec_kw={"height_ratios": [3.2, 1.55]}, layout="constrained",
    )
    fig.get_layout_engine().set(h_pad=0.025, hspace=0.015)
    fig.legend(handles=method_handles(), loc="outside upper center", ncol=3,
               frameon=False, fontsize=12 * font_scale)
    label_background = panel_label_background()
    error_values_by_column = []
    for column, number in enumerate(coordinate_numbers):
        coordinate = number - 1
        main, error = axes[0, column], axes[1, column]
        column_errors = []
        for color_index, value in enumerate(grid["colors"]):
            color = CMAP(norm(value))
            main.plot(grid["x"], grid["lrom"][color_index, :, coordinate].real, color=color, lw=2.0)
            main.plot(grid["x"], grid["galerkin"][color_index, :, coordinate].real, color=color, lw=1.35, ls="--")
            main.scatter(
                grid["x"][::8], grid["ls"][color_index, ::8, coordinate].real,
                s=20, facecolor="white", edgecolor=color, linewidth=1.0, zorder=5,
            )
            lrom_error = np.abs(grid["lrom"][color_index, :, coordinate] - grid["ls"][color_index, :, coordinate])
            galerkin_error = np.abs(grid["galerkin"][color_index, :, coordinate] - grid["ls"][color_index, :, coordinate])
            column_errors.extend([lrom_error[np.isfinite(lrom_error)], galerkin_error[np.isfinite(galerkin_error)]])
            error_x = grid["x"]
            if np.isclose(value, study.omega0[grid["color_index"]]):
                at_reference = np.isclose(error_x, study.omega0[grid["x_index"]])
                keep = ~(at_reference & (lrom_error == 0))
                error_x, lrom_error = error_x[keep], lrom_error[keep]
            error.semilogy(error_x, np.maximum(lrom_error, log_floor), color=color, lw=1.6)
            error.semilogy(grid["x"], np.maximum(galerkin_error, log_floor), color=color, lw=1.1, ls="--")
        padding = 0.009 * np.ptp(grid["x"])
        main.set_xlim(grid["x"][0] - padding, grid["x"][-1] + padding)
        shade_extrapolation(main, grid)
        shade_extrapolation(error, grid)
        main.set(ylabel=rf"$a_{number}$")
        error.set(xlabel=grid["x_label"], ylabel=rf"$|\Delta a_{number}|$")
        main.grid(False)
        error.grid(False)
        for axis, label in ((main, ("(a)", "(b)")[column]),
                            (error, ("(c)", "(d)")[column])):
            panel_text = axis.text(
                0.02, 0.94, label, transform=axis.transAxes, ha="left", va="top",
                fontsize=14 * font_scale, fontweight="bold",
            )
            halo = BboxImage(
                lambda renderer, text=panel_text: text.get_window_extent(renderer).expanded(1.55, 1.65),
                interpolation="bilinear", zorder=panel_text.get_zorder() - 0.1,
            )
            halo.set_data(label_background)
            axis.add_artist(halo)
            halo.set_clip_path(axis.patch)
        main.set_ylabel(main.get_ylabel(), fontsize=14 * font_scale)
        error.set_ylabel(error.get_ylabel(), fontsize=14 * font_scale)
        error.set_xlabel(error.get_xlabel(), fontsize=14 * font_scale)
        main.tick_params(axis="both", labelsize=11 * font_scale)
        error.tick_params(axis="both", labelsize=11 * font_scale)
        error.xaxis.set_minor_locator(AutoMinorLocator(4))
        main.tick_params(axis="x", which="minor", bottom=False)
        error.tick_params(axis="x", which="minor", bottom=True,
                          direction="out", length=2, width=0.6)
        error_values_by_column.append(np.concatenate(column_errors))
    for axis, number in zip(axes[0], coordinate_numbers):
        annotate_radius_intervals(
            axis, grid["train_x"], font_scale, top_margin=0.14 if number == 1 else 0.0,
        )
    for column, (lower, values) in enumerate(zip((1.e-4, 1.e-6), error_values_by_column)):
        positive = values[values > 0]
        upper = 10.0 ** np.ceil(np.log10(np.percentile(positive, 99.5)))
        error_axis = axes[1, column]
        first_decade, last_decade = np.rint(np.log10([lower, upper])).astype(int)
        decades = np.arange(first_decade, last_decade, 2)
        error_axis.set_yticks(10.0 ** decades)
        error_axis.set_ylim(lower, upper)
    colorbar = fig.colorbar(
        plt.cm.ScalarMappable(norm=norm, cmap=CMAP), ax=axes,
        location="bottom", shrink=0.48,
        pad=0.05, aspect=35,
        ticks=grid["colors"], format="%g",
    )
    annotate_depth_colorbar(
        colorbar, grid["colors"], (study.train_lower[0], study.train_upper[0]), font_scale,
    )
    colorbar.ax.tick_params(labelsize=12 * font_scale)
    colorbar.set_label(grid["color_label"], fontsize=14 * font_scale)
    save(fig, "lrom_coordinates", directory)

def render_introductory_figures(output):
    """Generate Figures 1 and 2 from a single training fit."""
    output = Path(output)
    style = {"figure.dpi": 110, "savefig.dpi": 300, "font.size": 10,
             "axes.titlesize": 11, "axes.labelsize": 10, "legend.fontsize": 8,
             "pdf.fonttype": 42, "ps.fonttype": 42}
    with plt.style.context("seaborn-v0_8-whitegrid"), plt.rc_context(style):
        study = build_paper_study()
        _figure_one(study, output)
        _figure_two(study, output)
    return output / "lrom_manifold.pdf", output / "lrom_coordinates.pdf"
