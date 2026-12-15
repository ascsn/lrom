"""Train one radial channel and compare a held-out wavefunction to Numerov."""
import numpy as np

from lrom import BasisConfig, MaxVol, NumerovFOM, ScatteringLROM, ScatteringProblem


def run(solver=None):
    problem = ScatteringProblem(potential="real_woods_saxon", l_max=0)
    reference = problem.reference_sample
    widths = np.linspace(.90, 1.10, 5)
    samples = [dict(reference, Vv=reference["Vv"] * depth, Rv=reference["Rv"] * radius)
               for depth in (.9, 1., 1.1) for radius in widths]
    solver = NumerovFOM() if solver is None else solver
    snapshots = problem.generate_training_data(samples, fom=solver)
    emulator = ScatteringLROM(problem, BasisConfig(size=4), MaxVol(count=2)).train(snapshots)

    held_out = dict(reference, Vv=1.04 * reference["Vv"], Rv=.97 * reference["Rv"])
    channel = problem.channels[0]
    exact, exact_s = solver.solve(problem, held_out, channel)
    prediction = emulator.predict(held_out)
    return (float(np.linalg.norm(prediction.wavefunction(channel) - exact) / np.linalg.norm(exact)),
            float(abs(prediction.s_matrix(channel) - exact_s)))


if __name__ == "__main__":
    wave_error, scattering_error = run()
    print(f"Held-out wavefunction relative L2 error: {wave_error:.3g}")
    print(f"Held-out S-matrix absolute error: {scattering_error:.3g}")
