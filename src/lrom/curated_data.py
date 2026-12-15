"""Read the vendored curated neutron-elastic JSON records."""

from __future__ import annotations
import json
import re
from pathlib import Path
import numpy as np
import pandas as pd

_SYMBOLS = (
    "n","H","He","Li","Be","B","C","N","O","F","Ne","Na","Mg","Al","Si","P","S","Cl","Ar","K","Ca","Sc","Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Zn","Ga","Ge","As","Se","Br","Kr","Rb","Sr","Y","Zr","Nb","Mo","Tc","Ru","Rh","Pd","Ag","Cd","In","Sn","Sb","Te","I","Xe","Cs","Ba","La","Ce","Pr","Nd","Pm","Sm","Eu","Gd","Tb","Dy","Ho","Er","Tm","Yb","Lu","Hf","Ta","W","Re","Os","Ir","Pt","Au","Hg","Tl","Pb","Bi","Po","At","Rn","Fr","Ra","Ac","Th","Pa","U",
)
_Z = {symbol:z for z,symbol in enumerate(_SYMBOLS) if z}
_TARGET = re.compile(r"^([A-Z][a-z]?)-(\d+)$")
_ROLE = {"kduq":"fit", "test":"held_out", "chuq":"historical_validation", "elm":"supplementary_validation"}


def parse_target(target):
    match = _TARGET.fullmatch(str(target))
    if match is None or match.group(1) not in _Z or int(match.group(2)) <= 0:
        raise ValueError(f"not a definite isotope: {target!r}")
    return int(match.group(2)), _Z[match.group(1)]


def _vector(value, length):
    result = np.asarray(value if value is not None else np.full(length, np.nan), float)
    if result.ndim == 0:
        return np.full(length, float(result))
    if result.shape != (length,):
        raise ValueError(f"expected {length} values, got shape {result.shape}")
    return result


def load_neutron_elastic(root, corpora=("kduq", "test")):
    """Return point-level and record-level tables with b/sr converted to mb/sr."""
    root = Path(root).resolve()
    points, records = [], []
    for corpus in corpora:
        a, b = read_neutron_elastic_directory(root / f"data/{corpus}/neutron_elastic",
                                             corpus=corpus, relative_to=root)
        points.append(a)
        records.append(b)
    return pd.concat(points, ignore_index=True), pd.concat(records, ignore_index=True)


def read_neutron_elastic_directory(directory, *, corpus="kduq", relative_to=None):
    """Read reviewed EXFOR-derived JSON files and preserve optional CE columns.

    Angles must already be center of mass. Source positions are zero-based.
    Compound elastic (CE) is retained when present; subtraction is checked,
    rather than applied a second time.
    """
    directory = Path(directory).resolve()
    base_path = Path(relative_to).resolve() if relative_to is not None else directory
    paths = sorted(directory.glob("*.json"))
    if not paths:
        raise FileNotFoundError(f"no curated JSON files in {directory}")
    point_rows, record_rows = [], []
    for path in paths:
        for local_index, record in enumerate(json.loads(path.read_text(encoding="utf-8"))):
            if record.get("projectile") != "neutron" or record.get("type") != "ECS":
                continue
            target = record.get("target", path.stem.replace("_", "-"))
            try:
                a, z = parse_target(target)
            except ValueError:
                a, z = 0, 0
            if (record.get("energy_units"), record.get("x_units"), record.get("y_units")) != (
                "MeV", "CM-degrees", "b/sr"
            ):
                raise ValueError(f"unexpected units in {path} record {local_index}")
            data = record["data"]
            angles = np.asarray(data["x"], float)
            if angles.ndim != 1:
                raise ValueError(f"expected a one-dimensional angle grid in {path}")
            count = len(angles)
            values, errors = _vector(data["y"], count), _vector(data.get("y_err"), count)
            compound = _vector(data.get("compound_elastic"), count)
            measured = _vector(data.get("y_measured"), count)
            pre_error = _vector(data.get("y_err_before_compound"), count)
            if "compound_elastic" in data and "y_measured" in data:
                np.testing.assert_allclose(measured - compound, values, rtol=1e-10, atol=1e-12,
                                           err_msg=f"{path} record {local_index}")
            elif "compound_elastic" not in data:
                compound = np.zeros(count)
                measured = values
                pre_error = errors
            energy = float(record["energy"])
            accession = str(record.get("EXFORAccessionNumber") or "")
            record_id = f"{corpus}:{accession}:{target}:{energy:.9g}:{local_index}"
            base = dict(record_id=record_id, corpus=corpus, role=_ROLE.get(corpus, "unassigned"),
                        target=target, A=a, Z=z, definite_isotope=a > 0, energy_MeV=energy,
                        normalization_fraction=float(data.get("systematic_normalization_error", .05)),
                        quasi_elastic=record.get("summed_excitation_max_MeV") is not None,
                        EXFOR_accession=accession, exfor_entry=accession[:5],
                        source_file=path.relative_to(base_path).as_posix(),
                        source_record_index=local_index)
            record_rows.append(base | {"points": count})
            for i in range(count):
                point_rows.append(base | dict(point_index=i, angle_cm_deg=angles[i],
                    cross_section_mb_sr=1000*values[i], point_error_mb_sr=1000*errors[i],
                    measured_mb_sr=1000*measured[i], compound_elastic_mb_sr=1000*compound[i],
                    pre_compound_error_mb_sr=1000*pre_error[i]))
    return pd.DataFrame(point_rows), pd.DataFrame(record_rows)


def strict_lrom_selection(points, energy=(5.0,200.0)):
    lo,hi = energy
    selected = points[
        points.definite_isotope & ~points.quasi_elastic
        & points.energy_MeV.between(lo,hi,inclusive="both")
        & points.angle_cm_deg.between(1,179,inclusive="both")
        & np.isfinite(points.cross_section_mb_sr) & (points.cross_section_mb_sr>0)
        & np.isfinite(points.point_error_mb_sr) & (points.point_error_mb_sr>0)
    ].copy()
    return selected.sort_values(["corpus","A","Z","energy_MeV","record_id","angle_cm_deg"]).reset_index(drop=True)

