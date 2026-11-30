// The workbench's state and the one function that turns it into the ledger's answer. No maths of its own:
// posterior() and nextBestTest() are the engine's (vendor/engine/ledger.js is a copy of engine/ledger.js).
// The experimental EEG is deliberately NOT an input here: it never enters the probability.
import { posterior, nextBestTest, SIGNS } from '../../vendor/engine/ledger.js';

/** Signs with a published likelihood ratio, in the order they are shown. */
export const SCORED_IDS = ['eyes_closed', 'lateral_tongue_bite', 'prolactin_raised', 'hrv_csi_high'];
/** Signs listed for the clinician: they have no likelihood ratio, so they never change the number. */
export const CHIP_IDS = SIGNS.filter((s) => s.qualitative).map((s) => s.id);
/** The five signs a video extractor can report. */
export const VIDEO_IDS = ['eyes_closed', 'side_to_side_head_movement', 'asynchronous_movements', 'long_duration', 'fluctuating_course'];

export const DEFAULT_PRIOR = 0.5;
export const clampPrior = (p) => (Number.isFinite(p) ? Math.min(0.99, Math.max(0.01, p)) : DEFAULT_PRIOR);

/**
 * @typedef {{ prior:number, source:'example'|'clip'|'camera',
 *             entries:Record<string,'yes'|'no'|'unknown'>,   // what a person entered by hand
 *             measured:Record<string,boolean|null> }} CaseState   // what an analyser measured (null = unknown)
 */

/** @returns {CaseState} */
export const emptyState = (source = 'clip') => ({ prior: DEFAULT_PRIOR, source, entries: {}, measured: {} });

/** The made-up conflict example: eyes closed, head shaking, limbs out of step, a fluctuating course, plus a tongue bite. */
export function exampleState() {
  return {
    prior: DEFAULT_PRIOR,
    source: 'example',
    entries: { lateral_tongue_bite: 'yes' },
    measured: { eyes_closed: true, side_to_side_head_movement: true, asynchronous_movements: true, long_duration: null, fluctuating_course: true },
  };
}

/** What the ledger is given: measured values first, then explicit hand entries on top. */
const KNOWN_IDS = new Set(SIGNS.map((s) => s.id));
/** An id the ledger does not know (a buggy analyser, a hostile page) is dropped here, so it can never make the ledger throw. */
const usable = (id) => KNOWN_IDS.has(id) && id !== 'eeg_post_slowing'; // the EEG is never an input: experimental, excluded

export function observationsOf(state) {
  const obs = {};
  for (const [id, v] of Object.entries(state.measured ?? {})) if (usable(id) && (v === true || v === false)) obs[id] = v;
  for (const [id, v] of Object.entries(state.entries ?? {})) {
    if (!usable(id)) continue;
    if (v === 'yes') obs[id] = true;
    else if (v === 'no') obs[id] = false;
    else if (v === 'unknown') delete obs[id];
  }
  return obs;
}

export function computeView(state) {
  const observations = observationsOf(state);
  const result = posterior({ prior: clampPrior(state.prior), observations });
  return { state, observations, result, suggestions: nextBestTest(result) };
}

/** How a sign's current value was reached: 'hand', 'measured' or 'unknown'. */
export function originOf(state, id) {
  const e = state.entries?.[id];
  if (e === 'yes' || e === 'no') return 'hand';
  if (e === 'unknown') return 'unknown';
  const m = state.measured?.[id];
  return m === true || m === false ? 'measured' : 'unknown';
}

/** The value shown for a sign: true / false / null. */
export function valueOf(state, id) {
  const e = state.entries?.[id];
  if (e === 'yes') return true;
  if (e === 'no') return false;
  if (e === 'unknown') return null;
  const m = state.measured?.[id];
  return m === true || m === false ? m : null;
}

/**
 * Plug-in point for the real analyser. An analyser takes a File and returns
 * { observations: { <sign id>: true | false | null }, notes?: string[] }. Unknown ids are ignored; null means unknown.
 * Nothing in this build ships an analyser: window.SeizureLensAnalyzer is the hook the app's MediaPipe code can fill.
 */
export function applyAnalysis(state, analysis, source = 'clip') {
  const known = new Set(SIGNS.map((s) => s.id));
  const measured = {};
  for (const [id, v] of Object.entries(analysis?.observations ?? {})) {
    if (!known.has(id) || id === 'eeg_post_slowing') continue;
    measured[id] = v === true || v === false ? v : null;
  }
  return { ...state, source, measured, notes: Array.isArray(analysis?.notes) ? analysis.notes.map(String) : [] };
}

export const hasAnyEvidence = (view) => view.result.contributions.length > 0 || view.result.qualitative.length > 0;
