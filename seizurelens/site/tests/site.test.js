import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, relative } from 'node:path';

import { pct, lrText, lrInterval, doiUrl, findDois, esc, fmtBytes, fmtClock } from '../js/lib/format.js';
import { validateVideoFile, pipelineState, MAX_BYTES } from '../js/lib/upload-rules.js';
import { clockView, EMERGENCY_MS, PROLACTIN_OPEN_MS, PROLACTIN_CLOSE_MS } from '../js/lib/clock.js';
import { codonToAmino, translate, illustrativeSequence, letterPosition, chainPosition, geneCaption } from '../js/lib/gene-fold.js';
import { computeView, exampleState, emptyState, observationsOf, applyAnalysis, valueOf, originOf, clampPrior, CHIP_IDS, SCORED_IDS } from '../js/lib/workbench-model.js';
import { decide, RULE } from '../js/lib/eeg-decision.js';
import { analyse } from '../js/lib/eeg-pipeline.js';
import { buildReportHtml, buildLatexSource, buildStandaloneReportDocument } from '../js/lib/report.js';
import { PREDEFINED_CASES, getPredefinedCase, buildUploadInference, runSimulatedBackend } from '../js/lib/multimodal-sim.js';
import * as content from '../js/content.js';
import { drugLights } from '../vendor/engine/genes.js';
import { build as buildVendor } from '../tools/sync-engine.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const site = join(here, '..');
const pc = (p) => Math.round(p * 1000) / 10;
const view = (over = {}) => computeView({ ...emptyState('clip'), ...over });

// ---------------------------------------------------------------------------------------------------------------
// The ledger, through the workbench's own state: the five fixtures of the front-end dossier (EEG is ignored)
// ---------------------------------------------------------------------------------------------------------------
test('fixture 1: eyes closed + bite on the side of the tongue = 39.1% (3.3-92.3), conflict', () => {
  const v = view({ entries: { eyes_closed: 'yes', lateral_tongue_bite: 'yes' } });
  assert.deepEqual([pc(v.result.probEpileptic), pc(v.result.interval[0]), pc(v.result.interval[1])], [39.1, 3.3, 92.3]);
  assert.equal(v.result.conflict, true);
});
test('fixture 2: eyes open alone = 95.4% (86.0-98.6)', () => {
  const v = view({ entries: { eyes_closed: 'no' } });
  assert.deepEqual([pc(v.result.probEpileptic), pc(v.result.interval[0]), pc(v.result.interval[1])], [95.4, 86.0, 98.6]);
});
test('fixture 3: eyes closed alone = 2.9% (1.2-7.0)', () => {
  const v = view({ entries: { eyes_closed: 'yes' } });
  assert.deepEqual([pc(v.result.probEpileptic), pc(v.result.interval[0]), pc(v.result.interval[1])], [2.9, 1.2, 7.0]);
});
test('fixture 4: eyes open + prolactin raised = 99.7% (98.5-99.9)', () => {
  const v = view({ entries: { eyes_closed: 'no', prolactin_raised: 'yes' } });
  assert.deepEqual([pc(v.result.probEpileptic), pc(v.result.interval[0]), pc(v.result.interval[1])], [99.7, 98.5, 99.9]);
});
test('fixture 5: prior 30%, no bite, HRV high = 52.3% (25.2-78.1)', () => {
  const v = view({ prior: 0.3, entries: { lateral_tongue_bite: 'no', hrv_csi_high: 'yes' } });
  assert.deepEqual([pc(v.result.probEpileptic), pc(v.result.interval[0]), pc(v.result.interval[1])], [52.3, 25.2, 78.1]);
});
test('the example case is the conflict example and recommends video-EEG', () => {
  const v = computeView(exampleState());
  assert.equal(pc(v.result.probEpileptic), 39.1);
  assert.equal(v.result.conflict, true);
  assert.ok(v.suggestions.some((s) => s.test === 'video_eeg'));
  assert.deepEqual(v.result.qualitative.map((q) => q.id).sort(), ['asynchronous_movements', 'fluctuating_course', 'side_to_side_head_movement']);
});
test('unknown never counts: no entries is the prior, "unknown" by hand and null measurements add nothing', () => {
  assert.equal(view().result.probEpileptic, 0.5);
  const v = view({ prior: 0.2, entries: { eyes_closed: 'unknown' }, measured: { eyes_closed: null, long_duration: null } });
  assert.equal(v.result.probEpileptic, 0.2);
  assert.deepEqual(v.result.contributions, []);
  const hidden = view({ entries: { eyes_closed: 'unknown' }, measured: { eyes_closed: true } });
  assert.equal(hidden.result.probEpileptic, 0.5);
  assert.equal(valueOf(hidden.state, 'eyes_closed'), null);
  assert.equal(originOf(hidden.state, 'eyes_closed'), 'unknown');
});
test('the EEG can never move the probability, whatever is passed in', () => {
  const base = view({ entries: { eyes_closed: 'yes' } }).result;
  for (const x of ['yes', 'no']) {
    const withEeg = view({ entries: { eyes_closed: 'yes', eeg_post_slowing: x }, measured: { eeg_post_slowing: x === 'yes' } }).result;
    assert.equal(withEeg.probEpileptic, base.probEpileptic);
    assert.deepEqual(withEeg.interval, base.interval);
  }
  assert.ok(!CHIP_IDS.includes('eeg_post_slowing') && !SCORED_IDS.includes('eeg_post_slowing'));
});
test('a hand entry overrides a measurement; applyAnalysis keeps only known ids and treats junk as unknown', () => {
  let s = applyAnalysis(emptyState('clip'), { observations: { eyes_closed: true, nonsense: true, eeg_post_slowing: true, long_duration: 'maybe' }, notes: ['n1'] });
  assert.deepEqual(s.measured, { eyes_closed: true, long_duration: null });
  assert.equal(originOf(s, 'eyes_closed'), 'measured');
  s = { ...s, entries: { eyes_closed: 'no' } };
  assert.equal(valueOf(s, 'eyes_closed'), false);
  assert.equal(originOf(s, 'eyes_closed'), 'hand');
  assert.equal(observationsOf(s).eyes_closed, false);
  assert.equal(s.notes[0], 'n1');
});

// ---------------------------------------------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------------------------------------------
test('format helpers', () => {
  assert.equal(pct(0.391), '39%'); assert.equal(pct(0.029), '2.9%'); assert.equal(pct(0.997), '99.7%');
  assert.deepEqual([lrText(21.4), lrText(2.08), lrText(0.03)], ['21', '2.1', '0.03']);
  assert.equal(doiUrl('doi:10.1212/wnl.58.3.493'), 'https://doi.org/10.1212/wnl.58.3.493');
  assert.equal(doiUrl('javascript:alert(1)'), null);
  assert.equal(doiUrl(''), null);
  assert.deepEqual(findDois('Chung 2006, doi:10.1212/01.wnl.0000218160.31537.87. Also 10.1111/epi.13121, and again 10.1111/epi.13121'), ['10.1212/01.wnl.0000218160.31537.87', '10.1111/epi.13121']);
  assert.equal(esc('<img src=x onerror=alert(1)> & "q"'), '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot;');
  assert.deepEqual([fmtBytes(512), fmtBytes(2048), fmtBytes(5 * 1024 * 1024), fmtBytes(250 * 1024 * 1024)], ['512 B', '2 KB', '5.0 MB', '250 MB']);
  assert.deepEqual([fmtClock(0), fmtClock(65_000), fmtClock(-5)], ['00:00', '01:05', '00:00']);
});
test('upload rules: videos pass; everything else, empty and huge files are refused with a reason', () => {
  assert.equal(validateVideoFile({ name: 'event.MP4', type: 'video/mp4', size: 4_000_000 }).ok, true);
  assert.equal(validateVideoFile({ name: 'event.mov', type: '', size: 4_000_000 }).ok, true);
  for (const bad of [null, undefined, {}, { name: 'a.pdf', type: 'application/pdf', size: 5e6 }, { name: 'a.mp4', type: 'video/mp4', size: 10 }, { name: 'a.mp4', type: 'video/mp4', size: MAX_BYTES + 1 }, { name: 'noext', type: 'text/plain', size: 5e6 }]) {
    const r = validateVideoFile(bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
    assert.ok(r.reason.length > 10);
  }
});
test('pipeline steps: with no clip nothing is done; a clip completes the first step; measured signs complete the rest', () => {
  const st = (o) => pipelineState({ hasClip: false, analyserReady: false, running: false, measured: false, manualEntries: false, ...o }).map((s) => s.state);
  assert.deepEqual(st({}), ['waiting', 'pending', 'pending', 'pending']);
  assert.deepEqual(st({ hasClip: true }), ['done', 'pending', 'pending', 'pending']);
  assert.deepEqual(st({ hasClip: true, analyserReady: true }), ['done', 'waiting', 'pending', 'pending']);
  assert.deepEqual(st({ hasClip: true, analyserReady: true, running: true }), ['done', 'active', 'active', 'pending']);
  assert.deepEqual(st({ hasClip: true, analyserReady: true, measured: true }), ['done', 'done', 'done', 'done']);
  assert.deepEqual(st({ hasClip: true, manualEntries: true }), ['done', 'pending', 'pending', 'done']);
});
test('event clock: 5-minute emergency while running; prolactin window opens at 10 and closes at 20 minutes after the end', () => {
  assert.equal(clockView({ startedAt: null, endedAt: null, now: 5 }).phase, 'idle');
  assert.equal(clockView({ startedAt: 0, endedAt: null, now: EMERGENCY_MS - 1 }).emergency, false);
  assert.equal(clockView({ startedAt: 0, endedAt: null, now: EMERGENCY_MS }).emergency, true);
  const ended = (since) => clockView({ startedAt: 0, endedAt: 60_000, now: 60_000 + since });
  assert.deepEqual([ended(0).prolactin, ended(0).prolactinMs], ['waiting', PROLACTIN_OPEN_MS]);
  assert.equal(ended(PROLACTIN_OPEN_MS - 1).prolactin, 'waiting');
  assert.deepEqual([ended(PROLACTIN_OPEN_MS).prolactin, ended(PROLACTIN_OPEN_MS).prolactinMs], ['open', PROLACTIN_CLOSE_MS - PROLACTIN_OPEN_MS]);
  assert.equal(ended(PROLACTIN_CLOSE_MS).prolactin, 'closed');
  assert.equal(ended(0).emergency, false);
});
test('genetic code and the fold scene maths', () => {
  assert.equal(codonToAmino('ATG'), 'M'); assert.equal(codonToAmino('TAA'), '*'); assert.equal(codonToAmino('UGG'), 'W'); assert.equal(codonToAmino('xyz'), null);
  assert.equal(translate('ATGGCCTAA'), 'MA*');
  const seq = illustrativeSequence(24);
  assert.equal(seq.length, 72);
  const aa = translate(seq);
  assert.equal(aa[0], 'M'); assert.equal(aa.at(-1), '*'); assert.ok(!aa.slice(0, -1).includes('*'), 'no stop codon inside the chain');
  assert.equal(illustrativeSequence(24), seq, 'deterministic');
  for (const s of [0, 0.5, 1]) for (const i of [0, 10, 71]) { const p = letterPosition(i, 72, s, 800, 500); assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y)); }
  const a = letterPosition(0, 72, 1, 800, 500), b = letterPosition(71, 72, 1, 800, 500);
  assert.ok(a.x < b.x && Math.abs(a.y - b.y) < 1e-9, 'at stage 1 the letters lie on one line');
  for (const t of [0, 1]) for (let i = 0; i < 23; i++) { const p = chainPosition(i, 23, t, 800, 500); assert.ok(p.x >= 0 && p.x <= 800 && p.y >= 0 && p.y <= 500); }
  assert.ok(geneCaption(0.1).includes('dissolves') && geneCaption(0.95).includes('sourced table'));
});
test('report html: key facts, escaped, with doi links in the text', () => {
  const html = buildReportHtml({ view: computeView(exampleState()), generated: '2026-11-29 12:00 UTC' });
  assert.match(html, /39%/); assert.match(html, /3\.3% to 92\.3%/); assert.match(html, /video-EEG is needed/);
  assert.match(html, /Example case, not patient data/); assert.match(html, /not part of this probability/);
  assert.match(html, /doi:10\.1212\/01\.wnl\.0000218160\.31537\.87/); assert.match(html, /Research prototype only/);
  const hostile = computeView(exampleState());
  hostile.result = { ...hostile.result, contributions: [{ ...hostile.result.contributions[0], label: '<script>alert(1)</script>' }] };
  assert.ok(!buildReportHtml({ view: hostile }).includes('<script>'));
});

// ---------------------------------------------------------------------------------------------------------------
// The replayed EEG, end to end with the engine: same numbers as the app's demo
// ---------------------------------------------------------------------------------------------------------------
test('EEG replay through the vendored engine: 26 of 59 windows (44%) is borderline at once; 30 s later it reads absent', (t) => {
  const replay = join(site, 'data', 'demo_eeg.json');
  if (!existsSync(replay)) { t.skip('data/demo_eeg.json is not here: run `npm run setup`'); return; }
  const demo = JSON.parse(readFileSync(replay, 'utf8'));
  const a = analyse(demo);
  assert.equal(a.baselineWindows, 149); assert.equal(a.event.length, 199);
  const d0 = decide(a.event, { fromS: a.seizureEndS });
  assert.deepEqual([d0.windowsUsed, d0.flagged, d0.state], [59, 26, 'borderline']);
  const d30 = decide(a.event, { fromS: a.seizureEndS + 30 });
  assert.deepEqual([d30.flagged, d30.state], [11, 'absent']);
  assert.equal(a.event.filter((w) => w.startS < 90).filter((w) => w.flag).length, 0, 'nothing is flagged before the seizure');
});
test('EEG decision rule thresholds', () => {
  const w = (n, k) => Array.from({ length: n }, (_, i) => ({ startS: 2 * i, endS: 2 * i + 4, flag: i < k }));
  assert.equal(decide(w(59, 30)).state, 'present'); assert.equal(decide(w(59, 29)).state, 'borderline');
  assert.equal(decide(w(59, 15)).state, 'borderline'); assert.equal(decide(w(59, 14)).state, 'absent');
  assert.equal(decide(w(9, 9)).state, 'unknown'); assert.equal(RULE.spanSeconds, 120);
});

// ---------------------------------------------------------------------------------------------------------------
// Genetics: the engine's own lights for the presets the page offers
// ---------------------------------------------------------------------------------------------------------------
test('gene presets: SCN1A -> lamotrigine red; HLA-B*15:02 -> carbamazepine and oxcarbazepine red, phenytoin amber; a VUS flags nothing', () => {
  const lights = (id) => drugLights(content.GENES.presets.find((p) => p.id === id).variants);
  const both = lights('both');
  assert.equal(both.lamotrigine.light, 'red'); assert.equal(both.carbamazepine.light, 'red');
  assert.equal(both.oxcarbazepine.light, 'red'); assert.equal(both.phenytoin.light, 'amber');
  assert.equal(lights('scn1a').lamotrigine.light, 'red'); assert.notEqual(lights('scn1a').carbamazepine.light, 'red');
  assert.equal(lights('hla').carbamazepine.light, 'red');
  for (const d of Object.values(lights('vus'))) assert.ok(d.light === 'green', 'an uncertain variant never changes a light');
  for (const d of Object.values(both)) for (const r of d.reasons) assert.ok(r.doi, 'every flagged reason has a DOI');
});

// ---------------------------------------------------------------------------------------------------------------
// Content rules: sources, forbidden claims, required sentences, no network
// ---------------------------------------------------------------------------------------------------------------
const walk = (dir, out = []) => {
  for (const n of readdirSync(dir)) {
    if (['vendor', 'node_modules', 'tests', 'assets', 'data'].includes(n)) continue;
    const p = join(dir, n);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
const ownFiles = walk(site).filter((p) => ['.js', '.mjs', '.html', '.css', '.md'].includes(extname(p)));

test('every statistic carries a DOI that links to doi.org; the source list has no duplicates', () => {
  for (const s of content.STATS) { assert.ok(doiUrl(s.doi), s.id); assert.ok(s.cite.length > 5); }
  const dois = content.SOURCES.map((s) => s.doi);
  for (const d of dois) assert.ok(doiUrl(d), d);
  assert.equal(new Set(dois).size, dois.length);
  for (const s of content.STATS) assert.ok(dois.includes(s.doi), `${s.id} is missing from the sources list`);
  for (const id of ['10.1212/01.wnl.0000218160.31537.87', '10.1016/j.yebeh.2012.06.020', '10.1111/epi.13121']) assert.ok(dois.includes(id), id);
});
test('required sentences are present exactly', () => {
  assert.equal(content.FOLD_CAPTION, 'Illustrative fold. SeizureLens does not predict protein structure; it looks up lab-reported variants in a sourced table.');
  assert.ok(content.EEG.caption.startsWith('Experimental. Trained on epileptic EEG only;'));
  assert.equal(content.EEG.summary, 'Experimental and weak; not used in the probability.');
  assert.match(content.FOOTER_LINE, /Do not use for clinical decisions/);
  assert.match(content.PRIVACY_LINE, /separately connected analyser may handle data differently/);
  assert.match(content.GENES.note, /No flag does not mean safe/);
  assert.ok(content.PROGRESS.every((p) => ['done', 'turn', 'next'].includes(p.state)));
});
test('forbidden claims never appear in the page copy', () => {
  const text = [readFileSync(join(site, 'index.html'), 'utf8'), readFileSync(join(site, 'js', 'content.js'), 'utf8')].join('\n');
  for (const re of [/AI-powered/i, /FDA[- ]?(cleared|approved)/i, /CE[- ]?(marked|cleared)/i, /\bdetects? (epilepsy|PNES)\b/i, /testimonial/i, /\bclinically validated\b(?! in| in patients)/i, /\bdiagnoses (epilepsy|PNES)\b/i, /\b(is|are) safe\b/i]) {
    assert.ok(!re.test(text.replace(/(not|never|no)[^.]*clinically validated[^.]*\./gi, '')), `forbidden phrase ${re}`);
  }
});
test('no network calls and no third-party URLs: only doi.org, the repo link and XML namespaces', () => {
  const allowed = [/^https:\/\/doi\.org\//, /^https:\/\/github\.com\/Hanishchow\/gitactions/, /^http:\/\/www\.w3\.org\//, /^http:\/\/127\.0\.0\.1/, /^http:\/\/localhost/];
  for (const f of ownFiles) {
    if (f.endsWith('README.md')) continue;
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) assert.ok(allowed.some((r) => r.test(m[0])), `${relative(site, f)}: ${m[0]}`);
    assert.ok(!/\b(fetch|XMLHttpRequest|sendBeacon|WebSocket)\s*\(\s*['"`]https?:/.test(t), `${relative(site, f)} calls the network`);
    assert.ok(!/<(script|link)[^>]+(src|href)=["']https?:/.test(t), `${relative(site, f)} loads a remote script or stylesheet`);
  }
});
test('every id the scripts look up exists in index.html', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const f of ownFiles.filter((p) => p.endsWith('.js') && p.includes(join('site', 'js')))) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/\$\('([A-Za-z][\w-]*)'\)/g)) assert.ok(ids.has(m[1]), `${relative(site, f)} wants #${m[1]}, which index.html does not have`);
  }
});
test('index.html: language, title, viewport, skip link, one h1, labelled landmarks, alt-less images none', () => {
  const html = readFileSync(join(site, 'index.html'), 'utf8');
  assert.match(html, /<html lang="en"/); assert.match(html, /<meta name="viewport"/); assert.match(html, /<title>[^<]{8,}<\/title>/);
  assert.match(html, /class="skip"/); assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
  assert.ok(!/<img\b(?![^>]*\balt=)/.test(html));
  assert.match(html, /prefers-reduced-motion|data-motion/);
});
test('the vendored engine files are exactly what the engine gives today (run `npm run sync` if this fails)', () => {
  const root = join(site, '..');
  if (!existsSync(join(root, 'engine', 'ledger.js'))) return; // the site was deployed on its own
  const norm = (s) => s.replace(/\r\n/g, '\n');
  for (const [name, text] of Object.entries(buildVendor(root))) assert.equal(norm(readFileSync(join(site, 'vendor', 'engine', name), 'utf8')), norm(text), name);
});
test('h() flattens nested arrays of children (a list of links must not be printed as text)', async () => {
  const mk = (tag) => ({ tag, nodeType: 1, children: [], attrs: {}, className: '', dataset: {}, append(...k) { this.children.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {} });
  const old = globalThis.document;
  globalThis.document = { createElement: mk, createTextNode: (t) => ({ nodeType: 3, text: String(t) }) };
  try {
    const { h, mount } = await import('../js/lib/dom.js');
    const el = h('div', {}, 'cite', [['', h('a', {}, 'x')], [' ', h('a', {}, 'y')]]);
    assert.equal(el.children.filter((c) => c.nodeType === 1).length, 2, 'both links are real elements');
    assert.ok(!el.children.some((c) => c.nodeType === 3 && /,|\[object/.test(c.text)), 'no stringified arrays');
    const box = mount(mk('div'), [[h('b', {}), [h('i', {})]], null, false]);
    assert.equal(box.children.length, 2);
  } finally { globalThis.document = old; }
});
test('the private brain meshes are git-ignored', () => {
  assert.match(readFileSync(join(site, '.gitignore'), 'utf8'), /assets\/models\/\*\.glb/);
});

// ---------------------------------------------------------------------------------------------------------------
// Edge cases, DOI link safety, genetics neutral VUS & conflict/considered UI, and report provenance
// ---------------------------------------------------------------------------------------------------------------
test('edge-case guards: fmtClock non-finite, clampPrior NaN, applyAnalysis null, lrInterval', () => {
  assert.deepEqual([fmtClock(Infinity), fmtClock(-Infinity), fmtClock(NaN)], ['—', '—', '—']);
  assert.equal(clampPrior(NaN), 0.5);
  assert.equal(clampPrior(Infinity), 0.5);
  assert.deepEqual(applyAnalysis(emptyState('clip'), null).measured, {});
  const iv = lrInterval({ lr: 21.4, sd: Math.log(345 / 21.4) / 1.96 });
  assert.ok(iv.lo > 1 && iv.hi > 300);
});

test('doiLink validates via doiUrl and blocks unsafe schemes', async () => {
  const mk = (tag) => ({ tag, nodeType: 1, children: [], attrs: {}, className: '', dataset: {}, append(...k) { this.children.push(...k); }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {} });
  const old = globalThis.document;
  globalThis.document = { createElement: mk, createTextNode: (t) => ({ nodeType: 3, text: String(t) }) };
  try {
    const { doiLink } = await import('../js/lib/dom.js');
    const safe = doiLink('10.1212/wnl.58.3.493');
    assert.equal(safe.tag, 'a');
    assert.equal(safe.attrs.href, 'https://doi.org/10.1212/wnl.58.3.493');
    const bad = doiLink('javascript:alert(1)', 'bad');
    assert.equal(bad.tag, 'span');
    assert.equal(bad.attrs.href, undefined);
  } finally { globalThis.document = old; }
});

test('report html supports local clip provenance, empty prior note, and genetics section with escaping', () => {
  const clipView = computeView(emptyState('clip'));
  const genetics = {
    presetLabel: 'SCN1A <script>x</script>',
    lights: drugLights(content.GENES.presets[0].variants),
    unused: [],
  };
  const html = buildReportHtml({ view: clipView, generated: '2026-11-30 10:00 UTC', genetics });
  assert.match(html, /Case source: local clip review/);
  assert.match(html, /no range until a scored sign is entered/);
  assert.match(html, /Genetics lookup \(illustrative\)/);
  assert.match(html, /carbamazepine/i);
  assert.ok(!html.includes('<script>x</script>'));
});

test('eeg-decision sparse window state (1..9 windows has non-null fraction but unknown state) and 300s horizon', () => {
  const w = Array.from({ length: 5 }, (_, i) => ({ startS: 2 * i, endS: 2 * i + 4, flag: true }));
  const dec = decide(w);
  assert.equal(dec.state, 'unknown');
  assert.equal(dec.windowsUsed, 5);
  assert.ok(dec.fraction !== null);
  assert.equal(RULE.trainedUpToSeconds, 300);
});

test('genes-ui renders neutral VUS cards (never green), open reasons without <details>, and conflict/considered flags', async () => {
  function makeNode(tag) {
    return {
      tagName: tag.toUpperCase(), nodeType: 1, children: [], attrs: {}, className: '', dataset: {}, textContent: '', tabIndex: 0,
      listeners: {},
      get firstChild() { return this.children[0] ?? null; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); },
      append(...k) { this.children.push(...k); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      addEventListener(ev, fn) { (this.listeners[ev] ??= []).push(fn); },
      querySelectorAll(sel) {
        const out = [];
        const walkNodes = (n) => {
          for (const c of n.children ?? []) {
            if (c.nodeType === 1) {
              if (c.tagName.toLowerCase() === sel) out.push(c);
              walkNodes(c);
            }
          }
        };
        walkNodes(this);
        return out;
      },
      querySelector(sel) {
        const m = sel.match(/\[data-id="([^"]+)"\]/);
        return this.querySelectorAll('button').find((b) => (m ? b.dataset.id === m[1] : true)) ?? null;
      },
      focus() {},
    };
  }
  const presetsEl = makeNode('div');
  const outEl = makeNode('div');
  const old = globalThis.document;
  globalThis.document = {
    getElementById: (id) => (id === 'genePresets' ? presetsEl : id === 'geneOut' ? outEl : null),
    createElement: makeNode,
    createTextNode: (t) => ({ nodeType: 3, text: String(t) }),
  };
  try {
    const { initGenes, getCurrentGeneticsSummary } = await import('../js/genes-ui.js');
    initGenes();
    assert.equal(outEl.querySelectorAll('details').length, 0, 'reasons must be open, not collapsed in <details>');
    assert.ok(getCurrentGeneticsSummary().presetLabel.includes('SCN1A'));
    // Switch to VUS preset (index 3)
    presetsEl.children[3].listeners.click[0]();
    const articles = outEl.querySelectorAll('article');
    assert.ok(articles.length >= 2);
    for (const art of articles) assert.equal(art.dataset.light, 'neutral');
  } finally { globalThis.document = old; }
});

test('multimodal-sim predefined cases and fast backend simulation produce valid clinical outputs', async () => {
  assert.equal(PREDEFINED_CASES.length, 3);
  for (const c of PREDEFINED_CASES) assert.equal(c.frameSpecs.length, 4);
  const gtc = getPredefinedCase('epileptic_gtc');
  const stages = [];
  const res = await runSimulatedBackend({
    presetCase: gtc,
    fast: true,
    onStage: (s) => stages.push(s.stepId),
  });
  assert.deepEqual(stages, ['upload', 'vision', 'eeg', 'correlate', 'compile']);
  assert.match(res.jobId, /^SL-INF-/);
  assert.equal(res.eegAnalysis.windowsFlagged, 44);
  assert.match(res.synthesis.doctorUtilityVerdict, /^YES/);

  const up = buildUploadInference({
    file: { name: 'ward_pnes_episode.mp4', size: 12_000_000 },
    durationS: 80,
    width: 1920,
    height: 1080,
    eegPresetId: 'preserved_alpha',
  });
  assert.equal(up.measured.eyes_closed, true);
  assert.equal(up.synthesis.concordance, 'high_pnes');
});

test('multimodal consultation report renders LaTeX layout, SVG charts, cloud provenance, sanitized keyframes/clinical plates, and .tex source', async () => {
  const gtc = getPredefinedCase('epileptic_gtc');
  const inf = await runSimulatedBackend({ presetCase: gtc, fast: true });
  inf.videoMeta.filename = '<script>alert(9)</script>.mp4';
  inf.eegAnalysis.recordingName = '<img src=x onerror=alert(1)>.edf';
  inf.capturedFrames = [
    { timeLabel: 'MRI', phase: 'Panel A', signObserved: 'Axial FLAIR', metric: '1.5T', confidence: 'Ref', dataUrl: './assets/clinical/clinical_eeg_mri_panel.webp' },
    { timeLabel: '00:10', phase: 'Baseline', signObserved: 'Resting', metric: 'EAR 0.28', confidence: '98%', dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' },
    { timeLabel: '00:34', phase: 'Hostile', signObserved: 'Blocked', metric: 'Bad', confidence: '0%', dataUrl: 'javascript:alert(1)' },
    { timeLabel: '00:50', phase: 'Hostile2', signObserved: 'Blocked2', metric: 'Bad2', confidence: '0%', dataUrl: 'https://evil.test/x.jpg' },
  ];
  const v = computeView({ prior: 0.5, measured: inf.measured, entries: inf.entries });
  const html = buildReportHtml({
    view: v,
    generated: '2026-11-30 16:30 UTC',
    genetics: { presetLabel: 'SCN1A pathogenic', lights: drugLights(content.GENES.presets[1].variants), unused: [] },
    inference: inf,
  });
  assert.match(html, /SeizureLens Multimodal Clinical Consultation Report/);
  assert.match(html, /NeuroVision-TCN-Large/);
  assert.match(html, /NeuroEEG-PatchNet/);
  assert.doesNotMatch(html, /browser-local, not uploaded/);
  assert.match(html, /Pearson Cross-Correlation/);
  assert.match(html, /59x4 s Patch Cosine Similarity/);
  assert.match(html, /\.\/assets\/clinical\/clinical_eeg_mri_panel\.webp/);
  assert.match(html, /data:image\/jpeg;base64,/);
  assert.ok(!html.includes('javascript:alert(1)'));
  assert.ok(!html.includes('https://evil.test/x.jpg'));
  assert.ok(!html.includes('<script>alert(9)</script>'));
  assert.ok(!html.includes('<img src=x'));

  const tex = buildLatexSource({
    view: v,
    generated: '2026-11-30 16:30 UTC',
    genetics: { presetLabel: 'SCN1A pathogenic', lights: drugLights(content.GENES.presets[1].variants), unused: [] },
    inference: inf,
  });
  assert.match(tex, /\\documentclass\[11pt,a4paper\]\{article\}/);
  assert.match(tex, /\\begin\{abstract\}/);
  assert.match(tex, /Pearson \$r = 0\.87\$/);

  const doc = buildStandaloneReportDocument(html, 'Test <script>x</script>');
  assert.match(doc, /^<!doctype html>/i);
  assert.ok(!doc.includes('<script>x</script>'));
});
