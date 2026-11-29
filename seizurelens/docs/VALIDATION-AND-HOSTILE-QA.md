# SeizureLens: validation plan and hostile judge Q&A

Working draft for discussion with an epilepsy specialist and clinical research team. This is not a protocol approval, clinical validation, regulatory clearance, or evidence of patient benefit. Status checked against repository reports on 30 November 2026.

## The 20-second answer

SeizureLens is a research prototype that demonstrates an evidence ledger, a video-sign pipeline, an experimental EEG replay and genetic-rule examples. The EEG does not contribute to the displayed epilepsy-versus-PNES probability. Our automated video signs and overall probability have not been validated in patients, the replay is in-sample, and the genetic rules require independent clinical review. The numerical output is illustrative and must not be used to diagnose or select treatment.

## Evidence ledger: exactly what we can say

| Claim | Evidence and boundaries |
|---|---|
| Published smartphone-video evidence | Tatum and colleagues studied expert and trainee reviews of 44 volunteered patient videos, compared with video-EEG; experts' reported 89.1% accuracy pertains to epilepsy diagnosis from their reviews, not to this prototype, not sensitivity, and not an overall PNES accuracy. Their convenience sample and multiple reviews per person limit transferability. [Tatum et al.](https://jamanetwork.com/journals/jamaneurology/fullarticle/2758655) |
| Automated video signs | Code has unit tests on synthetic data and a fabricated demo. We have no measured sensitivity, specificity, or agreement against patient videos, and thresholds are placeholders. |
| EEG replay | The shipped eight-case model runs on a recording from a case used in its development. It demonstrates execution, not out-of-sample accuracy or live headband performance. The displayed EEG result is not counted in the ledger. |
| EEG development experiment | In the project’s 19-case leave-one-case-out audit, 76/100 postictal spans and 1,846/3,939 interictal spans were marked present at zero delay. These are repeated spans, not independent patients, nor a study of PNES; the fold-refitted models differ from the model shipped in the replay. See `reports/eeg_synchronization_audit.md`. |
| EEG candidate comparison | A patient-balanced development experiment marked 72/100 postictal and 1,526/3,939 interictal spans present. It lowers some false flags and catches fewer postictal spans; this is not a demonstrated overall improvement. See `ml/experiments/patient_weighting/REPORT.md`. |
| Genetics | The table illustrates selected reported associations and rules; no flag does not mean safe. Variant interpretation, current guideline applicability and prescribing depend on the treating team. No independent clinical sign-off or patient-outcome study is recorded. |
| Tests | Automated software checks measure behavior against fixtures and selected edge cases, not clinical correctness, diagnostic accuracy, safety, privacy certification, or regulatory compliance. Give the test count only with the current commit and test run. |

**Important grouping detail:** PhysioNet states that CHB-MIT cases `chb01` and `chb21` belong to the same person. Case IDs are not automatically independent people. Group these IDs together in any participant-separated split or bootstrap and inspect the actual dataset manifest before reporting patient counts. The published development-19 list contains `chb01` but not `chb21`; this observation alone does not establish leakage in that particular audit. [CHB-MIT database](https://physionet.org/content/chbmit/1.0.0/)

**Two different event definitions:** The earlier held-out candidate plot's 14/26 versus 20/26 uses the fraction of flagged windows over the whole 0–5 minute postictal segment, as calculated by `final_eval.py`/`prepare.py`. The development audit's 76/100 versus 1,846/3,939 uses a 59-window, 2-minute span at zero delay. These quantities use different samples, models and rules and must not be presented as directly comparable. Both sets of held-out per-case chart values were checked on celure against `/home/celure_ai_tech/seizurelens/night.log` (baseline stage lines 134–139, candidate stage lines 165–170); the candidate code is `/home/celure_ai_tech/seizurelens/ml/autoresearch/train_auto_best.py`. These sources are not yet in the public repository, and the already inspected four cases are not a fresh holdout. See `reports/eeg_audit_review_messi10.md` for the independent review and remaining limitations.

## Questions a hostile judge should ask

**1. Is this clinically validated?** No. Parts have software tests and exploratory EEG analyses; there is no prospective end-to-end patient validation or demonstration of improved patient outcomes. We need the studies below and independent clinical review before considering a clinical-use claim.

**2. What exactly is the probability?** It is an illustrative output of a mathematical ledger applied to entered observations and a user-selected prior. Its accuracy and calibration in the intended population are unknown. The starting probability is not automatically learned from the patient's records.

**3. Is the shown range a 95% patient confidence interval?** No. It is an assumption-driven model range derived from selected source likelihood ratios; it has not been validated for coverage on patients, does not capture every source of uncertainty, and does not establish calibration. Show it only as an experimental calculation.

**4. You multiply evidence. Are the signs independent?** Not necessarily. The code retains one contribution per designated group, but related evidence across different groups may still be correlated. The individual studies and populations differ. This can make a combined estimate misleading; the guard is not clinical validation.

**5. Can someone have both epilepsy and PNES? What about other mimics?** Yes. A binary display cannot capture all relevant clinical possibilities or necessarily distinguish event types within one person. Syncope and other physiological events matter. A clinician must define the intended population and event-level labels, and the study needs these cases explicitly. A typical event recorded with video-EEG is an important reference, though interpretation and event capture have limitations. [ANPA evidence review](https://pubmed.ncbi.nlm.nih.gov/32778006/)

**6. What happens if video is dark, obstructed, or missing a body part?** The intended fallback is unknown or no observation, not guessing. We have not established the sensitivity of that fallback on real recordings, so this is a testable requirement, not a proven safety guarantee.

**7. Is 89.1% your accuracy?** No. It is a result from human expert interpretation in an external smartphone-video study; it is neither our model's performance nor proof of our prototype's benefit. [Tatum et al.](https://jamanetwork.com/journals/jamaneurology/fullarticle/2758655)

**8. Why doesn't the EEG decide?** The EEG development data compare postictal and interictal EEG in epilepsy, not epileptic events against PNES events. Repeated windows from a few people are not independent patients. The model was not evaluated on the intended headband with a representative clinical cohort; its contribution remains disabled.

**9. Are your results held out?** A four-case comparison has already been inspected and cannot be reused as an untouched test when selecting new candidates. The development analysis refits models in case-wise folds and does not validate the fixed replay model. Use a fresh, locked external test after decisions are finalized. Also group linked case identifiers by person.

**10. Is 0.721 AUROC an accurate clinical model?** No. It is the mean patient-level AUROC for a particular candidate in a small, already inspected four-case comparison on postictal versus interictal EEG; it is not the shipped model, not PNES discrimination, not event sensitivity, and not proof of clinical value. The candidate caught fewer postictal periods than the comparator in that experiment.

**11. Why does your EEG demo show a result for a training patient?** It was included as a reproducible pipeline demonstration, and the screen should say in-sample. It cannot be used as accuracy evidence.

**12. Does a green genetics light mean the medicine is safe?** No. It means the prototype did not find a flagged rule among its limited checked rows. It is not a prescribing recommendation, and other variants, medications, age, comorbidities, exposure history and contraindications matter. A pharmacist/geneticist and epilepsy specialist must review each rule against current guidance.

**13. Has an epilepsy specialist or patient approved the tool?** Do not claim this unless a named, authorized reviewer and dated signed review exist. We have not verified such sign-off in the repository.

**14. Does it work on a real video and real headband?** The repository records synthetic video tests and a replay, not a successful clinical video-validation run or a live intended-hardware EEG study. The separate website's video analyser and camera are placeholders. Demonstrate only the tested path.

**15. Are there risks despite the disclaimers?** Yes. A plausible-looking number, an incorrect evidence entry, a bad prior, a missed event, or a green indicator may influence users. Explicit prototype labels and disabled clinical use reduce ambiguity but cannot replace hazard analysis, human-factors testing, validation or clinical oversight.

**16. Is all data private?** The demo video workflow is designed to process locally, but an audit must cover network requests, browser caches, third-party libraries, local logs, screenshots, clinician workflow, permissions and deployment. The EEG replay is derived from a public dataset; do not say no patient-derived data exists. Do not promise universal privacy or regulatory compliance without a review.

**17. Why include the EEG or genetics if they are not validated?** They are research directions and teach the structure of an interpretable workflow. The demo must keep these experimental and separate from clinical decisions; a roadmap is not evidence of efficacy.

**18. What would change your mind about the model?** A locked model, thresholds and protocol that perform acceptably on prespecified clinically meaningful outcomes in genuinely independent participants, sites and target hardware, including relevant mimics and PNES events, with results replicated prospectively and reviewed by clinicians. No single AUROC or unit-test count suffices.

## Clinical validation protocol: proposed, not performed

### 1. Intended use and safety decisions — before recruiting

- With an epilepsy specialist, patient representatives and a biostatistician, write the exact clinical question, intended user, setting and age range, event type, inputs, output, timing, available workflow and whether the system is only observational research. Decide how dual diagnoses, indeterminate events, mimics and no usable video are represented. Do not define the target as “PNES versus everything else” without clinical justification.
- Freeze a versioned product specification, input requirements, evidence table, model and thresholds, UI, and preprocessing code. Make a hazard register for missed epileptic events, incorrect PNES labeling, emergency delays, misleading probability/range, poor-quality input, misleading genetic flags, privacy and automation bias. For each hazard assign a verification method and owner. A disclaimer is not a substitute for a mitigation.
- Obtain ethics, privacy, data-governance and institutional approvals as applicable, with consent or an approved waiver and appropriate agreements. Include expertise for relevant local medical-device rules; the regulatory route depends on intended use and jurisdiction.

### 2. Data and reference standard

- Prospectively define consecutive or otherwise representative enrollment across multiple epilepsy centers, including independently assessed epileptic events, PNES, physiological mimics, mixed/coexisting diagnoses, and uncertain or uncaptured events. Record eligible cases not enrolled and why. Avoid presenting only clear-cut video examples.
- Obtain consented videos and the intended EEG hardware, raw signals and signal-quality metadata, acquisition timing, event boundaries, relevant context and laboratory reports where applicable. Limit access and retain only under approved terms. Capture the practical delay between event end and device placement.
- Use independent epilepsy specialists, blinded to prototype output, to adjudicate reference labels using typical-event video-EEG and clinical information; document disagreements, uncertain/uncaptured events and how they are handled. Reference standards are imperfect: an EEG without an epileptiform correlate alone does not establish PNES in every event. [ANPA review](https://pubmed.ncbi.nlm.nih.gov/32778006/)
- Keep all events, repeated recordings, aliases and sessions for a person in the same data partition; audit `chb01`/`chb21` and any other linked IDs. Separate development, calibration and final external participants, sites and times. Freeze preprocessing and thresholds before final evaluation.

### 3. Bench and component verification

- EEG: verify Python and browser implementations on identical golden inputs; test sampling rates, resampling, filters, window boundaries, event alignment, missing sensors, artifacts and signal-quality abstention on the exact planned hardware. Establish device fit and baseline requirements. Report latency and real-world headband placement delays.
- Video: blinded clinicians annotate observable signs on a sample of real clips. Prespecify sign-level sensitivity, specificity, agreement, unknown and failure rates; assess poor lighting, occlusion, short/partial events, device type, skin tone, age, seizure type and camera orientation. Separate model-training participants from validation participants.
- Genetics: have a clinical pharmacogeneticist and epilepsy specialist independently compare each rule and source against the current guideline, intended age, phenotype, zygosity, treatment history and contraindications. Exercise boundary cases, conflicting rules and absent or uncertain classifications. Record sign-off, date and planned update cadence.
- Ledger: verify every implemented likelihood ratio and orientation against source tables, case definitions and denominators; distinguish externally sourced estimates from measured system performance. Assess dependence, prior sensitivity, calibration and what happens when the prior is uncertain. Do not label a range as a patient-level confidence interval until it is shown to have appropriate coverage.

### 4. Locked, independent evaluation

- Prespecify primary outcome and clinical acceptance criteria with clinicians and statistician before examining the external test. For a diagnostic setting, evaluate event-level sensitivity and specificity at fixed thresholds, false positives/negatives, prediction coverage including abstentions, and patient-clustered confidence intervals. Do not substitute window AUROC for event-level utility.
- For a probability output, report calibration-in-the-large, calibration slope and calibration plots, plus Brier score and discrimination, with uncertainty and a comparison against relevant clinician-only or simpler baselines. Clearly distinguish observed and missing outcomes, and report number of people as well as events.
- Plan sample size from the desired precision of primary outcomes, expected event prevalence, clustering and subgroup feasibility; publish the calculation, not a guessed target. Prespecify subgroups, missing data, indeterminate labels, and multiplicity; report uncertainty rather than claiming subgroup equivalence from small samples.
- Evaluate the intended population and intended hardware externally, then prospectively and silently before any clinical decision use. If the version changes after inspection, repeat on an untouched set. Document participant flow, all exclusions and every failed or abstained run.

### 5. Clinical workflow and oversight

- Conduct a controlled human-factors evaluation of clinician interaction, interpretation of ranges, conflict warnings and genetic flags, and automation bias. If clinical use is later proposed, evaluate clinical benefit and harms versus current practice through a study design approved by the clinical team and ethics body.
- Report studies using [TRIPOD+AI](https://pubmed.ncbi.nlm.nih.gov/38626948/) for clinical prediction reporting and [DECIDE-AI](https://pubmed.ncbi.nlm.nih.gov/35585198/) for early live decision-support evaluation. These are reporting guidelines, not certifications or substitutes for empirical validation.
- No patient-facing or clinician-facing decision use until approvals, version controls, expert sign-off, hazard mitigations and prespecified clinical evidence are in place.

## Deliverables a clinical partner would need

1. A short intended-use statement and visual mockup clearly marked research only.
2. A data dictionary, provenance and privacy plan, video/EEG acquisition guide, participant flow and reference-label adjudication procedure.
3. An analysis plan and sample-size justification signed before data lock, including person-level grouping, missingness, event-level outcomes and external-site split.
4. Source-by-source evidence review and clinical sign-off matrix for every ledger likelihood ratio and genetics rule.
5. A verification package: version hashes, test reports, model and preprocessing parity, signal quality and abstention cases, risk register and incident process.
6. A prospective study protocol and independent clinical/statistical oversight; results published with negative findings and uncertainty.
