# The paper companion and live Explorer

The companion is a static site with a browser evaluator for the live optical
potential. It uses the same three potential-only forward models as the isotope
calibration. Each model takes samples of the scaled optical potential as
predictors. Target and energy still determine the optical potential and
scattering kinematics.

The fixed window boundaries are 28 and 53 MeV. At either boundary the
higher-energy model is used. In the companion distribution, the model
manifest identifies the files, inputs, and angular grid used by the
Python and browser evaluators. The browser bundle includes the exported
operators and angular kernels. Archived posterior curves come from
saved draws and are displayed separately from the live predictions.

Use the companion's Resources page to obtain the trained emulator in Python.
The download's quick start shows how to run its self-test and calculate an
angular distribution. The self-test verifies the calculated
cross sections against saved calibration reference curves, including cases
at both routing boundaries.
