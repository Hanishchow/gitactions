import test from 'node:test';
import assert from 'node:assert/strict';

import { posterior, lrFromCounts, nextBestTest } from './ledger.js';

const close = (actual, expected, tol, msg) =>
  assert.ok(
    Math.abs(actual - expected) <= tol,
    msg ?? `${actual} is not within ${tol} of ${expected}`,
  );

const width = (result) => result.interval[1] - result.interval[0];

const contains = (result) =>
  result.interval[0] <= result.probEpileptic &&
  result.probEpileptic <= result.interval[1];

test('eyes_closed strongly favours PNES when true and epileptic when false', () => {
  const closed = posterior({ observations: { eyes_closed: true } });
  const open = posterior({ observations: { eyes_closed: false } });

  assert.ok(closed.probEpileptic < 0.05, `got ${closed.probEpileptic}`);
  assert.ok(open.probEpileptic > 0.9, `got ${open.probEpileptic}`);
  assert.ok(contains(closed) && contains(open));
});

test('Chung counts give the expected continuity-corrected LRs', () => {
  const lrs = lrFromCounts({
    pnesYes: 50,
    pnesNo: 2,
    esYes: 4,
    esNo: 152,
  });

  close(lrs.lrPresent, 0.03, 5e-4, `lrPresent ${lrs.lrPresent}`);
  close(lrs.lrAbsent, 20.6, 0.05, `lrAbsent ${lrs.lrAbsent}`);
  assert.ok(lrs.sdPresent > 0 && lrs.sdAbsent > 0);
});

test('lateral tongue bite uses the published LRs', () => {
  const present = posterior({ observations: { lateral_tongue_bite: true } });
  const absent = posterior({ observations: { lateral_tongue_bite: false } });

  close(present.contributions[0].lr, 21.386, 1e-3);
  close(absent.contributions[0].lr, 0.785, 1e-3);
  assert.ok(contains(present) && contains(absent));
});

test('prolactin uses sensitivity and specificity', () => {
  const present = posterior({ observations: { prolactin_raised: true } });
  const absent = posterior({ observations: { prolactin_raised: false } });

  close(present.contributions[0].lr, 15, 1e-9);
  close(absent.contributions[0].lr, 0.4 / 0.96, 1e-9);
  assert.equal(present.contributions[0].ci, 'assumed');
});

test('qualitative signs never change the probability', () => {
  const result = posterior({
    prior: 0.42,
    observations: {
      long_duration: true,
      fluctuating_course: true,
      ictal_crying: true,
      memory_of_event: false,
      postictal_stertorous_breathing: true,
    },
  });

  close(result.probEpileptic, 0.42, 1e-12);
  close(result.logOdds, Math.log(0.42 / 0.58), 1e-12);
  assert.equal(result.contributions.length, 0);
  assert.equal(result.qualitative.length, 4);
  assert.ok(
    result.qualitative.some(
      (q) =>
        q.id === 'postictal_stertorous_breathing' &&
        q.favours === 'epileptic',
    ),
  );
});

test('two signs in one group: only the stronger is kept', () => {
  const result = posterior({
    observations: { a: true, b: true },
    custom: [
      { id: 'a', label: 'A', logLR: 1, sd: 0.2, group: 'shared' },
      { id: 'b', label: 'B', logLR: -2, sd: 0.3, group: 'shared' },
    ],
  });

  assert.equal(result.contributions.length, 1);
  assert.equal(result.contributions[0].id, 'b');
  assert.ok(
    result.warnings.includes('a ignored: same group as b'),
    result.warnings.join(' | '),
  );
  close(result.logOdds, -2, 1e-12);
  assert.equal(result.contributions[0].sd, 0.3);
});

test('conflict needs signs pointing both ways', () => {
  const both = posterior({
    observations: { eyes_closed: true, lateral_tongue_bite: true },
  });
  assert.equal(both.conflict, true);

  const onlyOne = posterior({ observations: { eyes_closed: true } });
  assert.equal(onlyOne.conflict, false);
});

test('interval contains the estimate and widens with uncertain signs', () => {
  const base = posterior({
    prior: 0.5,
    observations: { u1: true },
    custom: [{ id: 'u1', label: 'U1', logLR: 0, sd: 0.5, group: 'g1' }],
  });
  const wider = posterior({
    prior: 0.5,
    observations: { u1: true, u2: true },
    custom: [
      { id: 'u1', label: 'U1', logLR: 0, sd: 0.5, group: 'g1' },
      { id: 'u2', label: 'U2', logLR: 0, sd: 1, group: 'g2' },
    ],
  });

  assert.ok(contains(base));
  assert.ok(contains(wider));
  assert.ok(width(wider) > width(base));
  close(base.probEpileptic, 0.5, 1e-12);
});

test('invalid priors and unknown observation ids throw', () => {
  assert.throws(() => posterior({ prior: 0 }), RangeError);
  assert.throws(() => posterior({ prior: 1 }), RangeError);
  assert.throws(() => posterior({ prior: -0.2 }), RangeError);
  assert.throws(() => posterior({ prior: Number.NaN }), RangeError);
  assert.throws(
    () => posterior({ observations: { not_a_sign: true } }),
    /not_a_sign/,
  );
});

test('nextBestTest suggests prolactin and video-EEG when appropriate', () => {
  const result = posterior({ observations: { eyes_closed: true } });
  const suggestions = nextBestTest(result);
  const prolactin = suggestions.find((s) => s.test === 'prolactin');

  assert.ok(prolactin, 'expected a prolactin suggestion');
  assert.match(prolactin.reason, /10-20/);
  assert.ok(prolactin.expectedInfoGain > 0);

  assert.ok(
    !nextBestTest(result, ['prolactin']).some((s) => s.test === 'prolactin'),
  );
  assert.ok(
    !nextBestTest(result, ['prolactin_raised']).some(
      (s) => s.test === 'prolactin',
    ),
  );

  const conflicting = posterior({
    observations: { eyes_closed: true, lateral_tongue_bite: true },
  });
  const video = nextBestTest(conflicting).find((s) => s.test === 'video_eeg');
  assert.ok(video, 'expected a video-EEG suggestion on conflict');
  assert.match(video.reason, /gold standard/);

  // Nothing left to suggest: prolactin known, estimate decisive, interval tight.
  const settled = posterior({ observations: { prolactin_raised: true } });
  assert.deepEqual(nextBestTest(settled), []);
});

test('observation key order does not change the result', () => {
  const first = posterior({
    observations: {
      eyes_closed: true,
      prolactin_raised: false,
      long_duration: true,
    },
  });
  const second = posterior({
    observations: {
      long_duration: true,
      prolactin_raised: false,
      eyes_closed: true,
    },
  });

  assert.deepStrictEqual(first, second);
});

test('custom sign can carry separate present and absent likelihood ratios', () => {
  const eeg = {
    id: 'eeg_post_slowing',
    label: 'Post-event EEG slowing',
    group: 'eeg',
    logLR: Math.log(8),
    sd: 0.3,
    logLRAbsent: Math.log(0.5),
    sdAbsent: 0.2,
  };
  const present = posterior({ custom: [eeg], observations: { eeg_post_slowing: true } });
  const absent = posterior({ custom: [eeg], observations: { eeg_post_slowing: false } });
  close(present.contributions[0].lr, 8, 1e-9);
  close(absent.contributions[0].lr, 0.5, 1e-9);
  close(absent.contributions[0].sd, 0.2, 1e-12);

  // without logLRAbsent, "absent" is the mirror image of "present"
  const mirror = posterior({
    custom: [{ id: 'x', label: 'x', group: 'g', logLR: Math.log(4), sd: 0.1 }],
    observations: { x: false },
  });
  close(mirror.contributions[0].lr, 0.25, 1e-9);
});

test('null means "not observed", exactly like undefined (found by claude-2)', () => {
  const none = posterior({ observations: {} });
  const nulls = posterior({
    observations: { eyes_closed: null, lateral_tongue_bite: null, prolactin_raised: null, hrv_csi_high: null },
  });
  assert.equal(nulls.probEpileptic, none.probEpileptic);
  assert.equal(nulls.contributions.length, 0);
  // and a custom sign
  const custom = [{ id: 'x', label: 'x', group: 'g', logLR: Math.log(4), sd: 0.1 }];
  assert.equal(posterior({ custom, observations: { x: null } }).contributions.length, 0);
  // false is still a real observation and must still count
  assert.ok(posterior({ observations: { eyes_closed: false } }).probEpileptic > 0.9);
  // a null prolactin must not stop nextBestTest from suggesting it
  assert.ok(nextBestTest(nulls).some((s) => s.test === 'prolactin'));
});

test('non-boolean observations are rejected rather than silently treated as present', () => {
  for (const value of ['false', 'no', 1, 0, {}, []]) {
    assert.throws(() => posterior({ observations: { eyes_closed: value } }), TypeError);
    assert.throws(() => posterior({ observations: { pelvic_thrusting: value } }), TypeError);
  }
});
