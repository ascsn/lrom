const WORKFLOW = [
  {
    "id": "setup",
    "lane": "training",
    "name": "Scattering setup",
    "brief": "Target, energy, interaction",
    "description": "Specify one scattering case or a design over target, lab energy, and optical parameters. The problem translates each case into kinematics and evaluates the chosen interaction at physical radii.",
    "input": "Target mass and charge or a supplied binding energy, neutron lab energy, and named potential parameters such as depth and radius.",
    "output": "A ScatteringProblem, a reference case, and samples on which to solve or evaluate the model.",
    "example": "Change the Woods–Saxon depth",
    "chart": "potential",
    "caption": "For neutrons incident on Ca-40 at 14.1 MeV, hold the radius at 4 fm and the diffuseness at 0.6718 fm. Changing the depth gives five Woods–Saxon wells.",
    "equation": "V(r) = −Vᵥ / [1 + exp((r − Rᵥ)/aᵥ)]",
    "api": [
      [
        "ScatteringProblem(potential, target_a, target_z, lab_energy, …)",
        "Defines kinematics, the scaled radial grid, the reference sample, and the channels.",
        "assets/workflow/reference/src/lrom/problem.py.html"
      ],
      [
        "PotentialModel(name, parameter_names, evaluator, central_values, …)",
        "Defines the interaction. The evaluator maps radius, optical parameters, and channel spin factor to a potential.",
        "assets/workflow/reference/src/lrom/physics.py.html"
      ],
      [
        "kd_parameters_from_coefficients(a, z, energy, log_shifts=None)",
        "Returns the 15 local parameters in KD_PARAMETER_NAMES order. The target and energy can be scalars or broadcastable arrays.",
        "assets/workflow/reference/src/lrom/global_kd.py.html"
      ]
    ]
  },
  {
    "id": "solver",
    "lane": "training",
    "name": "Full-order radial solver",
    "brief": "Numerov wavefunction snapshots",
    "description": "Solve the radial Schrödinger equation on the shared s = kr grid. The regular-origin convention fixes the wavefunction scale. Matching its boundary value and derivative to incoming and outgoing waves gives a complex S matrix.",
    "input": "The scattering problem, one optical parameter sample, and a partial-wave channel (ℓ, spin factor).",
    "output": "The reduced radial wave and its S matrix. TrainingData collects these with the potential arrays and reference case.",
    "equation": "φ″(s) = [ℓ(ℓ + 1)/s² + V(s/k)/E_cm − 1] φ(s)",
    "mathML": "<math><mrow><msup><mi>φ</mi><mo>″</mo></msup><mo>(</mo><mi>s</mi><mo>)</mo><mo>=</mo><mo>[</mo><mfrac><mrow><mi>ℓ</mi><mo>(</mo><mi>ℓ</mi><mo>+</mo><mn>1</mn><mo>)</mo></mrow><msup><mi>s</mi><mn>2</mn></msup></mfrac><mo>+</mo><mfrac><mrow><mi>V</mi><mo>(</mo><mi>s</mi><mo>/</mo><mi>k</mi><mo>)</mo></mrow><msub><mi>E</mi><mtext>cm</mtext></msub></mfrac><mo>−</mo><mn>1</mn><mo>]</mo><mi>φ</mi><mo>(</mo><mi>s</mi><mo>)</mo></mrow></math>",
    "example": "Radial waves at five depths",
    "chart": "waves",
    "caption": "These ℓ = 0 waves use five depths for Ca-40 at 14.1 MeV. They share one regular-origin shooting normalization, so their amplitudes and phases can be compared.",
    "api": [
      [
        "FullOrderSolver.solve(problem, sample, channel)",
        "Backend contract returning the wave on the problem’s exact s grid and its S matrix.",
        "assets/workflow/reference/src/lrom/fom.py.html"
      ],
      [
        "ScatteringProblem.generate_training_data(samples, fom=None)",
        "Builds snapshots by channel. Accepts Numerov or any solver that meets the contract.",
        "assets/workflow/reference/src/lrom/problem.py.html"
      ],
      [
        "TrainingData.save(path) / TrainingData.load(path)",
        "Stores the full-order arrays, with wavefunctions[channel] shaped (n_cases, n_grid) and one S matrix per case and channel.",
        "assets/workflow/reference/src/lrom/data.py.html"
      ],
      [
        "AdaptiveRungeKutta.solve(problem, sample, channel)",
        "Working replacement solver in the example, using SciPy’s adaptive Runge–Kutta integrator.",
        "assets/workflow/reference/examples/swap_solver.py.html"
      ]
    ]
  },
  {
    "id": "basis",
    "lane": "reduction",
    "name": "Basis and projection",
    "brief": "Find reduced coordinates",
    "description": "Subtract the reference wavefunction and take a singular-value decomposition. A few modes capture the dominant variations. Project each wave onto those modes with trapezoid-weighted least squares to find its coordinates.",
    "input": "Reference wave, training wavefunctions on a shared grid, and a mode count or basis tolerance.",
    "output": "Reference-centered modes and one reduced coordinate vector per projected snapshot.",
    "example": "The four retained modes",
    "chart": "basis",
    "caption": "The four basis vectors summarize 15 snapshots at depths of 40–50 MeV and radii of 3.8–4.2 fm. The sign of each basis vector is an arbitrary convention.",
    "equation": "φ(s; θ) ≈ φref(s) + Σᵢ aᵢ(θ) ψᵢ(s)",
    "api": [
      [
        "ReducedBasis.fit(reference, snapshots, coordinate, size)",
        "Builds the reference-centered basis on the given scaled radial grid.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ],
      [
        "ReducedBasis.project(wavefunctions)",
        "Returns trapezoid-weighted least-squares coordinates for full-order wavefunctions.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ],
      [
        "ReducedBasis.reconstruct(coordinates)",
        "Adds the reference wave back to the linear combination of modes.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ],
      [
        "BasisConfig(size=…, snapshot_scaling=…)",
        "Selects the basis size and the snapshot convention. Tolerance-based choices are also available.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ]
    ]
  },
  {
    "id": "fit",
    "lane": "reduction",
    "name": "Fit reduced equations",
    "brief": "Learn how the coordinates vary",
    "description": "MaxVol chooses sample locations from the potential variation. The fitter learns small matrices and vectors from the scaled potential features and the projected training coordinates. During prediction, the learned system solves for those coordinates. For comparison, Galerkin projection forms a reduced system directly from the discretized radial operator and the same basis.",
    "input": "Projected coordinates, training potentials on the grid, predictor configuration, and optional controls such as lab energy.",
    "output": "Selected coordinates, feature offsets and scales, and fitted operators M and b per channel.",
    "equation": "(I + Σⱼ pⱼ Mⱼ) a = Σⱼ pⱼ bⱼ",
    "example": "A reduced coordinate versus radius",
    "chart": "coordinates",
    "caption": "At 45 MeV potential depth, the learned first coordinate is compared with the least-squares projection of independently solved waves while varying the potential radius.",
    "api": [
      [
        "MaxVol(count, minimum_s=…, ridge=0)",
        "count is the number of radial sites for potential predictors, independent of the basis mode count. minimum_s is a lower cutoff in the dimensionless coordinate k r. ridge sets the fit penalty.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "LearnedROM.fit(…, basis_size, predictor_count, …)",
        "Builds features and fits the complex implicit reduced equation.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ],
      [
        "LearnedROM.coordinates_from_features(features)",
        "Solves the fitted system for reduced coordinates at new feature values.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ],
      [
        "galerkin_coordinates(basis, scaled_potential, *, ell=0)",
        "Projects the centered finite-difference radial operator onto an existing basis. Supply V/E_cm on the uniform s = kr grid and the orbital angular momentum. Returns one reduced coordinate vector.",
        "assets/workflow/reference/src/lrom/reduced.py.html"
      ]
    ]
  },
  {
    "id": "model",
    "lane": "model",
    "name": "Trained LROM",
    "brief": "Predict without a new radial solve",
    "description": "The trained model bundles the reference wave, reduced basis, predictors, fitted operators, and cached boundary maps. One query can reconstruct a radial wave. The cross-section route can evaluate just the channel boundaries.",
    "input": "Fitted channel models and one or more new scattering cases.",
    "output": "Reduced coordinates, reconstructed wavefunctions, or complex S matrices for observable assembly.",
    "example": "An unseen radial wave",
    "chart": "prediction",
    "caption": "At depth 45 MeV and radius 4.15 fm, the reconstructed wave is overlaid with the independent Numerov solution.",
    "api": [
      [
        "ScatteringLROM(problem, basis, predictors, …).train(data)",
        "Trains by channel and prepares packed operators for online calls.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "ScatteringLROM.predict(sample)",
        "Creates a prediction that computes channel quantities when requested.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "Prediction.wavefunction(channel) / Prediction.s_matrix(channel)",
        "Returns either the radial reconstruction or the matched channel S matrix.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ]
    ]
  },
  {
    "id": "cross",
    "lane": "prediction",
    "name": "Cross sections",
    "brief": "Combine the partial waves",
    "description": "Collect the S matrices for both spin branches of each partial wave. Angular kernels combine the partial-wave amplitudes and apply the wave-number scaling to return a differential elastic cross section.",
    "input": "Channel S matrices, center-of-mass wave number, and requested center-of-mass angles.",
    "output": "Differential elastic cross section in mb/sr at each angle. Calibration requests the measured angles.",
    "example": "Held-out elastic cross section",
    "chart": "cross",
    "caption": "The learned curve, basis projection, and Numerov reference use the same held-out Woods–Saxon potential and a 0–180° display grid.",
    "api": [
      [
        "ScatteringLROM.cross_section(sample, angles)",
        "Fast single-case cross-section evaluation using the packed model.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "ScatteringLROM.cross_sections(samples, angles)",
        "Evaluates multiple scattering cases on the supplied angles.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "assemble_elastic_cross_sections(s_by_channel, angles_degrees, wave_number)",
        "Assembles elastic observables from channel S matrices.",
        "assets/workflow/reference/src/lrom/observables.py.html"
      ]
    ]
  },
  {
    "id": "data",
    "lane": "prediction",
    "name": "Prepare data",
    "brief": "EXFOR or local observations",
    "description": "Retrieve an EXFOR entry for review or load a local table. Preserve the accession and experimental uncertainties. The curated reader converts units, records compound-elastic subtraction where provided, and supports splitting by whole EXFOR entry.",
    "input": "An EXFOR entry, reviewed curated JSON, or a local cross-section CSV with angles, units, and errors.",
    "output": "One table of measured points with record provenance, uncertainty components, and optional train/holdout roles.",
    "example": "Angular points for one curated record",
    "chart": "data",
    "caption": "Each mark is a measured-angle observation from a curated Ca-40 record, after compound-elastic subtraction. Bars show the tabulated point errors before adding the correlated compound-elastic uncertainty. The thumbnail zooms in on the larger angles.",
    "api": [
      [
        "fetch_exfor(entry, output)",
        "Downloads an original EXFOR record for review.",
        "assets/workflow/reference/workflows/calibration/data.py.html"
      ],
      [
        "prepare_curated(directory, holdout_entries=…)",
        "Loads reviewed JSON and returns documented point and record tables.",
        "assets/workflow/reference/workflows/calibration/data.py.html"
      ],
      [
        "read_points(file) / split_by_entry(points, held_out)",
        "Validates a local CSV and assigns holdout roles by entry.",
        "assets/workflow/reference/workflows/calibration/data.py.html"
      ]
    ]
  },
  {
    "id": "settings",
    "lane": "prediction",
    "name": "Calibration choices",
    "brief": "Prior, likelihood, and sampling",
    "description": "Choose which physical parameters vary, their prior, the likelihood and its uncertainty terms, and the sampler settings. The included elastic likelihood uses log cross sections, with an extra scatter scale and two correlated uncertainty terms.",
    "input": "Parameter priors, error model, sampler seed, population settings, and run configuration.",
    "output": "Prior and likelihood definitions plus the configuration required to reproduce a calibration.",
    "mini": "controls",
    "example": "Prior choices for a depth fit",
    "chart": "settings",
    "equation": "rᵢ = log yᵢ − log ŷᵢ",
    "caption": "The same interval can support different prior densities. The local one-depth example uses a uniform prior. The center-weighted curve illustrates a different choice.",
    "api": [
      [
        "ElasticLogLikelihood.from_points(points, compound_fraction=.3)",
        "Constructs the likelihood from the experimental point table.",
        "assets/workflow/reference/workflows/calibration/likelihood.py.html"
      ],
      [
        "likelihood(prediction, *, gamma, width)",
        "An ElasticLogLikelihood instance scores a prediction with the discrepancy and normalization scales.",
        "assets/workflow/reference/workflows/calibration/likelihood.py.html"
      ],
      [
        "marginal_score(prediction, gamma, width, …)",
        "Shared Gaussian score with the two correlated modes integrated in the covariance.",
        "assets/workflow/reference/workflows/calibration/covariance.py.html"
      ]
    ]
  },
  {
    "id": "prepared",
    "lane": "prepared",
    "name": "Prepare the batched likelihood",
    "brief": "Reuse measured-angle kernels on CPU or GPU",
    "description": "Group measured rows by isotope and energy, then group cases that share a trained model. Cache their angular kernels and the record covariance inputs. At evaluation, score parameter vectors in blocks. With GPU selected, JAX accelerates the stacked linear solves while NumPy builds potentials and scores the covariance.",
    "input": "Trained case models, measured angles and uncertainties, optical parameter mapping, and the likelihood’s uncertainty settings.",
    "output": "A callable for single or batched log likelihoods and a preflight report comparing both predictions and scores with the scalar path.",
    "mini": "batches",
    "example": "Groups of cases evaluated as a batch",
    "caption": "Each block can score many parameter vectors. The original measured-point order and independent experimental record groups are preserved.",
    "api": [
      [
        "prepare_elastic_likelihood(points, model_for_case, parameters_for_case, error_scales, *, backend='cpu', draw_batch_size=16, model_batch_size=256, compound_fraction=.3, valid_draw=None)",
        "Use the same data and callbacks as the scalar workflow. draw_batch_size bounds parameter blocks and model_batch_size bounds the number of draw–case pairs passed through a model at once. valid_draw can check physical support.",
        "assets/workflow/reference/workflows/calibration/prepared.py.html"
      ],
      [
        "PreparedElasticLikelihood.preflight(probes, *, repeats=3, curve_rtol=1e-8, curve_atol=1e-7, score_atol=1e-6)",
        "Pass rows of physically valid parameters. It checks curves with absolute and relative tolerances and log likelihoods with an absolute tolerance. Then it reports first-call and warm scoring times.",
        "assets/workflow/reference/workflows/calibration/prepared.py.html"
      ]
    ]
  },
  {
    "id": "bayes",
    "lane": "inference",
    "name": "Bayesian calibration",
    "brief": "Infer parameters and uncertainty",
    "description": "Sample the posterior with the likelihood and prior. The simple workflow accepts a scalar predictor with pocoMC or Metropolis. The prepared likelihood can run vectorized pocoMC with resumable stage checkpoints.",
    "input": "The prepared log likelihood, a prior, and sampler settings. A small fit can use the scalar workflow directly.",
    "output": "Saved weighted parameter draws for figures or predictions. Error scales appear in the draws when they are inferred.",
    "example": "Two marginal distributions and their joint posterior",
    "chart": "posterior",
    "caption": "Weighted draws from a neutron elastic calibration show the extra scatter γ and the shared width η for per-record normalization shifts. The diagonal panels show marginal densities over the displayed range.",
    "note": [
      "Preparing a large calibration",
      "Run the preflight on representative input vectors and choose a device and batch sizes before committing to long sampling.",
      "assets/workflow/reference/workflows/calibration/README.md.html#preparing-a-large-run"
    ],
    "api": [
      [
        "model_predictor(points, model_for_case, parameters_for_case)",
        "Connects the common cross-section interface to measurement cases and angles.",
        "assets/workflow/reference/workflows/calibration/likelihood.py.html"
      ],
      [
        "sample_elastic(points, prior, predict, error_scales, *, seed, total, output, sampler='pocomc', likelihood=None, **options)",
        "points gives the observations in prediction order. prior defines plausible parameter vectors. predict(q) returns one cross section per point, and error_scales(q) returns the discrepancy and normalization widths. seed sets the random stream, total sets the number of saved draws, and output is the archive path. Choose a sampler and pass its options, or override the likelihood.",
        "assets/workflow/reference/workflows/calibration/sampler.py.html"
      ],
      [
        "run_prepared_pocomc(prepared, prior, directory, *, run_identity, seed, total, resume=False, seconds=None, max_stages=None, checkpoint_every=1, **options)",
        "Run vectorized pocoMC. Reuse the same run identity and inputs to resume. The time and stage limits apply to the current session.",
        "assets/workflow/reference/workflows/calibration/production.py.html"
      ],
      [
        "posterior_summary(path)",
        "Reads a saved posterior archive and summarizes its weighted parameter quantiles.",
        "assets/workflow/reference/workflows/calibration/diagnostics.py.html"
      ],
      [
        "Calibrate your own data",
        "The workflow guide explains the observation table, parameter order, prior, sampler options, and output archive.",
        "assets/workflow/reference/workflows/calibration/README.md.html"
      ]
    ]
  },
  {
    "id": "diagnostics",
    "lane": "diagnostics",
    "name": "Studies and diagnostics",
    "brief": "Explore predictions and check accuracy",
    "description": "Sweep parameters and visualize waves or cross sections. Use independently solved cases to test numerical accuracy. Saved draws and held-out observations can support posterior predictive checks.",
    "input": "Predicted coordinates, waves, or cross sections. Use held-out Numerov snapshots to check numerical accuracy, or held-out observations and saved posterior draws to check predictions.",
    "output": "Study plots, error and conditioning summaries, or checked predictions ready for reuse.",
    "mini": "diagnostics",
    "example": "Two sources of wavefunction error",
    "chart": "diagnostics",
    "caption": "At depth 45 MeV, vary the potential radius and compare errors from basis projection and learned coordinates against independent Numerov waves.",
    "api": [
      [
        "relative_l2(prediction, reference)",
        "Returns one relative L2 error per leading sample.",
        "assets/workflow/reference/src/lrom/diagnostics.py.html"
      ],
      [
        "projected_cross_sections(emulator, data, angles)",
        "Computes the basis-projection cross sections for independent full-order snapshots.",
        "assets/workflow/reference/src/lrom/diagnostics.py.html"
      ],
      [
        "Prediction.condition_number(channel)",
        "Measures conditioning of the evaluated reduced equations.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "Prediction.physical_wavefunction(channel)",
        "Returns physical radii and the reconstructed wave for visualization.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "examples/single_wave.py",
        "A runnable example of one wavefunction at a held-out potential.",
        "assets/workflow/reference/examples/single_wave.py.html"
      ]
    ]
  },
  {
    "id": "paper",
    "lane": "results",
    "name": "Paper figures",
    "brief": "Assemble the manuscript panels",
    "description": "The paper notebook brings together the wavefunction and coordinate examples, the pinned accuracy–cost benchmark, and posterior predictions. Figure 4 reads saved draws and renders predictions from them.",
    "input": "Full-order and reduced-model results, locked benchmark arrays, or saved weighted draws, depending on the figure.",
    "output": "Manuscript PDFs and PNGs with the accompanying checks and coverage summaries.",
    "mini": "paper",
    "example": "The paper's accuracy–cost panel",
    "chart": "paper",
    "caption": "Figure 3 from the verified notebook render compares LROM and ROSE with pinned CPU timings.",
    "api": [
      [
        "render_introductory_figures(output)",
        "Runs the common Woods–Saxon study and renders Figures 1–2.",
        "assets/workflow/reference/paper/figures.py.html"
      ],
      [
        "render_accuracy_cost(output)",
        "Renders Figure 3 using its locked error and timing arrays.",
        "assets/workflow/reference/paper/benchmark.py.html"
      ],
      [
        "render(reproduce, posterior, output, …)",
        "Renders Figure 4. reproduce points to the extracted reference inputs, posterior is the weighted sample archive, and output receives the plots and coverage tables.",
        "assets/workflow/reference/paper/calibration/__init__.py.html"
      ],
      [
        "sample(reproduce, output, *, seconds=28800, total=8192, preflight=False, …)",
        "Reruns the Figure 4 fit with the pinned settings. seconds is the session time budget and total is the requested draw count. Set preflight=True to verify the inputs and likelihood before sampling. See the paper workflow for all replay options.",
        "assets/workflow/reference/paper/README.md.html"
      ],
      [
        "paper_figures.ipynb",
        "Runs all four figure workflows in order.",
        "assets/workflow/reference/notebooks/paper_figures.ipynb.html"
      ]
    ]
  },
  {
    "id": "web",
    "lane": "results",
    "name": "Public website export",
    "brief": "Package fitted operators and assets",
    "description": "Export the trained operators, angular kernels, and routing metadata into browser-ready assets. The Explorer uses these to evaluate new inputs, including local potential edits. The companion also includes paper figures and archived data views.",
    "input": "Fitted LROM windows, the chart and model metadata, and the assets for the public companion.",
    "output": "Browser model files and publication-ready companion assets.",
    "mini": "website",
    "example": "Ca-60 at 77 MeV",
    "chart": "web",
    "caption": "The three-window Explorer prediction for calcium-60 at 77 MeV, from a browser parity reference case.",
    "api": [
      [
        "Browser export and routing",
        "Describes the operators exported for the browser and how it chooses the active energy window.",
        "assets/workflow/reference/workflows/website/README.md.html"
      ],
      [
        "ScatteringLROM.train(data)",
        "Fits the reduced equations from the training snapshots supplied for one energy window.",
        "assets/workflow/reference/src/lrom/emulator.py.html"
      ],
      [
        "Paper figures and archived results",
        "Explains how the figure workflows use saved timings and posterior samples.",
        "assets/workflow/reference/paper/README.md.html"
      ]
    ]
  }
];
const CONNECTIONS = [
  [
    "setup",
    "solver"
  ],
  [
    "solver",
    "basis"
  ],
  [
    "solver",
    "fit"
  ],
  [
    "basis",
    "fit"
  ],
  [
    "fit",
    "model"
  ],
  [
    "model",
    "cross"
  ],
  [
    "cross",
    "prepared"
  ],
  [
    "data",
    "prepared"
  ],
  [
    "settings",
    "prepared"
  ],
  [
    "prepared",
    "bayes"
  ],
  [
    "settings",
    "bayes"
  ],
  [
    "model",
    "diagnostics"
  ],
  [
    "cross",
    "diagnostics"
  ],
  [
    "bayes",
    "diagnostics"
  ],
  [
    "diagnostics",
    "paper"
  ],
  [
    "diagnostics",
    "web"
  ],
  [
    "model",
    "web"
  ]
];
const TRANSFERS = {
  "setup:solver": "Physics inputs",
  "solver:basis": "Wavefunction snapshots",
  "basis:fit": "Basis + coordinates",
  "solver:fit": "Training potentials",
  "fit:model": "Fitted model",
  "model:cross": "Channel S matrices",
  "cross:prepared": "Cross-section model",
  "data:prepared": "Measured angles and errors",
  "settings:prepared": "Likelihood settings",
  "prepared:bayes": "Batched log likelihood",
  "settings:bayes": "Prior and sampler",
  "model:diagnostics": "Radial wavefunctions",
  "cross:diagnostics": "Angular distributions",
  "bayes:diagnostics": "Draws for predictive checks",
  "diagnostics:paper": "Checked results",
  "diagnostics:web": "Checked assets",
  "model:web": "Fitted operators for live evaluation"
};
const SAVED_FILES = {
  "training": [
    [
      "Full-order snapshots",
      "Save the wavefunctions, S matrices and grid with TrainingData.save. Reload with TrainingData.load to fit a new basis or equation without rerunning Numerov.",
      "assets/workflow/reference/src/lrom/data.py.html"
    ]
  ],
  "model": [
    [
      "Fitted model",
      "Keep the fitted channels and reduced operators with their training configuration. The Explorer workflow shows how to reload trusted model checkpoints.",
      "assets/workflow/reference/workflows/website/README.md.html"
    ]
  ],
  "prediction": [
    [
      "Reviewed point table",
      "Save the curated observations, uncertainties, provenance, and split labels as CSV. Reload it with read_points and select training rows for the likelihood.",
      "assets/workflow/reference/workflows/calibration/README.md.html#prepare-your-own-observations"
    ]
  ],
  "prepared": [
    [
      "Preflight report",
      "Record the point-table hash, backend, batch sizes, timing, and measured-angle parity. Rebuild the likelihood from its data, model and settings when starting a new process.",
      "assets/workflow/reference/workflows/calibration/README.md.html#preparing-a-large-run"
    ]
  ],
  "inference": [
    [
      "Sampler checkpoint",
      "Keep latest.state and run_settings.json together. Resume the prepared pocoMC run with the same trusted inputs, backend, and sampler settings.",
      "assets/workflow/reference/workflows/calibration/README.md.html#resume-a-checkpoint"
    ],
    [
      "Posterior draws",
      "The completed run writes posterior.npz. Load the draws, weights, and scores for summaries, predictions and plots.",
      "assets/workflow/reference/workflows/calibration/README.md.html#read-the-result"
    ]
  ]
};
