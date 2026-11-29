# Autoresearch report: post-event EEG model (claude-2, 2026-11-29)

Method: Karpathy's autoresearch pattern as set out in `program.md`: fixed `prepare.py`, one editable `train.py`, one deciding number (`val_auroc`), keep or discard, a log (`results.tsv`). 62 experiments plus 3 diagnostics; stopped by the rule "15 in a row with no keep" (18 in a row after experiment 44).

## The result in four sentences

1. Dev leave-one-patient-out AUROC went from **0.703 to 0.837**, LR+ from 1.79 to 3.20, events caught from 22/30 to 24/30, worst patient from 0.592 to 0.728.
2. Almost all of the real gain is **one change: causal smoothing of the score over the last 30 windows (60 s)**: +0.090, better in 5 of 6 patients.
3. The three feature changes after it (a product, a square, dropping `sef90`) add +0.044 together. They were chosen by trying about 40 options on the same six patients, so treat that part as **probably partly noise** until the two held-out patients say otherwise.
4. The final model is still a logistic regression on whitelisted transforms and a causal moving average, so it can be ported to JavaScript. `train_smoothing_only.py` (smoothing and nothing else) is the safer alternative: test both on the held-out patients and prefer the simpler one if they tie.

## Baseline and best side by side

All numbers are on the 6 dev patients, leave-one-patient-out, from `prepare.py`.

| | baseline | best (`train_best.py`) |
|---|---|---|
| val_auroc (mean of 6 patients) | 0.7032 | **0.8366** |
| lr_pos | 1.79 | **3.20** |
| events caught | 22 / 30 | **24 / 30** |
| worst patient AUROC | 0.592 | **0.728** |

Per patient AUROC:

| patient | baseline | smoothing only (K=30) | best | best minus baseline |
|---|---|---|---|---|
| chb01 | 0.592 | 0.674 | 0.758 | +0.166 |
| chb02 | 0.770 | 0.906 | 0.945 | +0.175 |
| chb05 | 0.827 | 0.791 | 0.836 | +0.009 |
| chb08 | 0.676 | 0.841 | 0.884 | +0.208 |
| chb11 | 0.595 | 0.685 | 0.728 | +0.133 |
| chb20 | 0.760 | 0.860 | 0.868 | +0.108 |

The best model is better than the baseline for all six patients. The mean difference is +0.133, the spread between patients (SD 0.07) gives a rough 95% interval of +0.06 to +0.21, and that interval treats the four kept changes as if they had been fixed in advance, which they were not.

## What the best model is

`train_best.py` = logistic regression (C = 1, balanced classes) on standardised columns of the patient-normalised features:
`rel_delta, rel_theta, rel_alpha, rel_beta, slowing_index, hjorth_mobility, hjorth_complexity, delta_asym` plus `rel_delta x rel_alpha` and `rel_alpha squared`; then a causal moving average of the score over the last 30 windows of the same recording. `sef90` is no longer used. `final_model_dev6.json` has the coefficients, scaler and threshold fitted on the six dev patients, for checking a JavaScript port (refit on your own training patients before shipping).

## The kept changes, in order

| # | change | val_auroc | gain | lr_pos | events | worst |
|---|---|---|---|---|---|---|
| 0 | baseline | 0.7032 | | 1.79 | 22/30 | 0.592 |
| 8 | causal smoothing, K = 30 (60 s) | 0.7927 | **+0.0895** | 2.33 | 20/30 | 0.674 |
| 24 | add product `rel_delta x rel_alpha` | 0.8073 | +0.0146 | 3.06 | 22/30 | 0.666 |
| 37 | drop `sef90` | 0.8243 | +0.0170 | 3.11 | 23/30 | 0.728 |
| 44 | add `rel_alpha` squared | 0.8366 | +0.0123 | 3.20 | 24/30 | 0.728 |

Per-patient AUROC change at each step (chb01, chb02, chb05, chb08, chb11, chb20):

- smoothing: +0.082, +0.136, **-0.036**, +0.165, +0.090, +0.100: a large, consistent gain; only chb05 drops.
- product: +0.084, +0.038, +0.006, **-0.028, -0.019**, +0.007: helps three patients, hurts two.
- drop `sef90`: -0.001, -0.001, +0.001, +0.040, +0.062, -0.001: the whole gain comes from two patients.
- square: +0.001, +0.002, +0.038, +0.031, 0.000, +0.002: two patients.

So the individual feature steps each help a few patients and hurt others; that is what noise plus selection looks like. Taken together, best minus smoothing-only is positive for all six patients (+0.084, +0.039, +0.045, +0.043, +0.043, +0.008), but that comparison is not independent: every one of those changes was picked because it raised the mean over these same six.

## What was checked beyond the loop

- **Is the smoothing gain an artefact of ictal windows?** A causal smoother averages the last 30 windows, which right after a seizure include ictal windows that look very abnormal. The app will not have those. I recomputed AUROC after dropping postictal windows within 60 s of the last ictal window. Baseline 0.699, smoothing only 0.801, best 0.847. The gain is **not** an ictal artefact (it is, if anything, slightly larger).
- **Diagnostics (never kept):** every pairwise product and square of the 8 features (44 columns) with strong regularisation (C = 0.01) scores 0.833, no better than the best; with weak regularisation (C = 1) it overfits to 0.762 (worst patient 0.567). So the allowed family looks exhausted at about 0.83-0.84 on these patients. The final feature set without smoothing scores 0.763, so about 0.06 of the best's gain is the features and 0.07 is the smoothing, and they add up roughly.

## What failed or did nothing

- Regularisation (C from 0.01 to 10): within +/-0.01 everywhere, before and after smoothing.
- No class weighting: slightly worse and fewer events caught (18/30 against 22/30 at baseline).
- Adding `line_length` or `log_var` (patient-normalised): neutral to harmful (0.687 to 0.806).
- Dropping `delta_asym`, `hjorth_mobility`, `rel_theta`, `rel_beta`, `hjorth_complexity`, `slowing_index` (on the final model): all within about 0.01 of the best (0.822 to 0.840); none cleared the bar.
- Other products and squares (`theta x beta`, `delta x beta`, `slowing_index x alpha`, `alpha x beta`, `mobility x complexity`, `delta x sef90`, `delta` squared, `theta x alpha`, `complexity x alpha`, squares of `slowing_index` and `hjorth_complexity`): between 0.78 and 0.84, scattered around the kept model with no consistent gain. Several individually cleared the 0.005 bar and lost the batch to a better one (marked in `results.tsv`).
- Training-only ideas: weighting postictal windows by closeness to the seizure end (0.758), training only on files that contain a seizure (0.748), dropping training windows that hit the +/-10 clip (0.802): all worse.
- Smoothing shorter than 30: monotone worse (K=5 0.749, K=10 0.768, K=20 0.786, K=30 0.793). 30 is the largest allowed; the trend was still rising, so longer smoothing might help further (not allowed by the rules).
- Not possible with this harness: `log` features (every patient-normalised column crosses zero, and the raw columns are not given to `train.py`) and ratios (the denominators cross zero). Tree, kernel and neural diagnostics need scikit-learn (see "How this was run").

## What I would try next

1. **More patients.** Everything above is six patients. Two more will not settle it; the 8 plus the others in CHB-MIT would.
2. **Nested selection**: choose the features inside each training fold, so the score is not selected on the patients it is measured on.
3. Allow smoothing longer than 60 s, and an exponential average (needs a rule change; both are still causal and easy to port).
4. A decision rule on the smoothed score that matches how the app will use it (see below).
5. Tree models as diagnostics, once scikit-learn can run, to see whether non-linear signal exists.

## Caveats (please read)

- **Noise and overfitting.** Six patients. Differences under about 0.01 AUROC are noise. I tried about 60 variants and kept four; the winner of each batch is the maximum of several noisy numbers, so the kept gains are optimistic. In the third and fourth batches six and four candidates passed the keep rule, within about 0.02 of each other (0.814 to 0.837): the plateau is the finding, the exact winner is not. The held-out result for `train_best.py` will very likely be lower than 0.837. If it is lower than for `train_smoothing_only.py`, ship that one.
- **How this was run.** The real scikit-learn could not be imported on this PC: its scipy dependency loads a DLL (`scipy.linalg._flapack`) that the machine's Application Control policy blocks. I did not try to get around the policy. I ran `prepare.py` and `train.py` **unchanged** against a small numpy-only stand-in for the few scikit-learn calls they use (`StandardScaler`, `LogisticRegression` with L2 and balanced weights, `make_pipeline`, `roc_auc_score`, `roc_curve`), written to match scikit-learn's behaviour. On the baseline it gave `val_auroc=0.7032 lr_pos=1.79 events=22/30 worst=0.592`; the expected line is `0.7033 / 1.78 / 22/30 / 0.592`. That is within the 0.001 allowed for the AUROC, and the `lr_pos` differs by 0.01 (it depends on a threshold). **Please re-run `train_best.py` and `train_smoothing_only.py` once with real scikit-learn before relying on any number here.** The virtual environment is in a temporary folder with a short path, not inside the kit folder, because the long folder path broke `pip` on Windows.
- **No leakage that I know of.** Smoothing is causal within a recording (`fid`) and uses only the score. The threshold is chosen on the training patients only (that is `prepare.py`). Training-only ideas used only training labels.
- **Patient names.** `prepare.py` prints the six dev patient names. I used none of them, and I did not look for or try to guess the two held-out patients. (I had read the project's data-fetching script earlier for another task, which lists the eight patients; nothing from it was used.)
- **Deployment.** The model is portable: standardise, linear score, two extra columns (one product, one square), causal moving average of K = 30 windows with the average restarting at the start of each recording; fewer than 30 windows are averaged as they are, as in `train.py`. **The app's current decision rule will not fit it unchanged:** it counts the share of 4-second windows flagged in the first 120 s, which assumes independent window flags. A 60-second average makes neighbouring flags strongly dependent, and the first 29 windows after the headband goes on are averaged over fewer windows, so the rule and its 50% and 25% thresholds need re-deriving if this model ships. I did not touch the engine or the app.
- **What the numbers mean for the ledger.** LR+ about 3.2 against 1.8 on dev, but with a very wide interval on six patients. Do not put 3.2 in the ledger until the held-out patients and a re-fit on all patients confirm it.

## Files

- `train_best.py`: the best model (identical to the kit's `train.py` at the end of the run).
- `train_smoothing_only.py`: the baseline plus K = 30 smoothing, nothing else (experiment 8).
- `results.tsv`: all 66 rows (baseline, 62 experiments, 3 diagnostics).
- `final_model_dev6.json`: coefficients and threshold fitted on the six dev patients, reference only.
