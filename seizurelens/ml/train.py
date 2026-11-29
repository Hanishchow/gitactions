"""Train and test the post-event EEG slowing detector, leave-one-patient-out.

Data: <root>/data/eeg4/<patient>/*.npz made by fetch_data.py (4 headband-style channels, 256 Hz).
Window labels (centre of a 4 s window, 2 s step):
    1 ictal        inside a seizure
    2 postictal    0-5 min after a seizure ends
    0 interictal   more than 30 min after the last seizure and more than 5 min before the next
   -1 excluded     the transition zones in between (ambiguous)
Tasks: "post" = postictal vs interictal (what the app needs), "ictal" = ictal vs interictal.
Outputs: models/eeg_post_lr.json (browser-ready logistic regression), reports/eeg_metrics.json.
"""
import argparse
import json
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfiltfilt
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, roc_auc_score, roc_curve
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from features import FEATURE_NAMES, window_features, windows

ROOT = Path(__file__).resolve().parent.parent
WIN_S, STEP_S = 4.0, 2.0
PRE_GAP_S, POST_S, QUIET_S = 300, 300, 1800
FEATURE_SETS = {
    "all": FEATURE_NAMES,
    "relative": [n for n in FEATURE_NAMES if n not in ("line_length", "log_var")],  # no raw amplitude
}
TASKS = {"post": (2, 0), "ictal": (1, 0)}  # (positive label, negative label)


def label_windows(centers, seizures, post_s=POST_S):
    c = np.asarray(centers, dtype=float)
    lab = np.zeros(len(c), dtype=int)
    for s, e in seizures:
        lab[(c >= s - PRE_GAP_S) & (c < e + QUIET_S)] = -1
    for s, e in seizures:
        lab[(c >= e) & (c < e + post_s)] = 2
    for s, e in seizures:
        lab[(c >= s - PRE_GAP_S) & (c < s)] = -1
        lab[(c >= s) & (c <= e)] = 1
    return lab


def segment_ids(centers, seizures, post_s=POST_S):
    """Which seizure's postictal period each window belongs to (-1 = none)."""
    c = np.asarray(centers, dtype=float)
    seg = np.full(len(c), -1)
    for k, (s, e) in enumerate(seizures):
        seg[(c >= e) & (c < e + post_s)] = k
    return seg


def file_features(args):
    # post_s travels in the arguments: Python 3.14 starts workers with "forkserver", which re-imports
    # this module, so a module-level setting changed in main() would not reach them.
    idx, path, post_s = args
    d = np.load(path)
    fs = float(d["fs"])
    seizures = [tuple(map(int, s)) for s in d["seizures"]]
    sos = butter(4, [0.5, 40], btype="band", fs=fs, output="sos")
    x = sosfiltfilt(sos, d["x"].astype(np.float64), axis=1)
    feats, centers = [], []
    for start, w in windows(x, fs, WIN_S, STEP_S):
        f = window_features(w, fs)
        feats.append([f[n] for n in FEATURE_NAMES])
        centers.append(start / fs + WIN_S / 2)
    centers = np.array(centers)
    lab = label_windows(centers, seizures, post_s)
    sid = segment_ids(centers, seizures, post_s)
    seg = np.where(sid >= 0, idx * 10 + sid, -1)
    n = len(centers)
    return (np.array(feats), lab, seg, np.full(n, Path(path).parent.name), centers,
            np.full(n, len(seizures) == 0), np.full(n, idx))


def baseline_mask(pat, ctr, clean, fid, minutes, lab=None):
    """Each patient's calm baseline: the first minutes of their first seizure-free file. A patient with no
    seizure-free file falls back to their first interictal windows (lab == 0: far from any seizure). A patient
    with neither gets no baseline at all and must be dropped by the caller (see patients_without_baseline)."""
    base = np.zeros(len(pat), dtype=bool)
    for p in sorted(set(pat)):
        m = (pat == p) & clean
        if m.any():
            base |= m & (fid == fid[m].min()) & (ctr < minutes * 60)
        elif lab is not None:
            rows = np.where((pat == p) & (lab == 0))[0]
            base[rows[: int(minutes * 30)]] = True  # 30 windows per minute at the 2 s step
    return base


def patients_without_baseline(pat, base):
    return [p for p in sorted(set(pat)) if not base[pat == p].any()]


def baseline_normalise(X, pat, base):
    """Per patient: (x - median of baseline) / IQR of baseline, clipped to +/-10."""
    out = np.empty_like(X)
    for p in set(pat):
        m = pat == p
        b = X[m & base]
        med = np.median(b, axis=0)
        iqr = np.percentile(b, 75, axis=0) - np.percentile(b, 25, axis=0)
        out[m] = np.clip((X[m] - med) / np.maximum(iqr, 1e-6), -10, 10)
    return out


def build_dataset(data_dir, workers, post_s=POST_S):
    files = sorted(Path(data_dir).glob("chb*/*.npz"))
    with Pool(workers) as pool:
        parts = pool.map(file_features, [(i, f, post_s) for i, f in enumerate(files)])
    return [np.concatenate(p) for p in zip(*parts)], files


def make_lr():
    return make_pipeline(StandardScaler(), LogisticRegression(class_weight="balanced", max_iter=2000))


def make_hgb():
    return HistGradientBoostingClassifier(max_depth=3, max_iter=150, class_weight="balanced", random_state=0)


def best_threshold(y, s):
    fpr, tpr, thr = roc_curve(y, s)
    return float(thr[np.argmax(tpr - fpr)])


def lopo(X, lab, seg, pat, cols, factory, task, base):
    pos, neg = TASKS[task]
    keep = np.isin(lab, [pos, neg]) & ~base  # baseline windows are only used to normalise
    y_all = (lab == pos).astype(int)
    rows = []
    for p in sorted(set(pat)):
        te = keep & (pat == p)
        tr = keep & (pat != p)
        if y_all[te].sum() == 0 or (y_all[te] == 0).sum() == 0:
            continue
        model = factory().fit(X[tr][:, cols], y_all[tr])
        thr = best_threshold(y_all[tr], model.predict_proba(X[tr][:, cols])[:, 1])
        s = model.predict_proba(X[te][:, cols])[:, 1]
        flag, y = s >= thr, y_all[te]
        ev = [flag[seg[te] == k].mean() >= 0.5 for k in set(seg[te]) if k >= 0] if task == "post" else []
        rows.append({
            "patient": p, "auroc": roc_auc_score(y, s), "ap": average_precision_score(y, s),
            "tp": int((flag & (y == 1)).sum()), "fn": int((~flag & (y == 1)).sum()),
            "fp": int((flag & (y == 0)).sum()), "tn": int((~flag & (y == 0)).sum()),
            "events": len(ev), "events_detected": int(sum(ev)), "n_pos": int(y.sum()), "n_neg": int((y == 0).sum()),
        })
    return rows


def pooled(rows):
    tp, fn, fp, tn = (sum(r[k] for r in rows) for k in ("tp", "fn", "fp", "tn"))
    return tp / (tp + fn), tn / (tn + fp)


def lr_from_rows(rows, n_boot=2000, seed=0):
    """Likelihood ratios with a 95% interval from bootstrapping patients (0.5 added to cells)."""
    rng = np.random.default_rng(seed)
    out = {"lr_pos": [], "lr_neg": []}
    for _ in range(n_boot):
        b = [rows[i] for i in rng.integers(0, len(rows), len(rows))]
        c = {k: sum(r[k] for r in b) + 0.5 for k in ("tp", "fn", "fp", "tn")}
        sens, spec = c["tp"] / (c["tp"] + c["fn"]), c["tn"] / (c["tn"] + c["fp"])
        out["lr_pos"].append(sens / (1 - spec))
        out["lr_neg"].append((1 - sens) / spec)
    sens, spec = pooled(rows)
    return {
        "sens": sens, "spec": spec,
        "lr_pos": sens / max(1 - spec, 1e-9), "lr_pos_ci": np.percentile(out["lr_pos"], [2.5, 97.5]).tolist(),
        "lr_neg": (1 - sens) / spec, "lr_neg_ci": np.percentile(out["lr_neg"], [2.5, 97.5]).tolist(),
    }


def summarize(rows):
    au = [r["auroc"] for r in rows]
    ev, evd = sum(r["events"] for r in rows), sum(r["events_detected"] for r in rows)
    return {"patients": len(rows), "auroc_mean": float(np.mean(au)), "auroc_sd": float(np.std(au)),
            "auroc_min": float(np.min(au)), "events": ev, "events_detected": evd, **lr_from_rows(rows), "per_patient": rows}


def export_lr(X, lab, base, cols, names, task, path, summary, norm, baseline_min):
    pos, neg = TASKS[task]
    keep = np.isin(lab, [pos, neg]) & ~base
    y = (lab[keep] == pos).astype(int)
    model = make_lr().fit(X[keep][:, cols], y)
    sc, lr = model.named_steps["standardscaler"], model.named_steps["logisticregression"]
    thr = best_threshold(y, model.predict_proba(X[keep][:, cols])[:, 1])
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({
        "task": task, "features": names, "mean": sc.mean_.tolist(), "scale": sc.scale_.tolist(),
        "coef": lr.coef_[0].tolist(), "intercept": float(lr.intercept_[0]), "threshold": thr,
        "normalisation": {
            "mode": norm,
            "how": ("none" if norm == "none" else
                    f"first x'[i] = clip((x[i] - median_i) / iqr_i, -10, 10), where median_i and iqr_i (75th minus 25th "
                    f"percentile, at least 1e-6) come from this person's own calm resting EEG of at least {baseline_min} minutes"),
        },
        "how": "p = sigmoid(intercept + sum(coef[i] * (x'[i] - mean[i]) / scale[i])); flag if p >= threshold",
        "window": {"seconds": WIN_S, "step_seconds": STEP_S, "fs": 256, "bandpass_hz": [0.5, 40],
                   "channels": ["FP1-F7", "F7-T7", "FP2-F8", "F8-T8"]},
        "leave_one_patient_out": {k: v for k, v in summary.items() if k != "per_patient"},
        "trained_on": "CHB-MIT epileptic EEG only; no PNES recordings exist in it.",
    }, indent=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--post-s", type=int, default=POST_S, help="seconds after a seizure that count as postictal")
    ap.add_argument("--out-suffix", default="", help="appended to output file names, e.g. _120s")
    ap.add_argument("--tasks", default="post,ictal", help="comma list of: post, ictal")
    ap.add_argument("--models", default="logreg,hgb", help="comma list of: logreg, hgb")
    ap.add_argument("--data", default=str(ROOT / "data" / "eeg4"))
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--baseline-min", type=float, default=5.0, help="minutes of calm baseline per patient")
    args = ap.parse_args()

    (X0, lab, seg, pat, ctr, clean, fid), files = build_dataset(args.data, args.workers, args.post_s)
    pat = pat.astype(str)
    base = baseline_mask(pat, ctr, clean, fid, args.baseline_min, lab)
    bad = patients_without_baseline(pat, base)
    if bad:
        print(f"WARNING: dropping patients with no baseline at all: {bad}", flush=True)
        keep = ~np.isin(pat, bad)
        X0, lab, seg, pat, ctr, clean, fid, base = (a[keep] for a in (X0, lab, seg, pat, ctr, clean, fid, base))
    inputs = {"none": X0, "baseline": baseline_normalise(X0, pat, base)}
    counts = {n: int((lab == v).sum()) for n, v in (("interictal", 0), ("ictal", 1), ("postictal", 2), ("excluded", -1))}
    print(f"{len(files)} files, {len(X0)} windows, patients={sorted(set(pat))}, baseline windows={int(base.sum())}\n"
          f"window labels: {counts}", flush=True)

    results = {"windows": counts, "baseline_minutes": args.baseline_min, "runs": {}}
    for task in [t for t in TASKS if t in args.tasks.split(",")]:
        for fs_name, names in FEATURE_SETS.items():
            cols = [FEATURE_NAMES.index(n) for n in names]
            for norm, X in inputs.items():
                for m_name, factory in [(n, f) for n, f in (("logreg", make_lr), ("hgb", make_hgb)) if n in args.models.split(",")]:
                    s = summarize(lopo(X, lab, seg, pat, cols, factory, task, base))
                    results["runs"][f"{task}/{fs_name}/{norm}/{m_name}"] = s
                    print(f"{task:5s} {fs_name:8s} {norm:8s} {m_name:6s} AUROC {s['auroc_mean']:.3f} +/- {s['auroc_sd']:.3f} "
                          f"(min {s['auroc_min']:.3f}) sens {s['sens']:.2f} spec {s['spec']:.2f} "
                          f"events {s['events_detected']}/{s['events']}", flush=True)

    best = max((k for k in results["runs"] if k.startswith("post/") and k.endswith("/logreg")),
               key=lambda k: results["runs"][k]["auroc_mean"])
    _, fs_name, norm, _ = best.split("/")
    cols = [FEATURE_NAMES.index(n) for n in FEATURE_SETS[fs_name]]
    model_path = ROOT / "models" / f"eeg_post_lr{args.out_suffix}.json"
    export_lr(inputs[norm], lab, base, cols, FEATURE_SETS[fs_name], "post", model_path,
              results["runs"][best], norm, args.baseline_min)
    results["exported"] = best
    results["post_seconds"] = args.post_s
    (ROOT / "reports").mkdir(exist_ok=True)
    (ROOT / "reports" / f"eeg_metrics{args.out_suffix}.json").write_text(json.dumps(results, indent=1))
    print(f"exported {best} -> {model_path.relative_to(ROOT)}", flush=True)


if __name__ == "__main__":
    main()
