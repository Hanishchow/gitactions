import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  ABSENT_BELOW_FRACTION,
  MIN_FLAGGED_FRACTION,
  analyse,
  decide,
  decodeChannel,
  decodeRecording,
  eegObservation,
  flaggedShare,
  EEG_SIGN,
  LR_NEG,
  LR_POS,
} from '../src/eegPipeline.ts';
import type { DemoEeg } from '../src/eegPipeline.ts';
import { EEG_IN_SAMPLE } from '../src/texts.ts';

const demo: DemoEeg = JSON.parse(readFileSync(fileURLToPath(new URL('../public/demo_eeg.json', import.meta.url)), 'utf8'));
const baseline = decodeRecording(demo.baseline.data, demo.scale_uv_per_unit);
const event = decodeRecording(demo.event.data, demo.scale_uv_per_unit);
const analysis = analyse(demo, { baseline, event });

// ---- decoding -------------------------------------------------------------------------

test('decodeChannel reads int16 little-endian base64 and scales to microvolts', () => {
  // bytes: 0x0001 = 1, 0xFFFF = -1, 0x8000 = -32768, 0x7FFF = 32767
  const b64 = btoa(String.fromCharCode(1, 0, 255, 255, 0, 128, 255, 127));
  assert.deepEqual(decodeChannel(b64, 0.1).map((v) => +v.toFixed(1)), [0.1, -0.1, -3276.8, 3276.7]);
});

test('the demo file decodes to 4 channels of the stated length (300 s baseline, 400 s event, 256 Hz)', () => {
  assert.equal(demo.fs, 256);
  assert.equal(baseline.length, 4);
  assert.equal(event.length, 4);
  for (const ch of baseline) assert.equal(ch.length, 300 * 256);
  for (const ch of event) assert.equal(ch.length, 400 * 256);
  assert.equal(demo.event.seizure_start_s, 96);
  assert.equal(demo.event.seizure_end_s, 136);
  assert.match(demo.about, /not live/i);
  for (const ch of [...baseline, ...event]) {
    assert.ok(ch.every((v) => Number.isFinite(v)));
    assert.ok(Math.max(...ch.map(Math.abs)) < 3277, 'inside the int16 range');
  }
});

// ---- the pipeline, end to end, on the real replay --------------------------------------
// The numbers below were observed when the app was written and are the expected values:
// the pipeline is deterministic, so any change to the filter, features, model or rule shows up here.

test('windows: 4 s every 2 s gives 149 baseline windows and 199 event windows', () => {
  assert.equal(analysis.baselineWindows, 149);
  assert.equal(analysis.event.length, 199);
  assert.equal(analysis.event[0]?.startS, 0);
  assert.equal(analysis.event.at(-1)?.startS, 396);
});

test('baseline statistics exist for all 11 features and the IQR is never zero', () => {
  const names = Object.keys(analysis.baselineStats.median);
  assert.equal(names.length, 11);
  for (const n of names) assert.ok((analysis.baselineStats.iqr as Record<string, number>)[n]! > 0, n);
});

test('predictions: nothing is flagged before the seizure or from 200 s on; most windows are flagged at 120-180 s', () => {
  const share = (a: number, b: number) => flaggedShare(analysis, a, b);
  assert.deepEqual(share(0, 90), { windows: 44, flagged: 0, share: 0 });
  assert.deepEqual({ w: share(96, 136).windows, f: share(96, 136).flagged }, { w: 19, f: 10 });
  assert.deepEqual({ w: share(136, 256).windows, f: share(136, 256).flagged }, { w: 59, f: 26 });
  assert.deepEqual(share(256, 400), { windows: 71, flagged: 0, share: 0 });
  const early = analysis.event.filter((w) => w.startS >= 120 && w.startS < 160);
  assert.ok(early.length === 20 && early.every((w) => w.flag), 'every window from 120 to 160 s is flagged');
  assert.ok(analysis.event.filter((w) => w.startS >= 200).every((w) => !w.flag), 'nothing is flagged from 200 s on');
});

test('the demo recording does show a difference: after-event windows are flagged, calm ones are not', () => {
  const before = flaggedShare(analysis, 0, 90).share!;
  const after = flaggedShare(analysis, 136, 256).share!;
  const later = flaggedShare(analysis, 256, 400).share!;
  assert.ok(after > before + 0.4 && after > later + 0.4);
});

test('decision rule at the end of the event: 26 of 59 windows (44%) is BORDERLINE, not "present" and not "absent"', () => {
  const d = decide(analysis, 0);
  assert.equal(d.windowsUsed, 59);
  assert.equal(d.flagged, 26);
  assert.ok(Math.abs(d.fraction! - 26 / 59) < 1e-12);
  assert.equal(d.state, 'borderline');
  assert.equal(d.slowingPresent, null);
  assert.equal(eegObservation(d), undefined, 'a borderline result adds nothing to the ledger');
  assert.ok(d.warnings.some((w) => /borderline/i.test(w)));
  assert.ok(d.fraction! < MIN_FLAGGED_FRACTION && d.fraction! >= ABSENT_BELOW_FRACTION);
});

test('putting the headband on later makes the signal fade: 30 s later it reads "absent" (19%)', () => {
  const d = decide(analysis, 30);
  assert.equal(d.flagged, 11);
  assert.equal(d.state, 'absent');
  assert.equal(eegObservation(d), false);
});

test('beyond 5 minutes the model is outside what it was trained on: warning and no result', () => {
  const d = decide(analysis, 301);
  assert.equal(d.state, 'unknown');
  assert.equal(d.slowingPresent, null);
  assert.ok(d.warnings.some((w) => /more than 5 minutes/i.test(w)));
  assert.ok(d.warnings.some((w) => /windows fall/i.test(w)));
});

// ---- the replay is in-sample, and the page must say so ----------------------------------------

test('the replayed recording is from chb01, a patient the shipped model was trained on, and the page says so with the held-out numbers', () => {
  assert.match(demo.event.source, /chb01/);
  assert.match(demo.baseline.source, /chb01/);
  assert.match(EEG_IN_SAMPLE, /chb01/);
  assert.match(EEG_IN_SAMPLE, /not a test of the model/);
  // the numbers quoted on the page are the ones in the generated review
  const review = readFileSync(fileURLToPath(new URL('../../reports/eeg_review.md', import.meta.url)), 'utf8');
  assert.match(review, /\| chb01 \| 0\.570 \|[^\n]*\| 2\/6 \|/);
  assert.match(EEG_IN_SAMPLE, /0\.57/);
  assert.match(EEG_IN_SAMPLE, /2 of 6/);
  // chb01 is one of the eight patients used for training (ml/fetch_data.py DEFAULT_PATIENTS)
  const fetch = readFileSync(fileURLToPath(new URL('../../ml/fetch_data.py', import.meta.url)), 'utf8');
  assert.match(fetch, /DEFAULT_PATIENTS = "chb01,/);
});

// ---- the model's ledger entry -------------------------------------------------------------

test('the EEG sign carries the model\'s own likelihood ratios and its caveat', () => {
  assert.equal(EEG_SIGN.id, 'eeg_post_slowing');
  assert.ok(Math.abs(LR_POS - 2.0848) < 1e-3 && Math.abs(LR_NEG - 0.4821) < 1e-3);
  assert.ok(Math.abs(Math.exp(EEG_SIGN.logLR) - LR_POS) < 1e-9);
  assert.ok(Math.abs(Math.exp(EEG_SIGN.logLRAbsent) - LR_NEG) < 1e-9);
  assert.match(EEG_SIGN.caveat, /not with PNES/);
});
