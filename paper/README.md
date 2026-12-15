# Reproduce the manuscript figures

Start with [the paper figures notebook](../notebooks/paper_figures.ipynb).
Run it from this checkout after installing the local package and notebook
dependencies. Output PDFs and PNGs appear in `output/paper_figures/`.

| Figure | How it is generated | Inputs |
| --- | --- | --- |
| 1 · Woods–Saxon wavefunctions | Solve the single-channel model and train one four-mode LROM. Show the displayed potential and wavefunction families, the basis, and two predictor locations. | [15-snapshot design](woods_saxon.py) |
| 2 · Reduced coordinates | Reuse the Figure 1 model and compare its first and fourth coordinates with Galerkin and least-squares projection of independently solved wavefunctions. | [Radius sweep](woods_saxon.py) |
| 3 · Accuracy and cost | Render the locked CPU measurements for the three selected LROM and ROSE configurations. Dashed segments come from each method's own least-squares basis projection. | [Saved timing and projection arrays](assets/) |
| 4–5 · Global KD calibration | Plot the manuscript's angular distributions and coverage from the pinned calibration tables. | [Manuscript calibration inputs](#manuscript-figures-4-and-5) |

## Figure 3 benchmark provenance

The locked benchmark uses a common 500-potential training design and 100
held-out potentials. Its 179 angular points span 1–179° and it includes all
partial waves through ℓ = 10 in both methods. The scatter and timing strip
are historical CPU measurements. Replotting the figure preserves those
measurements. The render uses the Numerov and Runge–Kutta reference times selected in
the manuscript, plus the representative LROM and ROSE emulator times.

## Manuscript Figures 4 and 5

The published figures use the first completed full-temperature three-window
pocoMC posterior. The fit uses 180 training and 40 held-out distributions.
The [pinned calibration handoff](https://github.com/ascsn/LROM-Data/tree/32f1b459aa12567f6a018013c46f84b011861c53/results/2026-12-14-three-window-isotope-paper-comparison)
records the data filters, posterior and figure tables. The
[release downloads](https://github.com/ascsn/lrom/releases) include the
weighted posterior and the companion's per-record cross-section draws.

## Archived Figure 4 replay inputs

1. Extract the matching reproduction archive, distributed separately.
   Set `LROM_FIG4_REPRODUCE` to the extracted `reproduce/` directory, which
   contains the model files and curated observations. Use the archive's
   environment notes for this workload.
2. Download the matching weighted posterior archive
   and set `LROM_FIG4_POSTERIOR` to its path. If the archive uses a separate
   Python environment, set `LROM_FIG4_PYTHON` to the interpreter inside it.
   Paths can also be entered directly in the first notebook cell.
3. Execute the notebook. Figure 4 runs with JAX on the CPU by default.
   Set `LROM_FIG4_PLATFORM=cuda` if the archive's Python has CUDA JAX.

The legacy notebook replay uses the archived split with 180 training distributions and 41
held-out distributions. This is the run with a learned normalization
width and the full lead EXFOR entry held out. Recomputing the figure
requires predictions and a reference calculation.

## Replay or rerun the Figure 4 calculation

From the release root, use the extracted archive and posterior listed above.
The replay and preflight commands do not launch a calibration.

```sh
python -m paper.calibration render --reproduce PATH/TO/reproduce --posterior PATH/TO/posterior.npz --output output/paper-figure4
python -m paper.calibration sample --preflight --reproduce PATH/TO/reproduce --output output/calibration
python -m paper.calibration sample --reproduce PATH/TO/reproduce --output output/calibration --seconds 28800
```

| Option | Meaning |
| --- | --- |
| `--reproduce` | Extracted archive's `reproduce/` directory. The workflow checks the data and six model files against their pinned hashes. Use the trusted archive. |
| `--posterior` | Saved weighted-draws NPZ for rendering. Use `--allow-other-posterior` to explicitly render with fresh draws. |
| `--output` | Writable destination outside the archive. A sampling run saves its restart state here. Use the same directory when resuming that run. |
| `--python` | Optional Python executable in the environment with the archive dependencies. |
| `--platform` | JAX backend for the forward calculations, either `cpu` (default) or `cuda`. |
| `--seconds` | Time budget for the current sampling session, in seconds. |
| `--total` | Target posterior sample count, with 8,192 as the initial setting in the archived run. |
| `--archived-core` | Use the original scattering implementation. The workflow otherwise imports the release core. |

The archived adapter runs in a separate process. Its environment uses Python
3.12.3, NumPy 2.5.2, SciPy 1.18.1, pandas 3.0.5, Matplotlib 3.11.2,
JAX/JAXlib 0.11.1, pocoMC 1.2.6, torch 2.8.0 CPU, and dynesty 3.2.0.
See the reproduction archive for the environment record. If dependencies
live in separate directories, set `LROM_ARCHIVE_DEPS` to the platform's
path list. Sampling requires Linux or WSL for checkpoint locking via `fcntl`.

The fit uses 5,124 measured angles in the calibration set, with all
1,227 points across 41 holdout records excluded, including all observations
from lead entry 13685. The independently marginalized normalization shift
for each record shares a fitted width across records. The log width prior
has mean `log(0.05)` and standard deviation 1. Per-angle variance combines
relative statistical error squared and the square of a common discrepancy
scale. The correlated compound-elastic mode uses 30% of the subtraction.

The sampler uses seed 91657, 504 active and 1,008 effective particles, 2,016
prior draws, 20 mutation steps per stage, NSF6 flow, and preconditioned
Crank–Nicolson moves. The initial fit was continued with a larger sample target. Preflight checks the Gaussian score against dense Cholesky,
then evaluates the original KD and 32 seeded prior draws. A fresh sampler
run can vary with backend, package versions, and stochastic path.

The renderer systematically resamples 512 weighted draws using seed 20261207.
It writes the Figure 4 PDF and PNG, `heldout_coverage.csv`, and
`predictive_summary.json`. Holdout observations do not determine their
normalization shifts. The general [calibration workflow](../workflows/calibration/)
can be used for a new analysis.
