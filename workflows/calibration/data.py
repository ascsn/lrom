"""Prepared cross-section tables and EXFOR source retrieval."""
from __future__ import annotations

import json
from pathlib import Path
import re
from urllib.request import urlopen

import numpy as np
import pandas as pd

from lrom.curated_data import read_neutron_elastic_directory, strict_lrom_selection

DATA_FIELDS = ("record_id", "A", "Z", "energy_MeV", "angle_cm_deg",
               "observed", "pre_compound_error_mb_sr", "compound_elastic_mb_sr")


def read_points(file):
    """Read a long-format local CSV and check the model-input units contract."""
    frame = pd.read_csv(file, dtype={"exfor_entry": str, "record_id": str})
    if "observable" in frame:
        frame = frame.loc[frame["observable"].eq("elastic")]
    return validate_points(frame.reset_index(drop=True))


def validate_points(frame):
    missing = set(DATA_FIELDS) - set(frame.columns)
    if missing:
        raise ValueError(f"Point table is missing columns: {sorted(missing)}")
    if frame.empty or frame["record_id"].isna().any() or frame["record_id"].eq("").any():
        raise ValueError("The point table must contain records with nonempty IDs")
    checked = frame.copy()
    fields = list(DATA_FIELDS[1:])
    checked[fields] = checked[fields].apply(pd.to_numeric, errors="raise")
    if not np.isfinite(checked[fields].to_numpy(dtype=float)).all():
        raise ValueError("Cross-section inputs must be finite")
    if ((checked[["A", "Z"]] % 1 != 0).any(axis=None)
            or not (checked["A"] >= checked["Z"]).all() or not (checked["Z"] > 0).all()):
        raise ValueError("Use integer nucleon and proton numbers (A ≥ Z > 0)")
    if not checked.angle_cm_deg.between(0, 180).all():
        raise ValueError("Angles must be center-of-mass degrees from 0 through 180")
    if (checked[["energy_MeV", "observed", "pre_compound_error_mb_sr"]] <= 0).any(axis=None):
        raise ValueError("Energy, direct elastic cross sections and pre-compound errors must be positive")
    grouping = ["A", "Z", "energy_MeV"] + [c for c in ("exfor_entry", "role") if c in checked]
    if (checked.groupby("record_id")[grouping].nunique(dropna=False) > 1).any(axis=None):
        raise ValueError("Each angular distribution must have one isotope, beam energy, entry and role")
    if "measured_mb_sr" in checked:
        measured = pd.to_numeric(checked["measured_mb_sr"], errors="raise")
        if not np.allclose(measured - checked.compound_elastic_mb_sr, checked.observed,
                           rtol=1e-7, atol=1e-8):
            raise ValueError("Measured minus compound elastic must equal the direct cross section")
    return checked


def prepare_curated(directory, *, holdout_entries=()):
    """Select reviewed JSON points on the published energy and angular cuts."""
    points, records = read_neutron_elastic_directory(directory, corpus="exfor")
    if records["record_id"].duplicated().any():
        raise ValueError("Duplicate record IDs in source files")
    selected = strict_lrom_selection(points)
    selected = selected.rename(columns={"cross_section_mb_sr": "observed",
                                        "point_error_mb_sr": "sigma"})
    if holdout_entries:
        selected = split_by_entry(selected, holdout_entries)
    return validate_points(selected), records


def split_by_entry(points, held_out):
    """Assign whole EXFOR entries to holdout, without a record-level split."""
    if "exfor_entry" not in points:
        raise ValueError("EXFOR entry column is required for an entry-level split")
    entries = points["exfor_entry"].astype("string")
    if entries.isna().any() or not entries.str.fullmatch(r"[A-Za-z0-9]{5}").all():
        raise ValueError("Every split input needs a five-character EXFOR entry")
    held_out = set(map(str, held_out))
    if not held_out or not held_out < set(entries):
        raise ValueError("Holdout entries must be a nonempty proper subset of entries in the table")
    return points.assign(role=np.where(entries.isin(held_out), "held-out", "training"))


def fetch_exfor(entry, output):
    """Preserve one IAEA EXFOR entry JSON before human curation."""
    entry = str(entry).upper()
    if not re.fullmatch(r"[A-Z0-9]{5}", entry):
        raise ValueError("Pass a five-character EXFOR entry accession such as 13685")
    url = f"https://raw.githubusercontent.com/IAEA-NDS/exfor_json/main/json/{entry[:3]}/{entry}.json"
    destination = Path(output)
    # Exclusive creation keeps an earlier archived download intact.
    with urlopen(url, timeout=30) as response:
        document = response.read()
    content = json.loads(document)
    if (not isinstance(content, dict) or content.get("entry") != entry
            or "data_tables" not in content):
        raise ValueError("Expected an EXFOR entry JSON document with data_tables")
    with destination.open("xb") as file:
        file.write(document)
    return destination
