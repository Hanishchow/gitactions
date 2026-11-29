/**
 * Video-sign extractor (task T6). Plain arrays in, plain object out; no
 * camera, no MediaPipe and no DOM, so every rule can be tested with synthetic
 * series.
 *
 * Rule for every sign: unknown (null) is a valid answer. A sign is null when
 * its inputs are missing, the tracker was not confident, or the evidence sits
 * between the "true" and "false" thresholds. The extractor never guesses.
 */

import { DEFAULT_CONFIG } from './config.ts';
import type { SignConfig } from './config.ts';
import type { FrameSample, SignReport, Tri } from './types.ts';
import {
  count,
  countReversals,
  isNum,
  meanOf,
  medianFilter,
  pearson,
  resample,
  rhythmPeak,
  smooth,
  speedFromPositions,
  stdOf,
} from './series.ts';
import type { Point } from './series.ts';

export type LimbName = 'wristL' | 'wristR' | 'ankleL' | 'ankleR';
export const LIMBS: LimbName[] = ['wristL', 'wristR', 'ankleL', 'ankleR'];

export const faceOk = (s: FrameSample, cfg: SignConfig): boolean =>
  !(isNum(s.faceConfidence) && s.faceConfidence < cfg.faceConfidenceMin);

const poseOk = (s: FrameSample, cfg: SignConfig): boolean =>
  !(isNum(s.poseConfidence) && s.poseConfidence < cfg.poseConfidenceMin);

const fmt = (x: number, digits = 2): string => x.toFixed(digits);

/** Finite timestamps only, sorted, one sample per timestamp. The input is not changed. */
export function cleanSamples(samples: FrameSample[]): FrameSample[] {
  const sorted = samples.filter((s) => s && isNum(s.t)).sort((a, b) => a.t - b.t);
  const out: FrameSample[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && s.t - last.t < 1e-9) continue;
    out.push(s);
  }
  return out;
}

// --------------------------------------------------------------------------- eyes

function eyesClosed(clean: FrameSample[], cfg: SignConfig, notes: string[]): Tri {
  let faceFrames = 0;
  let closed = 0;
  let open = 0;
  for (const s of clean) {
    if (!faceOk(s, cfg)) continue;
    const l = s.eyeBlinkL;
    const r = s.eyeBlinkR;
    if (!isNum(l) || !isNum(r)) continue;
    faceFrames += 1;
    if (l > cfg.eyeClosedThreshold && r > cfg.eyeClosedThreshold) closed += 1;
    else if (l <= cfg.eyeClosedThreshold && r <= cfg.eyeClosedThreshold) open += 1;
  }
  if (faceFrames < cfg.minFaceFrames) {
    notes.push(`eyes_closed: unknown. Only ${faceFrames} frames with a usable face (need ${cfg.minFaceFrames}).`);
    return null;
  }
  const coverage = faceFrames / clean.length;
  if (coverage < cfg.minFaceCoverage) {
    notes.push(
      `eyes_closed: unknown. The face was usable in ${fmt(coverage * 100, 0)}% of frames (need ${fmt(cfg.minFaceCoverage * 100, 0)}%).`,
    );
    return null;
  }
  if (closed / faceFrames >= cfg.eyeAgreementFraction) return true;
  if (open / faceFrames >= cfg.eyeAgreementFraction) return false;
  notes.push(
    `eyes_closed: unknown. Eyes were closed in ${fmt((closed / faceFrames) * 100, 0)}% and open in ${fmt((open / faceFrames) * 100, 0)}% of face frames; neither reaches ${fmt(cfg.eyeAgreementFraction * 100, 0)}%.`,
  );
  return null;
}

// --------------------------------------------------------------------------- head

function headMovement(
  clean: FrameSample[],
  cfg: SignConfig,
  t0: number,
  n: number,
  notes: string[],
): Tri {
  const points: Point[] = [];
  for (const s of clean) {
    if (faceOk(s, cfg) && isNum(s.yaw)) points.push({ t: s.t, v: s.yaw });
  }
  if (points.length < 2) {
    notes.push('side_to_side_head_movement: unknown. No usable head yaw.');
    return null;
  }
  const yaw = smooth(
    resample(points, t0, n, cfg.resampleHz, cfg.maxGapSeconds),
    Math.round(cfg.smoothSeconds * cfg.resampleHz),
  );
  const seconds = count(yaw) / cfg.resampleHz;
  if (seconds < cfg.minYawSeconds) {
    notes.push(
      `side_to_side_head_movement: unknown. Only ${fmt(seconds, 1)} s of usable head yaw (need ${cfg.minYawSeconds} s).`,
    );
    return null;
  }
  const rate = (countReversals(yaw, cfg.yawMinSwingDegrees) / seconds) * 10;
  if (rate >= cfg.minYawReversals) return true;
  if (rate <= cfg.stillYawReversals) return false;
  notes.push(
    `side_to_side_head_movement: unknown. ${fmt(rate, 1)} direction changes per 10 s is between ${cfg.stillYawReversals} and ${cfg.minYawReversals}.`,
  );
  return null;
}

// --------------------------------------------------------------------------- limbs

export interface LimbTrack {
  x: number[];
  y: number[];
  speed: number[];
}

export function trackLimb(
  clean: FrameSample[],
  name: LimbName,
  cfg: SignConfig,
  t0: number,
  n: number,
): LimbTrack | null {
  const xs: Point[] = [];
  const ys: Point[] = [];
  for (const s of clean) {
    if (!poseOk(s, cfg)) continue;
    const p = s[name];
    if (!p) continue;
    const [px, py] = p;
    if (isNum(px) && isNum(py)) {
      xs.push({ t: s.t, v: px });
      ys.push({ t: s.t, v: py });
    }
  }
  if (xs.length < 2) return null;
  const x = resample(xs, t0, n, cfg.resampleHz, cfg.maxGapSeconds);
  const y = resample(ys, t0, n, cfg.resampleHz, cfg.maxGapSeconds);
  const speed = smooth(
    speedFromPositions(x, y, cfg.resampleHz),
    Math.round(cfg.smoothSeconds * cfg.resampleHz),
  );
  return { x, y, speed };
}

function asynchrony(
  tracks: Partial<Record<LimbName, LimbTrack>>,
  cfg: SignConfig,
  notes: string[],
): Tri {
  const pairs: Array<[LimbName, LimbName, string]> = [
    ['wristL', 'wristR', 'wrists'],
    ['ankleL', 'ankleR', 'ankles'],
  ];
  const minCount = Math.round(cfg.minLimbSeconds * cfg.resampleHz);
  let weighted = 0;
  let total = 0;
  const reasons: string[] = [];
  for (const [a, b, label] of pairs) {
    const ta = tracks[a];
    const tb = tracks[b];
    if (!ta || !tb) {
      reasons.push(`${label} not both visible`);
      continue;
    }
    if (!(meanOf(ta.speed) >= cfg.minLimbSpeed) || !(meanOf(tb.speed) >= cfg.minLimbSpeed)) {
      reasons.push(`${label}: only one side (or neither) is moving`);
      continue;
    }
    // Judge synchrony only on frames where at least one side moves. Frames
    // where both are still would make any two limbs look "in step".
    const a1 = ta.speed.map((s, i) => {
      const o = tb.speed[i];
      return (isNum(s) && s >= cfg.minLimbSpeed) || (isNum(o) && o >= cfg.minLimbSpeed) ? s : NaN;
    });
    const b1 = tb.speed.map((s, i) => (isNum(a1[i]) ? s : NaN));
    const { r, n } = pearson(a1, b1, minCount);
    if (!isNum(r)) {
      reasons.push(`${label}: not enough shared movement to compare`);
      continue;
    }
    weighted += r * n;
    total += n;
  }
  if (total === 0) {
    notes.push(`asynchronous_movements: unknown. ${reasons.join('; ') || 'No limb data.'}.`);
    return null;
  }
  const r = weighted / total;
  if (r < cfg.asyncCorrelationBelow) return true;
  if (r >= cfg.syncCorrelationAtLeast) return false;
  notes.push(
    `asynchronous_movements: unknown. Left-right speed correlation ${fmt(r)} is between ${cfg.asyncCorrelationBelow} and ${cfg.syncCorrelationAtLeast}.`,
  );
  return null;
}

export function motionEnergy(tracks: Partial<Record<LimbName, LimbTrack>>, n: number): number[] {
  const out = new Array<number>(n).fill(NaN);
  const speeds = LIMBS.map((name) => tracks[name]?.speed).filter(
    (s): s is number[] => Array.isArray(s),
  );
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let c = 0;
    for (const speed of speeds) {
      const v = speed[i];
      if (isNum(v)) {
        sum += v;
        c += 1;
      }
    }
    if (c > 0) out[i] = sum / c;
  }
  return out;
}

export interface MotionSpan {
  firstIndex: number;
  lastIndex: number;
  seconds: number;
  energy: number[]; // smoothed
}

export function motionSpan(energyRaw: number[], cfg: SignConfig): MotionSpan | null {
  // A median, not an average: a one-frame landmark glitch must not stretch the duration.
  const energy = medianFilter(energyRaw, Math.round(cfg.motionSmoothSeconds * cfg.resampleHz));
  let first = -1;
  let last = -1;
  for (let i = 0; i < energy.length; i++) {
    const e = energy[i];
    if (isNum(e) && e > cfg.motionSpeedThreshold) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return null;
  return { firstIndex: first, lastIndex: last, seconds: (last - first + 1) / cfg.resampleHz, energy };
}

function longDuration(
  span: MotionSpan | null,
  measured: boolean,
  n: number,
  cfg: SignConfig,
  notes: string[],
): Tri {
  if (cfg.longDurationSeconds === null) {
    notes.push(
      'long_duration: not reported. No cited clinical cutoff is configured (config.longDurationSeconds is null); a sourced number is needed.',
    );
    return null;
  }
  if (!measured || !span) {
    notes.push('long_duration: unknown. Limb movement could not be measured.');
    return null;
  }
  if (span.seconds >= cfg.longDurationSeconds) return true;
  const edge = Math.round(0.5 * cfg.resampleHz);
  if (span.firstIndex <= edge || span.lastIndex >= n - 1 - edge) {
    notes.push(
      `long_duration: unknown. Movement runs to the edge of the clip, so ${fmt(span.seconds, 1)} s is only a lower bound.`,
    );
    return null;
  }
  return false;
}

function fluctuation(span: MotionSpan | null, cfg: SignConfig, notes: string[]): Tri {
  if (!span) {
    notes.push('fluctuating_course: unknown. No limb movement to analyse.');
    return null;
  }
  if (span.seconds < cfg.minFluctuationSeconds) {
    notes.push(
      `fluctuating_course: unknown. Movement lasted ${fmt(span.seconds, 1)} s (need ${cfg.minFluctuationSeconds} s).`,
    );
    return null;
  }
  const bursts = smooth(span.energy, Math.round(cfg.burstSmoothSeconds * cfg.resampleHz));
  let peak = 0;
  for (let i = span.firstIndex; i <= span.lastIndex; i++) {
    const e = bursts[i];
    if (isNum(e) && e > peak) peak = e;
  }
  if (peak <= 0) return null;
  const high = cfg.burstHighRatio * peak;
  const low = cfg.burstLowRatio * peak;
  let state: 'start' | 'high' | 'low' = 'start';
  let cycles = 0;
  for (let i = span.firstIndex; i <= span.lastIndex; i++) {
    const e = bursts[i];
    if (!isNum(e)) continue;
    if (e >= high) {
      if (state === 'low') cycles += 1;
      state = 'high';
    } else if (e <= low && state === 'high') {
      state = 'low';
    }
  }
  if (cycles >= cfg.minBurstCycles) return true;
  if (cycles === 0) return false;
  notes.push(
    `fluctuating_course: unknown. ${cycles} pause-and-resume cycle(s); need ${cfg.minBurstCycles} for true or none for false.`,
  );
  return null;
}

// --------------------------------------------------------------------------- rhythm

function rhythm(
  tracks: Partial<Record<LimbName, LimbTrack>>,
  cfg: SignConfig,
): number | null {
  let best: number | null = null;
  const minCount = Math.round(cfg.minRhythmSeconds * cfg.resampleHz);
  for (const name of LIMBS) {
    const track = tracks[name];
    if (!track) continue;
    for (const axis of [track.x, track.y]) {
      if (count(axis) < minCount) continue;
      if (!(stdOf(axis) >= cfg.minRhythmAmplitude)) continue;
      const peak = rhythmPeak(axis, cfg.resampleHz, cfg.rhythmMinHz, cfg.rhythmMaxHz, cfg.rhythmDetrendSeconds);
      if (best === null || peak > best) best = peak;
    }
  }
  return best;
}

// --------------------------------------------------------------------------- main

const unknownReport = (note: string, duration = 0): SignReport => ({
  observations: {
    eyes_closed: null,
    side_to_side_head_movement: null,
    asynchronous_movements: null,
    long_duration: null,
    fluctuating_course: null,
  },
  durationSeconds: duration,
  rhythmScore: null,
  notes: [note],
});

/**
 * Turns the frames of one event into sign observations.
 *
 * @param samples one entry per video frame (any order; unusable entries are skipped)
 * @param config  overrides for any threshold in `DEFAULT_CONFIG`
 */
export function extractSigns(samples: FrameSample[], config: Partial<SignConfig> = {}): SignReport {
  // An override set to `undefined` means "use the default", not "erase it".
  const defined = Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== undefined),
  ) as Partial<SignConfig>;
  const cfg: SignConfig = { ...DEFAULT_CONFIG, ...defined };
  const clean = cleanSamples(samples);
  if (clean.length < 2) return unknownReport('All signs unknown: fewer than 2 usable frames.');

  const first = clean[0] as FrameSample;
  const last = clean[clean.length - 1] as FrameSample;
  const t0 = first.t;
  const clipSeconds = last.t - t0;
  const n = Math.floor(clipSeconds * cfg.resampleHz + 1e-9) + 1;
  const notes: string[] = [];

  const eyes = eyesClosed(clean, cfg, notes);
  const head = headMovement(clean, cfg, t0, n, notes);

  const tracks: Partial<Record<LimbName, LimbTrack>> = {};
  for (const name of LIMBS) {
    const track = trackLimb(clean, name, cfg, t0, n);
    if (track) tracks[name] = track;
  }

  const asynchronous = asynchrony(tracks, cfg, notes);

  const energy = motionEnergy(tracks, n);
  const measured = count(energy) >= Math.round(cfg.minLimbSeconds * cfg.resampleHz);
  const span = measured ? motionSpan(energy, cfg) : null;
  if (!measured) {
    notes.push('duration: limb movement could not be measured; durationSeconds is the length of the clip.');
  } else if (!span) {
    notes.push('duration: no limb movement above the motion threshold; durationSeconds is 0.');
  }

  const long = longDuration(span, measured, n, cfg, notes);
  const fluctuating = measured ? fluctuation(span, cfg, notes) : null;
  if (!measured) notes.push('fluctuating_course: unknown. Limb movement could not be measured.');

  const durationSeconds = measured ? (span ? span.seconds : 0) : clipSeconds;

  return {
    observations: {
      eyes_closed: eyes,
      side_to_side_head_movement: head,
      asynchronous_movements: asynchronous,
      long_duration: long,
      fluctuating_course: fluctuating,
    },
    durationSeconds,
    rhythmScore: rhythm(tracks, cfg),
    notes,
  };
}
