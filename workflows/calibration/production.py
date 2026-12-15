"""Run and resume a prepared likelihood with pocoMC."""
from __future__ import annotations

from contextlib import contextmanager
from importlib.metadata import version
import json
import os
from operator import index
from pathlib import Path
from platform import python_version
from tempfile import NamedTemporaryFile
from threading import Lock
from time import monotonic

import numpy as np

from .sampler import write_posterior


_SAMPLER_LOCK = Lock()
_LIVE_BINDINGS = frozenset({
    "pbar", "pool", "distribute", "prior", "log_likelihood", "log_prior", "sample_prior",
    "output_dir", "output_label",
})


class _PauseRun(Exception):
    pass


@contextmanager
def _run_directory_lock(path):
    """Keep two writers from updating the same checkpoint directory."""
    with path.open("a+b") as file:
        if os.name == "nt":
            import msvcrt
            file.seek(0)
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            from fcntl import flock, LOCK_EX, LOCK_NB
            flock(file, LOCK_EX | LOCK_NB)
        # Closing the handle releases the lock even on an exception.
        yield


def _save_state(path, sampler, dill, torch):
    payload = dict(fields={name: value for name, value in vars(sampler).items()
                           if name not in _LIVE_BINDINGS},
                   numpy_rng=np.random.get_state(), torch_rng=torch.get_rng_state())
    with NamedTemporaryFile(dir=path.parent, suffix=".state.tmp", delete=False) as file:
        temporary = Path(file.name)
        try:
            dill.dump(payload, file)
            file.flush()
            os.fsync(file.fileno())
            file.close()
            os.replace(temporary, path)
        finally:
            file.close()
            temporary.unlink(missing_ok=True)


def run_prepared_pocomc(prepared, prior, directory, *, run_identity, seed, total,
                        resume=False, seconds=None, max_stages=None, checkpoint_every=1, **options):
    """Sample a prepared likelihood and checkpoint at complete SMC stages.

    Use a new directory to start and resume=True for a trusted checkpoint.
    run_identity is a JSON mapping identifying the model files, parameter
    mapping, prior and error settings. A resume must supply the same inputs.
    total is the pocoMC target, while seconds and max_stages limit one session
    at stage boundaries. A paused run returns status and keeps its checkpoint.
    checkpoint_every is the number of stages between periodic writes.
    """
    import dill
    import torch
    from pocomc import Sampler

    if version("pocomc") != "1.2.6":
        raise RuntimeError("Checkpointed calibration currently requires pocoMC 1.2.6")
    total = index(total)
    checkpoint_every = index(checkpoint_every)
    if max_stages is not None:
        max_stages = index(max_stages)
    if (total < 1 or checkpoint_every < 1
            or (seconds is not None and (not np.isfinite(seconds) or seconds <= 0))
            or (max_stages is not None and max_stages < 1)):
        raise ValueError("The target and any session limits must be positive")
    if not isinstance(run_identity, dict) or not run_identity:
        raise ValueError("Supply run_identity with model and statistical input identifiers")
    managed = {"pool", "output_dir", "output_label", "vectorize", "random_state",
               "likelihood_args", "likelihood_kwargs", "blobs_dtype"}.intersection(options)
    if managed:
        raise ValueError(f"The checkpointed runner manages {sorted(managed)}")
    runtime = prepared.runtime
    manifest = json.dumps(
        dict(format=1, python=python_version(), pocomc=version("pocomc"), numpy=np.__version__,
             scipy=version("scipy"), torch=torch.__version__,
             jax=version("jax") if runtime.accelerated else None,
             platform=runtime.name, device=runtime.device, precision=runtime.precision,
             points_sha256=prepared.points_digest, compound_fraction=prepared.compound_fraction,
             draw_batch_size=prepared.draw_batch_size, model_batch_size=prepared.model_batch_size,
             parameters=prior.dim, seed=seed, options=options, run_identity=run_identity),
        sort_keys=True, indent=2, allow_nan=False,
    ) + "\n"
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    metadata = directory / "run_settings.json"
    checkpoint = directory / "latest.state"
    posterior = directory / "posterior.npz"
    deadline = None if seconds is None else monotonic() + seconds
    first_stage = None

    class CheckpointSampler(Sampler):
        def load_state(self, path):
            with Path(path).open("rb") as stream:
                payload = dill.load(stream)
            particles = payload["fields"]["current_particles"]
            probes = particles["x"][:4]
            np.testing.assert_allclose(prepared(probes), particles["logl"][:4],
                                       atol=1e-7, rtol=1e-8, err_msg="Restart likelihood changed")
            np.testing.assert_allclose(prior.logpdf(probes), particles["logp"][:4],
                                       atol=1e-7, rtol=1e-8, err_msg="Restart prior changed")
            self.__dict__.update(payload["fields"])
            np.random.set_state(payload["numpy_rng"])
            torch.set_rng_state(payload["torch_rng"])

        def _not_termination(self, particles):
            nonlocal first_stage
            if first_stage is None:
                first_stage = self.t
            if particles["beta"] == 1 and not super()._not_termination(particles):
                return False
            elapsed = self.t - first_stage
            pause = ((deadline is not None and monotonic() >= deadline)
                     or (max_stages is not None and elapsed >= max_stages))
            if pause or elapsed % checkpoint_every == 0:
                _save_state(checkpoint, self, dill, torch)
            if pause:
                raise _PauseRun
            return True

    with _SAMPLER_LOCK, _run_directory_lock(directory / ".run.lock"):
        if resume:
            if not checkpoint.is_file() or not metadata.is_file():
                raise FileNotFoundError("Resuming requires latest.state and run_settings.json")
            if metadata.read_text(encoding="utf-8") != manifest:
                raise ValueError("Run inputs or sampler settings differ from the saved manifest")
        else:
            if metadata.exists() or checkpoint.exists() or posterior.exists():
                raise FileExistsError("Use a new run directory or explicitly resume this run")
            # Publish the immutable manifest before the first usable checkpoint.
            temporary = metadata.with_suffix(".tmp")
            temporary.write_text(manifest, encoding="utf-8")
            temporary.replace(metadata)

        numpy_before = np.random.get_state()
        torch_before = torch.get_rng_state()
        try:
            sampler = CheckpointSampler(prior, prepared, random_state=seed, vectorize=True,
                                        output_dir=str(directory), **options)
            paused = False
            try:
                sampler.run(n_total=total, n_evidence=0, progress=False,
                            resume_state_path=checkpoint if resume else None)
            except _PauseRun:
                paused = True
                sampler.pbar.close()
            if not paused:
                _save_state(checkpoint, sampler, dill, torch)
                write_posterior(posterior, *sampler.posterior(trim_importance_weights=False))
            return dict(paused=paused, beta=float(sampler.current_particles["beta"]),
                        calls=int(sampler.calls), iteration=int(sampler.t),
                        checkpoint=checkpoint, posterior=None if paused else posterior)
        finally:
            np.random.set_state(numpy_before)
            torch.set_rng_state(torch_before)
