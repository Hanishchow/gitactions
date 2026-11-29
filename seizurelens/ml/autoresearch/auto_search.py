"""Unattended autoresearch: a greedy search over the allowed (browser-portable) model space, same keep rule as
program.md. No agent needed, so it can run overnight on the server.

    python auto_search.py [hours]        (default budget 5 hours)

Model space: LogisticRegression on a subset of the 11 normalised columns, plus optional products and squares of
those columns, a C value, and an optional causal moving average (K windows) of the score. One pass evaluates every
single move (add/drop a column, add/drop a product or square, change C, change K) and applies the best one that
beats the current score by >= 0.005 val_auroc without dropping the worst patient by more than 0.03. Stops when no
move qualifies, after 12 passes, or when the time budget is used.
Outputs next to this file: auto_results.tsv (every evaluation), train_auto_best.py (the best model, usable by
final_eval.py; needs this file beside it), auto_report.md.
Training rows: all postictal rows plus every 8th interictal row (class_weight balanced; about 8x faster).
"""
import contextlib
import io
import itertools
import json
import sys
import time
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

import prepare

HERE = Path(__file__).resolve().parent
BASE_USE = ["rel_delta", "rel_theta", "rel_alpha", "rel_beta", "slowing_index", "hjorth_mobility",
            "hjorth_complexity", "sef90", "delta_asym"]
CFG0 = {"use": BASE_USE, "prod": [], "sq": [], "C": 1.0, "K": 1}
CS, KS = [0.01, 0.03, 0.1, 0.3, 1.0, 3.0, 10.0], [1, 3, 5, 10, 20, 30]
MIN_GAIN, MAX_DROP, MAX_PASSES, STRIDE = 0.005, 0.03, 12, 8


def smooth(scores, fid, k, lab):
    """Causal rolling mean within each file: row i averages rows i-k+1..i of the same file, SKIPPING ictal rows
    (lab == 1). That simulates a headband put on AFTER the event: the seizure itself is never recorded, so it
    must not leak into the first minutes of the post-event windows. Ictal rows keep their raw score (never scored)."""
    if k <= 1:
        return scores
    out = scores.astype(float).copy()
    for f in np.unique(fid):
        m = np.where(fid == f)[0]
        v = (lab[m] != 1).astype(float)
        cs = np.cumsum(np.insert(np.where(v > 0, scores[m], 0.0), 0, 0.0))
        cv = np.cumsum(np.insert(v, 0, 0.0))
        n = np.arange(1, len(m) + 1)
        lo = np.maximum(n - k, 0)
        cnt = cv[n] - cv[lo]
        out[m] = np.where(cnt > 0, (cs[n] - cs[lo]) / np.maximum(cnt, 1), scores[m])
    return out


def build(cfg, split):
    idx = {n: i for i, n in enumerate(prepare.FEATURES)}
    X = split["X"]
    cols = [X[:, idx[n]] for n in cfg["use"]]
    cols += [X[:, idx[a]] * X[:, idx[b]] for a, b in cfg["prod"]]
    cols += [X[:, idx[a]] ** 2 for a in cfg["sq"]]
    return np.column_stack(cols)


def make_fit_predict(cfg):
    def fit_predict(train, test):
        lab = train["lab"]
        ok = (lab == prepare.POST) | ((lab == prepare.INTER) & (np.arange(len(lab)) % STRIDE == 0))
        ok &= ~train["base"]
        Xtr = build(cfg, train)
        model = make_pipeline(StandardScaler(), LogisticRegression(C=cfg["C"], class_weight="balanced", max_iter=3000))
        model.fit(Xtr[ok], (lab[ok] == prepare.POST).astype(int))
        return (smooth(model.decision_function(Xtr), train["fid"], cfg["K"], train["lab"]),
                smooth(model.decision_function(build(cfg, test)), test["fid"], cfg["K"], test["lab"]))
    return fit_predict


def score(cfg, data):
    with contextlib.redirect_stdout(io.StringIO()):
        return prepare.run(make_fit_predict(cfg), data)


def moves(cfg):
    out = []
    for n in prepare.FEATURES:
        if n in cfg["use"]:
            if len(cfg["use"]) > 3:
                out.append((f"drop {n}", {**cfg, "use": [u for u in cfg["use"] if u != n],
                                          "prod": [p for p in cfg["prod"] if n not in p],
                                          "sq": [s for s in cfg["sq"] if s != n]}))
        else:
            out.append((f"add {n}", {**cfg, "use": cfg["use"] + [n]}))
    for a, b in itertools.combinations(cfg["use"], 2):
        has = [a, b] in cfg["prod"]
        out.append((f"{'drop' if has else 'add'} product {a}*{b}",
                    {**cfg, "prod": [p for p in cfg["prod"] if p != [a, b]] if has else cfg["prod"] + [[a, b]]}))
    for a in cfg["use"]:
        has = a in cfg["sq"]
        out.append((f"{'drop' if has else 'add'} square {a}",
                    {**cfg, "sq": [s for s in cfg["sq"] if s != a] if has else cfg["sq"] + [a]}))
    out += [(f"C={c}", {**cfg, "C": c}) for c in CS if c != cfg["C"]]
    out += [(f"K={k}", {**cfg, "K": k}) for k in KS if k != cfg["K"]]
    return out


def write_best(cfg):
    (HERE / "train_auto_best.py").write_text(
        '"""Best model found by auto_search.py. Needs auto_search.py and prepare.py in the same folder."""\n'
        "from auto_search import make_fit_predict\n\n"
        f"CFG = {json.dumps(cfg)}\n"
        "fit_predict = make_fit_predict(CFG)\n")


def main():
    t_end = time.time() + float(sys.argv[1] if len(sys.argv) > 1 else 5) * 3600
    data = prepare.load()
    log = open(HERE / "auto_results.tsv", "w")
    log.write("pass\tmove\tval_auroc\tlr_pos\tevents\tworst\tstatus\n")

    def row(p, name, r, status):
        log.write(f"{p}\t{name}\t{r['val_auroc']:.4f}\t{r['lr_pos']:.2f}\t{r['caught']}/{r['events']}\t"
                  f"{r['worst']:.3f}\t{status}\n")
        log.flush()

    cfg, best = CFG0, score(CFG0, data)
    base = best
    row(0, "baseline", best, "start")
    write_best(cfg)
    kept, evals = [], 1
    for p in range(1, MAX_PASSES + 1):
        cands = []
        for name, c in moves(cfg):
            if time.time() > t_end:
                break
            r = score(c, data)
            evals += 1
            row(p, name, r, "tried")
            cands.append((r["val_auroc"], name, c, r))
        ok = [x for x in cands if x[0] >= best["val_auroc"] + MIN_GAIN and x[3]["worst"] >= best["worst"] - MAX_DROP]
        if not ok:
            break
        v, name, cfg, best = max(ok, key=lambda x: x[0])
        kept.append((p, name, best))
        row(p, name, best, "KEEP")
        write_best(cfg)
        if time.time() > t_end:
            break
    lines = [f"# auto_search report", "", f"{evals} evaluations, {len(kept)} moves kept.", "",
             f"Baseline: val_auroc {base['val_auroc']:.4f}, lr_pos {base['lr_pos']:.2f}, "
             f"events {base['caught']}/{base['events']}, worst {base['worst']:.3f}",
             f"Best:     val_auroc {best['val_auroc']:.4f}, lr_pos {best['lr_pos']:.2f}, "
             f"events {best['caught']}/{best['events']}, worst {best['worst']:.3f}", "",
             "Kept moves, in order:"] + [f"- pass {p}: {n} -> {r['val_auroc']:.4f}" for p, n, r in kept] + [
             "", f"Final config: {json.dumps(cfg)}", "",
             "Caution: every kept move overfits the development patients a little. Judge the result with "
             "final_eval.py on the held-out patients, not with these numbers."]
    (HERE / "auto_report.md").write_text("\n".join(lines))
    print("\n".join(lines))


if __name__ == "__main__":
    main()
