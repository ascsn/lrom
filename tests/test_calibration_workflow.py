"""Likelihood, data interoperability, and sampler checks."""
import numpy as np
import pytest

pd = pytest.importorskip("pandas")

from workflows.calibration.data import prepare_curated, split_by_entry, validate_points
from workflows.calibration.diagnostics import posterior_summary
from workflows.calibration.likelihood import ElasticLogLikelihood, model_predictor
from workflows.calibration.prepared import prepare_elastic_likelihood
from workflows.calibration.production import run_prepared_pocomc
from workflows.calibration.sampler import sample_elastic


@pytest.fixture
def points():
    return pd.DataFrame(dict(
        record_id=["a", "b", "a"], exfor_entry=["12345", "56789", "12345"],
        A=[40, 16, 40], Z=[20, 8, 20], energy_MeV=[9., 11., 9.],
        angle_cm_deg=[35., 68., 122.], observed=[10., 5., 3.],
        pre_compound_error_mb_sr=[1., .2, .1], compound_elastic_mb_sr=[3., 2., 1.],
    ))


def test_two_modes_match_dense_covariance(points):
    likelihood = ElasticLogLikelihood.from_points(points)
    gamma, width = .17, .084
    predicted = np.array([11., 5.1, 3.15])
    y = points.observed.to_numpy()
    c = .3 * points.compound_elastic_mb_sr.to_numpy() / y
    diag = (points.pre_compound_error_mb_sr.to_numpy() / y)**2 + gamma**2
    residual = np.log(y / predicted)
    score = 0.
    for ids in ([0, 2], [1]):
        cov = np.diag(diag[ids]) + np.outer(c[ids], c[ids]) + width**2
        chol = np.linalg.cholesky(cov)
        white = np.linalg.solve(chol, residual[ids])
        score -= .5 * (white @ white + len(ids)*np.log(2*np.pi))
        score -= np.log(np.diag(chol)).sum()
    np.testing.assert_allclose(likelihood(predicted, gamma=gamma, width=width), score, atol=1e-12)


def test_case_adapter_keeps_measured_order_and_split_is_by_entry(points):
    class Model:
        def cross_section(self, sample, angles):
            return sample["A"] + sample["Vv"] + angles / 100
    predict = model_predictor(points, lambda *case: Model(), lambda x, *case: {"Vv": x})
    np.testing.assert_allclose(predict(2), [42.35, 18.68, 43.22])
    split = split_by_entry(points, ["12345"])
    assert split["role"].tolist() == ["held-out", "training", "held-out"]
    with pytest.raises(ValueError):
        validate_points(points.assign(angle_cm_deg=[6., 181., 3.]))


def test_prepared_likelihood_matches_scalar_for_mixed_cases_and_bad_draws(points):
    from lrom import BasisConfig, MaxVol, ScatteringLROM, ScatteringProblem

    problem = ScatteringProblem(potential="real_woods_saxon", l_max=1, mesh_points=300)
    reference = problem.reference_sample
    samples = [dict(reference, A=a, Z=z, E=energy, Vv=depth)
               for a,z,energy in [(40,20,9.), (16,8,11.)] for depth in np.linspace(42., 50., 8)]
    model = ScatteringLROM(problem, BasisConfig(size=2), MaxVol(count=1),
                           packing_strategy="padded").train(problem.generate_training_data(samples))
    def model_for_case(*case):
        return model
    def local(q, *case):
        assert q[0] <= 50.0
        return {"Vv": q[0]}
    def scales(q):
        return q[1], .08

    prepared = prepare_elastic_likelihood(
        points, model_for_case, local, scales, draw_batch_size=2, model_batch_size=3,
        valid_draw=lambda q: q[0] <= 50.,
    )
    probes = np.array([[43., .1], [45., .2], [49., .13]])
    scalar = model_predictor(points, model_for_case, local)
    likelihood = ElasticLogLikelihood.from_points(points)
    curves = np.stack([scalar(q) for q in probes])
    expected = [likelihood(curve, gamma=q[1], width=.08) for q, curve in zip(probes, curves)]
    np.testing.assert_allclose(prepared.predict(probes), curves, atol=1e-10)
    np.testing.assert_allclose(prepared(probes), expected, atol=1e-10)
    mixed = np.array([[99., .2], [45., -.5], [45., .2], [np.nan, .2]])
    np.testing.assert_allclose(prepared(mixed), [-np.inf, -np.inf, expected[1], -np.inf])
    np.testing.assert_allclose(likelihood.score_batch(
        [curves[0], [0., 2., 3.]], gamma=.1, width=.08), [expected[0], -np.inf])
    assert prepared.preflight(probes, repeats=1)["max_log_likelihood_difference"] < 1e-9


def test_prepared_poco_resume_replays_the_same_posterior(tmp_path):
    poco = pytest.importorskip("pocomc")
    from importlib.metadata import version
    from scipy.stats import uniform
    from lrom.backends import get_runtime

    if version("pocomc") != "1.2.6":
        pytest.skip("Prepared state uses pocoMC 1.2.6")

    class PreparedProbe:
        backend = "cpu"
        points_digest = "fixture"
        compound_fraction = .3
        draw_batch_size = model_batch_size = 8
        runtime = get_runtime()

        def __call__(self, q):
            return -5 * ((q - .25)**2).sum(axis=-1)

        def __reduce__(self):
            raise TypeError("The live prepared score must not be pickled")

    prior = poco.Prior([uniform(-1., 2.), uniform(-1., 2.)])
    options = dict(run_identity={"model": "fixture", "parameters": ["x", "y"]},
                   seed=53, total=96, n_active=16, n_effective=32, n_prior=32,
                   n_steps=3, n_max_steps=6, precondition=False)
    baseline = run_prepared_pocomc(PreparedProbe(), prior, tmp_path / "complete", **options)
    interrupted = tmp_path / "resume"
    stage = run_prepared_pocomc(PreparedProbe(), prior, interrupted, max_stages=1, **options)
    assert stage["paused"] and stage["checkpoint"].is_file() and stage["posterior"] is None
    with pytest.raises(ValueError, match="saved manifest"):
        run_prepared_pocomc(PreparedProbe(), prior, interrupted, resume=True,
                            **dict(options, run_identity={"model": "different"}))

    class ChangedProbe(PreparedProbe):
        def __call__(self, q):
            return super().__call__(q) + 1

    with pytest.raises(AssertionError, match="Restart likelihood changed"):
        run_prepared_pocomc(ChangedProbe(), prior, interrupted, resume=True, **options)
    resumed = run_prepared_pocomc(PreparedProbe(), prior, interrupted, resume=True, **options)
    assert not resumed["paused"] and resumed["beta"] == 1 and resumed["calls"] == baseline["calls"]
    with np.load(baseline["posterior"], allow_pickle=False) as expected, \
         np.load(resumed["posterior"], allow_pickle=False) as obtained:
        for field in expected.files:
            np.testing.assert_array_equal(expected[field], obtained[field])
    resumed["posterior"].unlink()
    regenerated = run_prepared_pocomc(PreparedProbe(), prior, interrupted, resume=True, **options)
    assert regenerated["posterior"].is_file() and regenerated["calls"] == resumed["calls"]


def test_prepared_json_keeps_uncertainties_and_provenance(tmp_path):
    (tmp_path / "Ca_40.json").write_text('''[{
      "target":"Ca-40", "projectile":"neutron", "type":"ECS", "energy":10,
      "energy_units":"MeV", "x_units":"CM-degrees", "y_units":"b/sr",
      "EXFORAccessionNumber":"13245002", "data":{
        "x":[40,90], "y":[0.016,0.008], "y_err":[0.002,0.002],
        "y_measured":[0.02,0.01], "compound_elastic":[0.004,0.002],
        "y_err_before_compound":[0.001,0.001]
      }
    }]''')
    points, records = prepare_curated(tmp_path)
    assert points.point_index.tolist() == [0,1]
    assert points.observed.tolist() == [16.,8.]
    assert points.pre_compound_error_mb_sr.tolist() == [1.,1.]
    assert records.source_file.tolist() == ["Ca_40.json"]


def test_weighted_archive_summary(tmp_path):
    archive = tmp_path / "posterior.npz"
    np.savez(archive, samples=[[1.],[2.],[3.]], weights=[0,3,1],
             normalization_width=[.01,.03,.05])
    result = posterior_summary(archive)
    assert result["positive_rows"] == 2
    assert result["weight_ess"] == 1.6
    assert result["quantities"]["normalization_width"] == [.03,.03,.05]


def test_metropolis_saves_the_chain_with_rejections_and_scores(points, tmp_path):
    class Prior:
        def logpdf(self, q):
            return 0. if -1. < q[0] < 1. else -np.inf

    score = ElasticLogLikelihood.from_points(points)

    def predict(q):
        return points.observed.to_numpy() * np.exp(q[0])

    path = tmp_path / "posterior.npz"
    options = dict(sampler="metropolis", initial=[0.], proposal_scale=.4, warmup=7,
                   seed=24, total=60)
    run = sample_elastic(points, Prior(), predict, lambda q: (.08, .04), output=path, **options)
    assert 0 < run.acceptance_rate < 1
    assert np.any(np.diff(run.samples[:, 0]) == 0)
    with np.load(path, allow_pickle=False) as saved:
        np.testing.assert_array_equal(saved["samples"], run.samples)
        np.testing.assert_allclose(saved["weights"], 1/60)
        np.testing.assert_allclose(saved["log_likelihood"], [
            score(predict(q), gamma=.08, width=.04) for q in run.samples
        ])
        assert np.all(saved["log_prior"] == 0)
    repeat = sample_elastic(points, Prior(), predict, lambda q: (.08, .04),
                            output=tmp_path / "repeat.npz", **options)
    np.testing.assert_array_equal(repeat.samples, run.samples)
    with pytest.raises(ValueError, match="finite log posterior"):
        sample_elastic(points, Prior(), predict, lambda q: (.08, .04),
                       output=tmp_path / "invalid.npz", **dict(options, initial=[2.]))
