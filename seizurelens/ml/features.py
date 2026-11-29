"""EEG features for post-seizure slowing detection."""

import numpy as np
from scipy.signal import welch

CHANNELS = ["FP1-F7", "F7-T7", "FP2-F8", "F8-T8"]
FS = 256
BANDS = {"delta": (0.5, 4), "theta": (4, 8), "alpha": (8, 13), "beta": (13, 30)}

FEATURE_NAMES = [
    "rel_delta", "rel_theta", "rel_alpha", "rel_beta",
    "slowing_index", "line_length", "log_var",
    "hjorth_mobility", "hjorth_complexity", "sef90", "delta_asym",
]

EPS = 1e-12


def windows(x, fs=FS, win_s=4.0, step_s=2.0):
    """Yield (start_sample, window) for a (n_ch, n) array. Drop a partial tail."""
    x = np.asarray(x)
    win = int(round(win_s * fs))
    step = int(round(step_s * fs))
    for start in range(0, x.shape[-1] - win + 1, step):
        yield start, x[..., start:start + win]


def _band_power(freqs, psd, lo, hi):
    mask = (freqs >= lo) & (freqs < hi)
    return psd[..., mask].sum(axis=-1)


def window_features(w, fs=FS):
    """Features for one window of shape (4, n)."""
    w = np.asarray(w, dtype=float)
    if w.ndim != 2 or w.shape[0] != len(CHANNELS):
        raise ValueError(f"expected a 2-D array with {len(CHANNELS)} rows")
    if w.shape[1] < 2 * fs:
        raise ValueError(f"window needs at least {2 * fs} samples")
    if not np.all(np.isfinite(w)):
        raise ValueError("window contains NaN or inf")

    nperseg = 2 * fs
    freqs, psd = welch(w, fs=fs, window="hann", nperseg=nperseg,
                       noverlap=nperseg // 2, axis=-1)

    total = psd[:, (freqs >= 0.5) & (freqs <= 30.0)].sum(axis=-1)
    rel = {name: _band_power(freqs, psd, lo, hi) / (total + EPS)
           for name, (lo, hi) in BANDS.items()}
    r = {name: float(np.mean(v)) for name, v in rel.items()}

    d1 = np.diff(w, axis=-1)
    var0 = np.var(w, axis=-1)
    var1 = np.var(d1, axis=-1)
    mobility = np.sqrt(var1 / (var0 + EPS))
    mobility_d1 = np.sqrt(np.var(np.diff(d1, axis=-1), axis=-1) / (var1 + EPS))

    mean_psd = psd.mean(axis=0)
    f = freqs[(freqs >= 0.5) & (freqs <= 30.0)]
    p = mean_psd[(freqs >= 0.5) & (freqs <= 30.0)]
    cum = np.cumsum(p)
    sef90 = float(f[min(int(np.searchsorted(cum, 0.9 * cum[-1])), f.size - 1)])

    left = float(np.mean(rel["delta"][:2]))
    right = float(np.mean(rel["delta"][2:]))

    return {
        "rel_delta": r["delta"],
        "rel_theta": r["theta"],
        "rel_alpha": r["alpha"],
        "rel_beta": r["beta"],
        "slowing_index": (r["delta"] + r["theta"]) / (r["alpha"] + r["beta"] + EPS),
        "line_length": float(np.mean(np.abs(d1).mean(axis=-1))),
        "log_var": float(np.mean(np.log(var0 + EPS))),
        "hjorth_mobility": float(np.mean(mobility)),
        "hjorth_complexity": float(np.mean(mobility_d1 / (mobility + EPS))),
        "sef90": sef90,
        "delta_asym": (left - right) / (left + right + EPS),
    }
