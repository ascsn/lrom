"""Data, calibration and posterior tools for the scattering release."""
import argparse
import json
from pathlib import Path


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    diagnose = commands.add_parser("diagnose", help="summarize a weighted posterior NPZ")
    diagnose.add_argument("posterior", type=Path)
    ingest = commands.add_parser("prepare", help="prepare a directory of reviewed EXFOR-derived JSON")
    ingest.add_argument("directory", type=Path)
    ingest.add_argument("--output", type=Path, required=True, help="point CSV")
    ingest.add_argument("--records", type=Path, help="optional record index CSV")
    ingest.add_argument("--holdout-entry", action="append", default=[])
    inspect = commands.add_parser("inspect-points", help="validate a local point CSV")
    inspect.add_argument("csv", type=Path)
    fetch = commands.add_parser("fetch-exfor", help="retrieve an original IAEA EXFOR entry JSON")
    fetch.add_argument("entry")
    fetch.add_argument("--output", type=Path, required=True)
    args = vars(cli.parse_args())
    command = args.pop("command")
    if command == "diagnose":
        from .diagnostics import posterior_summary
        print(json.dumps(posterior_summary(args["posterior"]), indent=2))
        return
    from .data import fetch_exfor, prepare_curated, read_points
    if command == "fetch-exfor":
        print(fetch_exfor(args["entry"], args["output"]))
        return
    if command == "prepare":
        points, records = prepare_curated(args["directory"], holdout_entries=args["holdout_entry"])
        points.to_csv(args["output"], index=False)
        if args["records"] is not None:
            records.to_csv(args["records"], index=False)
    else:
        points = read_points(args["csv"])
    print(json.dumps(dict(points=len(points), records=int(points.record_id.nunique()))))


if __name__ == "__main__":
    main()
