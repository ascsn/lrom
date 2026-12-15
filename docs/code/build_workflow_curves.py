"""Sample numerical examples for the HTML workflow from the existing workflows."""
import argparse
import csv
import json
from pathlib import Path

import numpy as np

from lrom import BasisConfig, MaxVol, ScatteringLROM, ScatteringProblem
from lrom.diagnostics import projected_cross_sections, relative_l2
from paper.woods_saxon import (CHANNEL, PAPER_DEPTHS, build_paper_study,
                              evaluate, rows_from_grid, samples_from_rows)
from workflows.calibration.example import DEPTH_RANGE


def series(x, y, name, *, points=False, errors=None):
    result = dict(x=np.asarray(x).round(6).tolist(), y=np.asarray(y).round(9).tolist(),
                  name=name, points=points)
    if errors is not None:
        result["errors"] = np.asarray(errors).round(9).tolist()
    return result


def chart(x, y, rows, *, log=False):
    return dict(xLabel=x, yLabel=y, series=rows, log=log)


def build(points_path, posterior_path, explorer):
    study = build_paper_study()
    problem = study.problem
    rows = rows_from_grid(PAPER_DEPTHS, [4.0], .6718)
    full, _, _ = evaluate(study, rows)
    radius = study.system.radius[::5]
    depths = [f"{v:g} MeV" for v in PAPER_DEPTHS]
    curves = {
        "potential": chart("Radius [fm]", "Potential [MeV]", [
            series(radius, problem.potential.evaluate(radius, row).real, name)
            for row, name in zip(rows, depths)]),
        "waves": chart("Radius [fm]", "Radial wave φ", [
            series(radius, v.real[::5], name) for v, name in zip(full, depths)]),
        "basis": chart("Radius [fm]", "Mode amplitude", [
            series(radius, v.real[::5], f"Mode {i+1}")
            for i, v in enumerate(study.model.basis.vectors.T)]),
    }
    sweep = np.linspace(3.28, 4.72, 49)
    wave, projected, predicted = evaluate(study, rows_from_grid([45], sweep, .6718))
    curves["coordinates"] = chart("Potential radius [fm]", "Coordinate a₁", [
        series(sweep, projected[:, 0].real, "Projection"), series(sweep, predicted[:, 0].real, "LROM")])
    curves["diagnostics"] = chart("Potential radius [fm]", "Relative L2 error", [
        series(sweep, relative_l2(study.model.basis.reconstruct(c), wave), label)
        for c, label in ((projected, "Projection"), (predicted, "LROM"))], log=True)
    probe = samples_from_rows([[45., 4.15, .6718]])[0]
    exact = problem.generate_training_data([probe]).wavefunctions[CHANNEL][0]
    learned = study.emulator.predict(probe).wavefunction(CHANNEL)
    curves["prediction"] = chart("Radius [fm]", "Radial wave φ", [
        series(radius, exact.real[::5], "Numerov"), series(radius, learned.real[::5], "LROM")])

    p = ScatteringProblem(potential="full_woods_saxon", l_max=10, mesh_points=600)
    ref = p.reference_sample
    train = [dict(ref, Vv=ref["Vv"]*v, Rv=ref["Rv"]*r)
             for v in np.linspace(.9, 1.1, 8) for r in np.linspace(.93, 1.07, 8)]
    model = ScatteringLROM(p, BasisConfig(size=6), MaxVol(count=4)).train(p.generate_training_data(train))
    held = dict(ref, Vv=ref["Vv"]*1.035, Rv=ref["Rv"]*.974)
    snapshots = p.generate_training_data([held])
    angles = np.arange(181.)
    curves["cross"] = chart("Center-of-mass angle [°]", "Cross section [mb/sr]", [
        series(angles, p.cross_sections_from_data(snapshots, angles)[0], "Numerov"),
        series(angles, model.cross_section(held, angles), "LROM"),
        series(angles, projected_cross_sections(model, snapshots, angles)[0], "Projection")], log=True)

    with points_path.open(newline="", encoding="utf-8") as stream:
        data = list(csv.DictReader(stream))
    case = next(row["record_id"] for row in data if row["A"] == "40" and row["Z"] == "20")
    subset = sorted((row for row in data if row["record_id"] == case),
                    key=lambda row: float(row["angle_cm_deg"]))
    curves["data"] = chart("Measured angle [°]", "Cross section [mb/sr]", [
        series([float(row["angle_cm_deg"]) for row in subset],
               [float(row["observed"]) for row in subset], "Ca-40 direct elastic", points=True,
               errors=[float(row["pre_compound_error_mb_sr"]) for row in subset])], log=True)
    curves["data"]["miniFromAngle"] = 65

    with np.load(posterior_path, allow_pickle=False) as posterior:
        gamma = np.exp(posterior["optical_and_discrepancy"][:, 37])
        width = posterior["normalization_width"]
        weight = posterior["weights"]
    def limits(values):
        order = np.argsort(values)
        cumulative = np.cumsum(weight[order]) / weight.sum()
        return np.interp([.005, .995], cumulative, values[order])

    joint, x, y = np.histogram2d(gamma, width, weights=weight, bins=18,
                                  range=[limits(gamma), limits(width)])
    curves["posterior"] = dict(xLabel="Discrepancy γ", yLabel="Normalization width η",
        xRange=x[[0, -1]].round(4).tolist(), yRange=y[[0, -1]].round(4).tolist(),
        joint=(joint / joint.sum()).round(9).tolist())
    lo, hi = DEPTH_RANGE
    depth = np.linspace(lo, hi, 85)
    uniform = np.full_like(depth, 1 / (hi - lo))
    bell = np.exp(-.5 * ((depth - (lo + hi) / 2) / ((hi - lo) / 6))**2)
    curves["settings"] = chart("Real volume depth [MeV]", "Prior density", [
        series(depth, uniform, "Uniform prior"),
        series(depth, bell / np.trapezoid(bell, depth), "Center-weighted example")])
    with np.load(explorer, allow_pickle=False) as fixture:
        i = next(i for i, row in enumerate(fixture["azE"]) if tuple(row) == (60, 20, 77))
        curves["web"] = chart("Center-of-mass angle [°]", "Cross section [mb/sr]", [
            series(angles, fixture["expected"][i], "Three-window Explorer")], log=True)
    return curves


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--points", type=Path, required=True, help="signed corpus point table")
    cli.add_argument("--posterior", type=Path, required=True, help="saved Figure 4 posterior")
    cli.add_argument("--explorer", type=Path, required=True, help="Explorer smoke_fixture.npz")
    args = cli.parse_args()
    path = Path(__file__).resolve().parents[1] / "assets" / "workflow" / "workflow-curves.js"
    path.write_text("const WORKFLOW_CURVES = " + json.dumps(
        build(args.points, args.posterior, args.explorer), separators=(",", ":"), allow_nan=False
    ) + ";\n", encoding="utf-8")
