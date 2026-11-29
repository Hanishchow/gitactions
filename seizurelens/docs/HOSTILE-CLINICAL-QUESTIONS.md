# SeizureLens: hostile clinical judge briefing

Research demonstration; not clinically validated or appropriate for patient care. The answers below identify project evidence and gaps. Verify the current product and tests before presenting; this document is a review, not a clinician's approval.

## The questions most likely to expose a weak claim

**1. Has your product been clinically validated?** No. The EEG work uses public pediatric epilepsy recordings and has no functional-seizure (PNES) recordings. The combined probability, genetics interface and automated video features have not been validated as an integrated product against independent clinical reference diagnoses. Unit tests check software behaviour; they are not evidence of clinical accuracy.

**2. How accurate is the actual product?** We do not know: there is no independent patient-level accuracy estimate for the whole product. Do not present the 89.1% expert-video figure, or a window-level EEG AUROC, as the app's accuracy. Tatum et al. evaluated trained experts' interpretation in a small outpatient study; the history-and-video comparison was available for 42 of 44 participants. The reported 89.1% is expert-review accuracy for classifying epileptic seizures, with unknown reviews excluded; accuracy fell when unknown reviews were included. Videos had multiple physician reviews. [Tatum 2020](https://jamanetwork.com/journals/jamaneurology/fullarticle/2758655).

**3. How does EEG distinguish PNES from epilepsy?** It currently does not. The EEG research compares post-seizure and interictal signals among epilepsy patients, and the demonstration replay is in-sample. PNES has not been evaluated. Patient-separated development results are not a prospective test of the shipped, fixed model. A quiet or abnormal post-event EEG on its own cannot establish or exclude PNES.

**4. Why is your EEG figure not a headline accuracy claim?** It shows exploratory refitted models and multiple spans from the same patient. At zero delay the 19-patient development audit marked 76/100 postictal spans and 1,846/3,939 interictal spans present; those segments are not independent patients. Patient-weighting decreased interictal flags to 1,526/3,939 but also decreased postictal present calls to 72/100. This trade-off is not proof that a variant is better in practice. No PNES or external-site evaluation is represented.

**5. Is the 39% a real patient's calibrated chance of epilepsy?** No. It is an illustrative calculation for an invented case under assumed prior and likelihood-ratio assumptions. The patient-level calibration and transportability of the combined tool have not been established. The displayed range is a model-derived sensitivity range based on selected inputs, not validated 95% coverage for a clinical patient; some input uncertainty parameters are assumed.

**6. Can you multiply likelihood ratios like that?** Multiplying marginal LRs relies on conditional independence or appropriate conditional LRs; the signs and the clinician's prior may overlap or be correlated. Grouping some signs does not prove independence or prevent double counting. The studies differ in participants, setting, observation method, outcome labels and disease mix. A 2022 semiology meta-analysis could not assess combinations of signs from the available aggregate data. [Meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC9208424/).

**7. Does the model handle fainting and other causes?** The numerical ledger models a restricted epilepsy-versus-PNES comparison. It does not give probabilities for syncope, movement disorders or other mimics, and a person can have both epileptic and functional seizures. The output must not be used as a complete differential diagnosis. The [2025 AAN guideline](https://www.neurology.org/doi/10.1212/WNL.0000000000214466) explicitly recommends evaluation for co-occurring epilepsy.

**8. Is video-EEG obsolete?** No. Video of a typical event with EEG, interpreted in the full clinical context, provides the greatest feasible diagnostic certainty in many ambiguous cases. It is not always available; the AAN describes graded clinical assessment when capture is not feasible. This prototype is not proven to replace, triage around, or accelerate access to video-EEG. [AAN guideline](https://aanfiles.blob.core.windows.net/guidelines/2cceae40-edcf-484d-9054-bbdf76206bca/25_FunctionalSeizure-ClinGL_v03b.pdf).

**9. Can it analyse a real phone video today?** The website's upload and camera workflows are placeholders; uploading selects a local preview and signs may be entered manually. Its optional analyser hook is not connected to a validated analyser. The separate demo app has a sign-extraction pipeline, but thresholds are provisional and the real-camera/real-video paths have not been established as clinically accurate. Do not present the manual workflow as automated diagnosis.

**10. Can the green genetics light tell a clinician that a drug is safe?** No. A missing flag is not evidence of safety, a dosage recommendation or a complete pharmacogenomic assessment. Variants require expert review of the exact variant, classification, phenotype, inheritance, evidence and context; the table is incomplete and has not undergone clinical review. Never change medication based on the prototype.

**11. Does any pathogenic SCN1A variant imply lamotrigine must be avoided?** No. SCN1A-related conditions and variant mechanisms differ. The often-quoted 17/21 result comes from an uncontrolled series in severe myoclonic epilepsy of infancy, not every person with an SCN1A variant. A gene-only match cannot establish a syndrome or predict the effect of an individual variant. [Guerrini et al.](https://onlinelibrary.wiley.com/doi/10.1111/j.1528-1157.1998.tb01413.x); [SCN1A variant mechanisms](https://pmc.ncbi.nlm.nih.gov/articles/PMC12362185/).

**12. What does 7.2 years mean?** It is the average observed diagnostic delay in a 2002 study of 313 patients, not a current universal or local estimate, nor evidence the prototype shortens delay. [Reuber et al.](https://pubmed.ncbi.nlm.nih.gov/11839862/).

**13. Are emergency and timing suggestions validated?** The app's clock is a demonstration. A guideline cited by an interface does not validate its implementation, wording, thresholds, applicability or real-world effect. Do not rely on the prototype for an emergency, sampling or treatment decision.

**14. Does 'not a medical device' settle regulation and liability?** No. Regulatory classification depends on jurisdiction, claims, intended use, actual functionality and presentation; a disclaimer alone does not decide it. Obtain jurisdiction-specific expert assessment before clinical deployment.

**15. What's the next defensible validation study?** First define intended users, target population, specific decision, outcome and locked model. Obtain clinical collaboration, ethics/privacy approvals and consent or other lawful basis. Build a representative, patient-separated dataset containing epileptic events, functional seizures, mimics, co-occurring conditions and poor-quality recordings. Prespecify exclusions and handling of missing data. Compare locked outputs with blinded independent expert event adjudication supported by appropriate video-EEG and follow-up; assess inter-rater agreement. Evaluate an independent site and intended hardware and report patient-level sensitivity/specificity, uncertainty, calibration, abstention, subgroups and clinical utility. Study clinician workflow and harms prospectively before considering patient care. [TRIPOD+AI](https://www.bmj.com/content/385/bmj-2023-078378).

## High-priority findings for the product owner

- The public site labels itself 'Clinical decision support' and describes actionable probabilities, genetics lights and 'next best test', although clinical validation and clinical review are absent. Prominent research-only wording and non-actionable output should precede any public demonstration.
- The gene table notes it cannot see the Dravet phenotype yet maps SCN1A pathogenic to strong drug advice. This is a phenotype/variant-mechanism safety gap, not cured by a disclaimer. Disable individualized gene-drug recommendations or gate them behind explicit phenotype and specialist review before any genuine use.
- The quantitative ledger reuses marginal LRs across studies and derives a range while input uncertainty includes assumed parameters. It has not established calibration, coverage, conditional independence, transportability or clinical utility.
- The website says 'your video is analysed' locally although its analyser is not connected by default and an optional extension is arbitrary code. Describe default preview/manual entry precisely; do not promise the behaviour of plugins.
- Source copy says 'nobody checks at the moment of prescribing' without evidence. Remove that universal claim.
- Public 7.2-year statistic needs its study population and 2002 date next to it. Treat it as historical, not as a contemporary population estimate.
- Its EEG visual and 'present/absent' labels risk looking diagnostic: emphasize the result is a research signal, unrelated to PNES determination, not a test of the displayed person.

## Questions to ask the clinical partner, not answer ourselves

What decision and population merit study? What are the event-level labels and adjudication standards? What are the risks of delayed care and false reassurance? Which observable signs are reliably captured? Which subgroups and co-occurring conditions matter? What is the acceptable missing-data/abstention behaviour? Which genetic rows have sufficient phenotype, allele and treatment-context specificity? What sample size and smallest clinically meaningful effect support a prespecified prospective protocol?
