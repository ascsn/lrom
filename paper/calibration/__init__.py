"""Run the paper's frozen Figure 4 pipeline in an isolated Python process."""
from __future__ import annotations

from hashlib import file_digest
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

ARCHIVE = Path(__file__).with_name("_archive")
PAPER_POSTERIOR_SHA256 = "5febd0a5b3e9d68b1097141d12d8145acc73a6d52a0ff4b89ac9106496e211e8"
PINNED = ARCHIVE / "inputs.json"


def sha256(path):
    with Path(path).open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def _verify(source):
    entries = json.loads(PINNED.read_text(encoding="utf-8"))
    for relative, expected in entries.items():
        file = source / relative
        if not file.is_file():
            raise FileNotFoundError(f"{file} is missing from the extracted compact bundle")
        if sha256(file) != expected:
            raise ValueError(f"{relative} differs from the pinned Figure 4 inputs")
    if not (source / "kyle_ce_20261127").is_dir():
        raise FileNotFoundError("Expected kyle_ce_20261127 alongside kd_spin_orbit_ay")
    return entries


def _run(script, source, output, arguments, *, python, platform, archived_core):
    env = os.environ.copy()
    # Explicitly select the core that the trusted checkpoint resolves against.
    release = ARCHIVE.parents[2]
    import_paths = [str(source / "kd_spin_orbit_ay"), str(release)]
    if not archived_core:
        import_paths.insert(0, str(release / "src"))
    if env.get("LROM_ARCHIVE_DEPS"):
        import_paths.append(env["LROM_ARCHIVE_DEPS"])
    env.update(PYTHONPATH=os.pathsep.join(import_paths),
               KYLE_CE_ROOT=str(source / "kyle_ce_20261127"),
               JAX_ENABLE_X64="true", JAX_PLATFORMS=platform, MPLBACKEND="Agg",
               OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1",
               XLA_PYTHON_CLIENT_PREALLOCATE="false")
    return subprocess.run([os.fspath(python or sys.executable), "-u", str(ARCHIVE / script),
                           str(output), *map(str, arguments)], cwd=source, env=env, check=True)


def _paths(reproduce, output):
    source, destination = Path(reproduce).resolve(), Path(output).resolve()
    if destination == source or source in destination.parents:
        raise ValueError("Use a writable output directory outside the frozen reproduce tree")
    inputs = _verify(source)
    destination.mkdir(parents=True, exist_ok=True)
    return source, destination, inputs


def sample(reproduce, output, *, seconds=8*60*60, total=8192, preflight=False,
           python=None, platform="cpu", archived_core=False):
    """Run, resume, or preflight the pinned calibration behind Figure 4.

    reproduce is the extracted archive's reproduce directory. output holds
    the resulting files and restart state. seconds caps the current sampling
    session and total is the target number of posterior samples. preflight
    verifies the likelihood without starting the sampler. python optionally
    points to the executable with archive dependencies. platform selects
    the JAX backend. archived_core selects the original scattering core.
    """
    if seconds <= 0 or total <= 0:
        raise ValueError("seconds and total must be positive")
    source, destination, inputs = _paths(reproduce, output)
    arguments = ["--seconds", seconds, "--total", total]
    if preflight:
        arguments.append("--preflight")
    saved = destination / "posterior.npz"
    if not preflight and saved.exists() and not (destination / "latest.state").exists():
        raise FileExistsError("Use an empty run directory or resume from its latest.state")
    manifest = destination / "calibration_inputs.json"
    provenance = dict(inputs=inputs, platform=platform, seed=91657,
                      lrom_core="archive" if archived_core else "release")
    if not preflight and (destination / "latest.state").exists():
        if manifest.exists() and json.loads(manifest.read_text(encoding="utf-8")) != provenance:
            raise ValueError("Resume with the checkpoint's original calibration inputs and platform")
        if not manifest.exists() and not archived_core:
            raise ValueError("An older checkpoint without a manifest requires --archived-core")
    if not preflight or not manifest.exists():
        manifest.write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
    return _run("run_heldout_poco.py", source, destination, arguments,
                python=python, platform=platform, archived_core=archived_core)


def render(reproduce, posterior, output, *, allow_other_posterior=False, python=None,
           platform="cpu", archived_core=False):
    """Rebuild Figure 4 from a saved weighted posterior.

    reproduce is the extracted archive's reproduce directory, posterior is
    an NPZ of weighted draws, and output receives the figures and summaries.
    allow_other_posterior explicitly permits a freshly sampled archive.
    python, platform, and archived_core follow the sample options.
    """
    source, destination, inputs = _paths(reproduce, output)
    posterior = Path(posterior).resolve()
    checksum = sha256(posterior)
    if checksum != PAPER_POSTERIOR_SHA256 and not allow_other_posterior:
        raise ValueError("For a fresh calibration export, use --allow-other-posterior explicitly")
    target = destination / "posterior.npz"
    if posterior != target:
        if target.exists() and sha256(target) != checksum:
            raise FileExistsError(f"{target} already contains a different posterior")
        if not target.exists():
            temp = target.with_suffix(".tmp")
            shutil.copyfile(posterior, temp)
            temp.replace(target)
    (destination / "figure4_inputs.json").write_text(
        json.dumps(dict(inputs=inputs, posterior_sha256=checksum,
                        lrom_core="archive" if archived_core else "release",
                        original_paper_posterior=checksum == PAPER_POSTERIOR_SHA256),
                   indent=2) + "\n", encoding="utf-8")
    return _run("report_heldout_poco.py", source, destination, [],
                python=python, platform=platform, archived_core=archived_core)
