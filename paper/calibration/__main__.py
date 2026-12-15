"""Replay or rerun the pinned calibration behind manuscript Figure 4."""
import argparse
from pathlib import Path

from . import render, sample


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    for name, action, description in (
        ("sample", sample, "run or preflight the pinned calibration"),
        ("render", render, "regenerate Figure 4 from saved weighted draws"),
    ):
        command = commands.add_parser(name, help=description)
        command.set_defaults(action=action)
        command.add_argument("--reproduce", type=Path, required=True,
                             help="reproduce/ directory extracted from the calibration archive")
        command.add_argument("--output", type=Path, required=True,
                             help="directory for outputs and, when sampling, restart state")
        command.add_argument("--python", type=Path, help="Python executable with archive dependencies")
        command.add_argument("--platform", choices=("cpu", "cuda"), default="cpu",
                             help="JAX backend for archived forward calculations")
        command.add_argument("--archived-core", action="store_true",
                             help="use the historical lrom implementation from the archive")
        if name == "sample":
            command.add_argument("--seconds", type=int, default=28800,
                                 help="wall-clock budget for this sampling session")
            command.add_argument("--total", type=int, default=8192,
                                 help="target number of posterior samples")
            command.add_argument("--preflight", action="store_true",
                                 help="check inputs and likelihood without starting a sampler")
        else:
            command.add_argument("--posterior", type=Path, required=True,
                                 help="weighted posterior NPZ")
            command.add_argument("--allow-other-posterior", action="store_true",
                                 help="permit a posterior other than the pinned manuscript archive")
    args = vars(cli.parse_args())
    action = args.pop("action")
    args.pop("command")
    action(**args)


if __name__ == "__main__":
    main()
