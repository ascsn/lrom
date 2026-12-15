"""Train the same single-channel workflow with an adaptive Runge–Kutta solver."""
import numpy as np
from scipy.integrate import solve_ivp

from lrom import BasisConfig, MaxVol, NumerovFOM, ScatteringLROM, ScatteringProblem
from lrom.fom import (matching_index, neutron_gamow_factor, regular_start_s,
                      s_matrix_from_scaled_wavefunction)


class AdaptiveRungeKutta:
    """Illustrative DOP853 adapter for the package's reduced radial variable."""

    def solve(self, problem, sample, channel):
        ell, spin = channel
        system = problem.system(sample)
        mesh = system.s_mesh
        start = np.searchsorted(mesh, max(system.s_min, regular_start_s(ell)))
        if start > matching_index(mesh, system.matching_s) - 2:
            raise ValueError("the regular wave starts inside the matching stencil")
        active = mesh[start:]
        omega = problem.omega(sample)
        k, energy = system.wave_number, system.com_energy

        def derivative(s, state):
            potential = problem.potential.evaluate(s / k, omega, spin) / energy
            return [state[1], (ell * (ell + 1) / s**2 + potential - 1) * state[0]]

        s0 = active[0]
        scale = neutron_gamow_factor(ell)
        initial = np.array([scale * s0**(ell + 1), scale * (ell + 1) * s0**ell], complex)
        solution = solve_ivp(derivative, (s0, active[-1]), initial, t_eval=active,
                             method="DOP853", atol=2e-12, rtol=2e-10)
        if not solution.success:
            raise RuntimeError(solution.message)
        wave = np.zeros_like(mesh, dtype=complex)
        wave[start:] = solution.y[0]
        return wave, s_matrix_from_scaled_wavefunction(mesh, wave, ell, system.matching_s)


def main():
    solver = AdaptiveRungeKutta()
    problem = ScatteringProblem(potential="real_woods_saxon", l_max=0,
                                target_binding_energy=342.052184)
    ref = problem.reference_sample
    rows = [dict(ref, Vv=v, Rv=r) for v in np.linspace(40, 50, 5)
            for r in np.linspace(3.8, 4.2, 5)]
    data = problem.generate_training_data(rows, fom=solver)
    model = ScatteringLROM(problem, BasisConfig(size=4), MaxVol(count=2)).train(data)

    held_out = dict(ref, Vv=45.0, Rv=3.96)
    angles = np.arange(181.)
    prediction = model.cross_section(held_out, angles)
    rk = problem.cross_section(held_out, angles, fom=solver)
    ch = problem.channels[0]
    _, numerov_s = NumerovFOM().solve(problem, held_out, ch)
    _, rk_s = solver.solve(problem, held_out, ch)
    print(f"Runge–Kutta vs Numerov S-matrix difference: {abs(rk_s - numerov_s):.3g}")
    print(f"Held-out relative L2 cross-section error: {np.linalg.norm(prediction-rk)/np.linalg.norm(rk):.3g}")


if __name__ == "__main__":
    main()
