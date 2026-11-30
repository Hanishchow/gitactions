/** The six steps of the page. Each view reads and writes the shared `app` object and calls `app.changed()` after a change. */
import { append, clear, h } from './dom.ts';
import { DEFAULT_PRIOR, MANUAL_SIGNS, clampPrior, computeView, pct } from './ledgerState.ts';
import type { CaseState, CaseView, Tri } from './ledgerState.ts';
import { DEMO_LABEL, demoReport } from './demoCase.ts';
import { extractSigns } from './signs/index.ts';
import type { SignReport } from './signs/index.ts';
import { createMediaPipeDetector, sampleClip, sampleLive } from './sampler.ts';
import { ABSENT_BELOW_FRACTION, DECISION_SPAN_S, MIN_FLAGGED_FRACTION, analyse, decide, decodeRecording } from './eegPipeline.ts';
import type { Decision, DemoEeg, EegAnalysis } from './eegPipeline.ts';
import { drawEeg } from './eegDraw.ts';
import { EXAMPLES, NO_FLAG_NOTE, UNUSED_REASONS, geneticsView, parseVariants } from './genetics.ts';
import type { GeneticsView } from './genetics.ts';
import { EMERGENCY_AFTER_S, formatMmSs, prolactin } from './clock.ts';
import { buildReport, collectDois } from './report.ts';
import { CONFLICT_TEXT, DEMO_ABOUT, EEG_CAVEAT, EEG_IN_SAMPLE, EEG_LABEL, ESTIMATE_CAVEAT, GENES_NOTE, PRIOR_HELP, PRIVACY } from './texts.ts';

export interface App {
  step: number;
  case: CaseState;
  variantsText: string;
  geneticsView: GeneticsView | null;
  clock: { running: boolean; startMs: number; extraS: number; endedAtMs: number | null };
  eeg: {
    demo: DemoEeg | null;
    decoded: { baseline: number[][]; event: number[][] } | null;
    analysis: EegAnalysis | null;
    headbandOnAfterS: number;
    which: 'baseline' | 'event';
    status: string;
  };
  view: CaseView;
  changed: () => void;
}

export const STEPS = ['Case', 'Capture', 'Evidence', 'EEG', 'Genetics', 'Report'] as const;

const DEFAULT_VARIANTS = EXAMPLES[0]!.text;

export function newApp(onChange: () => void): App {
  const caseState: CaseState = {
    prior: DEFAULT_PRIOR,
    video: demoReport(),
    manual: { lateral_tongue_bite: true }, // the conflict example
    eeg: null,
    source: 'demo',
  };
  const app: App = {
    step: 0,
    case: caseState,
    variantsText: DEFAULT_VARIANTS,
    geneticsView: geneticsView(parseVariants(DEFAULT_VARIANTS).variants),
    clock: { running: false, startMs: 0, extraS: 0, endedAtMs: null },
    eeg: { demo: null, decoded: null, analysis: null, headbandOnAfterS: 0, which: 'event', status: '' },
    view: computeView(caseState),
    changed: () => {
      app.view = computeView(app.case);
      onChange();
    },
  };
  return app;
}

// ------------------------------------------------------------------------------------------------ small parts

const tri = (v: Tri): string => (v === true ? 'yes' : v === false ? 'no' : '');
const lrText = (lr: number) => (lr >= 10 ? lr.toFixed(0) : lr >= 1 ? lr.toFixed(1) : lr.toFixed(2));

function triSelect(id: string, value: Tri, onPick: (v: Tri) => void): HTMLSelectElement {
  const sel = h('select', { id, onchange: (e: Event) => onPick((e.target as HTMLSelectElement).value === 'yes' ? true : (e.target as HTMLSelectElement).value === 'no' ? false : undefined) },
    h('option', { value: '' }, 'Unknown'),
    h('option', { value: 'yes' }, 'Yes'),
    h('option', { value: 'no' }, 'No'),
  );
  sel.value = tri(value);
  return sel;
}

function card(title: string, ...children: (Node | string | null | false)[]): HTMLElement {
  return h('section', { class: 'card' }, h('h2', {}, title), ...children);
}

const note = (text: string, cls = 'muted') => h('p', { class: cls }, text);

// ------------------------------------------------------------------------------------------------ 1. Case

export function viewCase(app: App): HTMLElement {
  const out = h('output', { for: 'prior', id: 'priorOut' }, pct(app.case.prior));
  const slider = h('input', {
    id: 'prior', type: 'range', min: 1, max: 99, step: 1, value: Math.round(app.case.prior * 100), 'aria-describedby': 'priorHelp',
    onInput: (e: Event) => {
      app.case.prior = clampPrior(Number((e.target as HTMLInputElement).value) / 100);
      out.textContent = pct(app.case.prior);
      app.changed();
    },
  });
  return h('div', { class: 'step' },
    h('section', { class: 'case-intro', 'aria-labelledby': 'case-title' },
      h('div', { class: 'case-intro-copy' },
        h('p', { class: 'eyebrow' }, 'A clearer clinical conversation'),
        h('h2', { id: 'case-title' }, 'See the evidence. ', h('em', {}, 'Keep the uncertainty.')),
        h('p', { class: 'intro-text' }, 'Bring the signs of a seizure-like event together in one explainable, clinician-facing report.'),
        h('div', { class: 'intro-actions' },
          h('button', { type: 'button', class: 'primary-action', onClick: () => document.dispatchEvent(new CustomEvent('seizurelens:navigate', { detail: 2 })) }, 'Explore the evidence', h('span', { 'aria-hidden': 'true' }, ' ↗')),
          h('span', { class: 'intro-caption' }, app.case.source === 'demo' ? 'An example case is ready to explore.' : 'Review the evidence for this case.'),
        ),
      ),
      h('div', { class: 'case-brief' },
        h('span', { class: 'brief-label' }, app.case.source === 'demo' ? 'Example case / 01' : 'Current case'),
        h('p', { class: 'brief-title' }, app.case.source === 'demo' ? 'When signs disagree' : 'Review the evidence'),
        h('p', {}, app.case.source === 'demo' ? 'Eye closure and a reported side-of-tongue bite point in different directions.' : 'Review each observation and its source before interpreting the estimate.'),
        h('p', { class: 'brief-result' }, app.case.source === 'demo' ? 'The ledger shows the conflict and a wide range.' : 'Unknown observations do not change the estimate.'),
      ),
    ),
    h('div', { class: 'case-meta' },
      app.case.source === 'demo' ? h('p', { class: 'badge-demo' }, DEMO_LABEL) : h('p', { class: 'badge-real' }, 'Your own clip: handle it as personal health information.'),
      h('p', { class: 'muted' }, 'EEG and genetic examples are simulated or replayed; they are not patient results.'),
    ),
    card('Prior (the doctor\'s estimate)',
      h('label', { for: 'prior' }, 'Prior probability that the event is epileptic: ', out),
      slider,
      h('p', { id: 'priorHelp', class: 'muted' }, PRIOR_HELP),
    ),
    card('Privacy', h('p', {}, PRIVACY)),
    card('What it is', h('p', {}, 'SeizureLens illustrates how seizure signs can be combined and shows selected genetic drug warnings. Its estimates and rules are not clinically validated. Do not use for diagnosis, treatment, or other clinical decisions.')),
  );
}

// ------------------------------------------------------------------------------------------------ 2. Capture

function signRows(video: SignReport): HTMLElement {
  const label: Record<string, string> = {
    eyes_closed: 'Eyes closed',
    side_to_side_head_movement: 'Side-to-side head movement',
    asynchronous_movements: 'Asynchronous limb movements',
    long_duration: 'Long duration',
    fluctuating_course: 'Fluctuating course',
  };
  const rows = Object.entries(video.observations).map(([id, v]) =>
    h('tr', {}, h('td', {}, label[id] ?? id), h('td', { class: v === null ? 'unknown' : '' }, v === true ? 'Yes' : v === false ? 'No' : 'Unknown')),
  );
  return h('div', {},
    h('table', { class: 'table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Sign'), h('th', {}, 'Measured'))), h('tbody', {}, ...rows)),
    h('p', { class: 'muted' }, `Movement lasted about ${video.durationSeconds.toFixed(0)} s. Rhythm score ${video.rhythmScore === null ? 'not available' : video.rhythmScore.toFixed(2)} (report only).`),
    video.notes.length ? h('details', {}, h('summary', {}, `Why ${video.notes.length} note${video.notes.length === 1 ? '' : 's'}`), h('ul', {}, ...video.notes.map((n) => h('li', {}, n)))) : null,
    h('p', { class: 'muted' }, 'Unknown is a valid answer: an unknown sign adds nothing to the probability. Thresholds are placeholders until they are tuned on acted clips.'),
  );
}

export function viewCapture(app: App): HTMLElement {
  const resultBox = h('div', { id: 'signResult' });
  const showResult = () => {
    clear(resultBox);
    if (app.case.video) append(resultBox, [signRows(app.case.video)]);
    else append(resultBox, [note('No signs measured yet.')]);
  };
  const statusLine = h('p', { class: 'muted', role: 'status', id: 'captureStatus' }, '');
  const panel = h('div', { id: 'capturePanel' });

  const clockBox = h('div', { class: 'clockbox' });
  const renderClock = () => renderEventClock(app, clockBox);

  const modes: { id: 'demo' | 'upload' | 'camera'; label: string }[] = [
    { id: 'demo', label: 'Demo case (no camera needed)' },
    { id: 'upload', label: 'Upload a clip' },
    { id: 'camera', label: 'Live camera' },
  ];
  let captureAbort: AbortController | null = null;
  const draw = (mode: 'demo' | 'upload' | 'camera') => {
    captureAbort?.abort();
    captureAbort = new AbortController();
    clear(panel);
    statusLine.textContent = '';
    if (mode === 'demo') {
      append(panel, [
        note(DEMO_ABOUT),
        h('button', { type: 'button', onClick: () => {
          app.case.video = demoReport();
          app.case.source = 'demo';
          app.case.manual = { ...app.case.manual, lateral_tongue_bite: true };
          showResult();
          app.changed();
        } }, 'Use the demo case'),
      ]);
    } else if (mode === 'upload') {
      append(panel, [uploadPanel(app, statusLine, showResult, captureAbort.signal)]);
    } else {
      append(panel, [cameraPanel(app, statusLine, showResult, renderClock, captureAbort.signal)]);
    }
  };

  const radios = modes.map((m) =>
    h('label', { class: 'radio' },
      h('input', { type: 'radio', name: 'mode', value: m.id, checked: m.id === app.case.source, onChange: () => {
        if (app.case.source !== m.id) {
          app.case.video = null;
          app.case.manual = {};
          app.case.source = m.id;
          showResult();
          app.changed();
        }
        draw(m.id);
      } }),
      ' ', m.label),
  );

  showResult();
  draw(app.case.source);
  renderClock();

  const root = h('div', { class: 'step' },
    card('Coaching: what to film',
      h('ul', {},
        h('li', {}, 'Film the face and keep the whole body in frame.'),
        h('li', {}, 'Say the time out loud when the event starts, and again when it ends.'),
        h('li', {}, 'Prioritize the person’s safety; record only if it does not interfere with helping.'),
        h('li', {}, 'Stay with the person; call emergency services if it lasts 5 minutes or more.'),
      ),
    ),
    card('Event clock', clockBox),
    card('Source of the video', h('fieldset', { class: 'modes' }, h('legend', {}, 'Choose one'), ...radios), panel, statusLine),
    card('Signs measured from the video', note('Real clip measurements are experimental and do not enter the ledger automatically. Event timing and accuracy are not validated.'), resultBox),
  );
  root.addEventListener('seizurelens:dispose', () => captureAbort?.abort());
  return root;
}

export function renderEventClock(app: App, box: HTMLElement): void {
  clear(box);
  const c = app.clock;
  const elapsed = c.running ? (performance.now() - c.startMs) / 1000 + c.extraS : c.endedAtMs !== null ? (c.endedAtMs - c.startMs) / 1000 + c.extraS : 0;
  const since = c.endedAtMs !== null ? (performance.now() - c.endedAtMs) / 1000 + c.extraS * 0 : 0;
  const pro = prolactin(since);
  append(box, [
    h('p', { class: 'clockline' }, c.running ? `Event running: ${formatMmSs(elapsed)}` : c.endedAtMs !== null ? `Event lasted ${formatMmSs(elapsed)}` : 'No event running.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', disabled: c.running, onClick: () => { c.running = true; c.startMs = performance.now(); c.extraS = 0; c.endedAtMs = null; app.changed(); renderEventClock(app, box); } }, 'Event started'),
      h('button', { type: 'button', disabled: !c.running, onClick: () => { c.running = false; c.endedAtMs = performance.now(); app.changed(); renderEventClock(app, box); } }, 'Event ended'),
      h('button', { type: 'button', class: 'ghost', disabled: !c.running, title: 'Demo only: pretend one more minute has passed', onClick: () => { c.extraS += 60; app.changed(); renderEventClock(app, box); } }, 'Skip ahead 1 min (demo)'),
    ),
    c.endedAtMs !== null
      ? h('p', { class: `prolactin ${pro.phase}`, role: 'status' }, `Prolactin: ${pro.label}`, ' ', h('span', { class: 'muted' }, '(blood drawn 10 to 20 minutes after the event)'))
      : h('p', { class: 'muted' }, `A 5-minute banner appears if an event runs for ${EMERGENCY_AFTER_S / 60} minutes or more.`),
  ]);
}

function uploadPanel(app: App, status: HTMLElement, showResult: () => void, signal: AbortSignal): HTMLElement {
  const video = h('video', { class: 'preview', muted: true, playsinline: true, controls: true });
  let objectUrl: string | null = null;
  signal.addEventListener('abort', () => { if (objectUrl) URL.revokeObjectURL(objectUrl); objectUrl = null; });
  const run = h('button', { type: 'button', disabled: true }, 'Analyse the clip in this browser');
  const input = h('input', {
    type: 'file', accept: 'video/*', id: 'clip',
    onChange: (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(f);
      video.src = objectUrl;
      app.case.video = null;
      app.case.manual = {};
      showResult();
      app.changed();
      run.disabled = false;
      status.textContent = `${f.name}: stays on this device; nothing is uploaded.`;
    },
  });
  run.addEventListener('click', async () => {
    run.disabled = true;
    const analysedUrl = objectUrl;
    try {
      status.textContent = 'Loading the pose and face models from this app\'s own files…';
      const detector = await createMediaPipeDetector();
      const samples = await sampleClip(video, detector, { fps: 10, onProgress: (d, t) => (status.textContent = `Analysing frames: ${d} of ${t}`) });
      detector.close();
      if (signal.aborted || objectUrl !== analysedUrl || app.case.source !== 'upload') return;
      app.case.video = extractSigns(samples);
      app.case.source = 'upload';
      status.textContent = `Done: ${samples.length} frames analysed on this device.`;
      showResult();
      app.changed();
    } catch (err) {
      status.textContent = `Could not analyse the clip: ${(err as Error).message}. The model files are not bundled; see public/models/README.md for where to put them.`;
    } finally {
      run.disabled = false;
    }
  });
  return h('div', {}, h('label', { for: 'clip' }, 'Video file'), input, video, run);
}

function cameraPanel(app: App, status: HTMLElement, showResult: () => void, renderClock: () => void, signal: AbortSignal): HTMLElement {
  const video = h('video', { class: 'preview', muted: true, playsinline: true });
  let stream: MediaStream | null = null;
  let recording = false;
  signal.addEventListener('abort', () => { recording = false; stream?.getTracks().forEach((t) => t.stop()); });
  const start = h('button', { type: 'button' }, 'Start camera and record the event');
  const stop = h('button', { type: 'button', disabled: true }, 'Stop and analyse');
  start.addEventListener('click', async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      if (signal.aborted) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream;
      await video.play();
      status.textContent = 'Loading the pose and face models…';
      const detector = await createMediaPipeDetector();
      if (signal.aborted) { detector.close(); stream.getTracks().forEach((t) => t.stop()); return; }
      recording = true;
      start.disabled = true;
      stop.disabled = false;
      app.clock.running = true;
      app.clock.startMs = performance.now();
      app.clock.extraS = 0;
      app.clock.endedAtMs = null;
      renderClock();
      status.textContent = 'Recording on this device. Nothing is uploaded.';
      const samples = await sampleLive(video, detector, () => recording);
      detector.close();
      stream.getTracks().forEach((t) => t.stop());
      if (signal.aborted) return;
      app.clock.running = false;
      app.clock.endedAtMs = performance.now();
      app.case.video = extractSigns(samples);
      app.case.source = 'camera';
      status.textContent = `Done: ${samples.length} frames analysed.`;
      showResult();
      renderClock();
      app.changed();
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop());
      start.disabled = false;
      stop.disabled = true;
      status.textContent = `Could not use the camera: ${(err as Error).message}. The model files are not bundled; see public/models/README.md.`;
    }
  });
  stop.addEventListener('click', () => {
    recording = false;
    stop.disabled = true;
  });
  return h('div', {}, video, h('div', { class: 'row' }, start, stop));
}

// ------------------------------------------------------------------------------------------------ 3. Evidence ledger

export function viewEvidence(app: App): HTMLElement {
  const display = h('div', { id: 'ledger', 'aria-live': 'polite' });
  const manual = h('div', { class: 'grid2' },
    ...MANUAL_SIGNS.map((s) =>
      h('div', { class: 'field' },
        h('label', { for: `m_${s.id}` }, s.label),
        triSelect(`m_${s.id}`, app.case.manual[s.id], (v) => {
          if (v === undefined) delete app.case.manual[s.id];
          else app.case.manual[s.id] = v;
          app.changed();
        }),
        h('span', { class: 'muted' }, s.hint),
      ),
    ),
  );
  const render = () => renderLedger(app, display);
  render();
  (display as HTMLElement & { _render?: () => void })._render = render;
  return h('div', { class: 'step' }, display, card('Add what was observed by hand', note('A yes or no entered here overrides the video. Unknown adds nothing.'), manual));
}

export function renderLedger(app: App, box: HTMLElement): void {
  clear(box);
  const v = app.view;
  const r = v.result;
  const lo = r.interval[0] * 100;
  const hi = r.interval[1] * 100;
  const p = r.probEpileptic * 100;
  const max = Math.max(0.01, ...r.contributions.map((c) => Math.abs(c.logLR)));
  const sorted = [...r.contributions].sort((a, b) => Math.abs(b.logLR) - Math.abs(a.logLR));

  const bar = h('div', { class: 'rangebar', role: 'img', 'aria-label': `Probability ${pct(r.probEpileptic)}, range ${pct(r.interval[0])} to ${pct(r.interval[1])}` },
    h('div', { class: 'range', style: `left:${lo}%;width:${Math.max(0.5, hi - lo)}%` }),
    h('div', { class: 'marker', style: `left:${p}%` }),
    h('span', { class: 'tick t0' }, '0%'), h('span', { class: 'tick t50' }, '50%'), h('span', { class: 'tick t100' }, '100%'),
  );

  append(box, [
    card('Probability that the event is epileptic',
      h('p', { class: 'big' }, pct(r.probEpileptic), h('span', { class: 'rangeText' }, ` range ${pct(r.interval[0])} to ${pct(r.interval[1])}`)),
      bar,
      h('p', { class: 'muted' }, `Starts from the prior of ${pct(app.case.prior)}. The illustrative range uses assumptions about likelihood-ratio uncertainty and independence; it is not a validated confidence interval.`),
      h('p', { class: 'estimate-caveat' }, ESTIMATE_CAVEAT),
      r.conflict ? h('div', { class: 'banner conflict', role: 'alert' }, h('strong', {}, CONFLICT_TEXT), ' A strong sign for each side is present, so the combined number is not a verdict.') : null,
      ...r.warnings.map((w) => h('p', { class: 'warn' }, w)),
    ),
    card('What moved it (largest first)',
      sorted.length === 0 ? note('No sign with a likelihood ratio has been entered, so the probability equals the prior.') : null,
      h('ul', { class: 'contribs' },
        ...sorted.map((c) => {
          const spread = Math.exp(1.96 * c.sd);
          const present = v.observations[c.id];
          return h('li', {},
            h('div', { class: 'cname' }, h('strong', {}, c.label), ' ', h('span', { class: 'muted' }, present ? 'present' : 'absent')),
            h('div', { class: `weight ${c.logLR > 0 ? 'toward-es' : 'toward-pnes'}`, 'aria-hidden': 'true' }, h('span', { style: `width:${(Math.abs(c.logLR) / max) * 100}%` })),
            h('div', {}, `Likelihood ratio x${lrText(c.lr)} `, h('span', { class: 'muted' }, `(95% ${lrText(c.lr / spread)} to ${lrText(c.lr * spread)}); ${c.logLR > 0 ? 'toward epileptic' : 'toward non-epileptic'}`)),
            h('div', { class: 'muted source' }, c.source),
            c.id === 'eeg_post_slowing' ? h('div', { class: 'muted' }, EEG_CAVEAT) : null,
          );
        }),
      ),
    ),
    card('Signs listed for the clinician',
      note('These are in the literature but have no likelihood ratio yet, so they do not change the number.'),
      r.qualitative.length === 0 ? note('None present.') : h('ul', { class: 'chips' }, ...r.qualitative.map((q) => h('li', { class: `chip ${q.favours}` }, q.label, h('span', { class: 'muted' }, ` favours ${q.favours === 'pnes' ? 'non-epileptic' : 'epileptic'}`)))),
    ),
    card('Next best test',
      h('ul', {}, ...v.suggestions.map((s) => h('li', {}, h('strong', {}, s.test.replace(/_/g, ' ')), ': ', s.reason))),
      v.suggestions.length === 0 ? note('No further test is suggested by the ledger.') : null,
      note('Prolactin is drawn 10 to 20 minutes after an event: start the event clock on the Capture step for a countdown.'),
    ),
  ]);
}

// ------------------------------------------------------------------------------------------------ 4. EEG

export function viewEeg(app: App): HTMLElement {
  const e = app.eeg;
  const status = h('p', { class: 'muted', role: 'status' }, e.status);
  const canvas = h('canvas', { id: 'eegCanvas', 'aria-label': 'Four-channel replayed EEG with the seizure shaded and the windows the model flagged', class: 'eegcanvas' });
  const decisionBox = h('div', { id: 'eegDecision', 'aria-live': 'polite' });

  const redraw = () => {
    if (!e.demo || !e.decoded) return;
    drawEeg(canvas, { which: e.which, decoded: e.decoded, demo: e.demo, analysis: e.analysis, headbandOnAfterS: e.headbandOnAfterS });
  };
  const renderDecision = () => {
    clear(decisionBox);
    if (!e.analysis) { append(decisionBox, [note('Run the replay to see the result.')]); return; }
    const d = decide(e.analysis, e.headbandOnAfterS);
    app.case.eeg = d;
    append(decisionBox, [decisionCard(d)]);
  };
  const analyseNow = async () => {
    status.textContent = 'Loading the replayed recording…';
    try {
      if (!e.demo) {
        const res = await fetch('./demo_eeg.json'); // a static file bundled with the app
        if (!res.ok) throw new Error(`demo_eeg.json not found (${res.status})`);
        e.demo = (await res.json()) as DemoEeg;
      }
      if (!e.decoded) e.decoded = { baseline: decodeRecording(e.demo.baseline.data, e.demo.scale_uv_per_unit), event: decodeRecording(e.demo.event.data, e.demo.scale_uv_per_unit) };
      status.textContent = 'Filtering, windowing and scoring (a second or two)…';
      await new Promise((r) => setTimeout(r, 30));
      e.analysis = analyse(e.demo, e.decoded);
      status.textContent = `${e.analysis.baselineWindows} baseline windows and ${e.analysis.event.length} event windows analysed on this device.`;
      redraw();
      renderDecision();
      app.changed();
    } catch (err) {
      status.textContent = `Could not run the replay: ${(err as Error).message}`;
    }
  };

  const delay = h('input', {
    id: 'delay', type: 'range', min: 0, max: 360, step: 10, value: e.headbandOnAfterS,
    onInput: (ev: Event) => {
      e.headbandOnAfterS = Number((ev.target as HTMLInputElement).value);
      delayOut.textContent = `${e.headbandOnAfterS} s`;
      if (e.analysis) { redraw(); renderDecision(); app.changed(); }
    },
  });
  const delayOut = h('output', { for: 'delay' }, `${e.headbandOnAfterS} s`);
  const which = h('div', { class: 'row' },
    ...(['baseline', 'event'] as const).map((w) =>
      h('label', { class: 'radio' }, h('input', { type: 'radio', name: 'which', checked: e.which === w, onChange: () => { e.which = w; redraw(); } }), ` ${w === 'baseline' ? 'Calm baseline (300 s)' : 'Event recording (400 s)'}`)),
  );

  queueMicrotask(() => { if (e.analysis) { redraw(); renderDecision(); } else renderDecision(); });
  return h('div', { class: 'step' },
    card('Replayed example recording',
      h('p', { class: 'badge-demo' }, EEG_LABEL),
      h('p', { class: 'warn' }, EEG_IN_SAMPLE),
      note('Pipeline: band-pass 0.5-40 Hz, 4-second windows every 2 seconds, 11 features per window, scaled against the calm baseline (median and spread), then the model. The first 300 seconds are the person\'s calm baseline; then the event recording.'),
      h('div', { class: 'row' }, h('button', { type: 'button', onClick: analyseNow }, e.analysis ? 'Run the replay again' : 'Run the baseline and the event replay'), status),
      which,
      canvas,
      h('p', { class: 'muted' }, 'Red band: the seizure (96-136 s). Copper band: the 2 minutes the rule looks at. Strip under the traces: windows the model flagged as post-event slowing.'),
    ),
    card('When did the headband go on?',
      h('label', { for: 'delay' }, 'Seconds after the event ended: ', delayOut),
      delay,
      note(`The model was trained on the first 5 minutes after a seizure. The rule only looks at the ${DECISION_SPAN_S} seconds after the headband goes on. This screen is experimental and does not change the probability.`),
    ),
    card('Result', decisionBox),
  );
}

function decisionCard(d: Decision): HTMLElement {
  const label: Record<Decision['state'], string> = {
    present: 'Post-event slowing: present',
    absent: 'Post-event slowing: absent',
    borderline: 'Post-event slowing: borderline (not used)',
    unknown: 'Post-event slowing: no result',
  };
  return h('div', {},
    h('p', { class: `big state-${d.state}` }, label[d.state]),
    d.fraction === null ? null : h('p', {}, `${d.flagged} of ${d.windowsUsed} windows flagged (${(d.fraction * 100).toFixed(0)}%). Rule: present at ${MIN_FLAGGED_FRACTION * 100}% or more, absent below ${ABSENT_BELOW_FRACTION * 100}%.`),
    h('p', { class: 'muted' }, 'Experimental EEG result: it does not change the probability.'),
    ...d.warnings.map((w) => h('p', { class: 'warn' }, w)),
    h('p', { class: 'muted' }, d.rule),
    h('p', { class: 'muted' }, EEG_CAVEAT),
    h('p', { class: 'warn' }, EEG_IN_SAMPLE),
  );
}

// ------------------------------------------------------------------------------------------------ 5. Genetics

export function viewGenetics(app: App): HTMLElement {
  const out = h('div', { id: 'geneOut', 'aria-live': 'polite' });
  const ta = h('textarea', { id: 'variants', rows: 5, spellcheck: false, 'aria-describedby': 'variantHelp' });
  ta.value = app.variantsText;
  const run = () => {
    app.variantsText = ta.value;
    const parsed = parseVariants(ta.value);
    const view = geneticsView(parsed.variants);
    app.geneticsView = parsed.errors.length ? null : view;
    renderGenetics(out, view, parsed.errors);
  };
  ta.addEventListener('input', run);
  run();
  return h('div', { class: 'step' },
    card('Lab-called variants and HLA results',
      h('label', { for: 'variants' }, 'One per line: gene, then the laboratory\'s classification, then zygosity if reported'),
      ta,
      h('p', { id: 'variantHelp', class: 'muted' }, 'Examples: "SCN1A pathogenic", "POLG likely pathogenic homozygous", "HLA-B*15:02 positive", "CYP2C9 poor metabolizer". This tool does not classify variants and does not read raw DNA.'),
      h('div', { class: 'row' }, ...EXAMPLES.map((ex) => h('button', { type: 'button', class: 'ghost', onClick: () => { ta.value = ex.text; run(); } }, ex.label))),
    ),
    out,
  );
}

function renderGenetics(box: HTMLElement, v: GeneticsView, errors: string[]): void {
  clear(box);
  append(box, [
    errors.length ? h('div', { class: 'banner warnb', role: 'alert' }, ...errors.map((e) => h('p', {}, e))) : null,
    card('Drug safety lights',
      h('p', { class: 'banner info' }, h('strong', {}, NO_FLAG_NOTE)),
      v.unused.length || errors.length ? h('p', { class: 'banner warnb', role: 'alert' }, 'NOT ASSESSED: some entries could not be interpreted by this prototype. No drug results are shown.') : null,
      !v.unused.length && !errors.length && v.flagged.length === 0 ? note('No matching table row; this does not establish drug safety.') : null,
      h('ul', { class: 'drugs' },
        ...(v.unused.length || errors.length ? [] : v.rows).map((d) =>
          h('li', { class: `drug light-${d.matched ? d.light : 'unassessed'}` },
            h('div', { class: 'dhead' }, h('span', { class: `dot ${d.matched ? d.light : 'unassessed'}`, 'aria-hidden': 'true' }), h('strong', {}, d.drug), ' ',
              h('span', { class: 'lightword' }, d.light === 'red' ? 'RED: avoid' : d.light === 'amber' ? 'AMBER: caution' : d.matched ? (d.favoured ? 'GREEN: favoured' : d.considered ? 'GREEN: worth considering' : 'GREEN') : 'NOT ASSESSED'),
              d.conflict ? h('span', { class: 'chip conflictchip' }, 'a positive row is outweighed by a warning') : null),
            ...d.reasons.map((x) =>
              h('p', { class: 'reason' },
                `${x.gene}: ${x.advice}${x.zygosityUnconfirmed ? ' (zygosity not confirmed, so softened)' : ''}. ${x.note} `,
                h('span', { class: 'muted' }, `${x.citation ?? ''}${x.citation && (x.doi || x.otherDois.length) ? '. DOIs in the same order: ' : ''}${[x.doi, ...x.otherDois].filter(Boolean).map((d) => 'doi:' + d).join(', ')}; evidence: ${x.evidence}`),
              )),
          ),
        ),
      ),
    ),
    v.unused.length
      ? card('Entered but not used', h('ul', {}, ...v.unused.map((u) => h('li', {}, `${u.variant.gene} ${u.variant.classification}: ${UNUSED_REASONS[u.reason] ?? u.reason}`))))
      : null,
    card('About the table', note(GENES_NOTE), note('Only rows a person has verified against the paper are shown. Rows resting on opinion alone are kept out of sight.')),
  ]);
}

// ------------------------------------------------------------------------------------------------ 6. Report

export function viewReport(app: App): HTMLElement {
  const html = buildReport({
    view: app.view,
    genetics: app.geneticsView,
    variantsText: app.variantsText,
    eeg: app.case.eeg,
    demoLabel: app.case.source === 'demo' ? DEMO_LABEL : null,
    generated: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
  });
  const holder = h('div', { class: 'reportholder' });
  holder.innerHTML = html; // built by buildReport with every value escaped
  return h('div', { class: 'step' },
    h('div', { class: 'row noprint' }, h('button', { type: 'button', onClick: () => window.print() }, 'Print or save as PDF'), h('span', { class: 'muted' }, `${collectDois(Array.from(holder.querySelectorAll('li')).map((l) => l.textContent)).length} sources listed`)),
    holder,
  );
}
