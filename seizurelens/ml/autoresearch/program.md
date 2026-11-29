# autoresearch: improve the SeizureLens post-event EEG model

The method is Andrej Karpathy's **autoresearch** (github.com/karpathy/autoresearch; read its `README.md` and `program.md` first): one fixed evaluation file, **one file the agent edits**, one number that decides keep or discard, a log, and a loop. We reuse the idea, not the files (that repo has no licence).

## Why
The EEG step is the weakest evidence in SeizureLens: a likelihood ratio of about 2 (AUROC 0.73). Experiments take about a second here, so you can run dozens. The goal is a better, still honest, still browser-portable model.

## The kit (in this folder)
- `prepare.py`: **fixed**. Loads the data, normalises each patient against their own 5-minute calm baseline, runs leave-one-patient-out over **6 dev patients**, prints one summary line. Read its header for the columns. **Do not edit it.**
- `train.py`: **the only file you edit.** It holds the features, the model and an optional causal smoothing. `python train.py` runs one experiment.
- `autoresearch_dev.npz`: the data (window features and labels; no raw EEG). Two other patients are held out by the owner and are not here.
- `program.md`: this file.

## Setup
1. Make a virtual environment inside this folder and install only `numpy`, `scipy`, `scikit-learn` (`python -m venv .venv`, activate it, `pip install numpy scipy scikit-learn`). Nothing else may be installed. This is part of the task.
2. Run `python train.py`. Expected baseline: `val_auroc=0.7033 lr_pos=1.78 events=22/30 worst=0.592`. If yours differs by more than 0.001, stop and report it.
3. Create `best/train.py` (a copy of the baseline) and `results.tsv` with the header `experiment	val_auroc	lr_pos	events	worst	status	description` and the baseline as experiment 0.

## The loop
Repeat:
1. Read `results.tsv` and `train.py`. Choose **one** idea.
2. Edit `train.py`. Run `python train.py > run.log 2>&1`. (Seconds. Kill it after 3 minutes and log `crash`.)
3. Read the last line of `run.log`.
4. **Keep** if `val_auroc` beats the best so far by at least **0.005** and `worst` is not more than 0.03 below the best `worst`. A tie goes to the simpler `train.py`. Keeping = copy `train.py` to `best/train.py`. **Otherwise discard**: copy `best/train.py` back over `train.py`.
5. Append a line to `results.tsv` (`keep`, `discard` or `crash`, plus a plain description of the idea).

Stop after **80 experiments**, or after 15 in a row with no keep, then write the report. Do not ask for permission to continue between experiments.

## Hard rules
- Edit only `train.py`. Never edit `prepare.py` or the data. No network. Read no other project files.
- **No leakage.** Nothing from the test patient may influence training. You are not given patient names; do not try to recover them or special-case anyone. Smoothing must be **causal** (row `i` may use only rows `i-k+1..i` of the same file, `fid`) and must **skip ictal rows** (`lab == 1`): the headband goes on after the event, so the seizure itself is never recorded. `train.py` already has `smooth(scores, fid, k, lab)` doing exactly this; keep it that way. Without this rule a smoothing window leaks seizure-time signal into the first minutes after the seizure and inflates the score.
- **Must stay deployable in the browser.** The best model must be a `LogisticRegression` on features built **only** from: the raw columns; `log` of a positive column; a ratio or a product of two columns; a square; plus an optional causal moving average of the decision score with `K <= 30`. Trees, kernels, neural networks, KNN: allowed **only as diagnostics** (to see whether more signal exists). Log them as `diagnostic` and never keep them as the best.
- Honesty about noise: with 6 patients, differences under about 0.01 AUROC are noise, and every kept change overfits the dev patients a little. The owner will test your final `train_best.py` once on 2 patients you never see. Do not try to guess or approximate them.

## Ideas to try (not exhaustive)
Feature subsets; adding `line_length` and `log_var` (they are patient-normalised now); log of the power ratios; ratio features (delta over theta, beta over alpha); products with `slowing_index`; `C` from 0.01 to 100; class weights; causal smoothing `K` of 3, 5, 10, 20, 30; dropping noisy windows; sample weighting by `ctr`; training only on windows from files that contain a seizure.

## Report (when you stop)
Write `autoresearch-report.md`: baseline and best side by side (all four metrics and the per-patient AUROCs); the kept changes in order with the gain of each; what you tried that failed; what you would try next; caveats (noise, 6 patients, overfitting). Also keep `results.tsv` and `best/train.py` (send it as `train_best.py`).

## Send back (an auto-integrator on the main PC reads this)
`tailscale file cp train_best.py results.tsv autoresearch-report.md PLACEMENT-autoresearch.txt chows:` with **PLACEMENT last**, containing:
```
train_best.py -> ml/autoresearch/results/train_best.py
results.tsv -> ml/autoresearch/results/results.tsv
autoresearch-report.md -> ml/autoresearch/results/autoresearch-report.md
```
The integrator refuses code containing `subprocess`, `os.system`, `eval`, shell commands or network calls: keep `train_best.py` plain.
