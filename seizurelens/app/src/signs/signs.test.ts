import test from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_CONFIG, extractSigns, toLedgerObservations } from './index.ts';
import type { FrameSample, SignConfig } from './index.ts';

// ------------------------------------------------------------------ helpers

const HZ = 30;
const TWO_PI = 2 * Math.PI;

/** Small deterministic random numbers, so the tests never flake. */
const lcg = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/** One FrameSample per video frame, from t = 0 to `seconds` inclusive. */
const frames = (seconds: number, make: (t: number, i: number) => Partial<FrameSample>): FrameSample[] => {
  const out: FrameSample[] = [];
  const n = Math.round(seconds * HZ);
  for (let i = 0; i <= n; i++) {
    const t = i / HZ;
    out.push({ t, ...make(t, i) });
  }
  return out;
};

const obs = (samples: FrameSample[], config: Partial<SignConfig> = {}) =>
  extractSigns(samples, config).observations;

/** Both wrists oscillating at 2 Hz (switch gates only at whole seconds, where sin = 0). */
const wrists = (
  t: number,
  rand: () => number,
  opts: { gateL?: number; gateR?: number; phaseR?: number; f?: number } = {},
): Partial<FrameSample> => {
  const { gateL = 1, gateR = 1, phaseR = 0, f = 2 } = opts;
  const jitter = () => (rand() - 0.5) * 0.002; // landmark noise of about +-0.1% of the frame
  return {
    wristL: [0.3 + 0.05 * gateL * Math.sin(TWO_PI * f * t) + jitter(), 0.5 + jitter()],
    wristR: [0.7 + 0.05 * gateR * Math.sin(TWO_PI * f * t + phaseR) + jitter(), 0.5 + jitter()],
  };
};

// ------------------------------------------------------------------ eyes_closed

test('eyes closed for the whole event -> true', () => {
  const rand = lcg(1);
  const clip = frames(10, () => ({
    eyeBlinkL: 0.9 + (rand() - 0.5) * 0.1,
    eyeBlinkR: 0.9 + (rand() - 0.5) * 0.1,
  }));
  assert.equal(obs(clip).eyes_closed, true);
});

test('eyes open for the whole event -> false', () => {
  const rand = lcg(2);
  const clip = frames(10, () => ({
    eyeBlinkL: 0.1 + (rand() - 0.5) * 0.1,
    eyeBlinkR: 0.1 + (rand() - 0.5) * 0.1,
  }));
  assert.equal(obs(clip).eyes_closed, false);
});

test('ordinary blinks do not make open eyes look closed', () => {
  const clip = frames(10, (_t, i) => {
    const blink = i % 30 < 3; // 10% of frames
    return { eyeBlinkL: blink ? 0.95 : 0.05, eyeBlinkR: blink ? 0.95 : 0.05 };
  });
  assert.equal(obs(clip).eyes_closed, false);
});

test('noisy face dropouts -> unknown, never a guess', () => {
  const rand = lcg(3);
  // The face is found in about 20% of frames, with random scores.
  const random = frames(10, () =>
    rand() < 0.2 ? { eyeBlinkL: rand(), eyeBlinkR: rand() } : {},
  );
  const report = extractSigns(random);
  assert.equal(report.observations.eyes_closed, null);
  assert.ok(report.notes.some((n) => n.startsWith('eyes_closed')));

  // Even if the few frames that survive all say "closed", 20% coverage is not enough.
  const rand2 = lcg(4);
  const sparse = frames(10, () => (rand2() < 0.2 ? { eyeBlinkL: 0.95, eyeBlinkR: 0.95 } : {}));
  assert.equal(obs(sparse).eyes_closed, null);
});

test('flickering scores (neither state reaches 70%) -> unknown', () => {
  const clip = frames(10, (_t, i) => ({
    eyeBlinkL: i % 2 === 0 ? 0.9 : 0.1,
    eyeBlinkR: i % 2 === 0 ? 0.9 : 0.1,
  }));
  assert.equal(obs(clip).eyes_closed, null);
});

test('low face confidence frames are ignored', () => {
  const clip = frames(10, () => ({ eyeBlinkL: 0.9, eyeBlinkR: 0.9, faceConfidence: 0.2 }));
  assert.equal(obs(clip).eyes_closed, null);
});

test('one eye closed and one open (a wink) is not "closed"', () => {
  const clip = frames(10, () => ({ eyeBlinkL: 0.9, eyeBlinkR: 0.1 }));
  assert.equal(obs(clip).eyes_closed, null);
});

test('the eye threshold is configurable', () => {
  const clip = frames(10, () => ({ eyeBlinkL: 0.9, eyeBlinkR: 0.9 }));
  assert.equal(obs(clip).eyes_closed, true);
  assert.equal(obs(clip, { eyeClosedThreshold: 0.95 }).eyes_closed, false);
});

// ------------------------------------------------------------------ side_to_side_head_movement

test('12 seconds of head shaking -> true', () => {
  const clip = frames(12, (t) => ({ yaw: 25 * Math.sin(TWO_PI * 1.0 * t) }));
  assert.equal(obs(clip).side_to_side_head_movement, true);
});

test('12 seconds of a still head (tracker noise only) -> false', () => {
  const rand = lcg(5);
  const clip = frames(12, () => ({ yaw: (rand() - 0.5) * 1.0 }));
  assert.equal(obs(clip).side_to_side_head_movement, false);
});

test('turning the head once, slowly, is not side-to-side movement', () => {
  const clip = frames(12, (t) => ({ yaw: (30 * t) / 12 }));
  assert.equal(obs(clip).side_to_side_head_movement, false);
});

test('a head that sways only occasionally -> unknown', () => {
  const clip = frames(12, (t) => ({ yaw: 20 * Math.sin(TWO_PI * 0.2 * t) }));
  assert.equal(obs(clip).side_to_side_head_movement, null);
});

test('too little yaw data -> unknown (short clip, face dropouts, low confidence)', () => {
  const short = frames(3, (t) => ({ yaw: 25 * Math.sin(TWO_PI * t) }));
  assert.equal(obs(short).side_to_side_head_movement, null);

  const rand = lcg(6);
  const dropouts = frames(12, (t) => (rand() < 0.15 ? { yaw: 25 * Math.sin(TWO_PI * t) } : {}));
  assert.equal(obs(dropouts).side_to_side_head_movement, null);

  const unsure = frames(12, (t) => ({ yaw: 25 * Math.sin(TWO_PI * t), faceConfidence: 0.1 }));
  assert.equal(obs(unsure).side_to_side_head_movement, null);
});

// ------------------------------------------------------------------ asynchronous_movements

test('left and right limbs in phase -> not asynchronous', () => {
  const rand = lcg(7);
  const clip = frames(10, (t) => wrists(t, rand));
  assert.equal(obs(clip).asynchronous_movements, false);
});

test('left and right limbs out of phase -> asynchronous', () => {
  const rand = lcg(8);
  const clip = frames(10, (t) => wrists(t, rand, { phaseR: Math.PI / 2 }));
  assert.equal(obs(clip).asynchronous_movements, true);
});

test('the left side moves, then the right side -> asynchronous', () => {
  const rand = lcg(9);
  const clip = frames(8, (t) => wrists(t, rand, { gateL: t < 4 ? 1 : 0, gateR: t < 4 ? 0 : 1 }));
  assert.equal(obs(clip).asynchronous_movements, true);
});

test('only one side moving, or no limb data, or low pose confidence -> unknown', () => {
  const rand = lcg(10);
  const oneSide = frames(10, (t) => wrists(t, rand, { gateR: 0 }));
  assert.equal(obs(oneSide).asynchronous_movements, null);

  assert.equal(obs(frames(10, () => ({}))).asynchronous_movements, null);

  const rand2 = lcg(11);
  const unsure = frames(10, (t) => ({ ...wrists(t, rand2), poseConfidence: 0.1 }));
  assert.equal(obs(unsure).asynchronous_movements, null);
});

// ------------------------------------------------------------------ duration and long_duration

test('long_duration is not reported while no cited cutoff is configured', () => {
  assert.equal(DEFAULT_CONFIG.longDurationSeconds, null);
  const rand = lcg(12);
  const clip = frames(20, (t) => wrists(t, rand, { gateL: t >= 6 && t < 14 ? 1 : 0, gateR: t >= 6 && t < 14 ? 1 : 0 }));
  const report = extractSigns(clip);
  assert.equal(report.observations.long_duration, null);
  assert.ok(report.notes.some((n) => n.startsWith('long_duration') && /cutoff/.test(n)));
  // The duration itself is still measured and reported.
  assert.ok(Math.abs(report.durationSeconds - 8) < 1, `duration ${report.durationSeconds}`);
});

test('long_duration follows a configured cutoff', () => {
  const rand = lcg(13);
  const gate = (t: number) => (t >= 6 && t < 14 ? 1 : 0);
  const clip = frames(20, (t) => wrists(t, rand, { gateL: gate(t), gateR: gate(t) }));
  assert.equal(obs(clip, { longDurationSeconds: 5 }).long_duration, true);
  assert.equal(obs(clip, { longDurationSeconds: 10 }).long_duration, false);
});

test('movement that runs to the edge of the clip is only a lower bound -> unknown', () => {
  const rand = lcg(14);
  const gate = (t: number) => (t < 8 ? 1 : 0);
  const clip = frames(20, (t) => wrists(t, rand, { gateL: gate(t), gateR: gate(t) }));
  assert.equal(obs(clip, { longDurationSeconds: 10 }).long_duration, null);
  assert.equal(obs(clip, { longDurationSeconds: 5 }).long_duration, true);
});

test('a one-frame landmark glitch does not stretch the measured duration', () => {
  const rand = lcg(21);
  const gate = (t: number) => (t >= 6 && t < 14 ? 1 : 0);
  const clip = frames(20, (t, i) => {
    const sample = wrists(t, rand, { gateL: gate(t), gateR: gate(t) });
    // At t = 18 s (long after the movement ended) the tracker throws the left wrist across the frame for one frame.
    if (i === 540 && sample.wristL) sample.wristL = [sample.wristL[0] + 0.3, sample.wristL[1]];
    return sample;
  });
  const report = extractSigns(clip);
  assert.ok(report.durationSeconds < 9, `duration ${report.durationSeconds}`);
  assert.ok(report.durationSeconds > 7, `duration ${report.durationSeconds}`);
});

test('without limb data the duration is the clip length and says so', () => {
  const report = extractSigns(frames(9, () => ({})));
  assert.ok(Math.abs(report.durationSeconds - 9) < 0.05);
  assert.ok(report.notes.some((n) => n.startsWith('duration:')));
  assert.equal(report.observations.long_duration, null);
});

// ------------------------------------------------------------------ fluctuating_course

test('movement that comes in bursts -> fluctuating', () => {
  const rand = lcg(15);
  const gate = (t: number) => (Math.floor(t / 3) % 2 === 0 ? 1 : 0); // 3 s on, 3 s off, ...
  const clip = frames(24, (t) => wrists(t, rand, { gateL: gate(t), gateR: gate(t) }));
  assert.equal(obs(clip).fluctuating_course, true);
});

test('steady movement -> not fluctuating', () => {
  const rand = lcg(16);
  const clip = frames(15, (t) => wrists(t, rand));
  assert.equal(obs(clip).fluctuating_course, false);
});

test('one pause only, or too short to judge -> unknown', () => {
  const rand = lcg(17);
  const gate = (t: number) => (t < 5 || (t >= 7 && t < 12) ? 1 : 0);
  const onePause = frames(16, (t) => wrists(t, rand, { gateL: gate(t), gateR: gate(t) }));
  assert.equal(obs(onePause).fluctuating_course, null);

  const rand2 = lcg(18);
  const short = frames(6, (t) => wrists(t, rand2));
  assert.equal(obs(short).fluctuating_course, null);
});

// ------------------------------------------------------------------ rhythm (report only)

test('a 3 Hz jerking rhythm scores high, random movement scores low, no limbs scores null', () => {
  const clean = frames(8, (t) => ({ wristL: [0.3 + 0.05 * Math.sin(TWO_PI * 3 * t), 0.5] as [number, number] }));
  const rhythmic = extractSigns(clean).rhythmScore;
  assert.ok(rhythmic !== null && rhythmic > 0.8, `rhythmic ${rhythmic}`);

  const rand = lcg(19);
  const noisy = frames(8, () => ({ wristL: [0.3 + (rand() - 0.5) * 0.1, 0.5 + (rand() - 0.5) * 0.1] as [number, number] }));
  const random = extractSigns(noisy).rhythmScore;
  assert.ok(random !== null && random < 0.4, `random ${random}`);

  assert.equal(extractSigns(frames(8, () => ({}))).rhythmScore, null);
});

// ------------------------------------------------------------------ the ledger hand-off

test('unknown signs are left out of the ledger observations', () => {
  const report = extractSigns(frames(10, () => ({ eyeBlinkL: 0.9, eyeBlinkR: 0.9 })));
  assert.equal(report.observations.eyes_closed, true);
  assert.equal(report.observations.asynchronous_movements, null);
  const forLedger = toLedgerObservations(report);
  assert.deepEqual(forLedger, { eyes_closed: true });
  assert.ok(!('asynchronous_movements' in forLedger));
});

// ------------------------------------------------------------------ robustness

test('empty or tiny input gives all-unknown, not an exception', () => {
  for (const input of [[], [{ t: 0 }], [{ t: Number.NaN }, { t: 1 }]] as FrameSample[][]) {
    const report = extractSigns(input);
    assert.deepEqual(Object.values(report.observations), [null, null, null, null, null]);
    assert.equal(report.durationSeconds, 0);
    assert.equal(report.rhythmScore, null);
    assert.ok(report.notes.length > 0);
  }
});

test('frame order, duplicate timestamps and bad numbers do not change the answer', () => {
  const clip = frames(12, (t) => ({ yaw: 25 * Math.sin(TWO_PI * t), eyeBlinkL: 0.9, eyeBlinkR: 0.9 }));
  const messy = [...clip].reverse();
  messy.push({ ...(clip[10] as FrameSample) });
  messy.push({ t: Number.NaN, yaw: 999 });
  messy.push({ t: 5.01, yaw: Number.NaN, eyeBlinkL: Number.NaN });
  assert.deepEqual(extractSigns(messy).observations, extractSigns(clip).observations);
});

test('the input is not modified', () => {
  const clip = frames(5, (t) => ({ yaw: Math.sin(t), eyeBlinkL: 0.5, eyeBlinkR: 0.5 }));
  const before = JSON.stringify(clip);
  extractSigns([...clip].reverse());
  extractSigns(clip);
  assert.equal(JSON.stringify(clip), before);
});

test('config: the brief defaults are in place, and an undefined override keeps the default', () => {
  assert.equal(DEFAULT_CONFIG.eyeClosedThreshold, 0.5);
  assert.equal(DEFAULT_CONFIG.eyeAgreementFraction, 0.7);
  assert.equal(DEFAULT_CONFIG.minYawReversals, 6);
  assert.equal(DEFAULT_CONFIG.longDurationSeconds, null);
  assert.ok(Object.isFrozen(DEFAULT_CONFIG));

  const clip = frames(10, () => ({ eyeBlinkL: 0.9, eyeBlinkR: 0.9 }));
  assert.equal(obs(clip, { eyeClosedThreshold: undefined }).eyes_closed, true);
});

test('an acted PNES-like clip: eyes closed, head shaking, limbs out of step, in bursts', () => {
  const rand = lcg(20);
  const gate = (t: number) => (Math.floor(t / 3) % 2 === 0 ? 1 : 0);
  const clip = frames(24, (t) => ({
    eyeBlinkL: 0.9,
    eyeBlinkR: 0.9,
    yaw: 20 * Math.sin(TWO_PI * 1.2 * t),
    ...wrists(t, rand, { gateL: gate(t), gateR: gate(t), phaseR: Math.PI / 2 }),
  }));
  const o = obs(clip);
  assert.equal(o.eyes_closed, true);
  assert.equal(o.side_to_side_head_movement, true);
  assert.equal(o.asynchronous_movements, true);
  assert.equal(o.fluctuating_course, true);
  assert.equal(o.long_duration, null);
});
