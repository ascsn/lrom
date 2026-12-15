# Fit neutron elastic-scattering data

This workflow connects measured angular distributions to a trained scattering
model and saves posterior samples. From the release root, install the data
dependencies with `python -m pip install -e ".[data]"`. For pocoMC, install the
`calibration` extra instead: `python -m pip install -e ".[data,calibration]"`
(it pins pocomc 1.2.6). Metropolis uses NumPy and needs no
sampler dependency.

## Try a complete local fit

```sh
python -m workflows.calibration.example --output-dir output/depth-example
python -m workflows.calibration diagnose output/depth-example/posterior.npz
```

The example generates a synthetic CSV for Ca-40 at 14.1 MeV and trains an
emulator over possible real volume depths. It fits one parameter,
`q = [Vv]` in MeV, and leaves the other potential parameters at their
reference values. The same run uses fixed log-space error scales
`gamma = 0.02` and `width = 0.03`. It labels the two synthetic records
`training` and `held-out` and sends only training rows to the likelihood.
Start with [the complete example](example.py). Add
`--sampler pocomc` to try the same fit with that sampler, or use
`--points path/to/points.csv` for a local Ca-40, 14.1 MeV table with the same
schema and explicit row roles. Use a new output directory for each run.

## Prepare your own observations

### Review an original EXFOR record

```sh
python -m workflows.calibration fetch-exfor 13685 --output 13685.json
```

`fetch-exfor` retrieves an original entry for source review. Read the reactions,
units, angles, and corrections before building a fit table.
[IAEA EXFOR JSON repository](https://github.com/IAEA-NDS/exfor_json)

### Prepare curated records

```sh
python -m workflows.calibration prepare PATH/TO/neutron_elastic --output points.csv --records records.csv
python -m workflows.calibration inspect-points points.csv
```

`prepare` reads reviewed, curated JSON and records the source file, EXFOR
accession, and zero-based point and record indices. It converts b/sr to mb/sr
and selects positive definite-isotope neutron-elastic points within 5–200 MeV
and 1–179° in this curated-data workflow. These cuts apply during curation.
Check your specific emulator's target, energy, and parameter coverage before
using any selected point. `--holdout-entry` can be repeated to reserve entire
EXFOR entries. [Example curated data format](https://github.com/beykyle/nucleon-nucleus-data)

To use a local CSV, supply the following columns and call
`read_points(path)`. Apply frame conversions, background subtractions, and
experiment-specific cuts before constructing the table.

| Column | Meaning |
| --- | --- |
| `record_id` | Unique label for a complete angular distribution |
| `A`, `Z` | Integer target mass and proton numbers |
| `energy_MeV` | Incident laboratory energy |
| `angle_cm_deg` | Measured center-of-mass angle in degrees |
| `observed` | Direct elastic cross section in mb/sr |
| `pre_compound_error_mb_sr` | Point error before adding compound-elastic uncertainty |
| `compound_elastic_mb_sr` | Compound-elastic contribution subtracted in mb/sr. Use zero when it does not apply. |
| `measured_mb_sr` | Optional cross section before subtraction, checked against the direct value |
| `exfor_entry` | Optional entry accession, required when splitting by entry |
| `role` | Optional split label. `split_by_entry` uses `training` and `held-out`. |

Give distributions unique IDs across source files. If you assign a split,
filter your table before passing it to both model prediction and sampling.
The sampler will use every row it receives.

## Connect observations to the model

```python
from workflows.calibration.data import read_points
from workflows.calibration.likelihood import model_predictor
from workflows.calibration.sampler import sample_elastic

points = read_points("points.csv")
training = points.loc[points.role.eq("training")] if "role" in points else points
predict = model_predictor(training, model_for_case, parameters_for_case)
run = sample_elastic(
    training, prior, predict, error_scales, seed=54, total=500,
    output="output/posterior.npz", sampler="metropolis",
    initial=[46.0], proposal_scale=[0.25], warmup=250,
)
```

The names on the right-hand side that are defined by the caller come from the
fit itself. The one-depth example provides working implementations.

| Input | What to supply |
| --- | --- |
| `model_for_case(A, Z, energy_MeV)` | The trained emulator for that isotope and incident energy. Check its training support. The same emulator can serve multiple cases. |
| `parameters_for_case(q, A, Z, energy_MeV)` | A mapping of local optical inputs accepted by the emulator. For a one-depth fit, return `{"Vv": q[0]}`. |
| `prior` | The joint prior for the entries in `q`, in the same order and units as the parameter map. It controls physical bounds and any parameter transformations. |
| `predict(q)` | One cross section in mb/sr for each input row, in table order. The adapter evaluates at the measured angles. |
| `error_scales(q)` | Two nonnegative scales, `gamma` and `width`. They can be fixed or computed from entries of `q`. |
| `likelihood` | Optional function accepting `prediction` and keyword scales `gamma` and `width`. The default is the built-in elastic log likelihood. |

The built-in likelihood uses `log(observed) - log(prediction)`. Within
each angular distribution its diagonal variance is the squared relative
point error plus `gamma²`, an extra independent discrepancy term.
Two directions in that curve are correlated. One is the compound-elastic
contribution (30% of its magnitude relative to the direct cross section
by default). The other is a shared offset in log cross section, with
standard deviation `width`. Both Gaussian shifts are integrated into the
covariance. To vary the compound fraction, construct
`ElasticLogLikelihood.from_points(training, compound_fraction=...)` and
pass it as the `likelihood` argument.

## Choose a sampler

Both samplers take a seed and a new output filename.

| Choice | Prior and options | Meaning of `total` |
| --- | --- | --- |
| `"pocomc"` (default) | A pocoMC-compatible prior with `dim`, `bounds`, `rvs`, and `logpdf`. Additional options are passed to its sampler constructor, such as `n_active` for the number of active particles. | Requested posterior size. The exported archive can have more weighted rows. |
| `"metropolis"` | The prior needs `logpdf(q)`, returning the joint log density or `-inf` outside support. Supply a finite vector `initial`, one positive `proposal_scale` per coordinate or one for all, and optional `warmup`. Scale and initial state are in the units of `q`. | Number of retained chain steps after warmup. Each rejected proposal repeats the preceding state. |

Metropolis uses a symmetric Gaussian random walk and the sum of log likelihood
and log prior to accept or reject proposals. The returned `MetropolisRun`
reports its acceptance rate. For interpretation, compare independent chains and
inspect traces and autocorrelation. A short chain demonstrates the interface.

## Preparing a large run

Start by running the same synthetic depth example in preflight mode. It
uses all the measured angles in the training rows and does not sample.

```sh
python -m workflows.calibration.prepared_example --backend cpu --output-dir output/preflight-cpu
```

For the NVIDIA path, install a CUDA-enabled build for your platform using
the [JAX installation guide](https://docs.jax.dev/en/latest/installation.html#nvidia-gpu).
Confirm that JAX can see the GPU before running the preflight in a separate
output directory. An explicit GPU request requires an available device.

```sh
python -c "import jax; print(jax.devices('gpu'))"
python -m workflows.calibration.prepared_example --backend gpu --output-dir output/preflight-gpu
```

The [prepared likelihood](prepared.py) accepts the same observations and
case callbacks as the reference workflow. It groups cases by trained
model, precomputes the measured-angle kernels and the experimental record
groups, and evaluates blocks of parameter vectors. Use equal-size packed
models or call `model.repack("padded")` on a trained grouped model before
preparing the likelihood.

```python
from workflows.calibration.prepared import prepare_elastic_likelihood
from workflows.calibration.production import run_prepared_pocomc

prepared = prepare_elastic_likelihood(
    training, model_for_case, parameters_for_case, error_scales,
    backend="cpu", draw_batch_size=16, model_batch_size=256,
)
report = prepared.preflight(probes)
status = run_prepared_pocomc(
    prepared, poco_prior, "output/production",
    run_identity=provenance, seed=54, total=8192, seconds=3600,
)
```

- `draw_batch_size` bounds simultaneous parameter vectors in the covariance
  calculation. `model_batch_size` bounds draw–case pairs in one model's
  dense solve. `valid_draw(q)` can reject candidates outside hard physical
  support before evaluating the model.
- The CPU path uses NumPy. The GPU path requires a GPU-enabled JAX
  installation and sends the stacked double-precision linear systems to
  CUDA. Potential generation, angle assembly, and the covariance remain on
  the CPU. Transfer and compilation can outweigh GPU savings for small
  batches. Check the reported `device` and compare warmed throughput on
  identical representative inputs. First-call time is reported separately.
- Give `probes` shape `(draws, parameters)` in the same order as the prior.
  Use representative, physically valid vectors. Preflight checks the
  measured-angle curves and complete scores against the scalar reference.
  Choose explicit curve and absolute log-score tolerances appropriate for
  the model. The example saves these checks and timings to `preflight.json`.
- `provenance` is a JSON mapping identifying the exact model artifacts
  (preferably by SHA-256), parameter mapping and units, prior, error scales,
  and any validity constraint. The manifest also records the consumed point
  table hash, backend, precision, package versions, seed, and sampler options.

### Resume a checkpoint

The restartable runner uses pocoMC 1.2.6 and saves `latest.state` at completed
stages, beginning after prior warmup. A session can finish its current stage
after the requested time. Resume with `resume=True` and the same directory,
inputs, backend, and sampler options. The total and session limits can change.
Use only trusted checkpoints. The runner restores the NumPy and Torch RNG
states. User-defined random generators need their own state management.
Each run directory has one writer. On resume the runner also checks saved
particle scores against the supplied likelihood and prior. Use
`checkpoint_every` to write less frequently when the state grows. Pausing
still writes the latest complete stage.

For a short pause-and-resume check with the example:

```sh
python -m workflows.calibration.prepared_example --output-dir output/restart-check --run --max-stages 1 --draws 160
python -m workflows.calibration.prepared_example --output-dir output/restart-check --run --resume --draws 160
```

The example saves `preflight.json` at `output/restart-check/` and keeps
`latest.state`, `run_settings.json`, and `posterior.npz` in its `run/`
subdirectory. This command uses the CPU defaults. For a GPU run or custom
batch sizes, supply the same backend and batch flags when resuming.

The portable `posterior.npz` is written when the target is reached. It is
the input for diagnostics and plots. The checkpoint is the input for resuming
sampling. If you extend a completed run, the previous posterior stays in
place until the larger target finishes. Use the [scalar example](example.py) for Metropolis or a quick fit
without sampler checkpoints.

## Read the result

Open `posterior.npz` with `numpy.load(path, allow_pickle=False)`. Both samplers
store the same four arrays:

- `samples[draw, parameter]`, in the order and units of your `q`.
- `weights[draw]`, normalized to sum to one.
- `log_likelihood[draw]` and `log_prior[draw]`, with the same row ordering.

Use `samples[:, 0]` and `weights` together for a marginal summary of the first
parameter. For example, `np.average(saved["samples"][:, 0], weights=saved["weights"])`
gives its posterior mean. Save parameter names, units, seed, and sampler settings
with the archive. The example prints the column label `Vv_MeV`.
The diagnostic command reports weighted log-score summaries and effective
weight count. That count measures weight concentration. Chain mixing requires
its own autocorrelation and multi-chain checks.

The example also saves `run_settings.json` alongside the archive. That file
gives the parameter's name, units, uniform prior bounds, and the sampler
settings needed to interpret the arrays.
