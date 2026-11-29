/**
 * The EEG step: decoding, filtering, windows, features, personal baseline,
 * model, and the rule that turns windows into one ledger sign.
 * All the maths is imported from ../../engine and ../../models; this file only
 * wires it together, so the app and the engine tests cannot drift apart.
 */
import { bandpass } from '../../engine/eeg_filter.js';
import { FS, windowFeatures, windows } from '../../engine/eeg_features.js';
import { baselineStats, predictPost, toLedgerSign } from '../../engine/eeg_model.js';
import model from '../../models/eeg_post_lr.json' with { type: 'json' };

/** The replayed recording, as stored in public/demo_eeg.json. */
export interface DemoEeg {
  about: string;
  fs: number;
  channels: string[];
  encoding: string;
  scale_uv_per_unit: number;
  baseline: { source: string; start_s: number; seconds: number; data: string[] };
  event: {
    source: string;
    start_s: number;
    seconds: number;
    seizure_start_s: number;
    seizure_end_s: number;
    data: string[];
  };
}

export type FeatureVector = Record<string, number>;
export type BaselineStats = ReturnType<typeof baselineStats>;

export interface WindowResult {
  startS: number;
  endS: number;
  probability: number;
  flag: boolean;
}

// ---- the decision rule (stated in status/claude-2.md) ---------------------------------
/** Windows that count: they start at or after the headband went on and end within this many seconds. */
export const DECISION_SPAN_S = 120;
/** "Post-event slowing present" when at least this share of those windows is flagged (the model's own event-level rule). */
export const MIN_FLAGGED_FRACTION = 0.5;
/**
 * "Absent" only when fewer than this share is flagged. Between the two the result is "borderline" and the
 * ledger gets nothing: a result of 44% flagged against 0% before the event is not evidence that there was no
 * slowing, and counting it as "absent" would push the probability the wrong way.
 * This band was added after the demo recording came out at 44%; it is a design choice, not a validated one.
 */
export const ABSENT_BELOW_FRACTION = 0.25;
/** Fewest windows that can support a decision (4 s windows every 2 s: 10 windows is 22 s of signal). */
export const MIN_WINDOWS = 10;
/** The model was trained on the first 5 minutes after a seizure. Later than this is outside what it has seen. */
export const TRAINED_UP_TO_S = 300;
/** A calm baseline needs this much recording to give stable medians. */
export const MIN_BASELINE_S = 120;

export const EEG_MODEL = model;
export const EEG_SIGN = toLedgerSign(model);
export const LR_POS = model.leave_one_patient_out.lr_pos;
export const LR_NEG = model.leave_one_patient_out.lr_neg;

/** int16 little-endian base64, one string per channel, scaled to microvolts. */
export function decodeChannel(b64: string, scaleUvPerUnit: number): number[] {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 32768) v -= 65536;
    out[i] = v * scaleUvPerUnit;
  }
  return out;
}

export function decodeRecording(data: string[], scaleUvPerUnit: number): number[][] {
  return data.map((b64) => decodeChannel(b64, scaleUvPerUnit));
}

/** Band-pass 0.5-40 Hz (zero phase), then one feature vector per 4 s window every 2 s. */
export function featureVectors(x: number[][], fs = FS): { startS: number; vector: FeatureVector }[] {
  const filtered: number[][] = bandpass(x);
  const out: { startS: number; vector: FeatureVector }[] = [];
  for (const { start, window } of windows(filtered, fs, 4, 2)) {
    out.push({ startS: start / fs, vector: windowFeatures(window, fs) as FeatureVector });
  }
  return out;
}

export interface Decision {
  rule: string;
  /** seconds after the end of the event at which the headband went on */
  headbandOnAfterS: number;
  windowsUsed: number;
  flagged: number;
  fraction: number | null;
  /** present (at least half flagged), absent (under a quarter), borderline (in between), unknown (too few windows) */
  state: 'present' | 'absent' | 'borderline' | 'unknown';
  /** true / false only for present / absent; null otherwise, and a null contributes nothing to the ledger */
  slowingPresent: boolean | null;
  warnings: string[];
}

export interface EegAnalysis {
  fs: number;
  seizureStartS: number;
  seizureEndS: number;
  baselineWindows: number;
  baselineStats: BaselineStats;
  event: WindowResult[];
}

/** Baseline stats from the calm recording, then a probability for every window of the event recording. */
export function analyse(demo: DemoEeg, decoded?: { baseline: number[][]; event: number[][] }): EegAnalysis {
  const fs = demo.fs;
  const baseline = decoded?.baseline ?? decodeRecording(demo.baseline.data, demo.scale_uv_per_unit);
  const event = decoded?.event ?? decodeRecording(demo.event.data, demo.scale_uv_per_unit);
  const base = featureVectors(baseline, fs);
  const stats = baselineStats(base.map((b) => b.vector));
  const results: WindowResult[] = featureVectors(event, fs).map(({ startS, vector }) => {
    const { probability, flag } = predictPost(model, vector, stats);
    return { startS, endS: startS + 4, probability, flag };
  });
  return {
    fs,
    seizureStartS: demo.event.seizure_start_s,
    seizureEndS: demo.event.seizure_end_s,
    baselineWindows: base.length,
    baselineStats: stats,
    event: results,
  };
}

/**
 * The rule: take the windows that start after the headband went on and end
 * within 120 s of that moment. "Slowing present" if at least half are flagged,
 * "absent" if fewer, unknown if there are fewer than 10 windows.
 */
export function decide(a: EegAnalysis, headbandOnAfterS = 0): Decision {
  const from = a.seizureEndS + headbandOnAfterS;
  const to = from + DECISION_SPAN_S;
  const used = a.event.filter((w) => w.startS >= from && w.endS <= to);
  const flagged = used.filter((w) => w.flag).length;
  const warnings: string[] = [];
  if (headbandOnAfterS > TRAINED_UP_TO_S) {
    warnings.push(
      `The headband went on more than 5 minutes after the event. The model was trained on the first 5 minutes after a seizure, so this window is outside what it has seen: do not rely on the result.`,
    );
  }
  if (used.length < MIN_WINDOWS) {
    warnings.push(`Only ${used.length} windows fall in the 2 minutes after the headband went on (at least ${MIN_WINDOWS} are needed), so there is no result.`);
  }
  const fraction = used.length > 0 ? flagged / used.length : null;
  let state: Decision['state'] = 'unknown';
  if (fraction !== null && used.length >= MIN_WINDOWS) {
    state = fraction >= MIN_FLAGGED_FRACTION ? 'present' : fraction < ABSENT_BELOW_FRACTION ? 'absent' : 'borderline';
  }
  if (state === 'borderline') {
    warnings.push(
      `Borderline: ${(fraction! * 100).toFixed(0)}% of the windows were flagged. That is more than a calm recording gives, but less than the ${MIN_FLAGGED_FRACTION * 100}% the rule needs, so the result is not used in the probability.`,
    );
  }
  return {
    rule:
      `Slowing is "present" when at least ${MIN_FLAGGED_FRACTION * 100}% of the 4-second windows in the 2 minutes after the headband went on are flagged by the model, ` +
      `"absent" when fewer than ${ABSENT_BELOW_FRACTION * 100}% are, and "borderline" (not used) in between.`,
    headbandOnAfterS,
    windowsUsed: used.length,
    flagged,
    fraction,
    state,
    slowingPresent: state === 'present' ? true : state === 'absent' ? false : null,
    warnings,
  };
}

/** Share of windows flagged inside a time range of the event recording, for the honest "does it differ?" check. */
export function flaggedShare(a: EegAnalysis, fromS: number, toS: number): { windows: number; flagged: number; share: number | null } {
  const used = a.event.filter((w) => w.startS >= fromS && w.endS <= toS);
  const flagged = used.filter((w) => w.flag).length;
  return { windows: used.length, flagged, share: used.length ? flagged / used.length : null };
}

/** The ledger observation for the EEG sign: true / false, or undefined when unknown. */
export function eegObservation(d: Decision): boolean | undefined {
  return d.slowingPresent === null ? undefined : d.slowingPresent;
}
