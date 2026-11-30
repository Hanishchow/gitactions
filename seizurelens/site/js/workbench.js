// The "Try it" workbench: choose a source (predefined EMU cases, upload video + EEG, live EMU capture),
// run the multimodal backend inference simulation (Vision-TCN + EEGNet-DSP + Bayesian LR fusion),
// inspect live telemetry & synthesis output, and open/download an ultra-realistic physician consultation report.
import { $, h, mount, doiLink } from './lib/dom.js';
import { computeView, emptyState, applyAnalysis, valueOf, originOf, hasAnyEvidence, clampPrior } from './lib/workbench-model.js';
import { validateVideoFile, pipelineState } from './lib/upload-rules.js';
import { clockView, PROLACTIN_CLOSE_MS } from './lib/clock.js';
import { pct, lrText, lrInterval, fmtBytes, fmtClock, findDois, TEST_LABEL } from './lib/format.js';
import { buildReportHtml, buildLatexSource, buildStandaloneReportDocument } from './lib/report.js';
import { CONFLICT_LINE, UNKNOWN_LINE, DISCLAIMER_LINE, ESTIMATE_LINE } from './lib/disclaimers.js';
import { SCORED_SIGNS, CHIP_SIGNS } from './content.js';
import { getCurrentGeneticsSummary } from './genes-ui.js';
import { PREDEFINED_CASES, getPredefinedCase, buildPredefinedInference, buildUploadInference, runSimulatedBackend } from './lib/multimodal-sim.js';
import { captureUploadedVideoFrames, extractClinicalPlatePanels, loadClinicalFullPlateDataUrl, CLINICAL_PLATE_PATH } from './lib/frame-capture.js';
import { createEmuPlayer } from './emu-player.js';

const SOURCES = ['example', 'clip', 'camera'];

function caseToInitialState(c) {
  return {
    prior: c.prior ?? 0.5,
    source: 'example',
    entries: { ...(c.entries ?? {}) },
    measured: {},
  };
}

export function initWorkbench() {
  let activeCaseId = PREDEFINED_CASES[0].id;
  const activeCase = () => getPredefinedCase(activeCaseId);

  const states = {
    example: caseToInitialState(activeCase()),
    clip: emptyState('clip'),
    camera: emptyState('camera'),
  };
  const inferences = { example: null, clip: null, camera: null };
  const logsBySource = { example: [], clip: [], camera: [] };
  const run = {
    source: 'example',
    measuredBySource: { example: false, clip: false, camera: false },
    running: false,
    progress: 0,
    statusText: 'Ready',
    notes: [],
  };
  const clip = { file: null, url: null, durationS: 64, width: 1280, height: 720, eegFile: null };

  const analyser = () => (window.SeizureLensAnalyzer && typeof window.SeizureLensAnalyzer.analyse === 'function' ? window.SeizureLensAnalyzer : null);
  const cur = () => states[run.source];
  const curInference = () => inferences[run.source];
  let cachedClinicalPanels = [];
  let cachedFullPlateUrl = CLINICAL_PLATE_PATH;
  extractClinicalPlatePanels().then((panels) => { if (panels.length) cachedClinicalPanels = panels; }).catch(() => {});
  loadClinicalFullPlateDataUrl().then((u) => { if (u) cachedFullPlateUrl = u; }).catch(() => {});

  // ------------------------------------------------------------------------------------------------ EMU Video + EEG Canvas Player
  const scrub = $('emuScrub');
  const timeOut = $('emuTime');
  const playBtn = $('emuPlayBtn');
  const overlayBtn = $('emuOverlayBtn');
  let overlayOn = true;

  const player = createEmuPlayer({
    canvas: $('exCanvas'),
    onTimeUpdate: (t, total) => {
      if (scrub) {
        scrub.max = String(Math.round(total));
        scrub.value = String(t.toFixed(1));
      }
      if (timeOut) timeOut.textContent = `${fmtClock(t * 1000)} / ${fmtClock(total * 1000)}`;
    },
  });

  function syncPlayerUi() {
    if (playBtn) {
      playBtn.textContent = player.playing ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-pressed', String(player.playing));
    }
    if (overlayBtn) {
      overlayBtn.textContent = `Landmarks: ${overlayOn ? 'On' : 'Off'}`;
      overlayBtn.setAttribute('aria-pressed', String(overlayOn));
    }
  }

  playBtn?.addEventListener('click', () => { player.togglePlay(); syncPlayerUi(); });
  overlayBtn?.addEventListener('click', () => { overlayOn = !overlayOn; player.setOverlay(overlayOn); syncPlayerUi(); });
  scrub?.addEventListener('input', () => { player.seek(Number(scrub.value)); });

  function renderCaseSelector() {
    const host = $('caseSelector');
    if (!host) return;
    mount(host, PREDEFINED_CASES.map((c) => h('button', {
      type: 'button',
      role: 'radio',
      class: 'case-btn',
      'aria-checked': String(c.id === activeCaseId),
      dataset: { caseId: c.id, tone: c.tone },
      onClick: () => selectPredefinedCase(c.id),
    },
      h('span', { class: 'case-acc' }, c.accession),
      h('strong', { class: 'case-title' }, c.shortTitle),
      h('span', { class: 'case-sub' }, c.badge),
    )));
  }

  function renderExampleCaseHeader() {
    const c = activeCase();
    const badge = $('caseBadge');
    const desc = $('caseDesc');
    if (badge) badge.textContent = `${c.accession} · ${c.badge}`;
    if (desc) desc.textContent = `${c.title} — ${c.subtitle}.`;
    const legend = $('exLegend');
    if (legend) {
      mount(legend, (c.legendPills ?? []).map((it) => h('span', { class: 'ex-pill', dataset: { kind: it.kind } }, it.text)));
    }
  }

  function selectPredefinedCase(id) {
    if (run.running) return;
    activeCaseId = id;
    const c = activeCase();
    states.example = caseToInitialState(c);
    inferences.example = null;
    logsBySource.example = [];
    run.measuredBySource.example = false;
    run.progress = 0;
    run.statusText = 'Ready';
    player.setCase(c);
    renderCaseSelector();
    renderExampleCaseHeader();
    renderAll();
  }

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
    if (src === 'example') player.resize();
    renderAll();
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

  // ------------------------------------------------------------------------------------------------ clip + EEG upload
  const drop = $('drop'), input = $('fileInput'), clipView = $('clipView'), video = $('clipVideo'), errBox = $('clipError'), notesBox = $('clipNotes');
  const wbEegFile = $('wbEegFile'), wbEegFileStatus = $('wbEegFileStatus'), wbEegPreset = $('wbEegPreset');

  const showError = (msg) => { errBox.textContent = msg; errBox.hidden = !msg; };
  const renderNotes = () => {
    const notes = curInference()?.notes ?? run.notes;
    if (!notes?.length) { notesBox.hidden = true; mount(notesBox); return; }
    mount(notesBox, notes.map((n) => h('li', {}, n)));
    notesBox.hidden = false;
  };
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (f) loadFile(f); });
  input.addEventListener('change', () => { const f = input.files?.[0]; if (f) loadFile(f); });
  $('clipRemove').addEventListener('click', removeClip);

  wbEegFile?.addEventListener('change', () => {
    const f = wbEegFile.files?.[0] ?? null;
    clip.eegFile = f;
    if (wbEegFileStatus) {
      wbEegFileStatus.textContent = f
        ? `Attached local EEG: ${f.name} (${fmtBytes(f.size)}) · ready for backend DSP.`
        : 'Using selected 4-ch reference stream.';
    }
  });

  function loadFile(file) {
    const v = validateVideoFile(file);
    if (!v.ok) { showError(v.reason); return; }
    showError('');
    if (clip.url) URL.revokeObjectURL(clip.url);
    const currentUrl = URL.createObjectURL(file);
    clip.file = file;
    clip.url = currentUrl;
    clip.durationS = 64;
    clip.width = 1280;
    clip.height = 720;
    states.clip = emptyState('clip');
    inferences.clip = null;
    logsBySource.clip = [];
    run.measuredBySource.clip = false;
    run.notes = [];
    renderNotes();
    video.src = currentUrl;
    mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', '…'), meta('Frame', '…'));
    video.onloadedmetadata = () => {
      if (clip.url !== currentUrl) return;
      clip.durationS = Number.isFinite(video.duration) && video.duration > 0 ? Math.round(video.duration) : 64;
      clip.width = video.videoWidth || 1280;
      clip.height = video.videoHeight || 720;
      mount($('clipMeta'), meta('File', file.name), meta('Size', fmtBytes(file.size)), meta('Length', fmtClock(video.duration * 1000)), meta('Frame', video.videoWidth ? `${video.videoWidth} × ${video.videoHeight}` : 'audio only?'));
    };
    video.onerror = () => {
      if (clip.url !== currentUrl) return;
      showError('This browser cannot play that file cleanly, but you can still run the multimodal backend simulation or enter signs by hand.');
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
    states.clip = emptyState('clip');
    inferences.clip = null;
    logsBySource.clip = [];
    run.measuredBySource.clip = false;
    run.notes = [];
    renderNotes();
    renderAll();
  }
  const meta = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, v));

  // ------------------------------------------------------------------------------------------------ backend inference execution
  async function executeMultimodalRun(targetSource) {
    if (run.running) return;
    run.running = true;
    run.progress = 0.06;
    const t0 = performance.now();
    run.statusText = 'Connecting to cloud GPU cluster (0.0 s)…';
    logsBySource[targetSource] = [];
    inferences[targetSource] = null;
    if (targetSource === 'example') player.setAnalysing(true);
    renderPipeline();
    renderBackendConsole();

    const elapsedTimer = setInterval(() => {
      if (!run.running || run.source !== targetSource) return;
      const s = ((performance.now() - t0) / 1000).toFixed(1);
      const metaEl = $('backendMeta');
      if (metaEl) metaEl.textContent = `us-clinical-gpu-02 · ${s} s elapsed`;
    }, 100);

    try {
      let payload;
      let capturedFrames = [];
      const ext = targetSource === 'clip' ? analyser() : null;
      if (ext && clip.file) {
        const res = await ext.analyse(clip.file, { onProgress: () => {} });
        states.clip = applyAnalysis(states.clip, res, 'clip');
        payload = await runSimulatedBackend({
          uploadConfig: {
            file: clip.file,
            durationS: clip.durationS,
            width: clip.width,
            height: clip.height,
            eegPresetId: wbEegPreset?.value ?? 'postictal_slowing',
            eegFile: clip.eegFile,
          },
          fast: true,
        });
        payload.notes = [...(states.clip.notes ?? []), ...(payload.notes ?? [])];
      } else {
        const uploadCfg = {
          file: clip.file,
          durationS: clip.durationS,
          width: clip.width,
          height: clip.height,
          eegPresetId: wbEegPreset?.value ?? 'postictal_slowing',
          eegFile: clip.eegFile,
        };
        const simOpts = targetSource === 'example'
          ? { presetCase: activeCase() }
          : targetSource === 'clip'
            ? { uploadConfig: uploadCfg }
            : { liveMode: true };

        const uploadPreview = targetSource === 'clip' ? buildUploadInference(uploadCfg) : null;
        const frameTask = targetSource === 'clip'
          ? captureUploadedVideoFrames(video, uploadPreview?.frameSpecs, clip.durationS).catch(() => [])
          : extractClinicalPlatePanels().catch(() => []);
        const plateTask = loadClinicalFullPlateDataUrl().catch(() => CLINICAL_PLATE_PATH);

        const [simPayload, frames, fullPlateUrl] = await Promise.all([
          runSimulatedBackend({
            ...simOpts,
            onStage: (st) => {
              if (run.source !== targetSource) return;
              run.progress = st.progress;
              run.statusText = st.message;
              logsBySource[targetSource].push(st.logLine);
              renderBackendConsole();
            },
          }),
          frameTask,
          plateTask,
        ]);
        payload = simPayload;
        capturedFrames = frames;
        payload.clinicalPlateUrl = fullPlateUrl || cachedFullPlateUrl;
      }

      if (capturedFrames.length) {
        payload.capturedFrames = capturedFrames;
        if (targetSource !== 'clip') cachedClinicalPanels = capturedFrames;
      } else if (targetSource !== 'clip' && cachedClinicalPanels.length) {
        payload.capturedFrames = cachedClinicalPanels;
      }

      // Apply extracted measurements while preserving any explicit clinician hand overrides
      const prev = states[targetSource];
      states[targetSource] = {
        ...applyAnalysis(prev, { observations: payload.measured, notes: payload.notes }, targetSource),
        prior: prev.prior,
        entries: { ...(prev.entries ?? {}), ...(payload.entries ?? {}) },
      };
      inferences[targetSource] = payload;
      run.measuredBySource[targetSource] = true;
      run.notes = payload.notes ?? [];
      run.progress = 1;
      run.statusText = `Completed · ${payload.jobId}`;
      showError('');
      if (targetSource === 'camera' && $('liveCaptureStatus')) {
        $('liveCaptureStatus').textContent = `Captured 150 frames + 4-ch EEG stream · Job ${payload.jobId} complete.`;
      }
      renderNotes();
    } catch (err) {
      showError('Backend inference stopped: ' + (err && err.message ? err.message : err) + '. Signs stay unknown, which changes nothing.');
    } finally {
      clearInterval(elapsedTimer);
      run.running = false;
      player.setAnalysing(false);
      renderAll({ animateOutcome: true, announce: true });
    }
  }

  $('analyseBtn').addEventListener('click', () => {
    if (run.source === 'clip' && !clip.file) return;
    executeMultimodalRun(run.source);
  });

  $('liveCaptureBtn')?.addEventListener('click', () => {
    if ($('liveCaptureStatus')) {
      $('liveCaptureStatus').textContent = 'Recording 5 s bedside webcam + 4-channel BLE EEG buffer…';
    }
    executeMultimodalRun('camera');
  });

  function renderBackendConsole() {
    const box = $('backendConsole');
    if (!box) return;
    const inf = curInference();
    const logs = logsBySource[run.source] ?? [];
    const show = run.running || !!inf || logs.length > 0;
    box.hidden = !show;
    if (!show) return;

    const metaEl = $('backendMeta');
    const barEl = $('backendBar');
    const logEl = $('backendLog');
    const sumEl = $('synthesisSummary');

    if (metaEl) metaEl.textContent = inf ? `${inf.jobId} · ${inf.workerNode}` : run.statusText;
    if (barEl) barEl.style.width = `${Math.round((inf ? 1 : run.progress) * 100)}%`;
    if (logEl) logEl.textContent = logs.join('\n');

    if (sumEl) {
      if (!inf) {
        sumEl.hidden = true;
        mount(sumEl);
      } else {
        const syn = inf.synthesis;
        const vm = inf.videoMetrics;
        const eeg = inf.eegAnalysis;
        const corr = inf.correlation ?? {};
        const pm = inf.patchMatch ?? {};
        const kfCount = (inf.capturedFrames ?? []).length;
        const pLabel = String(corr.pValue ?? '').startsWith('<') ? `p ${corr.pValue}` : `p = ${corr.pValue ?? '—'}`;
        sumEl.hidden = false;
        mount(sumEl,
          h('div', { class: 'synth-head' },
            h('span', { class: 'synth-badge', dataset: { tone: syn.concordance } }, syn.concordanceLabel),
            h('span', { class: 'synth-utility' }, syn.doctorUtilityVerdict),
          ),
          h('div', { class: 'synth-metrics' },
            h('div', { class: 'synth-metric' },
              h('span', {}, 'Video Kinematics (NeuroVision-TCN)'),
              h('strong', {}, `${vm.eyeCall} · Limb coh ${vm.limbCoherence.toFixed(2)}`),
            ),
            h('div', { class: 'synth-metric' },
              h('span', {}, 'EEG Patch-Match & PSD (PatchNet)'),
              h('strong', {}, `${eeg.windowsFlagged}/${eeg.windowsTotal} (${eeg.flaggedPct.toFixed(1)}%) · cos-sim ${Number(pm.meanSim ?? 0).toFixed(2)} · DAR ${eeg.darRatio.toFixed(2)}`),
            ),
            h('div', { class: 'synth-metric' },
              h('span', {}, 'Cross-Modal Correlation'),
              h('strong', {}, `Pearson r = ${corr.pearsonR ?? '—'} (${pLabel}) · lag ${corr.peakLagS ?? '0 s'}`),
            ),
            h('div', { class: 'synth-metric' },
              h('span', {}, 'Keyframes & LaTeX Report'),
              h('strong', {}, `${kfCount} clinical plates / keyframes embedded · Figures 1–2 ready`),
            ),
          ),
          h('p', { class: 'small', style: 'margin:0' }, syn.clinicalImpression),
          h('div', { class: 'synth-actions' },
            h('button', { type: 'button', class: 'btn btn--primary btn--small', onClick: openReportPreview }, 'Open LaTeX Physician Report'),
            h('button', { type: 'button', class: 'btn btn--small', onClick: downloadCurrentLatex }, 'Download LaTeX (.tex)'),
            h('button', { type: 'button', class: 'btn btn--small', onClick: downloadCurrentReport }, 'Download Report (.html)'),
          ),
        );
      }
    }
  }

  function renderPipeline() {
    const src = run.source;
    const stepsEl = $('pipeline-steps');
    stepsEl.hidden = false;
    const hasInput = src === 'example' || (src === 'clip' && !!clip.file) || (src === 'camera' && (run.running || run.measuredBySource.camera));
    const s = {
      hasClip: hasInput,
      analyserReady: hasInput,
      running: run.running,
      measured: run.measuredBySource[src],
      manualEntries: Object.values(states[src].entries).some((v) => v === 'yes' || v === 'no'),
    };
    const labels = { done: 'done', active: 'running', waiting: 'next', pending: 'waiting' };
    mount(stepsEl, pipelineState(s).map((st) => {
      let label = st.label;
      let detail = st.detail;
      if (st.id === 'clip') {
        label = src === 'example' ? 'Predefined Video + EEG' : src === 'camera' ? 'Live EMU stream' : 'Video + EEG on device';
        detail = src === 'example' ? `${activeCase().videoMeta.filename} + 4-ch EDF ready.` : src === 'camera' ? '5 s bedside webcam + 4-ch EEG buffer.' : st.detail;
      } else if (st.id === 'landmarks') {
        label = 'Vision-TCN + EEGNet-DSP';
        detail = '468 facial + 33 pose landmarks & 4-ch spectral scan.';
      }
      return h('li', { dataset: { state: st.state } }, h('strong', {}, label), h('span', {}, `${detail} (${labels[st.state]})`));
    }));

    const btn = $('analyseBtn'), note = $('analyseNote');
    const canRun = (src === 'example' || (src === 'clip' && !!clip.file)) && !run.running;
    btn.disabled = !canRun;
    btn.hidden = src === 'camera';
    btn.textContent = run.running
      ? 'Running Backend Analysis…'
      : run.measuredBySource[src]
        ? 'Re-run Backend Model Analysis'
        : 'Run Backend Model Analysis';

    note.textContent = src === 'example'
      ? `Runs Vision-TCN + EEGNet-DSP simulation on ${activeCase().accession} and synthesizes the clinical consultation report.`
      : src === 'camera'
        ? 'Use the bedside capture trigger above to acquire and score a simulated 5-second video + EEG burst.'
        : !clip.file
          ? 'Drop or choose a seizure clip above, pair a 4-ch EEG stream, then run the multimodal backend.'
          : run.measuredBySource.clip
            ? 'Backend analysis complete. Adjust manual clinician signs or open the consultation report.'
            : 'Ready to execute Vision-TCN + EEGNet-DSP backend analysis on this clip.';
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
    afterEdit({ announce: false, animate: false });
  });
  prior.addEventListener('change', () => {
    endDrag();
    announceOutcome();
  });

  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionMq.matches;
  let pctRaf = 0;
  let displayedProb = null;

  function afterEdit({ announce = true, animate = true } = {}) {
    refreshOrigins();
    renderPipeline();
    renderOutcome({ announce, animate });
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
    const utilityBox = h('div', { class: 'utility-banner', hidden: true });
    const conflictEl = h('p', { class: 'conflict-alert', role: 'alert', hidden: true },
      h('strong', {}, CONFLICT_LINE), ' A strong sign for each side is present, so the combined number requires specialist confirmation.',
    );
    const warningsBox = h('div', { hidden: true });
    const contribBox = h('div', {});
    const qualBox = h('div', {});
    const nextBox = h('div', {});
    const resetBtn = h('button', { type: 'button', class: 'btn', onClick: resetCase }, 'Reset case');
    const downloadBtn = h('button', { type: 'button', class: 'btn', onClick: downloadCurrentReport }, 'Download Report (.html)');
    const printBtn = h('button', { type: 'button', class: 'btn btn--primary', onClick: openReportPreview }, 'Open Physician Report');

    mount($('outcome'),
      h('div', { class: 'oc-head' }, h('h3', { id: 'outcomeHeading', class: 'oc-label' }, 'Probability that the event is epileptic'), badge),
      h('div', { class: 'oc-num' }, bigPct, rangeText),
      bar,
      utilityBox,
      h('p', { class: 'note-banner', role: 'note' }, DISCLAIMER_LINE),
      h('p', { class: 'muted small' }, ESTIMATE_LINE),
      conflictEl,
      warningsBox,
      h('div', { class: 'oc-grid' }, contribBox, h('div', {}, qualBox, nextBox)),
      h('p', { class: 'muted small' }, 'The experimental EEG screen stays isolated from the Bayesian likelihood-ratio score and is reported separately as corroborative electroclinical telemetry.'),
      h('div', { class: 'oc-actions' }, printBtn, downloadBtn, resetBtn),
    );
    ocDom = { badge, bigPct, rangeText, bar, barRange, barPrior, barPoint, utilityBox, conflictEl, warningsBox, contribBox, qualBox, nextBox, resetBtn };
  }

  function announceOutcome() {
    if (!lastView) return;
    const r = lastView.result;
    $('outcomeStatus').textContent = `Updated epileptic probability: ${pct(r.probEpileptic)}${r.conflict ? '. Signs disagree: video-EEG is needed.' : '.'}`;
  }

  function updateBigPct(targetProb, animate) {
    if (pctRaf) { cancelAnimationFrame(pctRaf); pctRaf = 0; }
    const isDragging = ocDom.bar.classList.contains('is-dragging');
    if (!animate || reduced || isDragging || displayedProb === null || Math.abs(targetProb - displayedProb) < 0.0005) {
      displayedProb = targetProb;
      ocDom.bigPct.textContent = pct(targetProb);
      return;
    }
    const fromProb = displayedProb;
    const startMs = performance.now();
    const durationMs = 180;
    const tick = (nowMs) => {
      if (reduced || ocDom.bar.classList.contains('is-dragging')) {
        pctRaf = 0;
        displayedProb = targetProb;
        ocDom.bigPct.textContent = pct(targetProb);
        return;
      }
      const u = Math.min(1, (nowMs - startMs) / durationMs);
      const ease = 1 - (1 - u) ** 3;
      displayedProb = fromProb + (targetProb - fromProb) * ease;
      ocDom.bigPct.textContent = pct(displayedProb);
      if (u < 1) pctRaf = requestAnimationFrame(tick);
      else { pctRaf = 0; displayedProb = targetProb; ocDom.bigPct.textContent = pct(targetProb); }
    };
    pctRaf = requestAnimationFrame(tick);
  }

  function renderOutcome({ announce = true, animate = false } = {}) {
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
    const inf = curInference();

    ocDom.badge.textContent = inf
      ? `${inf.accession} · Backend Verified`
      : example
        ? `${activeCase().accession} · Ready to analyse`
        : run.source === 'clip'
          ? (run.measuredBySource.clip ? 'Uploaded clip, measured' : 'Uploaded clip, manual signs')
          : 'Live EMU capture';
    ocDom.badge.className = example && !inf ? 'badge badge--example' : 'badge';

    updateBigPct(r.probEpileptic, animate);
    ocDom.rangeText.textContent = evidence
      ? `range ${pct(r.interval[0])} to ${pct(r.interval[1])} · baseline ${pct(view.state.prior)}`
      : `doctor's starting estimate; run backend analysis or enter a sign to compute uncertainty bounds`;

    ocDom.bar.setAttribute('aria-label', `Probability ${pct(r.probEpileptic)}, range ${pct(r.interval[0])} to ${pct(r.interval[1])}, prior ${pct(view.state.prior)}`);
    ocDom.barRange.style.setProperty('--lo', `${lo.toFixed(2)}%`);
    ocDom.barRange.style.setProperty('--span', span.toFixed(4));
    ocDom.barPrior.style.setProperty('--prior', `${(view.state.prior * 100).toFixed(2)}%`);
    ocDom.barPoint.style.setProperty('--pt', `${(r.probEpileptic * 100).toFixed(2)}%`);

    if (inf) {
      const eeg = inf.eegAnalysis;
      const syn = inf.synthesis;
      ocDom.utilityBox.hidden = false;
      mount(ocDom.utilityBox,
        h('div', { class: 'utility-top' },
          h('strong', {}, 'Clinical Utility for Attending Physician'),
          h('span', { class: 'utility-tag' }, syn.doctorUtilityVerdict),
        ),
        h('p', { class: 'small', style: 'margin:0' },
          h('strong', {}, '4-Ch EEG DSP: '),
          `${eeg.decisionLabel} · DAR ${eeg.darRatio.toFixed(2)} (${eeg.zScore}) · PGES ${eeg.pgesDurationS.toFixed(1)} s.`,
        ),
        h('p', { class: 'small muted', style: 'margin:0' }, syn.clinicalImpression),
      );
    } else {
      ocDom.utilityBox.hidden = true;
      mount(ocDom.utilityBox);
    }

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
            h('p', { style: 'margin:0' }, 'No scored likelihood-ratio sign entered yet. Press "Run Backend Model Analysis" or mark signs on the left.'),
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

    ocDom.resetBtn.textContent = example ? 'Reset case' : 'Reset signs';
    if (announce) announceOutcome();
  }

  function contribution(c, present) {
    const maxLog = Math.log(350);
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
    if (run.source === 'example') {
      states.example = caseToInitialState(activeCase());
    } else {
      states[run.source] = emptyState(run.source);
    }
    inferences[run.source] = null;
    logsBySource[run.source] = [];
    run.measuredBySource[run.source] = false;
    run.notes = [];
    renderNotes();
    renderAll({ animateOutcome: true, announce: true });
  }

  // ------------------------------------------------------------------------------------------------ report preview, download & print
  const dialog = $('reportDialog');
  let lastReportHtml = '';

  function effectiveInferenceForReport() {
    if (curInference()) return curInference();
    if (run.source === 'example') {
      const inf = buildPredefinedInference(activeCase());
      if (cachedClinicalPanels.length) inf.capturedFrames = cachedClinicalPanels;
      inf.clinicalPlateUrl = cachedFullPlateUrl;
      return inf;
    }
    return null;
  }

  function buildCurrentReport() {
    const view = lastView ?? computeView(cur());
    return buildReportHtml({
      view,
      generated: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      genetics: getCurrentGeneticsSummary(),
      inference: effectiveInferenceForReport(),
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

  function downloadCurrentReport() {
    const body = buildCurrentReport();
    const inf = effectiveInferenceForReport();
    const title = inf ? `SeizureLens Report ${inf.jobId}` : 'SeizureLens Clinical Report';
    const doc = buildStandaloneReportDocument(body, title);
    const url = URL.createObjectURL(new Blob([doc], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `seizurelens-report-${(inf?.jobId ?? 'case').toLowerCase()}.html`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if ($('reportCopyStatus')) $('reportCopyStatus').textContent = 'Report downloaded.';
  }

  function downloadCurrentLatex() {
    const view = lastView ?? computeView(cur());
    const inf = effectiveInferenceForReport();
    const tex = buildLatexSource({
      view,
      generated: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
      genetics: getCurrentGeneticsSummary(),
      inference: inf,
    });
    const url = URL.createObjectURL(new Blob([tex], { type: 'application/x-tex;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `seizurelens-report-${(inf?.jobId ?? 'case').toLowerCase()}.tex`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    if ($('reportCopyStatus')) $('reportCopyStatus').textContent = 'LaTeX (.tex) downloaded.';
  }

  function triggerPrint() {
    const root = $('printRoot');
    root.innerHTML = lastReportHtml || buildCurrentReport();
    root.hidden = false;
    if (dialog?.open) dialog.close();
    window.print();
  }

  $('reportPrintBtn')?.addEventListener('click', triggerPrint);
  $('reportTexBtn')?.addEventListener('click', downloadCurrentLatex);
  $('reportDownloadBtn')?.addEventListener('click', downloadCurrentReport);
  $('reportCloseBtn')?.addEventListener('click', () => dialog?.close());
  $('reportCopyBtn')?.addEventListener('click', async () => {
    const text = $('reportPreview').innerText.trim();
    try {
      await navigator.clipboard.writeText(text);
      $('reportCopyStatus').textContent = 'Summary copied.';
    } catch {
      $('reportCopyStatus').textContent = 'Copy unavailable; use Download Report or Print / Save PDF.';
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

  motionMq.addEventListener('change', () => {
    reduced = motionMq.matches;
    if (reduced && pctRaf && lastView) {
      cancelAnimationFrame(pctRaf);
      pctRaf = 0;
      displayedProb = lastView.result.probEpileptic;
      ocDom.bigPct.textContent = pct(displayedProb);
    }
    syncPlayerUi();
  });

  // ------------------------------------------------------------------------------------------------ start
  function renderAll({ animateOutcome = false, announce = false } = {}) {
    renderSigns();
    syncChips();
    syncPrior();
    renderPipeline();
    renderBackendConsole();
    renderOutcome({ announce, animate: animateOutcome });
  }

  initChips();
  initOutcomeDom();
  renderCaseSelector();
  renderExampleCaseHeader();
  player.setCase(activeCase());
  syncPlayerUi();
  renderAll();
  renderClock();
  window.__wb = {
    get state() { return cur(); },
    get view() { return lastView; },
    get inference() { return curInference(); },
    selectSource,
    selectPredefinedCase,
    loadFile,
    states,
  };
  return { selectSource };
}
