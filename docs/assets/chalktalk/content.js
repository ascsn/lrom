window.CHALKTALK_CONTENT = {
  "schema": "chalktalk-content/1",
  "meta": {
    "id": "lrom-companion-method",
    "title": "Speeding-Up Computations & Model Discovery",
    "theme": "navy",
    "math": "katex",
    "stage": [
      1920,
      1080
    ],
    "lang": "en",
    "literal_ok": [],
    "footer": {
      "text": true,
      "logo": false,
      "number": false
    }
  },
  "order": [
    "pathways_v2",
    "rbm_wave",
    "challenges",
    "implicit",
    "depth",
    "residual"
  ],
  "shared": {
    "number_opening": "{{teaching.slide_numbers.1|0}}",
    "number_chalktalk": "{{teaching.slide_numbers.2|0}}",
    "number_successes": "{{teaching.slide_numbers.3|0}}",
    "number_pathways_v2": "{{teaching.slide_numbers.5|0}}",
    "number_rbm_wave": "{{teaching.slide_numbers.6|0}}",
    "number_challenges": "{{teaching.slide_numbers.7|0}}",
    "number_implicit": "{{teaching.slide_numbers.8|0}}",
    "number_depth": "{{teaching.slide_numbers.9|0}}",
    "number_questions": "{{teaching.slide_numbers.11|0}}",
    "number_residual": "{{teaching.slide_numbers.10|0}}",
    "number_predictors": "{{teaching.slide_numbers.12|0}}",
    "number_together_v2": "{{teaching.slide_numbers.12|0}}",
    "number_local": "{{teaching.slide_numbers.13|0}}",
    "number_global": "{{teaching.slide_numbers.14|0}}",
    "number_applications": "{{teaching.slide_numbers.15|0}}",
    "number_models": "{{teaching.slide_numbers.17|0}}",
    "number_backup_residual": "{{teaching.slide_numbers.18|0}}",
    "number_backup_evidence": "{{teaching.slide_numbers.19|0}}",
    "number_learn_more": "{{teaching.slide_numbers.4|0}}",
    "number_trust": "{{teaching.slide_numbers.16|0}}"
  },
  "scenes": {
    "pathways_v2": {
      "title": "Full and reduced-order models",
      "steps": {
        "context": {
          "caption": "Radial Schrödinger equation and optical potential for neutron–calcium scattering"
        },
        "observable": {
          "caption": "Our goal: connect the input parameters directly to the scattering cross section"
        },
        "blackbox": {
          "caption": "The connection is made by an existing scattering code"
        },
        "full": {
          "caption": "Inside the code: thousands of wavefunction coordinates make the calculation expensive"
        },
        "reduced": {
          "caption": ""
        },
        "speed": {}
      },
      "labels": {
        "context": "Schrödinger Equation",
        "radial_tex": "\\begin{aligned}&\\left[-\\frac{d^2}{dr^2}+\\frac{\\ell(\\ell+1)}{r^2}+U(r;\\htmlData{ct-part=alpha}{\\alpha})\\right]\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})\\\\&\\qquad=E\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})\\end{aligned}",
        "potential_tex": "U(r;\\htmlData{ct-part=alpha}{\\alpha})=-\\frac{V_V}{1+e^{(r-R_V)/a_V}}+\\cdots",
        "parameters": "Input parameters",
        "parameters_tex": "(V_V,R_V,a_V,\\ldots)=\\htmlData{ct-part=alpha}{\\alpha}",
        "full": "Full-order model",
        "many": "Thousands of coordinates",
        "wave_tex": "\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})",
        "reduced": "Reduced-order model",
        "few": "A few reduced coordinates",
        "reconstruct_tex": "\\widehat\\phi(r;\\alpha)=\\phi_c(r)+a_1(\\alpha)\\phi_1(r)+a_2(\\alpha)\\phi_2(r)",
        "observable_tex": "\\dfrac{d\\sigma}{d\\Omega}(\\theta)",
        "observable": "Scattering cross section",
        "nucleus": "⁴⁰Ca + n",
        "theta": "θ · scattering angle",
        "learn_tex": "\\widehat R(a;\\alpha)=0\\quad\\Longrightarrow\\quad a(\\alpha)",
        "reduced_observable_tex": "\\dfrac{d\\widehat\\sigma}{d\\Omega}(\\theta)",
        "blackbox": "FOM",
        "angle_tex": "\\theta",
        "many_tex": "\\text{Thousands of coordinates}\\quad\\mathcal N",
        "few_tex": "\\text{A few reduced coordinates}\\quad n",
        "ellipsis_tex": "\\vdots",
        "speed": "The gain in speed comes from",
        "speed_tex": "\\htmlData{ct-part=smalln}{n}\\ll\\htmlData{ct-part=bigN}{\\mathcal N}",
        "alpha_tex": "\\alpha",
        "hamiltonian_tex": "H\\phi=E\\phi",
        "fom_name": "Full Order Model",
        "optical": "Optical Potential"
      }
    },
    "rbm_wave": {
      "title": "How reduced bases work",
      "steps": {
        "single": {
          "caption": "Start with one potential and its corresponding Schrödinger solution"
        },
        "discretize": {
          "caption": "Discretize the coordinate: many grid values describe this one wavefunction"
        },
        "vector": {
          "caption": "Collect the discretized values into a vector in the space of functions"
        },
        "rainbow": {
          "caption": "Vary the depth: nearby parameters share nearby colors across potentials, solutions, and vectors"
        },
        "manifold": {
          "caption": "Connect the tips: the parameterized family traces a solution manifold"
        },
        "plane": {
          "caption": "Approximate the solution manifold with a low-dimensional reduced space"
        },
        "basis": {
          "caption": ""
        },
        "emulate": {},
        "galerkin": {},
        "bridge": {
          "title": "Building these reduced equations can be a challenge"
        }
      },
      "labels": {
        "schrodinger_tex": "\\begin{aligned}&\\left[-\\frac{d^2}{dr^2}+\\frac{\\ell(\\ell+1)}{r^2}+U(r;\\htmlData{ct-part=alpha}{\\alpha})\\right]\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})\\\\&\\qquad=E\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})\\end{aligned}",
        "tag": "",
        "potential": "One Woods–Saxon potential",
        "wave": "One wavefunction",
        "radius": "coordinate r",
        "vector_tex": "\\begin{bmatrix}\\phi(r_1)\\\\\\phi(r_2)\\\\\\vdots\\\\\\phi(r_{\\mathcal N})\\end{bmatrix}",
        "function_space": "The wavefunction is a vector",
        "long": "",
        "manifold": "Solution manifold",
        "plane": "Reduced space",
        "ref": "",
        "phi1": "φ₁",
        "phi2": "φ₂",
        "reconstruction_tex": "\\htmlData{ct-part=lhs}{\\widehat\\phi(r;\\alpha)=}\\htmlData{ct-part=central}{\\phi_c(r)}\\htmlData{ct-part=first}{+\\htmlData{ct-part=coef1}{a_1(\\alpha)}\\phi_1(r)}\\htmlData{ct-part=second}{+\\htmlData{ct-part=coef2}{a_2(\\alpha)}\\phi_2(r)}",
        "pca": "Principal components computed from the centered wavefunction family",
        "basis1": "φ₁(r) · first reduced basis function",
        "basis2": "φ₂(r) · second reduced basis function",
        "potential_family": "A family of Woods–Saxon potentials",
        "wave_family": "A family of wavefunctions",
        "potential_tex": "U(r;\\htmlData{ct-part=alpha}{\\alpha})=-\\frac{V_V}{1+e^{(r-R_V)/a_V}}",
        "wave_tex": "\\htmlData{ct-part=phi}{\\phi}(r;\\htmlData{ct-part=alpha}{\\alpha})",
        "depth_tex": "V_V\\ [\\mathrm{MeV}]",
        "depth_min": "{{teaching.depth_min|0}}",
        "depth_max": "{{teaching.depth_max|0}}",
        "phi1_tex": "\\phi_1",
        "phi2_tex": "\\phi_2",
        "basis1_tex": "\\phi_1\\quad\\text{First reduced basis}",
        "basis2_tex": "\\phi_2\\quad\\text{Second reduced basis}",
        "central_tex": "\\phi_c(r)\\quad\\text{central wavefunction}",
        "emulated": "Emulated wavefunction",
        "coordinates": "Reduced coordinates",
        "residual_tex": "(H-E)\\widehat\\phi\\approx0",
        "projection_tex": "\\begin{aligned}\\langle\\phi_1|(H-E)|\\widehat\\phi\\rangle&=0\\\\\\langle\\phi_2|(H-E)|\\widehat\\phi\\rangle&=0\\end{aligned}",
        "galerkin": "Two equations for two coefficients",
        "challenge": "Building these reduced equations can be a challenge",
        "depth_mid": "{{teaching.reference_depth|0}}",
        "hat_tex": "\\widehat\\phi=",
        "central_term_tex": "\\phi_c",
        "first_term_tex": "+a_1\\phi_1",
        "second_term_tex": "+a_2\\phi_2",
        "hamiltonian_tex": "H(\\alpha)\\phi(r;\\alpha)=E\\phi(r;\\alpha)",
        "projection_label": "Galerkin projection"
      }
    },
    "challenges": {
      "title": "Why building these reduced equations can be a challenge?",
      "labels": {
        "op": "Difficult operators",
        "op_tex": "U(r;\\alpha)=-V_V\\left[1+e^{(r-\\htmlData{ct-part=problematic}{R_V})/\\htmlData{ct-part=problematic}{a_V}}\\right]^{-1}",
        "embedding": "A curved solution manifold",
        "noeq": "No accessible equations to project",
        "example": "",
        "learn": "",
        "limit": "Learning equations does not fix a poor representation",
        "operator_note": "Non-affine operators can be complicated to reduce",
        "beam": "",
        "response": "",
        "illustrative": "Illustrative geometry",
        "phi1_tex": "\\phi_1",
        "phi2_tex": "\\phi_2",
        "approx_tex": "\\htmlData{ct-part=lhs}{\\widehat\\phi=}\\htmlData{ct-part=expansion}{\\phi_c+a_1\\phi_1+a_2\\phi_2}",
        "linear_limit": "A linear embedding can miss a curved manifold",
        "projection_tex": "\\langle\\phi_1|(H-E)|\\widehat\\phi\\rangle=0",
        "precompute": "The projection equations cannot be precomputed easily.",
        "encoder": "",
        "input_tex": "\\phi",
        "output_tex": "\\widehat\\phi",
        "coordinates": "Reduced coordinates",
        "bridge": "This talk is, in part, about addressing these challenges",
        "head_old": "Building",
        "head_new": "building",
        "head_shared": "these reduced equations",
        "head_can": "can be",
        "head_end": "a challenge",
        "head_question": "a challenge?",
        "head_why": "Why",
        "galerkin": "Galerkin projection",
        "pair_tex": "\\begin{aligned}\\langle\\phi_1|(H-E)|\\widehat\\phi\\rangle&=0\\\\\\langle\\phi_2|(H-E)|\\widehat\\phi\\rangle&=0\\end{aligned}",
        "zoom_response": ""
      },
      "steps": {
        "intro": {},
        "operator": {
          "caption": ""
        },
        "representation": {
          "caption": ""
        },
        "twist": {},
        "encoder": {},
        "learn": {
          "cut": true
        },
        "bridge": {
          "cut": true
        },
        "zoom": {
          "cut": true
        }
      }
    },
    "implicit": {
      "title": "Keep a physics-inspired implicit structure",
      "labels": {
        "representation_tex": "\\widehat\\phi(r;\\alpha)=\\htmlData{ct-part=central}{\\phi_c(r)}+\\htmlData{ct-part=basis1}{a_1(\\alpha)\\phi_1(r)}+\\htmlData{ct-part=basis2}{a_2(\\alpha)\\phi_2(r)}",
        "project_tex": "",
        "integrals_tex": "c_i=-\\langle\\phi_i|(H-E)|\\phi_c\\rangle",
        "learned_tex": "\\underbrace{M(\\alpha)}_{\\text{learned entries}}a(\\alpha)=\\underbrace{b(\\alpha)}_{\\text{learned entries}}",
        "foundation": "Reduced basis projection and operator inference provide the foundations",
        "equation_tex": "\\left[-\\dfrac{d^2}{dr^2}-\\alpha f_{\\rm WS}(r)\\right]\\phi=E\\phi",
        "matrix_tex": "\\htmlData{ct-part=matrix}{\\begin{pmatrix}M_{11}&M_{12}\\\\M_{21}&M_{22}\\end{pmatrix}}\\begin{pmatrix}a_1\\\\a_2\\end{pmatrix}=\\htmlData{ct-part=rhs}{\\begin{pmatrix}c_1\\\\c_2\\end{pmatrix}}",
        "decompose_tex": "M(\\alpha)=\\htmlData{ct-part=term0}{\\begin{pmatrix}\\htmlData{ct-part=entry}{T_{11}}&\\htmlData{ct-part=entry}{T_{12}}\\\\\\htmlData{ct-part=t21}{T_{21}}&\\htmlData{ct-part=entry}{T_{22}}\\end{pmatrix}}-\\alpha\\htmlData{ct-part=term1}{\\begin{pmatrix}\\htmlData{ct-part=entry}{W_{11}}&\\htmlData{ct-part=entry}{W_{12}}\\\\\\htmlData{ct-part=entry}{W_{21}}&\\htmlData{ct-part=w22}{W_{22}}\\end{pmatrix}}",
        "learn": "Learn equation entries from full-order calculations",
        "kinetic_tex": "\\langle\\phi_2|(-d^2/dr^2-E)|\\phi_1\\rangle",
        "potential_tex": "\\langle\\phi_2|f_{\\rm WS}(r)|\\phi_2\\rangle",
        "code": "Full scattering code",
        "shape": "Woods–Saxon shape",
        "representation_note": "Reduced coordinates are amplitudes of reduced bases",
        "projection": "Galerkin projection",
        "fit": "Fit all these matrix elements\n(adjustable parameters) from data",
        "expansion_tex": "M(\\alpha)=M_0+\\htmlData{ct-part=p1}{p_1(\\alpha)}M_1+\\htmlData{ct-part=p2}{p_2(\\alpha)}M_2+\\cdots",
        "functions": "Proposed functions of the parameters α (predictors)",
        "kinetic": "Kinetic term",
        "potential": "Potential term",
        "matrix_definition_tex": "M_{ij}=\\langle\\phi_i|(H-E)|\\phi_j\\rangle",
        "rhs_expansion_tex": "\\vec c(\\alpha)=\\htmlData{ct-part=c0}{\\vec c_0}+\\htmlData{ct-part=c1}{\\vec c_1}\\,p_1(\\alpha)+\\cdots"
      },
      "steps": {
        "hamiltonian": {},
        "ansatz": {},
        "project": {
          "caption": "Projection gives a small linear system"
        },
        "decompose": {},
        "entries": {},
        "fit": {
          "caption": ""
        },
        "matrix_definition": {},
        "rhs_definition": {
          "cut": true
        }
      }
    },
    "depth": {
      "title": "Keep a physics-inspired implicit structure by using an implicit physics-informed form",
      "labels": {
        "wave": "Wavefunction",
        "coord": "Reduced coordinates",
        "depth": "potential depth →",
        "train": "Points · high-fidelity calculations",
        "prediction": "Learned reduced equation",
        "galerkin": "",
        "unseen": "Reconstruct an unseen wavefunction",
        "tag": "Illustrative teaching calculation · not the production calcium model",
        "eq_tex": "\\widehat\\phi(r;\\alpha)=\\htmlData{ct-part=central}{\\phi_c(r)}+\\htmlData{ct-part=basis1}{a_1(\\alpha)\\phi_1(r)}+\\htmlData{ct-part=basis2}{a_2(\\alpha)\\phi_2(r)}",
        "a1": "a₁",
        "a2": "a₂",
        "learn_target": "This is what we are trying to learn",
        "depth_tex": "\\alpha\\;(\\mathrm{MeV})",
        "depth_min": "{{teaching.depth_min|0}} MeV",
        "depth_max": "{{teaching.depth_max|0}} MeV",
        "accuracy": "",
        "footnote": "",
        "depth_mid": "{{teaching.reference_depth|0}}",
        "tick_min": "{{teaching.depth_min|0}}",
        "tick_max": "{{teaching.depth_max|0}}",
        "insight": "The big insight is…",
        "message": "1. Find good reduced coordinates",
        "fit": "Fit the reduced equations from data",
        "hamiltonian_tex": "H(\\alpha)\\phi=E\\phi",
        "reduced_tex": "\\htmlData{ct-part=M}{M}(\\alpha)\\vec a(\\alpha)=\\htmlData{ct-part=C}{\\vec c}(\\alpha)",
        "fom": "FOM",
        "fom_name": "Full Order Model",
        "pitch_tex": "M(\\alpha)\\vec a(\\alpha)=\\vec c(\\alpha)",
        "map_tex": "\\phi\\longrightarrow\\widehat\\phi",
        "reduction": "Reduced equations",
        "coordinate_map": "Reduced coordinates",
        "message2": "2. Find reduced (implicit) equations inspired by physics",
        "basis_option_tex": "\\widehat\\phi=\\phi_c+a_1\\phi_1+a_2\\phi_2+\\cdots",
        "encoder_option": "Nonlinear reduced coordinates",
        "encoder_input_tex": "\\phi",
        "encoder_output_tex": "\\widehat\\phi",
        "coefficient_axis": "Least Squares on the Reduced Basis",
        "linear_option": "Linear reduced coordinates"
      },
      "steps": {
        "sweep": {
          "caption": ""
        },
        "samples": {
          "caption": ""
        },
        "prediction": {
          "caption": ""
        },
        "insight": {},
        "coordinates": {},
        "equations": {}
      }
    },
    "residual": {
      "title": "Learn the reduced equation",
      "labels": {
        "target_tex": "a_{\\rm LS}=\\Phi^T(\\phi_{\\rm FOM}-\\phi_c)",
        "insert_tex": "r(\\alpha)=\\left[I+\\sum_jp_j(\\alpha)M_j\\right]a_{\\rm LS}(\\alpha)-\\sum_jp_j(\\alpha)b_j",
        "linear": "One linear fit",
        "solve": "One linear regression / regularized solve",
        "noinner": "No repeated reduced-model solves during training",
        "snapshots": "High-fidelity wavefunctions",
        "coordinates": "Known reduced coordinates",
        "entries": "Learn reduced equation entries",
        "intro": "Use the full-order snapshots to obtain target coordinates. Hold those coordinates fixed and fit the reduced equation by linear least squares."
      },
      "steps": {
        "insert": {
          "caption": ""
        },
        "linear": {
          "cut": true
        }
      }
    }
  },
  "locks": [],
  "ext": {}
};
