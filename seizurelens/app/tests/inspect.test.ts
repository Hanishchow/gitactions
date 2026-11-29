import test from 'node:test';
import assert from 'node:assert/strict';

import { KNOBS, exportConfig, inspectSeries, mergeConfig, reversalIndices } from '../src/signs/inspect.ts';
import { DEFAULT_CONFIG, extractSigns } from '../src/signs/index.ts';
import { countReversals } from '../src/signs/series.ts';
import { demoSamples } from '../src/demoCase.ts';

test('the plotted series are the extractor\'s own: reversal indices agree with the count it uses', () => {
  const yaw = Array.from({ length: 360 }, (_, i) => 25 * Math.sin((2 * Math.PI * i) / 30));
  for (const swing of [2, 5, 15, 30]) assert.equal(reversalIndices(yaw, swing).length, countReversals(yaw, swing));
  assert.equal(reversalIndices([1, 1, 1, 1], 5).length, 0);
});

test('inspectSeries on the demo case: face, yaw reversals, limb speeds and the active span are all there', () => {
  const v = inspectSeries(demoSamples())!;
  assert.ok(v.faceCoverage > 0.99);
  assert.ok(v.blink.min.every((x) => x > 0.5), 'eyes closed in every frame');
  assert.ok(v.yawReversals.length > 100, `${v.yawReversals.length} turn-backs`);
  assert.deepEqual(Object.keys(v.limbSpeed).sort(), ['wristL', 'wristR']);
  assert.ok(v.active && v.active.last > v.active.first);
  assert.ok(v.energy.length === v.yaw.length);
  assert.ok(v.yawSeconds > 80);
});

test('tuning changes what is judged, and the plot changes with it', () => {
  const samples = demoSamples();
  assert.equal(extractSigns(samples).observations.eyes_closed, true);
  assert.equal(extractSigns(samples, { eyeClosedThreshold: 0.95 }).observations.eyes_closed, false);
  const strict = inspectSeries(samples, { yawMinSwingDegrees: 50 })!;
  const loose = inspectSeries(samples, { yawMinSwingDegrees: 5 })!;
  assert.ok(strict.yawReversals.length < loose.yawReversals.length);
  assert.equal(extractSigns(samples, { yawMinSwingDegrees: 50 }).observations.side_to_side_head_movement, false);
});

test('too little data gives no view, not an exception', () => {
  assert.equal(inspectSeries([]), null);
  assert.equal(inspectSeries([{ t: 0 }]), null);
});

test('every knob is a real setting with its default inside its slider range', () => {
  for (const k of KNOBS) {
    const d = DEFAULT_CONFIG[k.key];
    assert.equal(typeof d, 'number', k.key);
    assert.ok((d as number) >= k.min && (d as number) <= k.max, `${k.key} default ${d} outside ${k.min}..${k.max}`);
    assert.ok(k.step > 0 && k.max > k.min);
  }
});

test('the exported configuration lists what changed, keeps long_duration unreported, and undefined means default', () => {
  const out = exportConfig({ eyeClosedThreshold: 0.6, yawMinSwingDegrees: undefined }, { clip: 'acted-eyes-closed.mp4' });
  assert.deepEqual(out.changed, { eyeClosedThreshold: 0.6 });
  assert.equal(out.config.eyeClosedThreshold, 0.6);
  assert.equal(out.config.yawMinSwingDegrees, DEFAULT_CONFIG.yawMinSwingDegrees);
  assert.equal(out.config.longDurationSeconds, null);
  assert.match(out._note, /says nothing about clinical accuracy/);
  assert.deepEqual(JSON.parse(JSON.stringify(out)).config, out.config, 'round-trips through JSON');
  assert.deepEqual(mergeConfig({}), { ...DEFAULT_CONFIG });
});
