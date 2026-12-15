"""Physics ingredients shared by the independent FOM and the LROM.

Lengths are in fm and energies/masses are in MeV (with c=1).  The parameter
ordering follows the reference 40Ca calculation and ROSE's ``KD_simple``
interaction. None of the functions in this file depends on ROSE.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

import numpy as np

from .global_kd import kd_parameters_from_coefficients

HBAR_C = 197.3269804  # MeV fm
AMU = 931.49410242  # MeV
MASS_NEUTRON = 1.008665 * AMU
MASS_PROTON = 1.007276 * AMU
MASS_PION_INVERSE_FM = np.sqrt(0.5)

FULL_PARAMETER_NAMES = (
    "Vv", "Wv", "Wd", "Vso", "Rv", "Rd", "Rso", "av", "ad", "aso"
)

KD_PARAMETER_NAMES = (
    "Vv", "Rv", "av", "Wv", "Rwv", "awv", "Wd", "Rd", "ad",
    "Vso", "Rso", "aso", "Wso", "Rwso", "awso",
)


@dataclass(frozen=True)
class PotentialModel:
    """Named optical-potential parameterization used by a scattering problem."""

    name: str
    parameter_names: tuple[str, ...]
    evaluator: Callable
    central_values: Callable
    global_parameter_map: Callable | None = None

    def evaluate(
        self, radius: np.ndarray, omega: np.ndarray, spin_orbit_factor: float = 0.0
    ) -> np.ndarray:
        """Evaluate the potential at the requested radii."""
        return self.evaluator(radius, omega, spin_orbit_factor)

    def reference_parameters(self, target_a: int = 40) -> np.ndarray:
        """Return the model's default parameter vector for a target mass."""
        return np.asarray(self.central_values(target_a), dtype=float)

    def parameters_for(self, target_a: int, target_z: int, lab_energy: float) -> np.ndarray:
        """Return parameters at one physical location, using a global map if present."""
        if self.global_parameter_map is None:
            return self.reference_parameters(target_a)
        return np.asarray(
            self.global_parameter_map(target_a, target_z, lab_energy), dtype=float
        )


def two_body_kinematics(
    target_a: int,
    target_z: int,
    projectile_a: int,
    projectile_z: int,
    lab_energy: float,
    *,
    target_binding_energy: float,
    projectile_binding_energy: float = 0.0,
) -> tuple[float, float, float]:
    """Return effective reduced mass, COM energy, and relativistic momentum.

    Nuclear rest masses are constructed from neutron/proton masses and supplied
    binding energies. The effective reduced mass follows the Ingemarsson
    fixed-energy prescription also used in ROSE. The LROM FOM remains
    independent: all inputs and formulas are evaluated locally.
    """
    target_n = target_a - target_z
    projectile_n = projectile_a - projectile_z
    target_mass = (
        target_z * MASS_PROTON + target_n * MASS_NEUTRON - target_binding_energy
    )
    projectile_mass = (
        projectile_z * MASS_PROTON
        + projectile_n * MASS_NEUTRON
        - projectile_binding_energy
    )
    com_energy = target_mass / (target_mass + projectile_mass) * lab_energy
    projectile_com_energy = com_energy + projectile_mass
    momentum = (
        target_mass
        * np.sqrt(lab_energy * (lab_energy + 2.0 * projectile_mass))
        / np.sqrt(
            (target_mass + projectile_mass) ** 2
            + 2.0 * target_mass * lab_energy
        )
        / HBAR_C
    )
    effective_mu = (
        momentum**2
        * projectile_com_energy
        / (projectile_com_energy**2 - projectile_mass**2)
        * HBAR_C**2
    )
    return float(effective_mu), float(com_energy), float(momentum)


def full_woods_saxon_parameters(target_a: int = 40) -> np.ndarray:
    """Return the central values used in the reference 40Ca calculation."""
    values = {
        "Vv": 46.7238,
        "Wv": 1.72334,
        "Wd": 7.2357,
        "Vso": 6.1,
        "Rv": 4.0538,
        "Rd": 4.4055,
        "Rso": 1.01 * target_a ** (1.0 / 3.0),
        "av": 0.6718,
        "ad": 0.5379,
        "aso": 0.60,
    }
    return np.array([values[name] for name in FULL_PARAMETER_NAMES])


def _woods_saxon_exponential(radius, center, diffuseness):
    return np.exp(np.clip((radius - center) / diffuseness, -700.0, 700.0))


def _woods_saxon_form(radius, center, diffuseness):
    return 1.0 / (1.0 + _woods_saxon_exponential(radius, center, diffuseness))


def _woods_saxon_derivative(radius, center, diffuseness):
    exponential = _woods_saxon_exponential(radius, center, diffuseness)
    return -(exponential / diffuseness) / (1.0 + exponential) ** 2


def real_woods_saxon(radius: np.ndarray, omega: np.ndarray) -> np.ndarray:
    """Real volume Woods–Saxon potential for ``omega=(Vv, Rv, av)``."""
    vv, rv, av = np.asarray(omega, dtype=float)
    return -vv / (1.0 + _woods_saxon_exponential(np.asarray(radius), rv, av))


def _real_woods_saxon_adapter(
    radius: np.ndarray, omega: np.ndarray, spin_orbit_factor: float = 0.0
) -> np.ndarray:
    """Adapt the real Woods--Saxon to the common potential-model signature."""
    del spin_orbit_factor
    return real_woods_saxon(radius, omega)


def full_woods_saxon(
    radius: np.ndarray,
    omega: np.ndarray,
    spin_orbit_factor: float = 0.0,
) -> np.ndarray:
    """Complex volume, surface, and spin-orbit Woods–Saxon potential.

    ``spin_orbit_factor`` is ``2 l.s``: it is ``l`` for ``j=l+1/2`` and
    ``-(l+1)`` for ``j=l-1/2``.
    """
    vv, wv, wd, vso, rv, rd, rso, av, ad, aso = np.asarray(omega, dtype=float)
    r = np.asarray(radius, dtype=float)

    f_volume = _woods_saxon_form(r, rv, av)
    df_surface = _woods_saxon_derivative(r, rd, ad)
    central = -vv * f_volume - 1j * wv * f_volume + 4j * ad * wd * df_surface

    df_spin = _woods_saxon_derivative(r, rso, aso)
    spin = (
        spin_orbit_factor * vso / MASS_PION_INVERSE_FM**2 * df_spin / r
    )
    return central + spin


def kd_neutron_parameters(target_a: int, target_z: int, lab_energy: float) -> np.ndarray:
    """Return the local neutron optical parameters at the original KD coefficients."""
    return kd_parameters_from_coefficients(target_a, target_z, lab_energy)


def kd_neutron_potential(
    radius: np.ndarray, omega: np.ndarray, spin_orbit_factor: float = 0.0
) -> np.ndarray:
    """Evaluate the 15-parameter KD neutron potential with the l·σ factor."""
    (vv, rv, av, wv, rwv, awv, wd, rd, ad,
     vso, rso, aso, wso, rwso, awso) = np.asarray(omega, dtype=float)
    r = np.asarray(radius, dtype=float)

    central = (
        -vv * _woods_saxon_form(r, rv, av)
        - 1j * wv * _woods_saxon_form(r, rwv, awv)
        + 4j * ad * wd * _woods_saxon_derivative(r, rd, ad)
    )
    spin = spin_orbit_factor / MASS_PION_INVERSE_FM**2 * (
        vso * _woods_saxon_derivative(r, rso, aso) / r
        + 1j * wso * _woods_saxon_derivative(r, rwso, awso) / r
    )
    return central + spin


def _legacy_half_strength_kd(radius, omega, spin_orbit_factor=0.0):
    """Match the convention used to train the older three-window checkpoints."""
    return kd_neutron_potential(radius, omega, 0.5 * spin_orbit_factor)


def _real_woods_saxon_reference(target_a: int) -> np.ndarray:
    """Return the fixed three-parameter reference in a pickle-safe function."""
    del target_a
    return np.array([46.7238, 4.0538, 0.6718])


def _kd_neutron_reference(target_a: int) -> np.ndarray:
    """Return the conventional stable-line KD reference for one mass."""
    return kd_neutron_parameters(target_a, target_a // 2, 14.1)


def potential_model(name: str) -> PotentialModel:
    """Return a built-in potential model by its short, user-facing name."""
    key = name.lower().replace("-", "_").replace(" ", "_")
    if key in {"full", "full_optical", "full_woods_saxon"}:
        return PotentialModel(
            "full_woods_saxon", FULL_PARAMETER_NAMES, full_woods_saxon,
            full_woods_saxon_parameters,
        )
    if key in {"real", "real_woods_saxon"}:
        return PotentialModel(
            "real_woods_saxon", ("Vv", "Rv", "av"),
            _real_woods_saxon_adapter,
            _real_woods_saxon_reference,
        )
    if key in {"kd", "kd_neutron", "koning_delaroche"}:
        return PotentialModel(
            "kd_neutron", KD_PARAMETER_NAMES, kd_neutron_potential,
            _kd_neutron_reference,
            kd_neutron_parameters,
        )
    raise ValueError(f"unknown potential model: {name!r}")
