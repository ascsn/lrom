# Trained global neutron LROM

The bundle contains the three trained forward models, a Python inference runner,
and the manifest for the potential-only isotope calibration emulators.
It covers neutron laboratory energies from 5 to 100 MeV. The windows switch at
28 and 53 MeV, with exact boundaries routed to the higher-energy window.

Use Python 3.11 or later. Unzip, open a terminal in the lrom-global-neutron directory,
and run:

    python -m pip install -r requirements.txt
    python explorer_emulator.py --self-test
    python explorer_emulator.py --z 20 --n 40 --energy-mev 30 > ca60-30MeV.json

The example writes a differential elastic cross section in mb/sr at
center-of-mass angles from 0 to 180 degrees. The response also records the
model ID, optical parameters, and the selected energy window. Optional
optical edits are absolute local parameter values. See --help for options.

To call the emulator from Python in the same directory:

    from explorer_emulator import ExplorerEmulator

    model = ExplorerEmulator()
    result = model.predict(z=20, n=40, energy_mev=30)
    theta_cm = result["angles_cm_deg"]
    dsigma = result["dsigma_mb_sr"]

Use only the official package. The model files are Python pickles and should
not be loaded from untrusted sources.
