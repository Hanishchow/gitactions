# Review of the EEG figure and the event-level audit (messi10 / claude-2)

**Follow-up:** This is a historical review of the figure at commit `3074a4e`. Its original figure has since been replaced by a patient-level exploratory plot. The previously reported baseline and candidate values were checked against `night.log` on celure; the two experiments used different event-window definitions and the four candidate holdouts have already been inspected, so they are not a fresh test set.

Status: exploratory research review, 30 November 2026. Reply to `seizurelens-claude-eeg-handoff.txt` (arrived 00:18 local). **The EEG stays experimental, outside the epilepsy-versus-PNES probability, and has not been validated on PNES.** Nothing here trains, tunes or touches held-out data: the analysis uses only the aggregate counts in `reports/eeg_event_audit_dev19.json` (public CHB-MIT subject identifiers and counts, no EEG, no patient data).

Reviewed at `main` 3074a4e (2026-11-29 18:39 UTC): `reports/eeg-validation.png` (byte-identical to the file received over Tailscale, SHA-256 F9507B70...318876), `reports/eeg_event_audit_dev19.json`, `reports/eeg_synchronization_audit.md`, `ml/event_audit.py`, `ml/autoresearch/{prepare,make_cache,final_eval}.py`, `ml/night_run.sh`, `reports/eeg_metrics*.json`.

## 1. What I could and could not check

| Item in the figure | Checked against | Result |
|---|---|---|
| Right panel: 100 post-event spans, 76 / 13 / 11 present / borderline / absent | audit JSON, delay 0, recomputed from the 19 per-patient rows | **Exact.** 76 + 13 + 11 = 100 |
| Right panel: 3,939 interictal spans, 1,846 / 881 / 1,212 (46.9% / 22.4% / 30.8%) | same | **Exact.** The counts are the same at every delay (controls do not depend on delay) |
| "19 development patients", "zero-delay event rule, patient-separated refits" | JSON (`patients: 19`) and `event_audit.py` (leave-one-patient-out refit, `DELAYS = 0..180`) | Consistent |
| Left panel: 4 held-out patients, mean AUROC 0.641 against 0.721, periods caught 20/26 against 14/26 | `eeg_synchronization_audit.md`, line 9; the per-patient figures sum to those totals (6+6+3+5 = 20, 6+6+1+1 = 14, 6+6+7+7 = 26; means 0.64125 and 0.72125) | **Arithmetic consistent. The per-patient values themselves cannot be verified from the repository**: they come from `night.log` (stage `final-heldout`) on the celure server, which is not in the repo, and `train_auto_best.py` (the "search candidate") is not in the repo either. I had no access to celure or to `heldout.npz` |
| Some left-panel values equal values elsewhere in the old metrics files (CHB10 0.929, CHB23 0.839 against chb01's 0.9293 and 0.8394 in `eeg_metrics*.json`) | the matching rows are chb01 in other configurations | Most likely chance: the old files hold about 190 AUROC values, so about 0.4 chance matches are expected per figure value. Not evidence of an error, but worth confirming against `night.log` |

## 2. Event-level results, recomputed independently

Method: `ml/eeg_event_review.mjs` re-pools the per-patient counts, re-applies the same +0.5 correction as `event_audit.py`, and runs its own patient-cluster bootstrap (10,000 draws, a different random generator from numpy), a leave-one-patient-out jackknife, and a per-patient paired comparison (the patient is the unit; controls are repeated spans from the same patients). Pooled counts and point estimates reproduce the file **exactly** at all five delays; my bootstrap intervals agree with the file's to within 0.02 to 0.03.

| Headband on after | Post-event spans (present / borderline / absent) | "Present" ratio (95%) | "Absent" ratio (95%) | Patients with a higher "present" rate after the event than in calm EEG | Mean paired difference (95%) | Exact sign test p | Wilcoxon p |
|---|---|---|---|---|---|---|---|
| 0 s | 100: 76 / 13 / 11 | 1.62 (1.14-2.74) | 0.37 (0.08-0.88) | 17 of 19 | +36.7 points (19.1 to 54.0) | 0.001 | 0.001 |
| 30 s | 99: 73 / 16 / 10 | 1.57 (1.13-2.63) | 0.34 (0.09-0.73) | 17 of 19 | +34.1 (17.5 to 51.3) | 0.001 | 0.001 |
| 60 s | 96: 68 / 19 / 9 | 1.51 (1.10-2.53) | 0.32 (0.07-0.71) | 17 of 19 | +31.4 (16.4 to 47.2) | 0.001 | 0.001 |
| 120 s | 94: 60 / 18 / 16 | 1.36 (0.98-2.31) | 0.56 (0.23-1.11) | 16 of 19 | +26.1 (8.5 to 44.5) | 0.004 | 0.011 |
| 180 s | 94: 53 / 23 / 18 | 1.20 (0.88-2.01) | 0.63 (0.33-1.15) | 15 of 19 | +19.0 (2.0 to 35.9) | 0.019 | 0.045 |

Calm spans: 3,939 (1,846 / 881 / 1,212) at every delay. The p-values are descriptive: the delays share the same patients and controls, and the rule's thresholds were not chosen independently.

Reading: **in nearly every patient the rule fires more often after a seizure than in calm EEG** (17 of 19 at zero delay), so the signal is real in this development set. It is also **modest**: a ratio of about 1.6 for "present" and about 0.37 for "absent", fading with delay, and the 120 s and 180 s intervals include or touch 1. It says nothing about PNES, and a ratio of this size is not a diagnostic likelihood ratio.

Jackknife (drop one patient at a time), "present" ratio at 0 s: 1.41 to 1.82 (lowest without chb07, highest without chb09), at 180 s: 1.05 to 1.32. No single patient drives the result.

### Per patient at 0 s (spans marked "present")

| Patient | Post-event spans | After the event | Calm | Difference |
|---|---|---|---|---|
| chb01 | 6 | 100% | 77% | +23 |
| chb02 | 3 | 67% | 34% | +32 |
| chb04 | 4 | 100% | 74% | +26 |
| chb05 | 5 | 100% | 13% | +87 |
| chb06 | 8 | 100% | 53% | +47 |
| chb07 | 3 | 100% | 1% | +99 |
| chb08 | 5 | 20% | 18% | +2 |
| chb09 | 4 | 100% | 96% | +4 |
| chb11 | 3 | 100% | 38% | +62 |
| chb12 | 7 | 100% | 97% | +3 |
| chb13 | 7 | 100% | 51% | +49 |
| chb15 | 6 | 33% | 3% | +30 |
| chb16 | 10 | 50% | 37% | +13 |
| chb17 | 3 | 100% | 3% | +98 |
| chb18 | 5 | 20% | 25% | -5 |
| chb19 | 2 | 100% | 24% | +76 |
| chb20 | 8 | 100% | 15% | +85 |
| chb22 | 3 | 100% | 81% | +19 |
| chb24 | 8 | 25% | 78% | -53 |

Patient averages: 79.7% after the event against 43.1% in calm EEG (the pooled 76% against 47% is weighted by recording length). Per-patient estimates rest on 2 to 10 spans each.

## 3. Findings and discrepancies

1. **The rule's false-"present" rate in calm EEG depends heavily on the patient**, from 1% (chb07) to 97% (chb12); six patients are at 74% or more (chb01, chb04, chb09, chb12, chb22, chb24). The personal baseline normalisation does not calibrate the span rule across people, and one patient (chb24) reads the wrong way round (25% after the event, 78% calm).
2. **The six original development patients look more favourable than the rest.** Inside the 19-patient refit, chb01, 02, 05, 08, 11 and 20 (where the features and the autoresearch were developed, and the six-patient table I sent as b11/b14 came from) give a "present" ratio of 2.53 and an "absent" ratio of 0.04 at 0 s (25 of 30 spans against 241 of 743 calm). The other 13 patients give 1.44 and 0.57 (51 of 70 against 1,605 of 3,196). That gap is what dev-set optimism looks like. **My six-patient table (2.8 and 0.10) should be treated as superseded by the 19-patient audit.**
3. **The figure mixes two different "event" definitions.** The left panel's "post-seizure periods caught" is `final_eval.py`/`prepare.py`: the share of windows flagged over the whole 0 to 5 minute post-seizure segment is at least 50%. The right panel is `event_audit.py`: 59 consecutive windows (2 minutes) starting after a delay, with the 50% / 25% rule. A reader will compare 14/26 with 76/100; they are not comparable, and the figure does not say so.
4. **Left panel mixes metrics.** The candidate has the higher mean AUROC (0.721 against 0.641; higher in CHB10 and CHB23, lower in CHB03, equal in CHB14) but catches fewer periods (14/26 against 20/26). With 4 patients and 26 periods that is a threshold-calibration question, not a ranking; the figure shows the second fact in the subtitle and the first only as bars.
5. **No uncertainty in the figure.** The right panel is a pooled share; the audit has patient-bootstrap intervals (ratio 1.62, 1.13-2.75) and the figure shows none.
6. **The filename and title overclaim.** `reports/eeg-validation.png` and "what the tests actually show" sit next to a subtitle that says "not a PNES diagnostic validation". Suggest `eeg-exploratory-results.png`.
7. **"Held-out" is not pristine, as `eeg_synchronization_audit.md` already says.** chb03 and chb10 were also in the 8-patient shipped model's training set, and `night_run.sh` stage `train` runs leave-one-patient-out over all fetched patients, so all four were test folds in the 23-patient run too. They are held out for the 19-patient candidate only.
8. **Stale text in the code.** `make_cache.py`'s docstring says "Held-out patients: chb03 and chb10" while the code holds out four (`chb03, chb10, chb14, chb23`); `prepare.py`, `final_eval.py` ("Trains on all 6 dev patients") and `program.md` still describe 6 dev patients and 2 held-out, with obsolete baseline numbers.
9. **Reproducibility gaps.** `train_auto_best.py`, `night.log` (`final-heldout`) and `heldout.npz` are not in the repo (the cache is rightly private), so the left panel cannot be re-run or audited from the repository. A per-patient table of the held-out results (counts per patient, thresholds) should be committed.

## 4. Splits and commands

Data: CHB-MIT, 4 headband-like channels, 4 s windows every 2 s. 23 patients: the original 8 (chb01, 02, 03, 05, 08, 10, 11, 20) and 15 more (chb04, 06, 07, 09, 12, 13, 14, 15, 16, 17, 18, 19, 22, 23, 24); chb21 skipped because it is the same person as chb01. **Held out: chb03, chb10, chb14, chb23. Development (19): chb01, 02, 04, 05, 06, 07, 08, 09, 11, 12, 13, 15, 16, 17, 18, 19, 20, 22, 24.** Event audit: leave-one-patient-out refit of a baseline-normalised logistic model (9 relative features, `C=1`, balanced), window threshold by Youden on the training patients only, spans of 59 consecutive windows, controls non-overlapping interictal spans excluding baseline windows.

```
# as documented in the repo (run on the celure server / a machine with the cache; not run by me)
bash ml/night_run.sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python ml/event_audit.py ml/autoresearch/autoresearch_dev.npz audit.json
python -m pytest -q ml/test_event_audit.py ml/test_features.py ml/test_train_labels.py

# my independent re-analysis (aggregate counts only; Node 22.18+)
node ml/eeg_event_review.mjs reports/eeg_event_audit_dev19.json reports/eeg_audit_review_messi10.json
```

## 5. Limits of this review

I did not re-run the 19-patient experiment (no access to the cache or the server; scikit-learn cannot be installed on this PC because scipy's DLL is blocked by Application Control, which I did not work around) and I did not run the Python tests. Per-patient rates rest on few spans; with 19 patients the percentile bootstrap is rough; the +0.5 correction is arbitrary; the five delays are not independent. The 25% "absent" band was chosen after seeing one demo recording. None of this speaks to epilepsy versus PNES.

## 6. Suggested next steps (not done)

1. Fix the stale docstrings above and commit a per-patient held-out table plus the candidate's diff against `train.py`.
2. Replace the figure with one that shows intervals, labels the two event definitions, and has a neutral filename.
3. Report both pooled and patient-averaged rates, and the distribution of the calm "present" rate per patient; consider a per-patient calibration or an "insufficient signal" outcome for patients like chb09 and chb12.
4. For any further model comparison, use patients nobody has looked at (another dataset or site) with a pre-registered protocol, and leave the four inspected patients alone.
5. Keep the EEG out of the ledger. Only paired epileptic and PNES events, on the intended hardware and confirmed by video-EEG, can support a diagnostic likelihood ratio.

## 7. Addendum: `REPORT.md` (patient-balanced experiment), received 00:22

Only `REPORT.md` arrived; `compare_patient_weights.py`, `summarize_comparison.py` and `patient_weight_results.json` did not, so I could check the arithmetic and the consistency with the audit but not the experiment or its paired bootstrap.

- **Comparator matches the audit exactly:** 76/100 post-event and 1,846/3,939 calm spans marked present, ratio 1.62 (my recomputation: 1.616 with the +0.5 correction). The described method (class-balanced logistic refits, training-set Youden window threshold, 59-window span rule) is `ml/event_audit.py`.
- **Variant arithmetic is consistent:** 72/100 = 72.0%; 1,526/3,939 = 38.7%; differences -4.0 and -8.1 points; ratio (72.5/101)/(1,526.5/3,940) = 1.85.
- **The ratio gain is well inside the noise:** 1.85 lies inside the comparator's own patient-bootstrap interval (1.14-2.74), and the variant lowers the post-event rate (-4 points; one patient went from 2 of 6 spans to 0 of 6) as well as the calm rate. The report's decision (keep the status, no ledger likelihood ratio) is the right reading.
- **Missing from the report:** the "absent" and "borderline" counts for the variant, the per-patient calm "present" rates before and after (the real problem in section 3, finding 1: chb09 and chb12 sit at 96% and 97%), and any delay other than zero. The variant changes training weights and threshold selection together, as the report itself says, so it cannot say which caused the change.
- A paired patient bootstrap cannot be re-checked without the results JSON; please send it (aggregate counts only).
