# Patient-balanced EEG experiment

Exploratory development-only comparison, 30 November 2026. Neither model is validated for epilepsy versus PNES or clinical use; EEG remains excluded from the diagnostic probability.

## Question and method

Can reducing the influence of patients with many training windows reduce interictal false flags? Using the existing 19-patient development cache and the same nine features and per-patient baseline normalization as the prior audit, we fit leave-one-patient-out logistic models. The comparator uses class-balanced training and a training-set Youden window threshold. The experimental variant gives each patient equal weight within each training class and uses those weights for threshold selection. The two-minute rule marks a span present when at least half of its 59 windows are above threshold. Neither fitting nor threshold selection used the four previously inspected final patients.

This changes both training weights and threshold selection together; it does not identify which change caused a difference. The preprocessing scaler is unweighted for both variants. Both models are refitted per fold, unlike the fixed model shipped in the app. Zero-delay results are shown below, not real-time headband performance.

| Measure | Comparator | Patient-balanced variant | Difference |
|---|---:|---:|---:|
| Postictal spans marked present | 76/100 (76.0%) | 72/100 (72.0%) | -4.0 percentage points |
| Interictal spans marked present | 1,846/3,939 (46.9%) | 1,526/3,939 (38.7%) | -8.1 percentage points |
| Present-rate ratio vs interictal | 1.62 | 1.85 | exploratory only |

Using 10,000 paired resamples of patients, the 95% percentile interval for the postictal difference is -11.5 to +5.6 percentage points; for interictal it is -18.0 to -1.3 points. Resampling patients accounts for within-patient clustering but does not correct for trying multiple approaches, selection, or distribution shift. Interictal spans are repeated segments, not independent people or PNES events. The four-event decrease is clinically relevant and the experiment cannot establish an overall accuracy improvement. For example, one patient fell from two of six postictal spans to zero of six.

**Decision:** retain the existing experimental status; do not replace the shipped model or introduce a likelihood ratio into the ledger. The variant warrants prespecified further research only, with an untouched external patient/site cohort and video-EEG-confirmed PNES and epileptic events.

## Reproduction

To reproduce only the paired bootstrap from the included aggregate results, install NumPy and run from this directory:

```sh
python summarize_comparison.py
```

To refit the models, use Python with NumPy and scikit-learn, a copy of the project, and a compatible 19-patient development cache. From this directory:

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python compare_patient_weights.py /path/to/seizurelens /path/to/autoresearch_dev.npz patient_weight_results.json
python summarize_comparison.py
```

The comparison script imports `ml/event_audit.py` and `ml/autoresearch/prepare.py` from the supplied project root. `summarize_comparison.py` reads the resulting JSON from its own directory. Only derived aggregate counts and public dataset subject identifiers are saved; the EEG cache is not included. The JSON contains the SHA-256 of the input cache. A compatible cache can be built from prepared CHB-MIT EEG files with the project's `ml/autoresearch/make_cache.py <eeg4_dir> <out_dir>`; reproducing the exact counts requires the same input files, preprocessing, versions, and cache hash. The summary can be reproduced without any EEG files.
