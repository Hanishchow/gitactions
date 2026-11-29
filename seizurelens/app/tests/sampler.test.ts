import test from 'node:test';
import assert from 'node:assert/strict';

import { eyeScores, limbsFromPose, yawDegrees, POSE_INDEX } from '../src/sampler.ts';
import { extractSigns } from '../src/signs/index.ts';
import type { FrameSample } from '../src/signs/index.ts';

test('blendshape scores: the two eye-blink categories are picked out, the rest ignored', () => {
  const out = eyeScores([
    { categoryName: 'browDownLeft', score: 0.9 },
    { categoryName: 'eyeBlinkLeft', score: 0.8 },
    { categoryName: 'eyeBlinkRight', score: 0.7 },
    { categoryName: 'jawOpen', score: 0.1 },
  ]);
  assert.deepEqual(out, { eyeBlinkL: 0.8, eyeBlinkR: 0.7 });
  assert.deepEqual(eyeScores([]), {});
});

// MediaPipe returns the 4x4 matrix column-major: element (row r, column c) is data[c * 4 + r].
const rotationY = (deg: number, scale = 1): number[] => {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a) * scale, s = Math.sin(a) * scale;
  // R = [[c,0,s],[0,1,0],[-s,0,c]] stored column-major, with a translation in column 3
  return [c, 0, -s, 0, 0, scale, 0, 0, s, 0, c, 0, 1, 2, 3, 1];
};

test('yaw from the facial transformation matrix: recovers the angle, ignores uniform scale and translation', () => {
  for (const deg of [-40, -10, 0, 15, 35]) {
    assert.ok(Math.abs(yawDegrees(rotationY(deg))! - deg) < 1e-9, `${deg}`);
    assert.ok(Math.abs(yawDegrees(rotationY(deg, 7.5))! - deg) < 1e-9, `${deg} scaled`);
  }
  assert.equal(yawDegrees([1, 2, 3]), undefined);
  assert.equal(yawDegrees(Array(16).fill(Number.NaN)), undefined);
});

test('pose landmarks: wrists and ankles by index, confidence is the mean visibility of the four', () => {
  const lm = Array.from({ length: 33 }, (_, i) => ({ x: i / 100, y: 1 - i / 100, visibility: 0.5 }));
  lm[POSE_INDEX.wristL] = { x: 0.3, y: 0.4, visibility: 1 };
  lm[POSE_INDEX.wristR] = { x: 0.7, y: 0.4, visibility: 0.9 };
  const out = limbsFromPose(lm);
  assert.deepEqual(out.wristL, [0.3, 0.4]);
  assert.deepEqual(out.wristR, [0.7, 0.4]);
  assert.deepEqual(out.ankleL, [0.27, 0.73]);
  assert.ok(Math.abs(out.poseConfidence! - (1 + 0.9 + 0.5 + 0.5) / 4) < 1e-12);
  assert.deepEqual(limbsFromPose([]), {});
});

test('the sampler\'s output goes straight into the extractor: a fake detector run on 12 seconds of shaking gives "head movement: yes"', () => {
  const samples: FrameSample[] = [];
  for (let i = 0; i <= 12 * 15; i++) {
    const t = i / 15;
    samples.push({ t, yaw: yawDegrees(rotationY(25 * Math.sin(2 * Math.PI * t)))!, faceConfidence: 1, ...eyeScores([{ categoryName: 'eyeBlinkLeft', score: 0.9 }, { categoryName: 'eyeBlinkRight', score: 0.9 }]) });
  }
  const r = extractSigns(samples);
  assert.equal(r.observations.side_to_side_head_movement, true);
  assert.equal(r.observations.eyes_closed, true);
  assert.equal(r.observations.asynchronous_movements, null, 'no limbs were visible, so unknown');
});
