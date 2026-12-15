# From the radial equation to the website

Use the [interactive workflow map](../workflow.html) to explore the connections,
example curves, and Python interfaces in one page.

## The seven steps

1. **Define the problem.** [ScatteringProblem](../../src/lrom/problem.py) takes
   the target, lab energy, angular momentum cutoff, grid, and named optical
   parameters. [The physics module](../../src/lrom/physics.py) evaluates the
   potential and sets the kinematics. The neutron channel `(ell, spin_factor)`
   uses the eigenvalue of `l·σ` as its second component.
2. **Solve radial snapshots.** [Numerov](../../src/lrom/fom.py) solves
   `φ″(s) = [ell(ell+1)/s² + V(s/k)/E_cm − 1] φ(s)` on the shared grid
   `s = kr`. The regular solution starts with
   `φ(s) ≈ s^(ell+1) / (2ell+1)!!`. Incoming and outgoing neutral Riccati–Hankel waves
   determine the complex S matrix. [TrainingData](../../src/lrom/data.py) retains
   the grid, wavefunctions, potentials, S matrices, and reference sample.
3. **Build and inspect the basis.** [ReducedBasis](../../src/lrom/reduced.py)
   takes the SVD of wavefunction differences from a reference. It projects a
   wavefunction using trapezoid-weighted least squares and reconstructs it
   from its coordinates. Projecting a held-out Numerov wavefunction onto this
   fixed basis isolates the error due to representing it with few modes.
4. **Learn the equations.** MaxVol selects representative evaluation sites
   from potential variation. Each evaluated feature is centered and scaled
   using training quantities. Optional controls such as lab energy undergo
   the same treatment. For projected coordinates `a` and features `p`, the
   fitted matrices and vectors satisfy `(I + Σ p_j M_j) a ≈ Σ p_j b_j`.
   The fitter stacks samples and minimizes the complex residual by least
   squares. OLS is the default. Positive ridge adds a penalty proportional
   to the squared largest singular value of the design.
   To compare with a projected radial operator, call
   [`galerkin_coordinates`](../../src/lrom/reduced.py) with the same basis,
   the scaled potential sampled on its uniform grid, and the channel's
   orbital angular momentum. It solves one projected system for the given
   case. The learned LROM remains the path used for emulator training.
5. **Evaluate unseen samples.** [ScatteringLROM](../../src/lrom/emulator.py)
   evaluates features and solves the fitted small systems. The scalar
   prediction can reconstruct a wavefunction for inspection. The
   [packed implementation](../../src/lrom/_packed.py) uses only boundary maps
   when calculating S matrices. [Observable assembly](../../src/lrom/observables.py)
   combines partial waves into mb/sr at the requested center-of-mass angles.
6. **Compare with measurements.** The calibration evaluates predictions at
   experimental angles. It owns data selection, residuals, covariance,
   prior, nuisance parameters, and sampling. Saved draws feed predictive
   checks and figures. For long fits, [prepare the batched likelihood](../../workflows/calibration/README.md#preparing-a-large-run)
   once from the fitted models and reviewed data. The preparation groups
   cases and records, caches angular kernels, and produces a callable that
   can use NumPy or send stacked linear systems to a GPU. The sampler owns
   the prior, restart state, and posterior export.
7. **Export for the browser.** The site export reads the fitted operators and
   parameter map from Python. The offline runtime evaluates those operators
   in JavaScript. Checks compare browser and Python predictions, including
   local edits and overlapping windows.

## Common changes

| Change | Edit here |
| --- | --- |
| Change the depth or radius | Start with the potential's reference sample and override named values at the call site. |
| Supply a new interaction | Pass a `PotentialModel` to `ScatteringProblem`, as shown below. |
| Change the full-order engine | Implement the `FullOrderSolver` contract in your own adapter and pass it through `fom=`. Start with the [runnable solver swap](../../examples/swap_solver.py). |
| Change basis size or ridge | Set `BasisConfig(size=...)` and `MaxVol(count=..., ridge=...)` at the fit call. |
| Compare reduced equations to basis capacity | Call `projected_cross_sections` from [diagnostics.py](../../src/lrom/diagnostics.py) on independent snapshots. |
| Add a cross-section source or likelihood | Start with [workflows/calibration](../../workflows/calibration/). |
| Compare a changed model in the browser | See the [website workflow](../../workflows/website/README.md) for the live model inputs and parity checks. |

## Change the interaction

To vary an existing Woods–Saxon potential, start with the problem's reference
sample. `Vv` is an absolute depth in MeV, and `Rv` and `av` are absolute
lengths in fm. `A` and `Z` identify the target and `E` is the neutron lab
energy in MeV.

```python
from lrom import ScatteringProblem

problem = ScatteringProblem(potential="real_woods_saxon")
sample = dict(problem.reference_sample, Vv=45.0, Rv=4.1)
```

To supply a different interaction, define a parameter order, an evaluator,
and a reference function. This spin-independent Gaussian well broadcasts
over radii and channel factors, so it works with packed prediction.

```python
import numpy as np
from lrom import ScatteringProblem
from lrom.physics import PotentialModel

def gaussian_well(radius_fm, omega, spin_factor):
    depth_mev, width_fm = omega
    radius = np.broadcast_arrays(radius_fm, spin_factor)[0]
    return -depth_mev * np.exp(-(radius / width_fm)**2)

def reference_parameters(target_a):
    return np.array([45.0, 3.5])

interaction = PotentialModel(
    "gaussian_well", ("depth_mev", "width_fm"), gaussian_well, reference_parameters
)
problem = ScatteringProblem(potential=interaction)
```

The optional `global_parameter_map(A, Z, E)` supplies defaults that depend
on isotope and energy. Its array and the reference array use the evaluator's
parameter order.

## Locate the numerical code

| File | Responsibility |
| --- | --- |
| `problem.py` / `fom.py` | Problem definition and full-order radial solve, including matching |
| `src/lrom/data.py` | In-memory and saved training snapshots |
| `reduced.py` / `emulator.py` | Basis, predictor selection, reduced equation fit, and public prediction interface |
| `_packed.py` | Internal batched evaluation of fitted operators |
| `workflows/calibration/data.py` | Experimental data import, validation, and partitioning |

## Replace the reference solver

A solver accepts the common problem, one sample, and a partial-wave channel.
It returns a complex radial array on the exact `problem.system(sample).s_mesh`
and the associated complex S matrix. A new adapter should preserve the
regular-origin shooting normalization, the phase, the incoming/outgoing
matching convention `φ ∝ H⁻ + S H⁺`, and the reduced radial variable. The adapter converts
an external solver's native grid and wavefunction convention as needed.
An API that supplies only S matrices can benchmark observables. Training
also needs the radial wavefunctions.

```python
training = problem.generate_training_data(samples, fom=my_solver)
reference_curve = problem.cross_section(held_out, angles, fom=my_solver)
```

Before refitting, compare one radial solution, its matched S matrix, and a
complete elastic curve on a shared problem. The core suite exercises the same
substitution path for snapshots and observables.

Run `python examples/swap_solver.py` for a complete example using SciPy's
adaptive Runge–Kutta solver for both training and the held-out reference.
Numerov and Runge–Kutta use the same scattering problem and matching routine.
For kinematics, `target_binding_energy=None` selects A·u masses. Supply a
scalar binding energy for a specific target or a mapping keyed by `(A, Z)`
when one problem covers several targets.

## Compatibility boundaries

The release KD potential uses the full `l·σ` spin–orbit term. The old
three-window ridge checkpoint loader requests its historical half-strength
convention explicitly. Frozen calibration and figure artifacts retain the
numerical conventions recorded by their pinned workflows. A caller loading
historical model pickles needs their originating convention.
