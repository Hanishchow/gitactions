/**
 * The case as the app holds it, and the one function that turns it into the
 * ledger's answer. No maths of its own: posterior() and nextBestTest() are the
 * engine's.
 */
import { nextBestTest, posterior } from '../../engine/ledger.js';
import { toLedgerObservations } from './signs/index.ts';
import type { SignReport } from './signs/index.ts';
import type { Decision } from './eegPipeline.ts';

export type Tri = true | false | undefined; // undefined = unknown, contributes nothing

/** Signs the person at the bedside or the clinician enters; ids are the ledger's. */
export const MANUAL_SIGNS: { id: string; label: string; hint: string }[] = [
  { id: 'lateral_tongue_bite', label: 'Bite on the side of the tongue', hint: 'Strong evidence for an epileptic event when present (Brigo 2012).' },
  { id: 'prolactin_raised', label: 'Serum prolactin raised 10-20 minutes after the event', hint: 'Needs a blood sample in that window. Helps for tonic-clonic and complex partial seizures, not for fainting.' },
  { id: 'hrv_csi_high', label: 'Cardiosympathetic index high (heart-rate variability)', hint: 'One small study of temporal lobe epilepsy (26 patients), tested on its own data: treat as weak.' },
  { id: 'pelvic_thrusting', label: 'Pelvic thrusting', hint: 'Listed for the clinician; no likelihood ratio yet.' },
  { id: 'ictal_crying', label: 'Ictal crying', hint: 'Listed for the clinician; no likelihood ratio yet.' },
  { id: 'memory_of_event', label: 'Memory of the event', hint: 'Listed for the clinician; no likelihood ratio yet.' },
  { id: 'no_postictal_confusion', label: 'No postictal confusion', hint: 'Listed for the clinician; no likelihood ratio yet.' },
  { id: 'postictal_stertorous_breathing', label: 'Postictal stertorous breathing', hint: 'Convulsive events only; points toward an epileptic event.' },
];

export interface CaseState {
  /** the doctor's estimate before any sign, strictly between 0 and 1 */
  prior: number;
  /** what the video step measured, or null before there is one */
  video: SignReport | null;
  /** what a person entered by hand, by ledger sign id */
  manual: Record<string, Tri>;
  /** the EEG step's decision, or null before it has run */
  eeg: Decision | null;
  /** where the case comes from, for the labels */
  source: 'demo' | 'upload' | 'camera';
}

export const DEFAULT_PRIOR = 0.5;

export function clampPrior(p: number): number {
  if (!Number.isFinite(p)) return DEFAULT_PRIOR;
  return Math.min(0.99, Math.max(0.01, p));
}

/** Video and hand-entered signs only; experimental EEG is not diagnostic evidence. */
export function observationsOf(state: CaseState): Record<string, boolean> {
  // Real-clip event boundaries and extractor accuracy are unvalidated. Only
  // the synthetic demo may supply automatic observations to this ledger.
  const obs: Record<string, boolean> = state.source === 'demo' && state.video ? toLedgerObservations(state.video) : {};
  // A yes or no entered by hand overrides what the video said; "unknown" entries change nothing.
  for (const [id, v] of Object.entries(state.manual)) {
    if (id !== 'eeg_post_slowing' && (v === true || v === false)) obs[id] = v;
  }
  return obs;
}

export type LedgerResult = ReturnType<typeof posterior>;

export interface CaseView {
  state: CaseState;
  observations: Record<string, boolean>;
  result: LedgerResult;
  suggestions: ReturnType<typeof nextBestTest>;
}

export function computeView(state: CaseState): CaseView {
  const observations = observationsOf(state);
  const result = posterior({ prior: clampPrior(state.prior), observations });
  const suggestions = nextBestTest(result);
  return { state, observations, result, suggestions };
}

/** "39%" style, rounded to one decimal under 10% and above 90%, whole numbers between. */
export function pct(p: number): string {
  const x = p * 100;
  return x < 10 || x > 90 ? `${x.toFixed(1)}%` : `${x.toFixed(0)}%`;
}
