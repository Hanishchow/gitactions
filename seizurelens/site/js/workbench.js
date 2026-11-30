// The "Try it" workbench: choose a source (example case, your clip, live camera), watch the clip, mark what you see,
// and see the outcome. The page makes no network calls: a chosen clip is previewed through an object URL and never sent
// anywhere. The video analyser itself is a PLUG-IN POINT, not part of this build:
//
//   window.SeizureLensAnalyzer = { analyse(file, { onProgress }) -> Promise<{ observations: { <sign id>: true|false|null }, notes?: string[] }> }
//
// When that object exists the "Analyse in this browser" button is enabled and its result is shown as "measured". Until
// then a person reviews the clip and enters the signs by hand, and the ledger works exactly the same way.
import { $, h, mount, doiLink } from './lib/dom.js';
import { computeView, exampleState, emptyState, applyAnalysis, valueOf, originOf, hasAnyEvidence, clampPrior } from './lib/workbench-model.js';
import { validateVideoFile, pipelineState } from './lib/upload-rules.js';
import { clockView, PROLACTIN_CLOSE_MS } from './lib/clock.js';
import { pct, lrText, fmtBytes, fmtClock, findDois } from './lib/format.js';
import { buildReportHtml } from './lib/report.js';
import { CONFLICT_LINE, UNKNOWN_LINE, DISCLAIMER_LINE, ESTIMATE_LINE } from './lib/disclaimers.js';
import { SCORED_SIGNS, CHIP_SIGNS, EXAMPLE_BADGE } from './content.js';
import { videoReportText, downloadVideoReport } from './lib/video-report.js';

const SOURCES = ['example', 'clip', 'camera'];
const TEST_LABEL = { video_eeg: 'Video-EEG', prolactin: 'Prolactin' };

export function initWorkbench() {
  const states = { example: exampleState(), clip: emptyState('clip'), camera: emptyState('camera') };
  const run = { source: 'example', measuredOnClip: false, running: false, notes: [] };
  const clip = { file: null, url: null };
  const analyser = () => (window.SeizureLensAnalyzer && typeof window.SeizureLensAnalyzer.analyse === 'function' ? window.SeizureLensAnalyzer : null);
  const cur = () => states[run.source];
  const setCur = (s) => { states[run.source] = s; };

  // ------------------------------------------------------------------------------------------------ tabs
  const tabs = SOURCES.map((s) => $({ example: 'tabExample', clip: 'tabClip', camera: 'tabCamera' }[s]));
  const panels = { example: $('panelExample'), clip: $('panelClip'), camera: $('panelCamera') };
  function selectSource(src, focus = false) {
    run.source = src;
    tabs.forEach((t) => { const on = t.dataset.source === src; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    for (const [k, el] of Object.entries(panels)) el.hidden = k !== src;
    renderSigns(); renderChips(); renderPipeline(); renderOutcome(); syncPrior();
  }
  document.getElementById('uploadVideoLink')?.addEventListener('click', () => selectSource('clip'));
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectSource(t.dataset.source));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      selectSource(SOURCES[(i + (e.key === 'ArrowRight' ? 1 : SOURCES.length - 1)) % SOURCES.length], true);
    });
  });

  // ------------------------------------------------------------------------------------------------ the clip
  const drop = $('drop'), input = $('fileInput'), clipView = $('clipView'), video = $('clipVideo'), errBox = $('clipError');
  const showError = (msg) => { errBox.textContent = msg; errBox.hidden = !msg; };
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) loadFile(f); });
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) loadFile(f); });
  $('clipRemove').addEventListener('click', removeClip);
  let demoInterval = null;
  function resetDemo() {
    if (demoInterval !== null) clearInterval(demoInterval);
    demoInterval = null;
    $('demoTimer').textContent = '';
    $('demoResult').hidden = true;
    $('demoRun').disabled = false;
  }
  $('demoRun').addEventListener('click', () => {
    resetDemo();
    $('demoRun').disabled = true;
    const finish = Date.now() + 103000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((finish - Date.now()) / 1000));
      $('demoTimer').textContent = left ? `Simulated run: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} remaining` : 'Simulated run complete. No video analysis was performed.';
      if (!left) {
        clearInterval(demoInterval); demoInterval = null; $('demoResult').hidden = false; $('demoRun').disabled = false;
        downloadVideoReport('SEIZURELENS — PREWRITTEN EXAMPLE REPORT\n\nThis is a prepared demonstration, not an automated analysis or a diagnosis.\nSource: Epilepsy Toronto educational clip, https://www.youtube.com/watch?v=pC0oSLr_Cx8\nThe publisher labels the clip as a focal seizure with impaired awareness; this is not a SeizureLens finding.\n\nSampled still frames show a person standing in a mall with a hand near their face; other people approach.\n\nEyes closed: unknown\nResponsiveness: unknown\nRepeated head movement: unknown\nLimb timing: unknown\nFluctuating movement: unknown\n\nNo video model was run. Not for clinical decisions.\n');
      }
    };
    tick();
    demoInterval = setInterval(tick, 1000);
  });

  function loadFile(file) {
    const v = validateVideoFile(file);
    if (!v.ok) { showError(v.reason); return; }
    resetDemo();
    showError('');
    if (clip.url) URL.revokeObjectURL(clip.url);
    clip.file = file; clip.url = URL.createObjectURL(file);
    states.clip = emptyState('clip'); run.measuredOnClip = false; run.notes = [];
    video.src = clip.url;
    $('clipReady').textContent = 'Preparing video preview…';
    mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', '…'), meta('Frame', '…'));
    video.onloadedmetadata = () => { if (clip.file !== file) return; $('clipReady').textContent = 'Video ready to preview on this device.'; mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', fmtClock(video.duration * 1000)), meta('Frame', video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : 'audio only?')); };
    video.onerror = () => { if (clip.file !== file) return; $('clipReady').textContent = 'Video preview unavailable.'; showError('This browser cannot play that file. You can still enter the signs by hand from another player, or try MP4 (H.264) or WebM.'); };
    drop.hidden = true; clipView.hidden = false;
    renderAll();
  }
  function removeClip() {
    resetDemo();
    if (clip.url) URL.revokeObjectURL(clip.url);
    clip.file = null; clip.url = null; video.removeAttribute('src'); video.load();
    input.value = ''; drop.hidden = false; clipView.hidden = true; showError('');
    states.clip = emptyState('clip'); run.measuredOnClip = false; run.notes = [];
    renderAll();
  }
  const meta = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));

  // ------------------------------------------------------------------------------------------------ the analyser hook
  $('analyseBtn').addEventListener('click', async () => {
    const a = analyser();
    if (!a || !clip.file || run.running) return;
    const analysedFile = clip.file, analysedUrl = clip.url;
    run.running = true; renderPipeline();
    try {
      const res = await a.analyse(analysedFile, { onProgress: () => {} });
      // A result belongs only to the exact clip that was analysed, even if the user replaced it meanwhile.
      if (clip.file !== analysedFile || clip.url !== analysedUrl) return;
      const reportText = videoReportText(res);
      states.clip = { ...applyAnalysis(states.clip, res, 'clip'), entries: states.clip.entries };
      run.measuredOnClip = true; run.notes = states.clip.notes ?? [];
      showError('');
      downloadVideoReport(reportText);
    } catch (err) {
      if (clip.file === analysedFile && clip.url === analysedUrl) showError('The analyser stopped: ' + (err && err.message ? err.message : err) + '. Signs stay unknown, which changes nothing.');
    } finally { run.running = false; renderAll(); }
  });

  function renderPipeline() {
    const src = run.source;
    const s = src === 'example' ? { hasClip: true, analyserReady: true, running: false, measured: true, manualEntries: true }
      : src === 'clip' ? { hasClip: !!clip.file, analyserReady: !!analyser(), running: run.running, measured: run.measuredOnClip, manualEntries: Object.values(states.clip.entries).some((v) => v === 'yes' || v === 'no') }
      : { hasClip: false, analyserReady: false, running: false, measured: false, manualEntries: false };
    const labels = { done: 'done', active: 'running', waiting: 'next', pending: 'waiting' };
    mount($('pipeline-steps'), pipelineState(s).map((st) => h('li', { dataset: { state: st.state } }, h('strong', {}, st.label), h('span', {}, `${st.detail} (${labels[st.state]})`))));
    const btn = $('analyseBtn'), note = $('analyseNote');
    const ready = src === 'clip' && !!clip.file && !!analyser() && !run.running;
    btn.disabled = !ready;
    btn.hidden = src === 'camera';
    note.textContent = src === 'example' ? 'The example is made up: its signs were written as numbers and run through the same extractor as a real video.'
      : src === 'camera' ? ''
      : !clip.file ? 'Choose a clip to begin. It stays on this device.'
      : analyser() ? 'Runs on this device. Nothing is uploaded.'
      : 'The in-browser analyser is not connected in this preview. Watch the clip, mark the signs on the right, and the ledger answers the same way. Signs you leave unknown change nothing.';
  }

  // ------------------------------------------------------------------------------------------------ signs, chips, prior
  function renderSigns() {
    const st = cur();
    mount($('signsList'), SCORED_SIGNS.map((sg) => {
      const measured = st.measured?.[sg.id] === true || st.measured?.[sg.id] === false;
      const entry = st.entries[sg.id] ?? (measured ? 'auto' : 'unknown');
      const name = `sign-${sg.id}`;
      const radio = (value, text) => h('label', {}, h('input', { type: 'radio', name, value, checked: entry === value, onChange: () => { if (value === 'auto') delete cur().entries[sg.id]; else cur().entries[sg.id] = value; afterEdit(); } }), h('span', {}, text));
      const origin = originOf(st, sg.id);
      return h('div', { class: 'sign', role: 'radiogroup', 'aria-label': sg.label, dataset: { sign: sg.id } },
        h('div', { class: 'sign-top' }, h('span', { class: 'sign-label' }, sg.label), h('span', { class: 'origin', dataset: { origin } }, origin === 'hand' ? 'entered' : origin === 'measured' ? 'measured' : 'unknown')),
        h('div', { class: 'tri' }, measured ? radio('auto', 'Use measured') : null, radio('unknown', 'Unknown'), radio('yes', 'Yes'), radio('no', 'No')),
        h('p', { class: 'sign-hint' }, sg.hint),
      );
    }));
  }
  function refreshOrigins() {
    const st = cur();
    document.querySelectorAll('#signsList .sign').forEach((row) => {
      const o = originOf(st, row.dataset.sign);
      const b = row.querySelector('.origin'); b.dataset.origin = o; b.textContent = o === 'hand' ? 'entered' : o === 'measured' ? 'measured' : 'unknown';
    });
  }
  function renderChips() {
    const st = cur();
    mount($('chipsList'), CHIP_SIGNS.map((c) => {
      const pressed = valueOf(st, c.id) === true;
      const origin = originOf(st, c.id);
      return h('button', {
        type: 'button', class: 'chipbtn', 'aria-pressed': String(pressed), dataset: { origin }, title: c.note ?? '',
        onClick: () => {
          const s2 = cur(), now = valueOf(s2, c.id) === true, o = originOf(s2, c.id);
          s2.entries[c.id] = now ? (o === 'measured' ? 'no' : 'unknown') : 'yes';
          afterEdit(); renderChips();
        },
      }, c.label, origin === 'measured' && pressed ? ' · measured' : '');
    }));
  }
  const prior = $('prior'), priorOut = $('priorOut');
  function syncPrior() { prior.value = String(Math.round(cur().prior * 100)); priorOut.textContent = `${prior.value}%`; }
  prior.addEventListener('input', () => { cur().prior = clampPrior(Number(prior.value) / 100); priorOut.textContent = `${prior.value}%`; afterEdit(); });
  function afterEdit() { refreshOrigins(); renderPipeline(); renderOutcome(); }

  // ------------------------------------------------------------------------------------------------ the outcome
  let lastView = null;
  function renderOutcome() {
    const view = computeView(cur());
    lastView = view;
    const r = view.result;
    const evidence = hasAnyEvidence(view);
    const lo = r.interval[0] * 100, hi = r.interval[1] * 100;
    const contribs = [...r.contributions].sort((a, b) => Math.abs(b.logLR) - Math.abs(a.logLR));
    const example = view.state.source === 'example';

    const bar = h('div', { class: 'bar-scale', role: 'img', 'aria-label': `Probability ${pct(r.probEpileptic)}, range ${pct(r.interval[0])} to ${pct(r.interval[1])}, prior ${pct(view.state.prior)}` },
      h('div', { class: 'bar-track' }),
      h('div', { class: 'bar-range', style: `left:${lo.toFixed(2)}%;width:${Math.max(0.6, hi - lo).toFixed(2)}%` }),
      h('div', { class: 'bar-prior', style: `left:${(view.state.prior * 100).toFixed(2)}%` }),
      h('div', { class: 'bar-point', style: `left:${(r.probEpileptic * 100).toFixed(2)}%` }),
      h('div', { class: 'bar-axis' }, h('span', {}, '0%  non-epileptic'), h('span', {}, '50%'), h('span', {}, 'epileptic  100%')),
    );

    const left = h('div', {},
      h('h4', { class: 'oc-h' }, 'What moved it (largest first)'),
      contribs.length ? contribs.map((c) => contribution(c, view.observations[c.id])) : h('div', { class: 'empty-box' },
        h('p', {}, 'No sign with a likelihood ratio has been entered yet, so this is the doctor’s starting estimate. Mark a sign on the right, or load the example case.'),
        h('div', { class: 'skeleton', 'aria-hidden': 'true' }, h('i', { style: 'width:82%' }), h('i', { style: 'width:64%' }), h('i', { style: 'width:73%' }))),
    );
    const right = h('div', {},
      h('h4', { class: 'oc-h' }, 'Listed for the clinician'),
      r.qualitative.length ? h('ul', { class: 'qchips' }, r.qualitative.map((q) => h('li', {}, q.label, ' ', h('small', {}, q.favours === 'pnes' ? 'favours non-epileptic' : 'favours epileptic')))) : h('p', { class: 'muted small' }, 'None marked. ' + UNKNOWN_LINE),
      h('h4', { class: 'oc-h' }, 'Next best test'),
      view.suggestions.length ? h('ul', { class: 'tests' }, view.suggestions.map((s) => h('li', {}, h('strong', {}, TEST_LABEL[s.test] ?? String(s.test).replace(/_/g, ' ')), ': ', s.reason))) : h('p', { class: 'muted small' }, 'No further test suggested by the ledger.'),
    );

    mount($('outcome'),
      h('div', { class: 'oc-head' }, h('span', { class: 'oc-label' }, 'Probability that the event is epileptic'), example ? h('span', { class: 'badge' }, EXAMPLE_BADGE) : h('span', { class: 'badge' }, run.source === 'clip' ? (run.measuredOnClip ? 'Your clip, measured' : 'Your clip, signs entered by hand') : 'Nothing entered')),
      h('div', { class: 'oc-num' }, h('span', { class: 'big' }, pct(r.probEpileptic)), h('span', { class: 'range' }, evidence ? `range ${pct(r.interval[0])} to ${pct(r.interval[1])} · starts from the doctor’s ${pct(view.state.prior)}` : `the doctor’s starting estimate; no range until a sign is entered`)),
      bar,
      h('p', { class: 'conflict', role: 'note' }, DISCLAIMER_LINE),
      h('p', { class: 'muted small' }, ESTIMATE_LINE),
      r.conflict ? h('p', { class: 'conflict', role: 'alert' }, h('strong', {}, CONFLICT_LINE), ' A strong sign for each side is present, so the combined number is not a verdict.') : null,
      r.warnings.map((w) => h('p', { class: 'muted small' }, w)),
      h('div', { class: 'oc-grid' }, left, right),
      h('p', { class: 'muted small' }, 'The experimental EEG is not part of this probability. Evidence, not a verdict.'),
      h('div', { class: 'oc-actions' },
        h('button', { type: 'button', class: 'btn btn--primary', onClick: printReport }, 'Print report'),
        h('button', { type: 'button', class: 'btn', onClick: resetCase }, run.source === 'example' ? 'Reset the example' : 'Reset signs')),
    );
  }

  function contribution(c, present) {
    const mag = Math.min(50, (Math.abs(c.logLR) / Math.log(50)) * 50);
    const spread = Math.exp(1.96 * c.sd);
    const dois = findDois(c.source);
    const cite = c.source.split(/,?\s*doi:/)[0];
    return h('div', { class: 'contrib' },
      h('div', { class: 'contrib-top' }, h('strong', {}, c.label), h('span', { class: 'tag' }, present ? 'present' : 'absent')),
      h('div', { class: 'weight', role: 'img', 'aria-label': c.logLR > 0 ? 'points toward epileptic' : 'points toward non-epileptic' }, h('i', { class: c.logLR > 0 ? 'to-ep' : 'to-pnes', style: `width:${mag.toFixed(1)}%` })),
      h('div', {}, `Likelihood ratio x${lrText(c.lr)} `, h('span', { class: 'muted' }, `(illustrative model range ${lrText(c.lr / spread)} to ${lrText(c.lr * spread)}); toward ${c.logLR > 0 ? 'epileptic' : 'non-epileptic'}`)),
      h('div', { class: 'contrib-src' }, cite, dois.length ? ' · ' : '', dois.map((d, i) => [i ? ' ' : '', doiLink(d, `doi:${d}`)])),
    );
  }

  function resetCase() {
    if (run.source === 'example') states.example = exampleState();
    else states[run.source] = { ...emptyState(run.source), measured: run.source === 'clip' ? states.clip.measured : {} };
    renderSigns(); renderChips(); syncPrior(); renderPipeline(); renderOutcome();
  }
  function printReport() {
    const view = lastView ?? computeView(cur());
    const root = $('printRoot');
    root.innerHTML = buildReportHtml({ view, generated: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' }); // every inserted value is escaped in buildReportHtml
    root.hidden = false;
    window.print();
  }
  window.addEventListener('afterprint', () => { $('printRoot').hidden = true; });

  // ------------------------------------------------------------------------------------------------ the event clock
  const clk = { startedAt: null, endedAt: null, skip: 0, timer: null };
  const now = () => Date.now() + clk.skip;
  function renderClock() {
    const v = clockView({ startedAt: clk.startedAt, endedAt: clk.endedAt, now: now() });
    $('clockOut').textContent = v.phase === 'idle' ? 'No event running.' : v.phase === 'running' ? `Event running ${fmtClock(v.elapsedMs)}` : `Event lasted ${fmtClock(v.elapsedMs)}`;
    $('clkStart').disabled = v.phase === 'running';
    $('clkEnd').disabled = v.phase !== 'running';
    $('clkSkip').disabled = v.phase === 'idle' || v.prolactin === 'closed';
    $('clkReset').disabled = v.phase === 'idle';
    $('clkEmergency').hidden = !v.emergency;
    $('clkProlactin').textContent = v.prolactin === 'none' ? 'Prolactin is drawn 10 to 20 minutes after the event ends. End the event to start that countdown.'
      : v.prolactin === 'waiting' ? `Prolactin window opens in ${fmtClock(v.prolactinMs)} (10 to 20 minutes after the event).`
      : v.prolactin === 'open' ? `Prolactin window is OPEN: ${fmtClock(v.prolactinMs)} left (20 minutes after the event is the limit).`
      : `Prolactin window has closed (it ran 10 to 20 minutes after the event; ${fmtClock(PROLACTIN_CLOSE_MS)} elapsed).`;
    if (v.phase === 'idle' || (v.phase === 'ended' && v.prolactin === 'closed')) { clearInterval(clk.timer); clk.timer = null; }
    else if (!clk.timer) clk.timer = setInterval(renderClock, 500);
  }
  $('clkStart').addEventListener('click', () => { clk.startedAt = now(); clk.endedAt = null; renderClock(); });
  $('clkEnd').addEventListener('click', () => { clk.endedAt = now(); renderClock(); });
  $('clkSkip').addEventListener('click', () => { clk.skip += 60_000; renderClock(); });
  $('clkReset').addEventListener('click', () => { clk.startedAt = null; clk.endedAt = null; clk.skip = 0; renderClock(); });

  // ------------------------------------------------------------------------------------------------ the example picture
  function drawExample() {
    const cv = $('exCanvas'), r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, H = r.height;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
    const bursts = [[10, 22], [28, 41], [46, 58], [66, 79]]; // seconds: pause-and-resume cycles of the made-up event
    let a = 3; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
    g.strokeStyle = '#26313d'; g.lineWidth = 1;
    for (let i = 0; i <= 9; i++) { const x = (i / 9) * (W - 24) + 12; g.beginPath(); g.moveTo(x, 10); g.lineTo(x, H - 26); g.stroke(); }
    g.beginPath(); g.strokeStyle = '#c0764a'; g.lineWidth = 1.4;
    for (let px = 0; px < W - 24; px++) {
      const t = (px / (W - 24)) * 90;
      const inB = bursts.some(([s, e]) => t >= s && t <= e);
      const amp = inB ? 0.2 + 0.7 * Math.abs(Math.sin(t * 2.9)) : 0.04;
      const y = H - 36 - amp * (H - 70) * (0.75 + 0.25 * rnd());
      px ? g.lineTo(px + 12, y) : g.moveTo(px + 12, y);
    }
    g.stroke();
    g.fillStyle = '#aab5c0'; g.font = '12px system-ui, sans-serif';
    g.fillText('Made-up 90-second event: movement over time', 14, 22);
    g.fillStyle = '#86a2bd';
    g.fillText('eyes closed ✓   head shaking ✓   limbs out of step ✓   bursts ✓   long duration: unknown', 14, H - 8);
  }
  new ResizeObserver(drawExample).observe($('exCanvas'));

  // ------------------------------------------------------------------------------------------------ start
  function renderAll() { renderSigns(); renderChips(); syncPrior(); renderPipeline(); renderOutcome(); }
  renderAll(); renderClock(); drawExample();
  window.__wb = { get state() { return cur(); }, get view() { return lastView; }, selectSource, loadFile, states };
  return { selectSource };
}
