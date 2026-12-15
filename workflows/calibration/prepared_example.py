"""Preflight or run the same depth fit with a batched CPU or GPU likelihood."""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.stats import uniform

from lrom import ScatteringProblem

from .data import read_points
from .example import (A, Z, ENERGY, DEPTH_RANGE, ERROR_SCALES, SEED, depth_model,
                      depth_parameters, depth_error_scales, select_depth_model, write_example_points)
from .prepared import prepare_elastic_likelihood
from .production import run_prepared_pocomc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir", type=Path, required=True)
    parser.add_argument("--backend", choices=("cpu", "gpu"), default="cpu")
    parser.add_argument("--draw-batch-size", type=int, default=16)
    parser.add_argument("--model-batch-size", type=int, default=64)
    parser.add_argument("--draws", type=int, default=256, help="pocoMC target")
    parser.add_argument("--seconds", type=float, help="session budget checked between complete stages")
    parser.add_argument("--max-stages", type=int, help="session stage budget after prior warmup")
    parser.add_argument("--run", action="store_true", help="sample after the preflight")
    parser.add_argument("--resume", action="store_true", help="resume a trusted state from this directory")
    args = parser.parse_args()
    if args.resume and not args.run:
        parser.error("--resume requires --run")
    root = args.output_dir
    root.mkdir(parents=True, exist_ok=args.resume)
    problem = ScatteringProblem(potential="full_woods_saxon", target_a=A, target_z=Z,
                                lab_energy=ENERGY, l_max=10, mesh_points=600)
    path = root / "synthetic_points.csv"
    if not args.resume:
        write_example_points(path, problem)
    points = read_points(path)
    training = points.loc[points.role.eq("training")]
    model = depth_model(problem)
    prepared = prepare_elastic_likelihood(
        training, select_depth_model(model), depth_parameters, depth_error_scales,
        backend=args.backend, draw_batch_size=args.draw_batch_size,
        model_batch_size=args.model_batch_size,
    )
    probes = np.linspace(42.5, 51.5, 24)[:, None]
    report = prepared.preflight(probes)
    if not args.resume:
        (root / "preflight.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    if args.run:
        from pocomc import Prior

        prior = Prior([uniform(loc=DEPTH_RANGE[0], scale=DEPTH_RANGE[1] - DEPTH_RANGE[0])])
        identity = dict(model="full_woods_saxon depth example v1", parameter="Vv [MeV]",
                        prior=list(DEPTH_RANGE), error_scales=list(ERROR_SCALES))
        status = run_prepared_pocomc(
            prepared, prior, root / "run", run_identity=identity,
            seed=SEED, total=args.draws, resume=args.resume, seconds=args.seconds,
            max_stages=args.max_stages, n_active=32, n_effective=64, n_prior=64,
            n_steps=3, n_max_steps=6, precondition=False,
        )
        print(json.dumps(status, indent=2, default=str))


if __name__ == "__main__":
    main()
