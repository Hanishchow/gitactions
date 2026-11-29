"""Write engine/eeg_golden.json: reference outputs from the Python code, so the JavaScript port can be
tested against it number for number.

Usage: python make_golden.py        (needs models/eeg_post_lr.json from train.py)
"""
import json
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt

from features import FEATURE_NAMES, window_features

ROOT = Path(__file__).resolve().parent.parent
FS = 256


def r(a, nd):
    return np.round(np.asarray(a, dtype=float), nd)


def make_windows(rng):
    t = np.arange(1024) / FS
    noise = rng.normal(0, 10, (4, 1024))
    slow = 30 * np.sin(2 * np.pi * 2 * t) + rng.normal(0, 3, (4, 1024))
    alpha = np.stack([20 * np.sin(2 * np.pi * 10 * t + k) for k in range(4)]) + rng.normal(0, 3, (4, 1024))
    mix = sum(rng.uniform(5, 25, (4, 1)) * np.sin(2 * np.pi * f * t + rng.uniform(0, 6, (4, 1))) for f in (1, 5, 11, 20))
    mix = mix + rng.normal(0, 4, (4, 1024))
    return {"noise": noise, "slow_2hz": slow, "alpha_10hz": alpha, "mixture": mix}


def main():
    rng = np.random.default_rng(7)
    out = {"fs": FS, "feature_names": FEATURE_NAMES, "windows": {}}
    for name, w in make_windows(rng).items():
        w = r(w, 4)
        f = window_features(w, FS)
        out["windows"][name] = {"data": w.tolist(), "features": {k: float(v) for k, v in f.items()}}

    # baseline statistics: median and IQR of 60 feature vectors (numpy default percentile interpolation)
    vecs = r(rng.normal(1.0, 0.5, (60, len(FEATURE_NAMES))), 6)
    out["baseline"] = {
        "vectors": [dict(zip(FEATURE_NAMES, map(float, v))) for v in vecs],
        "median": dict(zip(FEATURE_NAMES, map(float, np.median(vecs, axis=0)))),
        "iqr": dict(zip(FEATURE_NAMES, map(float, np.percentile(vecs, 75, axis=0) - np.percentile(vecs, 25, axis=0)))),
    }

    # model: probability for the mixture window against that baseline
    model = json.loads((ROOT / "models" / "eeg_post_lr.json").read_text())
    x = out["windows"]["mixture"]["features"]
    med, iqr = out["baseline"]["median"], out["baseline"]["iqr"]
    z = {k: float(np.clip((x[k] - med[k]) / max(iqr[k], 1e-6), -10, 10)) for k in FEATURE_NAMES}
    s = sum(c * (z[n] - m) / sc for n, c, m, sc in zip(model["features"], model["coef"], model["mean"], model["scale"]))
    p = 1 / (1 + np.exp(-(model["intercept"] + s)))
    out["model_check"] = {"features_in": x, "expected_probability": float(p), "expected_flag": bool(p >= model["threshold"])}

    # band-pass filter: scipy zero-phase result on a test signal (interior samples only are comparable)
    sos = butter(4, [0.5, 40], btype="band", fs=FS, output="sos")
    sig = r(np.cumsum(rng.normal(0, 1, (4, 2048)), axis=1) + 5 * np.sin(2 * np.pi * 50 * np.arange(2048) / FS), 4)
    out["filter"] = {"sos": sos.tolist(), "input": sig.tolist(), "expected": r(sosfiltfilt(sos, sig, axis=1), 5).tolist(),
                     "compare_from": 256, "compare_to": 1792}

    path = ROOT / "engine" / "eeg_golden.json"
    path.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
