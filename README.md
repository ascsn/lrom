# LROM: learned reduced-order models for neutron elastic scattering

LROM emulates the radial Schrödinger equation for neutron–nucleus elastic
scattering with an optical potential. It represents each wavefunction with a
few reduced coordinates and learns the small reduced equations for those
coordinates from full-order solutions, so no Galerkin projection has to be
built for a new potential. In the paper's Ca-40 benchmark at 14.1 MeV, LROM's
median maximum error was 2 to 7 times smaller than that of the ROSE emulator,
and a cross section took 4 to 5 times less time to evaluate. The trained
global model is used for a Bayesian calibration of a Koning–Delaroche-form
optical potential using 180 measured angular distributions for calibration
and 40 for held-out validation.

- Companion website: <https://lrom.ascsn.net/>
- How the code works (interactive workflow map): <https://lrom.ascsn.net/workflow.html>
- Source code: <https://github.com/ascsn/lrom>
- Paper: D. Shiu, K. Beyer, E. Bonilla, P. Giuliani, K. Godbey and F. M. Nunes,
  "LROM: Learned Reduced Order Model for single-nucleon Scattering" (see
  [CITATION.cff](CITATION.cff))

[![Scattering LROM workflow overview](docs/assets/workflow/files/docs/workflow.png)](https://lrom.ascsn.net/workflow.html)

## Install and try a single radial wave

Use Python 3.11 or later in a fresh environment and run:

```sh
git clone https://github.com/ascsn/lrom.git
cd lrom
python -m pip install -e .
python examples/single_wave.py
python -m unittest discover -s tests -p test_core.py
```

The example generates 15 Woods–Saxon training snapshots, fits four reduced
modes and two potential predictors, and compares a held-out wavefunction and
its S matrix with Numerov. The paper's exact settings are in the
[paper workflow](paper/README.md).
For the full test suite, install `python -m pip install -e ".[dev,data]"` and
run `python -m pytest`. One test also needs the `calibration` extra (pocoMC).

| Extra | Adds | Needed for |
| --- | --- | --- |
| `data` | pandas | data tables, the calibration workflow and its tests |
| `paper` | Matplotlib, pandas, Jupyter | the figure notebook and `examples/elastic_curve.py` |
| `calibration` | pocoMC 1.2.6 (pulls in PyTorch, about 5 GB) | pocoMC sampling in the calibration workflow |
| `gpu` | JAX | the GPU path of a prepared calibration run (see JAX's installation guide for CUDA) |
| `dev` | pytest | running the tests |

## Find your workflow

| I want to | Start with |
| --- | --- |
| Change a potential, replace Numerov, or trace the reduced equation | [Architecture and extension guide](docs/code/architecture.md) |
| Train partial waves and plot an unseen angular distribution | [Elastic curve example](examples/elastic_curve.py) with the `paper` extra |
| Reproduce the paper figures | [Paper workflow and figure notebook](paper/README.md) |
| Fit my own measurements with pocoMC or Metropolis | [Data and calibration workflow](workflows/calibration/README.md) |
| Benchmark, start, and resume a large CPU or GPU fit | [Prepare a batched likelihood](workflows/calibration/README.md#preparing-a-large-run) |
| Understand the live Explorer and archived results | [Website workflow](workflows/website/README.md) |
| Review what was verified against the archived results | [Acceptance and provenance](docs/code/acceptance.md) |

The training library has no dependency on the paper notebook, a sampler,
or a web browser.

The Figure 4 replay also needs the model and posterior archives described in the [paper workflow](paper/README.md).

## The website

`docs/` holds the companion website, including the workflow map at
`docs/workflow.html`. GitHub Pages publishes it from this folder. To preview it
locally, run `python -m http.server -d docs 8000` and open
`http://127.0.0.1:8000/` in a browser.

## For maintainers

The trained-model ZIP and the posterior draws are files of the GitHub release
`v1.0.0`, not of the repository. To publish the repository, the website and
the release (details in the [manuscript release guide](MANUSCRIPT_RELEASE.md)):

1. Create the empty public repository `ascsn/lrom` on GitHub.
2. Run `python tools/restore_large_files.py --check` before the first commit
   to verify the supplied website and release files.
3. Commit and push.
4. Set Settings > Pages > Source to "GitHub Actions" and run "Deploy website";
   add the DNS record `lrom` CNAME `ascsn.github.io`, enter `lrom.ascsn.net`
   as the custom domain, and turn on Enforce HTTPS.
5. Run `tools/publish_release.sh` (needs `gh auth login`) to publish
   `release-assets/` as the release.
6. Check the hosted site and the downloads.

## License

MIT. See [LICENSE](LICENSE).
