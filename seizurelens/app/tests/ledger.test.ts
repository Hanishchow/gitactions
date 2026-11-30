import test from 'node:test';
import assert from 'node:assert/strict';

import { computeView, observationsOf, DEFAULT_PRIOR, clampPrior, pct } from '../src/ledgerState.ts';
import type { CaseState } from '../src/ledgerState.ts';
import { demoReport } from '../src/demoCase.ts';
import { decide, EEG_SIGN } from '../src/eegPipeline.ts';
import type { Decision } from '../src/eegPipeline.ts';

const percent = (p: number) => Math.round(p * 1000) / 10; // 0.3914 -> 39.1

const state = (over: Partial<CaseState> = {}): CaseState => ({
  prior: DEFAULT_PRIOR,
  video: null,
  manual: {},
  eeg: null,
  source: 'demo',
  ...over,
});

const eegDecision = (present: boolean): Decision => ({
  rule: 'test',
  headbandOnAfterS: 0,
  windowsUsed: 59,
  flagged: present ? 40 : 2,
  fraction: present ? 0.7 : 0.03,
  state: present ? 'present' : 'absent',
  slowingPresent: present,
  warnings: [],
});

// The five worked vectors from MASTER-TASKS (prior 50% unless stated), run through the app's own state -> ledger path.

test('vector 1: closed eyes + bite on the side of the tongue = 39.1% (3.3-92.3), conflict', () => {
  const v = computeView(state({ manual: { eyes_closed: true, lateral_tongue_bite: true } }));
  assert.equal(percent(v.result.probEpileptic), 39.1);
  assert.equal(percent(v.result.interval[0]), 3.3);
  assert.equal(percent(v.result.interval[1]), 92.3);
  assert.equal(v.result.conflict, true);
});

test('vector 2: eyes open alone = 95.4% (86.0-98.6)', () => {
  const v = computeView(state({ manual: { eyes_closed: false } }));
  assert.equal(percent(v.result.probEpileptic), 95.4);
  assert.equal(percent(v.result.interval[0]), 86.0);
  assert.equal(percent(v.result.interval[1]), 98.6);
});

test('vector 3: eyes closed alone = 2.9% (1.2-7.0)', () => {
  const v = computeView(state({ manual: { eyes_closed: true } }));
  assert.equal(percent(v.result.probEpileptic), 2.9);
  assert.equal(percent(v.result.interval[0]), 1.2);
  assert.equal(percent(v.result.interval[1]), 7.0);
});

test('EEG present does not affect the probability', () => {
  const v = computeView(state({ manual: { eyes_closed: false, prolactin_raised: true }, eeg: eegDecision(true) }));
  assert.equal(percent(v.result.probEpileptic), 99.7);
  assert.equal(v.result.probEpileptic, computeView(state({ manual: { eyes_closed: false, prolactin_raised: true } })).result.probEpileptic);
});

test('EEG absent does not affect the probability', () => {
  const v = computeView(
    state({ prior: 0.3, manual: { lateral_tongue_bite: false, hrv_csi_high: true }, eeg: eegDecision(false) }),
  );
  assert.equal(percent(v.result.probEpileptic), 52.3);
  assert.equal(percent(v.result.interval[0]), 25.2);
  assert.equal(percent(v.result.interval[1]), 78.1);
});

test('manual EEG input cannot bypass the experimental exclusion', () => {
  const baseline = computeView(state());
  for (const value of [true, false] as const) {
    const view = computeView(state({ manual: { eeg_post_slowing: value }, eeg: eegDecision(value) }));
    assert.equal(view.result.probEpileptic, baseline.result.probEpileptic);
    assert.deepEqual(view.result.interval, baseline.result.interval);
  }
});

test('the demo case with the tongue bite is the conflict example and reproduces vector 1', () => {
  const video = demoReport();
  assert.equal(video.observations.eyes_closed, true);
  const v = computeView(state({ video, manual: { lateral_tongue_bite: true } }));
  assert.equal(percent(v.result.probEpileptic), 39.1);
  assert.equal(v.result.conflict, true);
  assert.ok(v.suggestions.some((s: { test: string }) => s.test === 'video_eeg'), 'a conflict recommends video-EEG');
});

test('unknown never counts: a video sign that is null, an unset hand entry and an undecided EEG add nothing', () => {
  const video = demoReport();
  assert.equal(video.observations.long_duration, null); // no cited cutoff
  const base = observationsOf(state({ video }));
  assert.ok(!('long_duration' in base));
  const borderline: Decision = { ...eegDecision(true), state: 'borderline', slowingPresent: null };
  const withBorderline = observationsOf(state({ video, eeg: borderline }));
  assert.ok(!(EEG_SIGN.id in withBorderline));
  const empty = computeView(state());
  assert.equal(empty.result.probEpileptic, 0.5);
  assert.deepEqual(empty.result.contributions, []);
});

test('unvalidated real-clip measurements do not automatically enter the ledger', () => {
  const video = demoReport();
  for (const source of ['upload', 'camera'] as const) {
    assert.deepEqual(observationsOf(state({ video, source })), {});
    assert.equal(observationsOf(state({ video, source, manual: { eyes_closed: false } })).eyes_closed, false);
  }
});

test('a yes or no entered by hand overrides the video; the prior is the clinician\'s and is bounded', () => {
  const video = demoReport(); // eyes closed
  const v = computeView(state({ video, manual: { eyes_closed: false } }));
  assert.ok(v.result.probEpileptic > 0.9);
  assert.equal(clampPrior(0), 0.01);
  assert.equal(clampPrior(1), 0.99);
  assert.equal(clampPrior(Number.NaN), 0.5);
  const low = computeView(state({ video, prior: 0.2 }));
  const high = computeView(state({ video, prior: 0.8 }));
  assert.ok(low.result.probEpileptic < high.result.probEpileptic);
});

test('with only a borderline EEG window result, the demo EEG decision does not move the probability', () => {
  const video = demoReport();
  const none = computeView(state({ video }));
  const bl: Decision = { ...eegDecision(true), state: 'borderline', slowingPresent: null };
  const same = computeView(state({ video, eeg: bl }));
  assert.equal(same.result.probEpileptic, none.result.probEpileptic);
});

test('decide() is imported from the same module the page uses', () => {
  assert.equal(typeof decide, 'function');
});

test('percent text rounds sensibly', () => {
  assert.equal(pct(0.391), '39%');
  assert.equal(pct(0.029), '2.9%');
  assert.equal(pct(0.998), '99.8%');
});
