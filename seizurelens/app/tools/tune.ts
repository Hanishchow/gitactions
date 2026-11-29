import '../src/styles.css';
import { $, append, clear, h } from '../src/dom.ts';
import { createMediaPipeDetector, sampleClip } from '../src/sampler.ts';
import { demoSamples } from '../src/demoCase.ts';
import { DEFAULT_CONFIG, extractSigns } from '../src/signs/index.ts';
import type { FrameSample, SignConfig } from '../src/signs/index.ts';
import { KNOBS, exportConfig, inspectSeries } from '../src/signs/inspect.ts';
import type { SeriesView } from '../src/signs/inspect.ts';

let samples: FrameSample[] = [];
let overrides: Partial<SignConfig> = {};
let clipName = '';

const statusEl = $('#status');
const analyseBtn = $<HTMLButtonElement>('#analyse');
const saveBtn = $<HTMLButtonElement>('#samplesOut');
const video = $<HTMLVideoElement>('#preview');
let objectUrl: string | null = null;

// ---------------------------------------------------------------- plotting

interface Line { values: number[]; xs?: number[]; color: string; width?: number }
interface HLine { y: number; label: string; color: string }

function plot(canvas: HTMLCanvasElement, o: { lines: Line[]; hlines?: HLine[]; ticksAt?: number[]; shade?: [number, number] | null; seconds: number; yMin: number; yMax: number; hz: number }): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.round(r.width));
  const hgt = Math.max(100, Math.round(r.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b0f14';
  ctx.fillRect(0, 0, w, hgt);
  const left = 40, right = w - 8, top = 8, bottom = hgt - 20;
  const sx = (t: number) => left + ((right - left) * t) / Math.max(o.seconds, 1e-6);
  const sy = (v: number) => bottom - ((bottom - top) * (v - o.yMin)) / (o.yMax - o.yMin || 1);
  if (o.shade) {
    ctx.fillStyle = 'rgba(192,118,74,0.15)';
    ctx.fillRect(sx(o.shade[0]), top, sx(o.shade[1]) - sx(o.shade[0]), bottom - top);
  }
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(232,227,214,0.6)';
  ctx.textAlign = 'right';
  ctx.fillText(String(o.yMax), left - 4, top + 8);
  ctx.fillText(String(o.yMin), left - 4, bottom);
  ctx.textAlign = 'center';
  const step = o.seconds > 120 ? 30 : o.seconds > 40 ? 10 : 5;
  for (let t = 0; t <= o.seconds; t += step) ctx.fillText(`${t}s`, sx(t), hgt - 6);
  for (const hl of o.hlines ?? []) {
    ctx.strokeStyle = hl.color;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(left, sy(hl.y));
    ctx.lineTo(right, sy(hl.y));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = hl.color;
    ctx.textAlign = 'left';
    ctx.fillText(hl.label, left + 4, sy(hl.y) - 3);
  }
  for (const line of o.lines) {
    ctx.strokeStyle = line.color;
    ctx.lineWidth = line.width ?? 1.2;
    ctx.beginPath();
    let pen = false;
    line.values.forEach((v, i) => {
      if (!Number.isFinite(v)) { pen = false; return; }
      const t = line.xs ? line.xs[i]! : i / o.hz;
      const x = sx(t), y = sy(Math.max(o.yMin, Math.min(o.yMax, v)));
      if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.strokeStyle = '#e8e3d6';
  for (const i of o.ticksAt ?? []) {
    ctx.beginPath();
    ctx.moveTo(sx(i / o.hz), bottom);
    ctx.lineTo(sx(i / o.hz), bottom - 8);
    ctx.stroke();
  }
}

function drawAll(v: SeriesView | null, cfg: SignConfig): void {
  const eyes = $<HTMLCanvasElement>('#plotEyes');
  const yaw = $<HTMLCanvasElement>('#plotYaw');
  const limbs = $<HTMLCanvasElement>('#plotLimbs');
  if (!v) {
    for (const c of [eyes, yaw, limbs]) c.getContext('2d')?.clearRect(0, 0, c.width, c.height);
    return;
  }
  plot(eyes, {
    lines: [{ values: v.blink.min, xs: v.blink.t.map((t) => t - v.t0), color: '#e8e3d6' }, { values: v.blink.max, xs: v.blink.t.map((t) => t - v.t0), color: '#c0764a' }],
    hlines: [{ y: cfg.eyeClosedThreshold, label: 'closed above this', color: '#d2a640' }],
    seconds: v.seconds, yMin: 0, yMax: 1, hz: v.hz,
  });
  const yawMax = Math.max(10, ...v.yaw.filter(Number.isFinite).map(Math.abs));
  plot(yaw, { lines: [{ values: v.yaw, color: '#e8e3d6' }], ticksAt: v.yawReversals, seconds: v.seconds, yMin: -Math.ceil(yawMax), yMax: Math.ceil(yawMax), hz: v.hz });
  const speedMax = Math.max(0.3, ...Object.values(v.limbSpeed).flatMap((s) => s!.filter(Number.isFinite)));
  const colors: Record<string, string> = { wristL: '#e8e3d6', wristR: '#c0764a', ankleL: '#6aa57a', ankleR: '#d2a640' };
  plot(limbs, {
    lines: [
      ...Object.entries(v.limbSpeed).map(([name, values]) => ({ values: values!, color: colors[name] ?? '#fff', width: 0.9 })),
      { values: v.energy, color: '#ffffff', width: 2 },
    ],
    hlines: [
      { y: cfg.minLimbSpeed, label: 'limb "still" below this', color: '#6aa57a' },
      { y: cfg.motionSpeedThreshold, label: 'movement above this', color: '#d2a640' },
    ],
    shade: v.active ? [v.active.first / v.hz, v.active.last / v.hz] : null,
    seconds: v.seconds, yMin: 0, yMax: Math.ceil(speedMax * 10) / 10, hz: v.hz,
  });
}

// ---------------------------------------------------------------- results and controls

const SIGN_LABEL: Record<string, string> = {
  eyes_closed: 'Eyes closed',
  side_to_side_head_movement: 'Side-to-side head movement',
  asynchronous_movements: 'Asynchronous limb movements',
  long_duration: 'Long duration',
  fluctuating_course: 'Fluctuating course',
};

function renderResults(): void {
  const box = $('#results');
  clear(box);
  if (samples.length < 2) {
    append(box, [h('p', { class: 'muted' }, 'Load a clip, saved frames or the synthetic example.')]);
    return;
  }
  const report = extractSigns(samples, overrides);
  append(box, [
    h('table', { class: 'table' }, h('tbody', {}, ...Object.entries(report.observations).map(([id, v]) => h('tr', {}, h('td', {}, SIGN_LABEL[id] ?? id), h('td', { class: v === null ? 'unknown' : '' }, v === true ? 'Yes' : v === false ? 'No' : 'Unknown'))))),
    h('p', { class: 'muted' }, `Movement about ${report.durationSeconds.toFixed(1)} s. Rhythm score ${report.rhythmScore === null ? 'n/a' : report.rhythmScore.toFixed(2)} (report only). ${samples.length} frames.`),
    report.notes.length ? h('ul', { class: 'muted' }, ...report.notes.map((n) => h('li', {}, n))) : null,
  ]);
}

function currentConfig(): SignConfig {
  return { ...DEFAULT_CONFIG, ...overrides } as SignConfig;
}

function refresh(): void {
  const cfg = currentConfig();
  drawAll(samples.length >= 2 ? inspectSeries(samples, overrides) : null, cfg);
  renderResults();
  $('#exported').textContent = JSON.stringify(exportConfig(overrides, { clip: clipName || undefined, tunedOn: clipName ? 'clip' : undefined }), null, 2);
}

function buildKnobs(): void {
  const box = $('#knobs');
  clear(box);
  for (const k of KNOBS) {
    const out = h('output', {}, String(DEFAULT_CONFIG[k.key]));
    const input = h('input', {
      type: 'range', id: `k_${k.key}`, min: k.min, max: k.max, step: k.step, value: Number(DEFAULT_CONFIG[k.key]),
      onInput: (e: Event) => {
        const v = Number((e.target as HTMLInputElement).value);
        out.textContent = String(v);
        (overrides as Record<string, unknown>)[k.key] = v;
        refresh();
      },
    });
    const reset = h('button', { type: 'button', class: 'ghost', title: 'Reset this one', 'aria-label': `Reset ${k.label}`, onClick: () => {
      delete overrides[k.key];
      input.value = String(DEFAULT_CONFIG[k.key]);
      out.textContent = String(DEFAULT_CONFIG[k.key]);
      refresh();
    } }, '↺');
    box.append(h('div', { class: 'knobrow' }, h('label', { for: `k_${k.key}` }, k.label, h('div', { class: 'sign' }, k.sign)), input, out, reset));
  }
}

$<HTMLInputElement>('#longDur').addEventListener('input', (e) => {
  const raw = (e.target as HTMLInputElement).value.trim();
  if (raw === '' || !Number.isFinite(Number(raw)) || Number(raw) <= 0) delete overrides.longDurationSeconds;
  else overrides.longDurationSeconds = Number(raw);
  refresh();
});
$('#reset').addEventListener('click', () => {
  overrides = {};
  $<HTMLInputElement>('#longDur').value = '';
  buildKnobs();
  refresh();
});

// ---------------------------------------------------------------- loading frames

function setSamples(s: FrameSample[], name: string): void {
  samples = s;
  clipName = name;
  saveBtn.disabled = s.length === 0;
  refresh();
}

$('#synthetic').addEventListener('click', () => {
  statusEl.textContent = 'Synthetic example loaded: a made-up 90-second event (no clip needed).';
  setSamples(demoSamples(), 'synthetic example');
});

$<HTMLInputElement>('#clip').addEventListener('change', (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = URL.createObjectURL(f);
  video.src = objectUrl;
  video.hidden = false;
  clipName = f.name;
  analyseBtn.disabled = false;
  statusEl.textContent = `${f.name}: stays on this device.`;
});

analyseBtn.addEventListener('click', async () => {
  analyseBtn.disabled = true;
  try {
    statusEl.textContent = 'Loading the pose and face models from the app\'s own files…';
    const detector = await createMediaPipeDetector();
    const s = await sampleClip(video, detector, { fps: 15, onProgress: (d, t) => (statusEl.textContent = `Analysing frames: ${d} of ${t}`) });
    detector.close();
    statusEl.textContent = `Done: ${s.length} frames.`;
    setSamples(s, clipName);
  } catch (err) {
    statusEl.textContent = `Could not analyse the clip: ${(err as Error).message}. The model files are not bundled; see public/models/README.md.`;
  } finally {
    analyseBtn.disabled = false;
  }
});

$<HTMLInputElement>('#samplesIn').addEventListener('change', async (e) => {
  const f = (e.target as HTMLInputElement).files?.[0];
  if (!f) return;
  try {
    const parsed = JSON.parse(await f.text()) as { samples?: FrameSample[] } | FrameSample[];
    const list = Array.isArray(parsed) ? parsed : parsed.samples;
    if (!Array.isArray(list)) throw new Error('expected a list of frames, or {"samples": [...]}');
    statusEl.textContent = `Loaded ${list.length} frames from ${f.name}.`;
    setSamples(list, f.name);
  } catch (err) {
    statusEl.textContent = `Could not read that file: ${(err as Error).message}`;
  }
});

saveBtn.addEventListener('click', () => download('frames.json', JSON.stringify({ clip: clipName, samples }), 'application/json'));
$('#download').addEventListener('click', () => download('signs-config.json', $('#exported').textContent ?? '{}', 'application/json'));
$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('#exported').textContent ?? ''); statusEl.textContent = 'Copied.'; } catch { statusEl.textContent = 'Copy is blocked here: select the text and copy it by hand.'; }
});

function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

buildKnobs();
refresh();
window.addEventListener('resize', refresh);
