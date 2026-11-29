# EEG synchronization and event-level audit

Status: exploratory research, 29 November 2026. EEG is not used in the app's epilepsy-versus-PNES probability. No performance result here validates that comparison or clinical use.

## Which model is where

- The app imports `models/eeg_post_lr.json`, the older eight-patient, baseline-normalized model, and replays an in-sample CHB-MIT recording. Its result is excluded by `app/src/ledgerState.ts`. It is not a live headband integration.
- The server exported a separate 23-patient relative-feature model without baseline normalization. Its reported leave-one-patient-out mean AUROC was 0.663; a baseline-normalized relative model scored 0.624. These compare postictal with interictal EEG in patients with epilepsy, not epilepsy with PNES. They are not the shipped model.
- The automated search's chosen candidate was trained on 19 development patients and evaluated on four held-out patients. Its mean patient AUROC was 0.721 and it flagged 14/26 post-seizure periods, versus baseline 0.641 and 20/26. Patients and events are few, thresholds and candidate differ, and this is not evidence that the candidate is clinically better. The candidate is not deployed. These four patients have been inspected and are not a fresh holdout for further tuning.

## Event-level reproduction

Claude's six-development-patient audit compared postictal spans against interictal spans. We reran its `eventdelay.py` with real scikit-learn on the 19-patient development cache, then implemented the calculation independently in `ml/event_audit.py`. Event and control counts and point estimates matched at all five delays. The independent implementation verifies that each evaluated span contains 59 consecutive windows from one file and excludes baseline windows from interictal controls.

| Delay after event end | Postictal spans marked present | Interictal spans marked present | Ratio of present rates | Patient-bootstrap 95% interval |
|---|---:|---:|---:|---:|
| 0 s | 76/100 | 1846/3939 | 1.62 | 1.13–2.75 |
| 30 s | 73/99 | 1846/3939 | 1.57 | 1.12–2.64 |
| 60 s | 68/96 | 1846/3939 | 1.51 | 1.09–2.52 |
| 120 s | 60/94 | 1846/3939 | 1.36 | 0.97–2.30 |
| 180 s | 53/94 | 1846/3939 | 1.20 | 0.86–2.00 |

These are descriptive, development-set results. Each fold refits a baseline-normalized logistic model on other patients and selects a window threshold using those training patients. That is not an evaluation of the fixed JSON model shipped in the app. The span rule uses 50% for present and under 25% for absent; the latter was selected after viewing the demo, not independently validated. Controls are repeated interictal spans, not distinct patients or PNES events. The patient bootstrap does not fix selection bias, deployment mismatch, differences in headband hardware, or unrepresentative patients. Do not insert these ratios into the epilepsy-versus-PNES ledger.

The audit cache includes 19 development patients; the four final-evaluation patients were not included. Event counts vary with delay because a complete span must fit within the annotated postictal period. The analysis uses an individual's baseline, where available in the research cache; it does not demonstrate a practical pre-event baseline for a real emergency.

## Reproduce

On a machine with the project's Python dependencies, use the existing cached data, not a public copy containing patient data:

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python ml/event_audit.py ml/autoresearch/autoresearch_dev.npz audit.json
python -m pytest -q ml/test_event_audit.py ml/test_features.py ml/test_train_labels.py
```

The JSON records the cache SHA-256, fold-level counts and assumptions. The cache path is an input; never commit patient EEG data or cache files. The small aggregate result `reports/eeg_event_audit_dev19.json` contains only public CHB-MIT subject identifiers and counts.

## Remaining work before any clinical use

1. Define a clinical intended use, acquisition hardware, patient population, timing and failure/abstention criteria with an epilepsy specialist.
2. Compare Python and JavaScript preprocessing and fixed-model inference on identical data, including the resampling, filtering and exact window boundary rules used by the intended device. Validate signal quality, artifact rejection and missing electrodes.
3. Pre-register a patient-separated event-level protocol, select thresholds on training data, report event sensitivity, false positives and patient-level uncertainty, and test once on untouched external sites and hardware.
4. Obtain consented, reference-labelled epileptic and PNES events, including relevant mimics and coexisting conditions. Compare with expert video-EEG and evaluate calibration and the complete system before considering any diagnostic likelihood ratio.
5. Complete clinician review, prospective evaluation, privacy/security and applicable regulatory work. No retrospective EEG experiment establishes that this prototype replaces video-EEG.
