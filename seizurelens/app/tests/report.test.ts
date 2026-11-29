import test from 'node:test';
import assert from 'node:assert/strict';

import { buildReport, collectDois, esc } from '../src/report.ts';
import { computeView, DEFAULT_PRIOR } from '../src/ledgerState.ts';
import type { CaseState } from '../src/ledgerState.ts';
import { DEMO_LABEL, demoReport, demoSamples } from '../src/demoCase.ts';
import { geneticsView, parseVariants } from '../src/genetics.ts';
import { NEVER_CLAIM } from '../src/texts.ts';
import { extractSigns } from '../src/signs/index.ts';

const demoState = (): CaseState => ({ prior: DEFAULT_PRIOR, video: demoReport(), manual: { lateral_tongue_bite: true }, eeg: null, source: 'demo' });

const html = (variants = 'SCN1A pathogenic\nHLA-B*15:02 carrier') => {
  const view = computeView(demoState());
  return buildReport({ view, genetics: geneticsView(parseVariants(variants).variants), variantsText: variants, eeg: null, demoLabel: DEMO_LABEL });
};

test('the demo case is labelled as an example on the report', () => {
  assert.match(html(), /Example case, not patient data/);
});

test('the report carries the probability and range, the conflict banner and every contribution with its DOI', () => {
  const h = html();
  assert.match(h, /39%/);
  assert.match(h, /3\.3% to 92\.3%/);
  assert.match(h, /signs disagree: video-EEG is needed/i);
  assert.match(h, /doi:10\.1212\/01\.wnl\.0000218160\.31537\.87/);
  assert.match(h, /doi:10\.1016\/j\.yebeh\.2012\.06\.020/);
});

test('every DOI shown in the body is also in the sources list', () => {
  const h = html();
  const body = h.split('<h2>Sources</h2>')[0]!;
  const list = h.split('<h2>Sources</h2>')[1]!;
  for (const doi of collectDois([body])) assert.ok(list.includes(`doi:${doi}`), doi);
  assert.ok(collectDois([list]).length >= 8);
});

test('genetics, the EEG caveat, the "will never claim" box and the not-a-device line are all there', () => {
  const h = html();
  assert.match(h, /carbamazepine/);
  assert.match(h, /No flag does not mean safe/);
  assert.match(h, /never &quot;this is PNES&quot;/); // quotes are escaped in the HTML
  for (const line of NEVER_CLAIM) assert.ok(h.includes(esc(line)), line.slice(0, 40));
  assert.match(h, /Not a medical device/);
  assert.match(h, /The EEG step was not run/);
});

test('when the EEG step was run, the report says the replay is in-sample', () => {
  const eeg = { rule: 'r', headbandOnAfterS: 0, windowsUsed: 59, flagged: 26, fraction: 26 / 59, state: 'borderline' as const, slowingPresent: null, warnings: [] };
  const h = buildReport({ view: computeView(demoState()), genetics: null, variantsText: '', eeg, demoLabel: DEMO_LABEL });
  assert.match(h, /chb01, one of the 8 patients the shipped model was trained on/);
  assert.match(h, /not a test of the model/);
  assert.match(h, /borderline/);
});

test('everything inserted is escaped', () => {
  assert.equal(esc('<img src=x onerror=alert(1)> & "quote"'), '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;quote&quot;');
  const h = buildReport({ view: computeView(demoState()), genetics: null, variantsText: '<script>alert(1)</script>', eeg: null, demoLabel: null });
  assert.ok(!h.includes('<script>'));
});

test('the demo case: the extractor sees eyes closed, head shaking, limbs out of step and bursts; duration stays unreported', () => {
  const r = demoReport();
  assert.equal(r.observations.eyes_closed, true);
  assert.equal(r.observations.side_to_side_head_movement, true);
  assert.equal(r.observations.asynchronous_movements, true);
  assert.equal(r.observations.fluctuating_course, true);
  assert.equal(r.observations.long_duration, null);
  assert.ok(r.durationSeconds > 70 && r.durationSeconds < 90, `duration ${r.durationSeconds}`);
  assert.deepEqual(extractSigns(demoSamples()).observations, r.observations, 'deterministic');
});
