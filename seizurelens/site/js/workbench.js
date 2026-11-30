// The "Try it" workbench: choose a source (example case, your clip, live camera), mark signs,
// and watch the Bayesian ledger outcome update in place. Zero network calls.
// Plug-in hook: window.SeizureLensAnalyzer = { analyse(file, { onProgress }) -> Promise<{ observations, notes? }> }
import { $, h, mount, doiLink } from './lib/dom.js';
import { computeView, exampleState, emptyState, applyAnalysis, valueOf, originOf, hasAnyEvidence, clampPrior } from './lib/workbench-model.js';
import { validateVideoFile, pipelineState } from './lib/upload-rules.js';
import { clockView, PROLACTIN_CLOSE_MS } from './lib/clock.js';
import { pct, lrText, lrInterval, fmtBytes, fmtClock, findDois, TEST_LABEL } from './lib/format.js';
import { buildReportHtml } from './lib/report.js';
import { CONFLICT_LINE, UNKNOWN_LINE, DISCLAIMER_LINE, ESTIMATE_LINE } from './lib/disclaimers.js';
import { SCORED_SIGNS, CHIP_SIGNS, EXAMPLE_BADGE } from './content.js';
import { getCurrentGeneticsSummary } from './genes-ui.js';

const SOURCES = ['example', 'clip', 'camera'];

export function initWorkbench() {
  const states = { example: exampleState(), clip: emptyState('clip'), camera: emptyState('camera') };
  const run = { source: 'example', measuredOnClip: false, running: false, notes: [] };
  const clip = { file: null, url: null };
  const analyser = () => (window.SeizureLensAnalyzer && typeof window.SeizureLensAnalyzer.analyse === 'function' ? window.SeizureLensAnalyzer : null);
  const cur = () => states[run.source];

  // ------------------------------------------------------------------------------------------------ tabs
  const tabs = SOURCES.map((s) => $({ example: 'tabExample', clip: 'tabClip', camera: 'tabCamera' }[s]));
  const panels = { example: $('panelExample'), clip: $('panelClip'), camera: $('panelCamera') };
  function selectSource(src, focus = false) {
    run.source = src;
    tabs.forEach((t) => {
      const on = t.dataset.source === src;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    for (const [k, el] of Object.entries(panels)) el.hidden = k !== src;
    renderSigns();
    syncChips();
    renderPipeline();
    renderOutcome({ announce: false });
    syncPrior();
  }
  $('uploadVideoLink')?.addEventListener('click', () => selectSource('clip'));
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectSource(t.dataset.source));
    t.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % SOURCES.length;
      else if (e.key === 'ArrowLeft') next = (i + SOURCES.length - 1) % SOURCES.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = SOURCES.length - 1;
      if (next === null) return;
      e.preventDefault();
      selectSource(SOURCES[next], true);
    });
  });

  // ------------------------------------------------------------------------------------------------ clip upload
  const drop = $('drop'), input = $('fileInput'), clipView = $('clipView'), video = $('clipVideo'), errBox = $('clipError'), notesBox = $('clipNotes');
  const showError = (msg) => { errBox.textContent = msg; errBox.hidden = !msg; };
  const renderNotes = () => {
    if (!run.notes.length) { notesBox.hidden = true; mount(notesBox); return; }
    mount(notesBox, run.notes.map((n) => h('li', {}, n)));
    notesBox.hidden = false;
  };
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) loadFile(f); });
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) loadFile(f); });
  $('clipRemove').addEventListener('click', removeClip);

  function loadFile(file) {
    const v = validateVideoFile(file);
    if (!v.ok) { showError(v.reason); return; }
    showError('');
    if (clip.url) URL.revokeObjectURL(clip.url);
    const currentUrl = URL.createObjectURL(file);
    clip.file = file; clip.url = currentUrl;
    states.clip = emptyState('clip'); run.measuredOnClip = false; run.notes = [];
    renderNotes();
    video.src = currentUrl;
    mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', '…'), meta('Frame', '…'));
    video.onloadedmetadata = () => {
      if (clip.url !== currentUrl) return;
      mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', fmtClock(video.duration * 1000)), meta('Frame', video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : 'audio only?'));
    };
    video.onerror = () => {
      if (clip.url !== currentUrl) return;
      showError('This browser cannot play that file. You can still enter the signs by hand from another player, or try MP4 (H.264) or WebM.');
    };
    drop.hidden = true; clipView.hidden = false;
    renderAll();
  }

  function removeClip() {
    video.onloadedmetadata = null;
    video.onerror = null;
    if (clip.url) URL.revokeObjectURL(clip.url);
    clip.file = null; clip.url = null;
    video.removeAttribute('src'); video.load();
    input.value = ''; drop.hidden = false; clipView.hidden = true;
    showError('');
    states.clip = emptyState('clip'); run.measuredOnClip = false; run.notes = [];
    renderNotes();
    renderAll();
  }
  const meta = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));

  // ------------------------------------------------------------------------------------------------ analyser hook
  $('analyseBtn').addEventListener('click', async () => {
    const a = analyser();
    if (!a || !clip.file || run.running) return;
    const analysedFile = clip.file, analysedUrl = clip.url;
    run.running = true; renderPipeline();
    try {
      const res = await a.analyse(analysedFile, { onProgress: () => {} });
      if (clip.file !== analysedFile || clip.url !== analysedUrl) return;
      states.clip = applyAnalysis(states.clip, res, 'clip');
      run.measuredOnClip = true; run.notes = states.clip.notes ?? [];
      renderNotes();
      showError('');
    } catch (err) {
      if (clip.file === analysedFile && clip.url === analysedUrl) {
        showError('The analyser stopped: ' + (err && err.message ? err.message : err) + '. Signs stay unknown, which changes nothing.');
      }
    } finally { run.running = false; renderAll(); }
  });

  function renderPipeline() {
    const src = run.source;
    const stepsEl = $('pipeline-steps');
    stepsEl.hidden = src === 'camera';
    const s = src === 'example'
      ? { hasClip: true, analyserReady: true, running: false, measured: true, manualEntries: true }
      : src === 'clip'
        ? { hasClip: !!clip.file, analyserReady: !!analyser(), running: run.running, measured: run.measuredOnClip, manualEntries: Object.values(states.clip.entries).some((v) => v === 'yes' || v === 'no') }
        : { hasClip: false, analyserReady: false, running: false, measured: false, manualEntries: false };
    const labels = { done: 'done', active: 'running', waiting: 'next', pending: 'waiting' };
    if (src !== 'camera') {
      mount(stepsEl, pipelineState(s).map((st) => {
        const detail = src === 'example' && st.id === 'landmarks' ? 'Synthetic feature array (pre-extracted example)' : st.detail;
        return h('li', { dataset: { state: st.state } }, h('strong', {}, st.label), h('span', {}, `${detail} (${labels[st.state]})`));
      }));
    }
    const btn = $('analyseBtn'), note = $('analyseNote');
    const ready = src === 'clip' && !!clip.file && !!analyser() && !run.running;
    btn.disabled = !ready;
    btn.hidden = src === 'camera';
    note.textContent = src === 'example'
      ? 'Synthetic 90-second example run through the same ledger rules as a real clip.'
      : src === 'camera'
        ? ''
        : !clip.file
          ? 'Choose a clip to begin. It stays on this device.'
          : analyser()
            ? 'Runs on this device. Nothing is uploaded.'
            : 'No automatic video analyser is connected in this preview. Review the clip and mark signs on the left; unknown leaves odds unchanged.';
  }

  // ------------------------------------------------------------------------------------------------ signs, chips, prior
  function renderSigns() {
    const st = cur();
    mount($('signsList'), SCORED_SIGNS.map((sg) => {
      const measured = st.measured?.[sg.id] === true || st.measured?.[sg.id] === false;
      const entry = st.entries[sg.id] ?? (measured ? 'auto' : 'unknown');
      const name = `sign-${sg.id}`;
      const radio = (value, text) => h('label', {},
        h('input', {
          type: 'radio', name, value, checked: entry === value,
          onChange: () => { if (value === 'auto') delete cur().entries[sg.id]; else cur().entries[sg.id] = value; afterEdit({ announce: true }); },
        }),
        h('span', {}, text));
      const origin = originOf(st, sg.id);
      return h('div', { class: 'sign', role: 'radiogroup', 'aria-label': sg.label, dataset: { sign: sg.id } },
        h('div', { class: 'sign-top' },
          h('span', { class: 'sign-label' }, sg.label),
          h('span', { class: 'origin', dataset: { origin } }, origin === 'hand' ? 'entered' : origin === 'measured' ? 'measured' : 'unknown'),
        ),
        h('div', { class: 'tri' }, measured ? radio('auto', 'Use measured') : null, radio('unknown', 'Unknown'), radio('yes', 'Yes'), radio('no', 'No')),
        h('p', { class: 'sign-hint' }, sg.hint),
      );
    }));
  }

  function refreshOrigins() {
    const st = cur();
    document.querySelectorAll('#signsList .sign').forEach((row) => {
      const o = originOf(st, row.dataset.sign);
      const b = row.querySelector('.origin');
      b.dataset.origin = o;
      b.textContent = o === 'hand' ? 'entered' : o === 'measured' ? 'measured' : 'unknown';
    });
  }

  const chipBtns = new Map();
  function initChips() {
    mount($('chipsList'), CHIP_SIGNS.map((c) => {
      const btn = h('button', {
        type: 'button', class: 'chipbtn', title: c.note ?? '',
        onClick: () => {
          const s2 = cur(), now = valueOf(s2, c.id) === true, o = originOf(s2, c.id);
          s2.entries[c.id] = now ? (o === 'measured' ? 'no' : 'unknown') : 'yes';
          afterEdit({ announce: true });
          syncChips();
        },
      }, c.label);
      chipBtns.set(c.id, btn);
      return btn;
    }));
    syncChips();
  }

  function syncChips() {
    const st = cur();
    for (const c of CHIP_SIGNS) {
      const btn = chipBtns.get(c.id);
      if (!btn) continue;
      const pressed = valueOf(st, c.id) === true;
      const origin = originOf(st, c.id);
      btn.setAttribute('aria-pressed', String(pressed));
      btn.dataset.origin = origin;
      btn.textContent = c.label + (origin === 'measured' && pressed ? ' · measured' : '');
    }
  }

  const prior = $('prior'), priorOut = $('priorOut');
  function syncPrior() {
    prior.value = String(Math.round(cur().prior * 100));
    priorOut.textContent = `${prior.value}%`;
  }
  prior.addEventListener('pointerdown', () => ocDom?.bar.classList.add('is-dragging'));
  prior.addEventListener('touchstart', () => ocDom?.bar.classList.add('is-dragging'), { passive: true });
  const endDrag = () => ocDom?.bar.classList.remove('is-dragging');
  prior.addEventListener('pointerup', endDrag);
  prior.addEventListener('blur', endDrag);
  prior.addEventListener('input', () => {
    cur().prior = clampPrior(Number(prior.value) / 100);
    priorOut.textContent = `${prior.value}%`;
    afterEdit({ announce: false });
  });
  prior.addEventListener('change', () => {
    endDrag();
    announceOutcome();
  });

  function afterEdit({ announce = true } = {}) {
    refreshOrigins();
    renderPipeline();
    renderOutcome({ announce });
  }

  // ------------------------------------------------------------------------------------------------ persistent outcome DOM
  let lastView = null;
  let ocDom = null;

  function initOutcomeDom() {
    const badge = h('span', { class: 'badge badge--example' });
    const bigPct = h('span', { class: 'big' });
    const rangeText = h('span', { class: 'range' });
    const barRange = h('div', { class: 'bar-range' });
    const barPrior = h('div', { class: 'bar-prior' });
    const barPoint = h('div', { class: 'bar-point' });
    const bar = h('div', { class: 'bar-scale', role: 'img' },
      h('div', { class: 'bar-track' }), barRange, barPrior, barPoint,
      h('div', { class: 'bar-axis' }, h('span', {}, '0% non-epileptic'), h('span', {}, '50%'), h('span', {}, '100% epileptic')),
    );
    const conflictEl = h('p', { class: 'conflict-alert', role: 'alert', hidden: true },
      h('strong', {}, CONFLICT_LINE), ' A strong sign for each side is present, so the combined number requires specialist confirmation.',
    );
    const warningsBox = h('div', { hidden: true });
    const contribBox = h('div', {});
    const qualBox = h('div', {});
    const nextBox = h('div', {});
    const resetBtn = h('button', { type: 'button', class: 'btn', onClick: resetCase }, 'Reset the example');
    const printBtn = h('button', { type: 'button', class: 'btn btn--primary', onClick: openReportPreview }, 'Print / preview report');

    mount($('outcome'),
      h('div', { class: 'oc-head' }, h('h3', { id: 'outcomeHeading', class: 'oc-label' }, 'Probability that the event is epileptic'), badge),
      h('div', { class: 'oc-num' }, bigPct, rangeText),
      bar,
      h('p', { class: 'note-banner', role: 'note' }, DISCLAIMER_LINE),
      h('p', { class: 'muted small' }, ESTIMATE_LINE),
      conflictEl,
      warningsBox,
      h('div', { class: 'oc-grid' }, contribBox, h('div', {}, qualBox, nextBox)),
      h('p', { class: 'muted small' }, 'The experimental EEG screen stays excluded from this probability.'),
      h('div', { class: 'oc-actions' }, printBtn, resetBtn),
    );
    ocDom = { badge, bigPct, rangeText, bar, barRange, barPrior, barPoint, conflictEl, warningsBox, contribBox, qualBox, nextBox, resetBtn };
  }

  function announceOutcome() {
    if (!lastView) return;
    const r = lastView.result;
    $('outcomeStatus').textContent = `Updated epileptic probability: ${pct(r.probEpileptic)}${r.conflict ? '. Signs disagree: video-EEG is needed.' : '.'}`;
  }

  function renderOutcome({ announce = true } = {}) {
    if (!ocDom) initOutcomeDom();
    const view = computeView(cur());
    lastView = view;
    const r = view.result;
    const evidence = hasAnyEvidence(view);
    const lo = r.interval[0] * 100;
    const hi = r.interval[1] * 100;
    const span = Math.max(0.008, (hi - lo) / 100);
    const contribs = [...r.contributions].sort((a, b) => Math.abs(b.logLR) - Math.abs(a.logLR));
    const example = view.state.source === 'example';

    ocDom.badge.textContent = example ? EXAMPLE_BADGE : run.source === 'clip' ? (run.measuredOnClip ? 'Local clip, measured' : 'Local clip, manual signs') : 'Manual clinician entry';
    ocDom.badge.className = example ? 'badge badge--example' : 'badge';
    ocDom.bigPct.textContent = pct(r.probEpileptic);
    ocDom.rangeText.textContent = evidence
      ? `range ${pct(r.interval[0])} to ${pct(r.interval[1])} · baseline ${pct(view.state.prior)}`
      : `doctor's starting estimate; add a scored sign to compute an uncertainty interval`;

    ocDom.bar.setAttribute('aria-label', `Probability ${pct(r.probEpileptic)}, range ${pct(r.interval[0])} to ${pct(r.interval[1])}, prior ${pct(view.state.prior)}`);
    ocDom.barRange.style.setProperty('--lo', `${lo.toFixed(2)}%`);
    ocDom.barRange.style.setProperty('--span', span.toFixed(4));
    ocDom.barPrior.style.setProperty('--prior', `${(view.state.prior * 100).toFixed(2)}%`);
    ocDom.barPoint.style.setProperty('--pt', `${(r.probEpileptic * 100).toFixed(2)}%`);

    ocDom.conflictEl.hidden = !r.conflict;
    if (r.warnings.length) {
      mount(ocDom.warningsBox, r.warnings.map((w) => h('p', { class: 'muted small' }, w)));
      ocDom.warningsBox.hidden = false;
    } else {
      ocDom.warningsBox.hidden = true;
    }

    mount(ocDom.contribBox,
      h('h3', { class: 'oc-h' }, 'What moved it (largest first)'),
      contribs.length
        ? contribs.map((c) => contribution(c, view.observations[c.id]))
        : h('div', { class: 'empty-box' },
            h('p', { style: 'margin:0' }, 'No scored likelihood-ratio sign entered yet. Mark a sign on the left or switch to the Example case to inspect how uncertainty intervals move.'),
          ),
    );

    mount(ocDom.qualBox,
      h('h3', { class: 'oc-h' }, 'Listed for the clinician'),
      r.qualitative.length
        ? h('ul', { class: 'qchips' }, r.qualitative.map((q) => h('li', {}, q.label, ' ', h('small', {}, q.favours === 'pnes' ? 'favours non-epileptic' : 'favours epileptic'))))
        : h('p', { class: 'muted small' }, 'None marked. ' + UNKNOWN_LINE),
    );
    mount(ocDom.nextBox,
      h('h3', { class: 'oc-h' }, 'Next best test'),
      view.suggestions.length
        ? h('ul', { class: 'tests' }, view.suggestions.map((s) => h('li', {}, h('strong', {}, TEST_LABEL[s.test] ?? String(s.test).replace(/_/g, ' ')), ': ', s.reason)))
        : h('p', { class: 'muted small' }, 'No further test suggested by the ledger.'),
    );

    ocDom.resetBtn.textContent = example ? 'Reset the example' : 'Reset signs';
    if (announce) announceOutcome();
  }

  function contribution(c, present) {
    const maxLog = Math.log(350); // accommodates wide LR upper bounds like tongue bite (345)
    const toPct = (logVal) => Math.max(2, Math.min(98, 50 + (logVal / maxLog) * 46));
    const { lo, hi } = lrInterval(c);
    const xPt = toPct(c.logLR);
    const xLo = toPct(Math.log(lo));
    const xHi = toPct(Math.log(hi));
    const sideClass = c.logLR > 0 ? 'to-ep' : 'to-pnes';
    const dois = findDois(c.source);
    const cite = c.source.split(/,?\s*doi:/)[0];
    return h('div', { class: 'contrib' },
      h('div', { class: 'contrib-top' }, h('strong', {}, c.label), h('span', { class: 'tag' }, present ? 'present' : 'absent')),
      h('div', { class: 'weight', role: 'img', 'aria-label': `Likelihood ratio x${lrText(c.lr)}, interval ${lrText(lo)} to ${lrText(hi)}, points toward ${c.logLR > 0 ? 'epileptic' : 'non-epileptic'}` },
        h('i', { class: `weight-whisker ${sideClass}`, style: `left:${Math.min(xLo, xHi).toFixed(1)}%;width:${Math.max(1.5, Math.abs(xHi - xLo)).toFixed(1)}%` }),
        h('i', { class: `weight-dot ${sideClass}`, style: `left:${xPt.toFixed(1)}%` }),
      ),
      h('div', {}, `Likelihood ratio x${lrText(c.lr)} `, h('span', { class: 'muted' }, `(range ${lrText(lo)} to ${lrText(hi)}); toward ${c.logLR > 0 ? 'epileptic' : 'non-epileptic'}`)),
      h('div', { class: 'contrib-src' }, cite, dois.length ? ' · ' : '', dois.map((d, i) => [i ? ' ' : '', doiLink(d, `doi:${d}`)])),
    );
  }

  function resetCase() {
    if (run.source === 'example') states.example = exampleState();
    else states[run.source] = { ...emptyState(run.source), measured: run.source === 'clip' ? states.clip.measured : {} };
    renderSigns();
    syncChips();
    syncPrior();
    renderPipeline();
    renderOutcome({ announce: true });
  }

  // ------------------------------------------------------------------------------------------------ report preview & print
  const dialog = $('reportDialog');
  let lastReportHtml = '';

  function buildCurrentReport() {
    const view = lastView ?? computeView(cur());
    return buildReportHtml({
      view,
      generated: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      genetics: getCurrentGeneticsSummary(),
    });
  }

  function openReportPreview() {
    lastReportHtml = buildCurrentReport();
    $('reportCopyStatus').textContent = '';
    if (dialog && typeof dialog.showModal === 'function') {
      $('reportPreview').innerHTML = lastReportHtml; // buildReportHtml escapes all inserted values
      dialog.showModal();
    } else {
      triggerPrint();
    }
  }

  function triggerPrint() {
    const root = $('printRoot');
    root.innerHTML = lastReportHtml || buildCurrentReport(); // buildReportHtml escapes all inserted values
    root.hidden = false;
    if (dialog?.open) dialog.close();
    window.print();
  }

  $('reportPrintBtn')?.addEventListener('click', triggerPrint);
  $('reportCloseBtn')?.addEventListener('click', () => dialog?.close());
  $('reportCopyBtn')?.addEventListener('click', async () => {
    const text = $('reportPreview').innerText.trim();
    try {
      await navigator.clipboard.writeText(text);
      $('reportCopyStatus').textContent = 'Summary copied.';
    } catch {
      $('reportCopyStatus').textContent = 'Copy unavailable; use Print / Save PDF.';
    }
  });
  window.addEventListener('afterprint', () => {
    const root = $('printRoot');
    root.hidden = true;
    root.innerHTML = '';
  });

  // ------------------------------------------------------------------------------------------------ event clock
  const clk = { startedAt: null, endedAt: null, skip: 0, timer: null, lastPhase: 'none' };
  const now = () => Date.now() + clk.skip;
  function renderClock() {
    const v = clockView({ startedAt: clk.startedAt, endedAt: clk.endedAt, now: now() });
    $('clockOut').textContent = v.phase === 'idle' ? 'No event running.' : v.phase === 'running' ? `Event running ${fmtClock(v.elapsedMs)}` : `Event lasted ${fmtClock(v.elapsedMs)}`;
    $('clkStart').disabled = v.phase === 'running';
    $('clkEnd').disabled = v.phase !== 'running';
    $('clkSkip').disabled = v.phase === 'idle' || v.prolactin === 'closed';
    $('clkReset').disabled = v.phase === 'idle';
    $('clkEmergency').hidden = !v.emergency;
    $('clkTrack').dataset.phase = v.emergency ? 'emergency' : v.phase === 'running' ? 'running' : v.prolactin;
    $('clkLogRow').hidden = !(v.prolactin === 'open' || v.prolactin === 'closed');

    $('clkProlactin').textContent = v.prolactin === 'none'
      ? 'Prolactin is drawn 10 to 20 minutes after the event ends. Stop the timer when the event finishes.'
      : v.prolactin === 'waiting'
        ? `Prolactin draw window opens in ${fmtClock(v.prolactinMs)} (10 to 20 minutes post-event).`
        : v.prolactin === 'open'
          ? `Prolactin draw window is OPEN: ${fmtClock(v.prolactinMs)} remaining.`
          : `Prolactin draw window closed (${fmtClock(PROLACTIN_CLOSE_MS)} post-event limit elapsed).`;

    if (v.prolactin !== clk.lastPhase) {
      clk.lastPhase = v.prolactin;
      if (v.prolactin === 'waiting') $('clkPhaseLive').textContent = 'Event ended. Prolactin 10-minute waiting countdown started.';
      else if (v.prolactin === 'open') $('clkPhaseLive').textContent = 'Prolactin 10 to 20 minute blood-draw window is now open.';
      else if (v.prolactin === 'closed') $('clkPhaseLive').textContent = 'Prolactin 20-minute blood-draw window has closed.';
    }

    if (v.phase === 'idle' || (v.phase === 'ended' && v.prolactin === 'closed')) {
      clearInterval(clk.timer); clk.timer = null;
    } else if (!clk.timer) {
      clk.timer = setInterval(renderClock, 500);
    }
  }

  $('clkStart').addEventListener('click', () => { clk.startedAt = now(); clk.endedAt = null; clk.lastPhase = 'none'; renderClock(); });
  $('clkEnd').addEventListener('click', () => { clk.endedAt = now(); renderClock(); });
  $('clkSkip').addEventListener('click', () => { clk.skip += 60_000; renderClock(); });
  $('clkReset').addEventListener('click', () => { clk.startedAt = null; clk.endedAt = null; clk.skip = 0; clk.lastPhase = 'none'; renderClock(); });
  $('clkMarkRaised').addEventListener('click', () => { cur().entries.prolactin_raised = 'yes'; renderSigns(); afterEdit({ announce: true }); });
  $('clkMarkNormal').addEventListener('click', () => { cur().entries.prolactin_raised = 'no'; renderSigns(); afterEdit({ announce: true }); });

  // ------------------------------------------------------------------------------------------------ 4-track semiological canvas
  function drawExample() {
    const cv = $('exCanvas'), r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, H = r.height;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);

    const left = 104, right = 12, top = 26, bottom = 22;
    const pw = Math.max(40, W - left - right), ph = H - top - bottom;
    const bursts = [[10, 22], [28, 41], [46, 58], [66, 79]];
    let a = 3; const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);

    g.fillStyle = '#b2bdc8'; g.font = '600 11px system-ui, sans-serif';
    g.fillText('Synthetic 90 s semiological tracks', 12, 17);

    g.strokeStyle = '#26313d'; g.lineWidth = 1;
    for (let i = 0; i <= 6; i++) {
      const s = i * 15, x = left + (s / 90) * pw;
      g.beginPath(); g.moveTo(x, top); g.lineTo(x, H - bottom); g.stroke();
      g.fillStyle = '#8b97a5'; g.font = '10px ui-monospace, Consolas, monospace';
      g.fillText(`${s}s`, x - (s === 0 ? 0 : 8), H - 7);
    }

    const tracks = [
      { label: 'Motor bursts', color: '#c0764a', fn: (t) => (bursts.some(([s, e]) => t >= s && t <= e) ? 0.25 + 0.7 * Math.abs(Math.sin(t * 3.1)) : 0.05) * (0.8 + 0.2 * rnd()) },
      { label: 'Head oscillation', color: '#c0764a', fn: (t) => (bursts.some(([s, e]) => t >= s && t <= e) ? 0.5 + 0.42 * Math.sin(t * 2.4) : 0.5) },
      { label: 'Limb asynchrony', color: '#86a2bd', fn: (t) => (bursts.some(([s, e]) => t >= s && t <= e) ? 0.5 + 0.4 * Math.cos(t * 1.9) : 0.5) },
      { label: 'Eye closure', color: '#86a2bd', fn: (t) => (t >= 6 && t <= 84 ? 0.85 : 0.15) },
    ];
    const rowH = ph / tracks.length;
    tracks.forEach((tr, idx) => {
      const y0 = top + idx * rowH;
      g.fillStyle = '#b2bdc8'; g.font = '11px system-ui, sans-serif';
      g.fillText(tr.label, 12, y0 + rowH * 0.6);
      g.strokeStyle = tr.color; g.lineWidth = 1.5; g.beginPath();
      for (let px = 0; px < pw; px++) {
        const t = (px / pw) * 90;
        const val = tr.fn(t);
        const y = y0 + rowH - 6 - val * (rowH - 12);
        px ? g.lineTo(left + px, y) : g.moveTo(left + px, y);
      }
      g.stroke();
    });
  }

  function renderExampleLegend() {
    const items = [
      { text: 'Eyes closed: measured', kind: 'yes' },
      { text: 'Head shaking: measured', kind: 'yes' },
      { text: 'Limbs out of step: measured', kind: 'yes' },
      { text: '4 pause-and-resume bursts', kind: 'yes' },
      { text: 'Long duration: unknown', kind: 'unknown' },
    ];
    mount($('exLegend'), items.map((it) => h('span', { class: 'ex-pill', dataset: { kind: it.kind } }, it.text)));
  }

  new ResizeObserver(drawExample).observe($('exCanvas'));

  // ------------------------------------------------------------------------------------------------ start
  function renderAll() { renderSigns(); syncChips(); syncPrior(); renderPipeline(); renderOutcome({ announce: false }); }
  initChips();
  initOutcomeDom();
  renderExampleLegend();
  renderAll();
  renderClock();
  drawExample();
  window.__wb = { get state() { return cur(); }, get view() { return lastView; }, selectSource, loadFile, states };
  return { selectSource };
}
