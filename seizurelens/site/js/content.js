// All the copy and numbers on the page, in one place, taken from docs/frontend-dossier/3-CONTENT-AND-SOURCES.md.
// Rule: if a claim is not in that file, it is not here. Every statistic carries its source as a DOI.

export const REPO_URL = 'https://github.com/Hanishchow/gitactions';
export const FOOTER_LINE = 'Research prototype only. Not clinically validated. Do not use for clinical decisions.';
export const PRIVACY_LINE = 'The built-in preview opens clips locally and has no analyser. Any separately connected analyser may handle data differently; review its privacy practices before use.';
export const EXAMPLE_BADGE = 'Example case, not patient data.';

export const STATS = [
  { id: 'delay', value: '7.2 years', label: 'Average diagnostic delay in a 2002 PNES study', detail: 'Historical study of 313 patients; not a current universal estimate.', cite: 'Reuber 2002, Neurology', doi: '10.1212/wnl.58.3.493' },
  { id: 'experts', value: '89.1%', label: 'Expert video-review accuracy for epileptic seizures in one study', detail: 'Unknown reviews excluded; repeated expert reviews of a 44-person sample. This is not the app’s accuracy.', cite: 'Tatum 2020, JAMA Neurology', doi: '10.1001/jamaneurol.2019.4785' },
  { id: 'video', value: '78.6% → 95.2%', label: 'Expert diagnosis accuracy when video was added in one study', detail: 'Paired history and video reviews were available for 42 of 44 participants; this is not app performance.', cite: 'Tatum 2020, JAMA Neurology', doi: '10.1001/jamaneurol.2019.4785' },
  { id: 'lamotrigine', value: '17 of 21', label: 'Patients in a small severe myoclonic epilepsy series with worse seizures', detail: 'This uncontrolled series does not establish the effect for every person with an SCN1A variant.', cite: 'Guerrini 1998, Epilepsia', doi: '10.1111/j.1528-1157.1998.tb01413.x' },
];

export const PIPELINE = {
  inputs: [
    { id: 'video', title: 'Phone video', body: 'Manual review today; a vision-language model is planned for research.' },
    { id: 'genes', title: 'Lab-reported variants', body: 'Looked up in a sourced gene and drug table' },
    { id: 'eeg', title: 'Headband EEG', body: 'Experimental screen. Shown, never counted.' },
  ],
  ledger: { title: 'Evidence ledger', body: 'Starts from the doctor’s estimate, multiplies in each published likelihood ratio, keeps the range.' },
  outputs: ['Probability with a range', 'Conflict banner: “video-EEG needed”', 'Next best test', 'Printable report with sources'],
};

/** Signs the workbench lets a person set; ids are the ledger's. */
export const SCORED_SIGNS = [
  { id: 'eyes_closed', label: 'Eyes closed during the event', hint: 'Measured from video when an analyser is connected. 50 of 52 PNES, 4 of 156 epileptic (Chung 2006).' },
  { id: 'lateral_tongue_bite', label: 'Bite on the side of the tongue', hint: 'Strong evidence toward epileptic when present, with a very wide range (Brigo 2012). A bite on the tip does not count.' },
  { id: 'prolactin_raised', label: 'Serum prolactin raised 10 to 20 minutes after the event', hint: 'Needs a blood sample in that window. Does not separate a seizure from fainting.' },
  { id: 'hrv_csi_high', label: 'Cardiosympathetic index high (heart-rate variability)', hint: 'One small study, tested on its own data. Treat as weak.' },
];

export const CHIP_SIGNS = [
  { id: 'side_to_side_head_movement', label: 'Side-to-side head movement', video: true },
  { id: 'asynchronous_movements', label: 'Asynchronous limb movements', video: true },
  { id: 'fluctuating_course', label: 'Fluctuating course', video: true },
  { id: 'long_duration', label: 'Long duration', video: true, note: 'Never reported by the video step: there is no cited cutoff.' },
  { id: 'pelvic_thrusting', label: 'Pelvic thrusting' },
  { id: 'ictal_crying', label: 'Ictal crying' },
  { id: 'memory_of_event', label: 'Memory of the event' },
  { id: 'no_postictal_confusion', label: 'No postictal confusion' },
  { id: 'postictal_stertorous_breathing', label: 'Postictal stertorous breathing' },
];

export const EEG = {
  caption: 'Experimental. Trained on epileptic EEG only; compares post-event slowing with this person’s own baseline, not with PNES, and is not used in the probability.',
  summary: 'Experimental and weak; not used in the probability.',
  lede: 'Experimental and weak; not used in the probability. Trained on epileptic EEG only, it compares post-event slowing with the person’s own calm baseline, not with PNES.',
  facts: [
    { value: '0.73 ± 0.10', label: 'AUROC, 8-patient replay model', detail: 'Tested on children it never saw. Best 0.86, worst 0.56. Likelihood ratios 2.1 and 0.48.' },
    { value: '0.663', label: 'AUROC, larger 23-patient run', detail: 'Without baseline normalization. With the personal baseline: 0.624. The baseline did not help.' },
    { value: '0.57', label: 'AUROC for chb01 when held out', detail: 'The demo recording is from chb01, a patient the replay model was trained on: in-sample, not a test. 2 of 6 seizures caught.' },
    { value: '0', label: 'PNES recordings in the training data', detail: 'CHB-MIT contains epileptic patients only. Whether a PNES event leaves a calm EEG is an assumption a clinician must confirm.' },
  ],
  label: 'Replayed example recording (CHB-MIT, PhysioNet), not live.',
  inSample: 'This replayed recording is from patient chb01, one of the 8 patients the replay model was trained on, so it is not a test of the model. When chb01 was held out, the model scored an AUROC of 0.57 and caught 2 of 6 seizures.',
  rule: 'Present when at least 50% of the 4-second windows in the 2 minutes after the headband went on are flagged, absent when fewer than 25% are, borderline (not used) in between.',
};

export const GENES = {
  note: 'No flag does not mean safe. Variants of uncertain significance never flag anything. The laboratory, not this tool, classifies variants.',
  presets: [
    { id: 'both', label: 'SCN1A pathogenic + HLA-B*15:02 carrier', variants: [{ gene: 'SCN1A', classification: 'pathogenic' }, { gene: 'HLA-B*15:02', classification: 'carrier' }] },
    { id: 'scn1a', label: 'SCN1A pathogenic', variants: [{ gene: 'SCN1A', classification: 'pathogenic' }] },
    { id: 'hla', label: 'HLA-B*15:02 carrier', variants: [{ gene: 'HLA-B*15:02', classification: 'carrier' }] },
    { id: 'vus', label: 'Only a variant of uncertain significance', variants: [{ gene: 'SCN1A', classification: 'uncertain significance' }] },
  ],
};

export const FOLD_CAPTION = 'Illustrative fold. SeizureLens does not predict protein structure; it looks up lab-reported variants in a sourced table.';
export const FOLD_BADGE = 'Variant matched: SCN1A → avoid lamotrigine (example)';

export const PROGRESS = [
  { state: 'done', title: 'Evidence ledger and engine', body: 'Likelihood ratios, ranges, conflict detection, next best test. JavaScript, no dependencies.', meta: '59 tests' },
  { state: 'done', title: 'Video-sign extractor', body: 'Plain data in, signs out: eyes, head movement, limb asynchrony, bursts. Unknown stays unknown.', meta: '32 tests · thresholds are placeholders' },
  { state: 'done', title: 'Working demo app', body: 'Six steps from case to printable report. Offline, static, no analytics.', meta: '50 tests · demo case needs no camera' },
  { state: 'done', title: 'Gene and drug table', body: '19 rows, 16 verified against their papers or CPIC, 3 held back as opinion.', meta: 'clinician review pending' },
  { state: 'done', title: 'Pitch pack, study notes, front-end dossier', body: 'Eight slides, Q&A, a three-minute demo script, and notes for every number.', meta: '' },
  { state: 'turn', title: 'An honest pivot on EEG', body: 'Retested on 23 patients, the EEG model was much weaker than first reported. It is now shown as experimental and kept out of the probability.', meta: 'AUROC 0.663 / 0.624' },
  { state: 'next', title: 'Real video, for the first time', body: 'Film consented, labelled events; run the sign extractor against video-EEG; tune the placeholder thresholds.', meta: 'needs a human' },
  { state: 'next', title: 'Clinician review', body: 'Every sentence and every gene row, and the assumption that PNES leaves a calm EEG.', meta: 'needs a clinician' },
  { state: 'next', title: 'Validation', body: 'Epileptic and PNES events with video-EEG, on the intended hardware, then a prospective study.', meta: 'needs a clinical partner' },
];

export const NEVER_CLAIM = [
  'That it diagnoses, detects epilepsy or PNES, or is clinically validated. It combines published likelihood ratios into a probability with a range, starting from the doctor’s own estimate.',
  'That the EEG changes the probability, or that any EEG result has been validated against PNES.',
  'That the video thresholds have been tuned on real clips. The camera and upload paths have not been run on a real video.',
  'That the protein animation predicts anything.',
  'That a drug is “safe” because it has no flag.',
  'That it replaces video-EEG, a neurologist, or a genetic counsellor.',
];

export const HONEST_LIMITS = [
  'The EEG model was trained on epileptic patients only (public CHB-MIT data, 8 children). It has no PNES validation and is experimental.',
  'The video step is rules with published weights, not a trained network. Its thresholds are placeholders.',
  'It is a research prototype and has not been validated for patient care.',
  'The gene table is a small, checked slice. A clinician has not yet reviewed it.',
];

export const SOURCES = [
  { cite: 'Reuber 2002, Neurology', doi: '10.1212/wnl.58.3.493', use: '7.2 years to a PNES diagnosis' },
  { cite: 'Tatum 2020, JAMA Neurology', doi: '10.1001/jamaneurol.2019.4785', use: 'Phone video reviewed by experts: 89.1%; 78.6% to 95.2%' },
  { cite: 'Chung 2006, Neurology', doi: '10.1212/01.wnl.0000218160.31537.87', use: 'Eyes closed: 50 of 52 PNES, 4 of 156 epileptic' },
  { cite: 'Brigo 2012, Epilepsy & Behavior', doi: '10.1016/j.yebeh.2012.06.020', use: 'Bite on the side of the tongue: LR 21.4 (1.3 to 345)' },
  { cite: 'Chen 2005, AAN guideline, Neurology', doi: '10.1212/01.wnl.0000178391.96957.d0', use: 'Prolactin 10 to 20 minutes after the event' },
  { cite: 'Ponnusamy 2012, Epilepsia', doi: '10.1111/j.1528-1167.2012.03518.x', use: 'Heart-rate variability sign (small study)' },
  { cite: 'Trinka 2015, ILAE, Epilepsia', doi: '10.1111/epi.13121', use: 'Five-minute emergency threshold' },
  { cite: 'Avbersek & Sisodiya 2010, JNNP', doi: '10.1136/jnnp.2009.197996', use: 'The qualitative signs listed for the clinician' },
  { cite: 'Rosemergy 2013, Epilepsy & Behavior', doi: '10.1016/j.yebeh.2012.12.024', use: 'Snoring-like breathing afterwards' },
  { cite: 'Guerrini 1998, Epilepsia', doi: '10.1111/j.1528-1157.1998.tb01413.x', use: 'Lamotrigine in Dravet-type epilepsy: 17 of 21' },
  { cite: 'Phillips 2018, CPIC, Clin Pharmacol Ther', doi: '10.1002/cpt.1004', use: 'HLA-B*15:02 and carbamazepine or oxcarbazepine' },
  { cite: 'Khor 2014, Epilepsia', doi: '10.1111/epi.12802', use: 'HLA-B*15:02 odds ratio 38.5 (6.8 to 217) in Indian patients' },
  { cite: 'Amstutz 2014, Epilepsia', doi: '10.1111/epi.12564', use: 'HLA-B*15:02 guideline' },
  { cite: 'Chang 2025, Systematic Reviews', doi: '10.1186/s13643-025-02896-y', use: 'Exome sequencing finds a cause in about 34%' },
  { cite: 'NSGC 2022, J Genet Couns', doi: '10.1002/jgc4.1646', use: 'Genetic testing guideline' },
  { cite: 'Bauer 2017, Brain', doi: '10.1093/brain/aww322', use: 'Post-event EEG suppression exists' },
  { cite: 'Vlachou 2022, Epilepsia', doi: '10.1111/epi.17434', use: 'Post-event EEG suppression exists' },
];

export const CREDITS = [
  'EEG replay data: CHB-MIT Scalp EEG Database, PhysioNet (Open Data Commons Attribution 1.0). Shoeb 2009; Goldberger et al. 2000.',
  'Three.js (MIT). MediaPipe (Google, Apache-2.0) for the video step in the app.',
  'The 3D brain is an illustration with procedurally generated neurons. If the brain mesh is not included in a build, a schematic shape is drawn instead.',
];
