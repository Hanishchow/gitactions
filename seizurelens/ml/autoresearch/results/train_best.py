"""THE FILE THE AGENT EDITS. Baseline = the model that ships today (logistic regression, 9 relative features).

One experiment = change something here, run `python train.py`, read the last line.
Everything below is fair game EXCEPT the deployability rules in program.md (the winner must be portable to
JavaScript: a logistic regression over a whitelist of simple feature transforms, plus an optional CAUSAL smoothing).
"""
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

import prepare

USE = ["rel_delta", "rel_theta", "rel_alpha", "rel_beta", "slowing_index", "hjorth_mobility", "hjorth_complexity",
       "delta_asym"]
C = 1.0
SMOOTH_K = 30  # causal moving average of the score over the last K windows of the same file (1 = none)


def features(split):
    """Return the (N, d) feature matrix for a split. Add transforms here (log, ratio, product)."""
    idx = [prepare.FEATURES.index(n) for n in USE]
    col = lambda n: split["X"][:, prepare.FEATURES.index(n)]
    return np.column_stack([split["X"][:, idx], col("rel_delta") * col("rel_alpha"), col("rel_alpha") ** 2])


def smooth(scores, fid, k):
    """Causal rolling mean within each file: row i averages rows i-k+1..i of the same file."""
    if k <= 1:
        return scores
    out = np.empty_like(scores)
    for f in np.unique(fid):
        m = np.where(fid == f)[0]
        c = np.cumsum(np.insert(scores[m], 0, 0.0))
        n = np.arange(1, len(m) + 1)
        lo = np.maximum(n - k, 0)
        out[m] = (c[n] - c[lo]) / (n - lo)
    return out


def fit_predict(train, test):
    keep = np.isin(train["lab"], [prepare.INTER, prepare.POST]) & ~train["base"]
    y = (train["lab"][keep] == prepare.POST).astype(int)
    model = make_pipeline(StandardScaler(), LogisticRegression(C=C, class_weight="balanced", max_iter=2000))
    model.fit(features(train)[keep], y)
    s_tr = smooth(model.decision_function(features(train)), train["fid"], SMOOTH_K)
    s_te = smooth(model.decision_function(features(test)), test["fid"], SMOOTH_K)
    return s_tr, s_te


if __name__ == "__main__":
    prepare.run(fit_predict)
