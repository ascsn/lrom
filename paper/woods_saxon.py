"""Shared single-channel Woods–Saxon example for manuscript Figures 1 and 2."""

from dataclasses import dataclass

import numpy as np

from lrom import BasisConfig, MaxVol, ScatteringLROM, ScatteringProblem
from lrom.reduced import ReducedBasis, galerkin_coordinates

CHANNEL = (0, 0.0)
BASIS_SIZE = 4
PREDICTOR_COUNT = 2
TOY_RIDGE = 1.0e-14
PAPER_REFERENCE = (45.0, 4.0, 0.6718)
PAPER_DEPTHS = (35.0, 40.0, 45.0, 50.0, 55.0)
TRAINING_DEPTHS = (40.0, 42.5, 45.0, 47.5, 50.0)
TRAINING_RADII = (3.80, 4.00, 4.20)
DEPTH_LABEL = r"Depth $V_v$ [MeV]"
RADIUS_LABEL = r"Radius $R_v$ [fm]"


@dataclass
class Study:
    problem: ScatteringProblem
    emulator: ScatteringLROM
    train_rows: np.ndarray
    solver: object = None

    @property
    def system(self):
        return self.problem.system()

    @property
    def omega0(self):
        return self.problem.reference_omega

    @property
    def train_lower(self):
        return self.train_rows.min(axis=0)

    @property
    def train_upper(self):
        return self.train_rows.max(axis=0)

    @property
    def model(self):
        return self.emulator.channel_models[CHANNEL].learned


def rows_from_grid(depths, radii, diffuseness):
    return np.array([(depth, radius, diffuseness) for radius in radii for depth in depths])


def samples_from_rows(rows):
    return [
        dict(Vv=float(depth), Rv=float(radius), av=float(diffuseness), A=40, Z=20, E=14.1)
        for depth, radius, diffuseness in rows
    ]


def build_paper_study(*, ridge=TOY_RIDGE, solver=None, rows=None, basis_size=BASIS_SIZE):
    """Use the shared solver and LROM trainer for the paper's 15-point grid."""
    problem = ScatteringProblem(
        potential="real_woods_saxon",
        target_a=40,
        target_z=20,
        lab_energy=14.1,
        l_max=0,
        mesh_points=800,
        target_binding_energy=342.052184,
        reference_omega=np.asarray(PAPER_REFERENCE),
    )
    rows = (rows_from_grid(TRAINING_DEPTHS, TRAINING_RADII, PAPER_REFERENCE[-1])
            if rows is None else np.asarray(rows, dtype=float))
    data = problem.generate_training_data(samples_from_rows(rows), fom=solver)
    basis = ReducedBasis.fit(
        data.reference_wavefunctions[CHANNEL], data.wavefunctions[CHANNEL], data.s_mesh, basis_size,
    )
    # Fix otherwise arbitrary SVD signs for the plotted coordinates.
    departure = (basis.vectors - basis.vectors[0]).real
    first = np.argmax(np.abs(departure) > 1.0e-6 * np.max(np.abs(departure), axis=0), axis=0)
    directions = departure[first, np.arange(basis_size)]
    if not np.all(directions):
        raise ValueError("A wavefunction basis mode is identically zero.")
    basis.vectors *= np.where(directions < 0, -1, 1)
    emulator = ScatteringLROM(
        problem, BasisConfig(size=basis_size), MaxVol(count=PREDICTOR_COUNT, ridge=ridge),
    ).train(data, precomputed_bases={CHANNEL: basis})
    return Study(problem, emulator, rows, solver)


def evaluate(study, rows):
    """Return exact wavefunctions, their projected coordinates and LROM coordinates."""
    samples = samples_from_rows(rows)
    data = study.problem.generate_training_data(samples, fom=study.solver)
    waves = data.wavefunctions[CHANNEL]
    projected = study.model.basis.project(waves)
    predicted = np.array([study.emulator.predict(row).coordinates(CHANNEL) for row in samples])
    return waves, projected, predicted


def coordinate_grid(study, color_by="depth", *, depths=PAPER_DEPTHS, radius_limits=None):
    """Return the radius sweep used for the reduced-coordinate comparison."""
    if color_by != "depth":
        raise ValueError("The manuscript sweep uses depth for color.")
    default_limits = (0.82 * study.omega0[1], 1.18 * study.omega0[1])
    limits = default_limits if radius_limits is None else radius_limits
    half_steps = 40 if radius_limits is None else int(
        np.ceil(40 * (limits[1] - limits[0]) / (default_limits[1] - default_limits[0])))
    radii = np.linspace(*limits, 2 * half_steps + 1)
    depths = np.asarray(depths)
    rows = np.array([(depth, radius, study.omega0[-1]) for depth in depths for radius in radii])
    waves, projected, predicted = evaluate(study, rows)
    basis = study.model.basis
    ell, spin = CHANNEL
    galerkin = np.asarray([
        galerkin_coordinates(basis, study.problem.scaled_potential(sample, spin, basis.coordinate), ell=ell)
        for sample in samples_from_rows(rows)
    ])
    shape = (len(depths), len(radii), study.model.basis.vectors.shape[1])
    return dict(x=radii, colors=depths, rows=rows, x_index=1, color_index=0,
                x_label=RADIUS_LABEL, color_label=DEPTH_LABEL,
                train_x=(study.train_lower[1], study.train_upper[1]),
                waves=waves.reshape(*shape[:2], -1), ls=projected.reshape(shape),
                lrom=predicted.reshape(shape), galerkin=galerkin.reshape(shape))
