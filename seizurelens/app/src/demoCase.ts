/**
 * The built-in demo case. It needs no camera: a made-up 90-second event is
 * written as FrameSamples (what the browser sampler would produce from video),
 * then goes through the same extractSigns() as a real clip.
 *
 * It is the "conflict example": eyes closed, head shaking, limbs out of step,
 * movement in bursts (all signs that lean toward a non-epileptic event) while
 * the person has also bitten the side of the tongue (a sign that leans hard
 * toward an epileptic event). The ledger shows the disagreement.
 *
 * EXAMPLE CASE, NOT PATIENT DATA.
 */
import { extractSigns } from './signs/index.ts';
import type { FrameSample, SignReport } from './signs/index.ts';

export const DEMO_LABEL = 'Example case, not patient data';
export const DEMO_FPS = 15;
export const DEMO_SECONDS = 90;

const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/** 15 frames per second for 90 s; deterministic, so the demo never changes between runs. */
export function demoSamples(): FrameSample[] {
  const rand = lcg(2026);
  const out: FrameSample[] = [];
  const n = DEMO_FPS * DEMO_SECONDS;
  for (let i = 0; i <= n; i++) {
    const t = i / DEMO_FPS;
    const jitter = () => (rand() - 0.5) * 0.002;
    // movement comes in bursts: 6 s on, 6 s off, from 4 s to 88 s (whole seconds, where the 2 Hz motion crosses zero)
    const on = t >= 4 && t < 88 && Math.floor((t - 4) / 6) % 2 === 0 ? 1 : 0;
    out.push({
      t,
      eyeBlinkL: 0.9 + (rand() - 0.5) * 0.08,
      eyeBlinkR: 0.9 + (rand() - 0.5) * 0.08,
      yaw: t >= 4 && t < 88 ? 22 * Math.sin(2 * Math.PI * 1.1 * t) : (rand() - 0.5),
      wristL: [0.3 + 0.05 * on * Math.sin(2 * Math.PI * 2 * t) + jitter(), 0.5 + jitter()],
      wristR: [0.7 + 0.05 * on * Math.sin(2 * Math.PI * 2 * t + Math.PI / 2) + jitter(), 0.5 + jitter()],
      faceConfidence: 1,
      poseConfidence: 0.95,
    });
  }
  return out;
}

export function demoReport(): SignReport {
  return extractSigns(demoSamples());
}
