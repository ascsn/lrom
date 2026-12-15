"""Train a multi-channel LROM and compare one unseen elastic curve."""
import argparse
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

from lrom import BasisConfig, MaxVol, ScatteringLROM, ScatteringProblem
from lrom.diagnostics import pointwise_relative_error, projected_cross_sections


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("output/elastic_curve.png"))
    args = parser.parse_args()

    problem = ScatteringProblem(potential="full_woods_saxon", l_max=10, mesh_points=600)
    reference = problem.reference_sample
    depths = np.linspace(.90, 1.10, 8)
    radii = np.linspace(.93, 1.07, 8)
    rows = [dict(reference, Vv=reference["Vv"] * v, Rv=reference["Rv"] * r)
            for v in depths for r in radii]
    snapshots = problem.generate_training_data(rows)
    emulator = ScatteringLROM(problem, BasisConfig(size=6), MaxVol(count=4)).train(snapshots)

    held_out = dict(reference, Vv=1.035 * reference["Vv"], Rv=.974 * reference["Rv"])
    validation = problem.generate_training_data([held_out])
    angles = np.arange(181.)
    reference_curve = problem.cross_sections_from_data(validation, angles)[0]
    basis_curve = projected_cross_sections(emulator, validation, angles)[0]
    learned_curve = emulator.cross_section(held_out, angles)
    print(f"Median pointwise relative error: "
          f"{np.median(pointwise_relative_error(learned_curve, reference_curve)):.3g}")

    figure, ax = plt.subplots(figsize=(7, 4))
    ax.semilogy(angles, reference_curve, color="black", label="Numerov")
    ax.semilogy(angles, basis_curve, "--", label="Basis projection")
    ax.semilogy(angles, learned_curve, ":", label="Learned prediction")
    ax.set(xlabel="Center-of-mass angle [deg]", ylabel="Differential cross section [mb/sr]",
           xlim=(0, 180), title="Held-out Woods–Saxon potential")
    ax.legend()
    figure.tight_layout()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    figure.savefig(args.output, dpi=160)


if __name__ == "__main__":
    main()
