import numpy as np
import pytest

from features import CHANNELS, FEATURE_NAMES, FS, window_features, windows

RNG = np.random.default_rng(0)


def sine_window(freq, seconds=4.0, amp=10.0, noise=0.05):
    t = np.arange(int(seconds * FS)) / FS
    x = amp * np.sin(2 * np.pi * freq * t)
    return x[None, :] + noise * RNG.standard_normal((len(CHANNELS), t.size))


def test_delta_sine_slows():
    f = window_features(sine_window(2.0))
    assert f["slowing_index"] > 5
    assert f["rel_delta"] > 0.8


def test_alpha_sine_is_fast():
    f = window_features(sine_window(10.0))
    assert f["slowing_index"] < 0.2
    assert f["rel_alpha"] > 0.8


def test_relative_powers_scale_invariant():
    w = sine_window(6.0)
    a = window_features(w)
    b = window_features(7 * w)
    for name in ("rel_delta", "rel_theta", "rel_alpha", "rel_beta"):
        assert abs(a[name] - b[name]) < 1e-6


def test_line_length_scales_linearly():
    w = sine_window(5.0)
    a = window_features(w)["line_length"]
    b = window_features(3 * w)["line_length"]
    assert np.isclose(b, 3 * a, rtol=1e-6)


def test_relative_powers_bounded():
    f = window_features(RNG.standard_normal((4, 4 * FS)))
    rel = [f[n] for n in ("rel_delta", "rel_theta", "rel_alpha", "rel_beta")]
    assert all(v >= 0 for v in rel)
    assert sum(rel) <= 1.0


def test_white_noise_sef90():
    f = window_features(RNG.standard_normal((4, 4 * FS)))
    assert 20 <= f["sef90"] <= 30


def test_delta_asymmetry():
    w = sine_window(2.0)
    w[2:] = 0.05 * RNG.standard_normal((2, w.shape[1]))
    assert window_features(w)["delta_asym"] > 0


def test_invalid_inputs_raise():
    good = RNG.standard_normal((4, 4 * FS))
    with pytest.raises(ValueError):
        window_features(good[:3])
    with pytest.raises(ValueError):
        window_features(good[:, : 2 * FS - 1])
    bad = good.copy()
    bad[0, 0] = np.nan
    with pytest.raises(ValueError):
        window_features(bad)


def test_windows():
    x = RNG.standard_normal((4, 10 * FS))
    out = list(windows(x, FS, 4.0, 2.0))
    assert len(out) == 4
    assert [start for start, _ in out] == [0, 512, 1024, 1536]
    assert all(w.shape == (4, 4 * FS) for _, w in out)


def test_feature_names_match_keys():
    f = window_features(RNG.standard_normal((4, 4 * FS)))
    assert list(f) == FEATURE_NAMES
