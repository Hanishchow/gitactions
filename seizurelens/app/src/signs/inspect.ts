/**
 * The series the extractor works from, exposed so the tuning tool can plot
 * them next to the thresholds. Same helpers and the same configuration as
 * extractSigns(), so what is drawn is what is judged.
 */
import { DEFAULT_CONFIG } from './config.ts';
import type { SignConfig } from './config.ts';
import type { FrameSample } from './types.ts';
import { LIMBS, cleanSamples, faceOk, motionEnergy, motionSpan, trackLimb } from './extract.ts';
import type { LimbName, LimbTrack } from './extract.ts';
import { count, isNum, medianFilter, resample, smooth } from './series.ts';
import type { Point } from './series.ts';

/** Overrides set to undefined mean "use the default" (the same rule as extractSigns). */
export function mergeConfig(overrides: Partial<SignConfig> = {}): SignConfig {
  const defined = Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== undefined)) as Partial<SignConfig>;
  return { ...DEFAULT_CONFIG, ...defined };
}

/**
 * Grid indices where the head turns back after a swing of at least `minSwing`
 * degrees: the same walk as countReversals(), but it says where.
 */
export function reversalIndices(values: number[], minSwing: number): number[] {
  const at: number[] = [];
  let dir = 0;
  let lo = NaN;
  let hi = NaN;
  values.forEach((y, i) => {
    if (!isNum(y)) {
      dir = 0;
      lo = NaN;
      hi = NaN;
      return;
    }
    if (!isNum(lo) || !isNum(hi)) {
      lo = y;
      hi = y;
      return;
    }
    if (dir === 0) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
      if (y - lo >= minSwing) {
        dir = 1;
        hi = y;
      } else if (hi - y >= minSwing) {
        dir = -1;
        lo = y;
      }
    } else if (dir === 1) {
      if (y > hi) hi = y;
      else if (hi - y >= minSwing) {
        at.push(i);
        dir = -1;
        lo = y;
      }
    } else {
      if (y < lo) lo = y;
      else if (y - lo >= minSwing) {
        at.push(i);
        dir = 1;
        hi = y;
      }
    }
  });
  return at;
}

export interface SeriesView {
  hz: number;
  /** seconds of the first and last usable frame */
  t0: number;
  seconds: number;
  /** per frame that has a usable face: time and the lower and higher of the two blink scores */
  blink: { t: number[]; min: number[]; max: number[] };
  /** smoothed head yaw on the grid (NaN = missing) and where it reversed */
  yaw: number[];
  yawReversals: number[];
  /** limb speeds (frame widths per second) on the grid, per limb that was visible */
  limbSpeed: Partial<Record<LimbName, number[]>>;
  /** movement energy (median-filtered mean of the visible limbs' speeds) and the active span, as grid indices */
  energy: number[];
  active: { first: number; last: number } | null;
  /** share of frames with a usable face, and seconds of usable yaw */
  faceCoverage: number;
  yawSeconds: number;
}

export function inspectSeries(samples: FrameSample[], overrides: Partial<SignConfig> = {}): SeriesView | null {
  const cfg = mergeConfig(overrides);
  const clean = cleanSamples(samples);
  if (clean.length < 2) return null;
  const first = clean[0] as FrameSample;
  const last = clean[clean.length - 1] as FrameSample;
  const t0 = first.t;
  const seconds = last.t - t0;
  const n = Math.floor(seconds * cfg.resampleHz + 1e-9) + 1;

  const blink = { t: [] as number[], min: [] as number[], max: [] as number[] };
  const yawPoints: Point[] = [];
  let faceFrames = 0;
  for (const s of clean) {
    if (!faceOk(s, cfg)) continue;
    if (isNum(s.eyeBlinkL) && isNum(s.eyeBlinkR)) {
      blink.t.push(s.t);
      blink.min.push(Math.min(s.eyeBlinkL, s.eyeBlinkR));
      blink.max.push(Math.max(s.eyeBlinkL, s.eyeBlinkR));
      faceFrames += 1;
    }
    if (isNum(s.yaw)) yawPoints.push({ t: s.t, v: s.yaw });
  }

  const yaw =
    yawPoints.length >= 2
      ? smooth(resample(yawPoints, t0, n, cfg.resampleHz, cfg.maxGapSeconds), Math.round(cfg.smoothSeconds * cfg.resampleHz))
      : new Array<number>(n).fill(NaN);

  const tracks: Partial<Record<LimbName, LimbTrack>> = {};
  const limbSpeed: Partial<Record<LimbName, number[]>> = {};
  for (const name of LIMBS) {
    const track = trackLimb(clean, name, cfg, t0, n);
    if (track) {
      tracks[name] = track;
      limbSpeed[name] = track.speed;
    }
  }
  const raw = motionEnergy(tracks, n);
  const energy = medianFilter(raw, Math.round(cfg.motionSmoothSeconds * cfg.resampleHz));
  const span = motionSpan(raw, cfg);

  return {
    hz: cfg.resampleHz,
    t0,
    seconds,
    blink,
    yaw,
    yawReversals: reversalIndices(yaw, cfg.yawMinSwingDegrees),
    limbSpeed,
    energy,
    active: span ? { first: span.firstIndex, last: span.lastIndex } : null,
    faceCoverage: faceFrames / clean.length,
    yawSeconds: count(yaw) / cfg.resampleHz,
  };
}

/** The settings the tool lets a person change, with a sensible slider range for each. */
export interface Knob {
  key: keyof SignConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  /** which sign it mainly affects */
  sign: string;
}

export const KNOBS: Knob[] = [
  { key: 'eyeClosedThreshold', label: 'Blink score above which an eye counts as closed', min: 0.1, max: 0.95, step: 0.01, sign: 'eyes_closed' },
  { key: 'eyeAgreementFraction', label: 'Share of face frames that must agree', min: 0.5, max: 0.95, step: 0.01, sign: 'eyes_closed' },
  { key: 'minFaceCoverage', label: 'Share of all frames that must contain a usable face', min: 0.1, max: 0.95, step: 0.01, sign: 'eyes_closed' },
  { key: 'faceConfidenceMin', label: 'Face confidence below which a frame is ignored', min: 0, max: 1, step: 0.05, sign: 'eyes_closed' },
  { key: 'yawMinSwingDegrees', label: 'Head swing (degrees) before a turn-back counts', min: 1, max: 30, step: 0.5, sign: 'side_to_side_head_movement' },
  { key: 'minYawReversals', label: 'Turn-backs per 10 s for "head moving side to side"', min: 1, max: 30, step: 0.5, sign: 'side_to_side_head_movement' },
  { key: 'stillYawReversals', label: 'Turn-backs per 10 s at or below which the head is "still"', min: 0, max: 10, step: 0.5, sign: 'side_to_side_head_movement' },
  { key: 'minYawSeconds', label: 'Seconds of usable yaw needed before answering', min: 1, max: 20, step: 0.5, sign: 'side_to_side_head_movement' },
  { key: 'minLimbSpeed', label: 'Limb speed below which a limb counts as still', min: 0.01, max: 0.5, step: 0.01, sign: 'asynchronous_movements' },
  { key: 'asyncCorrelationBelow', label: 'Left-right correlation below which movements are asynchronous', min: -0.5, max: 0.9, step: 0.05, sign: 'asynchronous_movements' },
  { key: 'syncCorrelationAtLeast', label: 'Left-right correlation at or above which they are in step', min: 0, max: 1, step: 0.05, sign: 'asynchronous_movements' },
  { key: 'motionSpeedThreshold', label: 'Mean limb speed that counts as movement', min: 0.01, max: 0.6, step: 0.01, sign: 'duration' },
  { key: 'minFluctuationSeconds', label: 'Shortest movement span judged for fluctuation (s)', min: 3, max: 60, step: 1, sign: 'fluctuating_course' },
  { key: 'burstHighRatio', label: 'A burst is "on" at this share of the peak', min: 0.2, max: 0.9, step: 0.05, sign: 'fluctuating_course' },
  { key: 'burstLowRatio', label: 'and "off" at this share of the peak or less', min: 0.02, max: 0.5, step: 0.01, sign: 'fluctuating_course' },
  { key: 'minBurstCycles', label: 'On-off-on returns needed for "fluctuating"', min: 1, max: 6, step: 1, sign: 'fluctuating_course' },
];

/**
 * The configuration to hand to the team: every setting, with the changed ones
 * listed so a reviewer sees what was tuned. `longDurationSeconds` stays null
 * unless a sourced number is entered.
 */
export function exportConfig(overrides: Partial<SignConfig>, meta: { clip?: string; tunedOn?: string } = {}): { _note: string; changed: Partial<SignConfig>; config: SignConfig; meta: typeof meta } {
  const config = mergeConfig(overrides);
  const changed: Partial<SignConfig> = {};
  for (const key of Object.keys(config) as (keyof SignConfig)[]) {
    if (config[key] !== DEFAULT_CONFIG[key]) (changed as Record<string, unknown>)[key] = config[key];
  }
  return {
    _note:
      'Thresholds tuned on acted or sample clips with tools/tune.html. This shows the pipeline measures what was acted; it says nothing about clinical accuracy. longDurationSeconds needs a cited source before it is set.',
    changed,
    config,
    meta,
  };
}
