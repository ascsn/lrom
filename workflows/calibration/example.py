"""Fit one optical potential depth to a synthetic local CSV."""
import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import uniform

from lrom import BasisConfig, MaxVol, ScatteringLROM, ScatteringProblem

from .data import read_points
from .diagnostics import posterior_summary
from .likelihood import model_predictor
from .sampler import sample_elastic

A, Z, ENERGY = 40, 20, 14.1
DEPTH_RANGE = (42.0, 52.0)  # MeV, shared by the prior and training design
SEED = 54
ERROR_SCALES = (0.02, 0.03)  # Gamma and shared log-normalization width


def write_example_points(path, problem):
    """Create two synthetic angular distributions with independent noise."""
    rng = np.random.default_rng(912)
    truth = dict(problem.reference_sample, Vv=47.2)
    records = []
    for role, angles in (("training", np.arange(20., 161., 10.)),
                         ("held-out", np.arange(25., 166., 10.))):
        exact = problem.cross_section(truth, angles)
        observed = exact * np.exp(rng.normal(scale=.04, size=len(angles)))
        records.append(pd.DataFrame(dict(
            record_id=f"synthetic-{role}", role=role, A=A, Z=Z, energy_MeV=ENERGY,
            angle_cm_deg=angles, observed=observed,
            pre_compound_error_mb_sr=.04*observed, compound_elastic_mb_sr=0.,
        )))
    pd.concat(records, ignore_index=True).to_csv(path, index=False)


def depth_model(problem):
    """Train one depth-only emulator for both local fit examples."""
    reference = problem.reference_sample
    snapshots = problem.generate_training_data(
        [dict(reference, Vv=depth) for depth in np.linspace(*DEPTH_RANGE, 32)]
    )
    return ScatteringLROM(problem, BasisConfig(size=4), MaxVol(count=1)).train(snapshots)


def select_depth_model(model):
    def model_for_case(a, z, energy):
        if (a, z, energy) != (A, Z, ENERGY):
            raise ValueError("This example emulator was trained only at Ca-40 and 14.1 MeV")
        return model
    return model_for_case


def depth_parameters(q, a, z, energy):
    return {"Vv": q[0]}  # Both evaluation paths supply A, Z and E.


def depth_error_scales(q):
    return ERROR_SCALES


def fit_depth(problem, points, output, sampler, count):
    """Fit q = [real volume depth in MeV] at a single isotope and lab energy."""
    model_for_case = select_depth_model(depth_model(problem))

    prior = uniform(loc=DEPTH_RANGE[0], scale=DEPTH_RANGE[1]-DEPTH_RANGE[0])
    if sampler == "pocomc":
        from pocomc import Prior

        prior = Prior([prior])
        options = dict(n_active=32, n_effective=64, n_prior=64, n_steps=3,
                       n_max_steps=6, precondition=False)
    else:
        options = dict(initial=[46.], proposal_scale=[.25], warmup=250)

    if not points.role.isin(["training", "held-out"]).all():
        raise ValueError("The example requires role=training or role=held-out for every row")
    training_points = points.loc[points.role.eq("training")]
    predict = model_predictor(training_points, model_for_case, depth_parameters)
    run = sample_elastic(training_points, prior, predict, depth_error_scales, seed=SEED,
                         total=count, output=output, sampler=sampler, **options)
    gamma, width = ERROR_SCALES
    metadata = dict(sampler=sampler, seed=SEED, requested_draws=count,
                    options=options, parameters=[dict(name="Vv", units="MeV", prior=DEPTH_RANGE)],
                    gamma=gamma, normalization_width=width, fitted_role="training",
                    fitted_rows=len(training_points))
    return run, metadata


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--points", type=Path,
                        help="Local Ca-40 14.1 MeV CSV with explicit row roles. Default uses synthetic data.")
    parser.add_argument("--sampler", choices=("metropolis", "pocomc"), default="metropolis")
    parser.add_argument("--draws", type=int, default=500)
    args = parser.parse_args()
    args.output_dir.mkdir(parents=True, exist_ok=False)
    problem = ScatteringProblem(potential="full_woods_saxon", target_a=A, target_z=Z,
                                lab_energy=ENERGY, l_max=10, mesh_points=600)
    path = args.points
    if path is None:
        path = args.output_dir / "synthetic_points.csv"
        write_example_points(path, problem)
    points = read_points(path)
    posterior = args.output_dir / "posterior.npz"
    run, metadata = fit_depth(problem, points, posterior, args.sampler, args.draws)
    (args.output_dir / "run_settings.json").write_text(
        json.dumps(dict(metadata, points=str(path.resolve())), indent=2) + "\n", encoding="utf-8"
    )
    summary = posterior_summary(posterior)
    summary["sample_columns"] = ["Vv_MeV"]
    if args.sampler == "metropolis":
        summary["acceptance_rate"] = run.acceptance_rate
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
