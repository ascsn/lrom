# Verification and reproducibility

## Core workflow

The single-wave and elastic-curve examples generate Numerov snapshots, fit
reduced equations, and predict at new optical parameters. The solver-swap
example demonstrates the same full-order solver interface with adaptive
Runge–Kutta. The regression suite covers basis construction, predictors,
S-matrix matching, and observable assembly.

## Calibration

The calibration workflow supports record-level train/holdout splits, a
Gaussian log-space likelihood with correlated normalization and
compound-elastic uncertainty, and resumable batched pocoMC. Run the
[preflight](../../workflows/calibration/README.md#preparing-a-large-run)
before sampling with a new model or dataset.

## Paper and website

The [paper workflow](../../paper/README.md) describes the saved benchmark
arrays and the separate model, observation, and posterior inputs required
for the archived calibration replay. The [website workflow](../../workflows/website/README.md)
describes the live model and its independent parity checks.
