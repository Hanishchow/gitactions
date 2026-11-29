/** Wording that must be identical on the page and in the printed report. */

export const DISCLAIMER = 'Not a medical device. It supports a doctor; it does not diagnose.';

export const PRIVACY =
  'Video is analysed in this browser. Nothing is uploaded, there is no analytics, and the app makes no network calls while it runs: everything it needs is bundled with it.';

export const PRIOR_HELP =
  'Your estimate, before any sign, that an event like this is epileptic (for example, how common each kind of event is in your clinic). It is the doctor\'s number, not the app\'s, and every result moves from it.';

export const EEG_LABEL = 'Replayed example recording (CHB-MIT, PhysioNet), not live.';

export const EEG_CAVEAT =
  'Weak evidence (likelihood ratio about 2). The model was trained on epileptic recordings only and compares the person with their own calm baseline; it can say "slowing after the event", never "this is PNES". It needs a 5-minute calm baseline and a headband on within the first minutes after the event.';

/** The replayed recording is from a patient the shipped model was trained on. Say so wherever the replay appears. */
export const EEG_IN_SAMPLE =
  'This replayed recording is from patient chb01, one of the 8 patients the shipped model was trained on, so what it shows is not a test of the model. When chb01 was held out in testing, the model scored an AUROC of 0.57 (second-worst of the 8) and caught 2 of 6 seizures.';

export const NEVER_CLAIM: string[] = [
  'It never says "this is PNES" or "this is epilepsy". It combines published likelihood ratios into a probability with a range, starting from the doctor\'s own prior.',
  'The EEG model was trained on epileptic recordings only (CHB-MIT, 8 patients). It can report slowing after an event compared with the person\'s own baseline. What a non-epileptic event looks like in EEG is an assumption from the literature that a clinician must confirm.',
  'The video signs are rules with published weights, not a trained model: no public video dataset of non-epileptic events exists. Thresholds were set on acted clips, which shows the pipeline works and says nothing about clinical accuracy.',
  'It does not classify genetic variants, does not read raw DNA, and "no flag" never means a drug is safe. Variants of uncertain significance never flag anything.',
  'It does not replace video-EEG, a neurologist, or a genetic counsellor.',
  'It has not been validated in patients and is not a medical device.',
];

export const GENES_NOTE = 'No flag does not mean safe. The table covers a few genes and drugs; the laboratory, not this tool, classifies variants.';

export const CONFLICT_TEXT = 'The signs disagree: video-EEG is needed.';

export const DEMO_ABOUT =
  'The demo case is made up: a 90-second event written as numbers, run through the same sign extractor as a real video. It is the conflict example (eyes closed, head shaking, limbs out of step, but a bite on the side of the tongue).';
