// The experimental EEG replay: the real recording (CHB-MIT, chb01) through the engine's own pipeline, in this browser.
// It is displayed only. It never enters the probability, and the page says so wherever it appears.
import { $, h, mount } from './lib/dom.js';
import { decide, STATE_LABEL, RULE } from './lib/eeg-decision.js';
import { EEG } from './content.js';

const CHANNELS = ['FP1-F7', 'F7-T7', 'FP2-F8', 'F8-T8'];

export function initEegReplay() {
  const fileInput = document.getElementById('eegFile');
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    document.getElementById('eegFileStatus').textContent = file
      ? `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB). Not uploaded or analysed.`
      : 'No file selected. Files are not uploaded or analysed.';
  });
  const run = $('eegRun'), status = $('eegStatus'), cv = $('eegCv'), delay = $('eegDelay'), delayOut = $('eegDelayOut'), result = $('eegResult');
  let a = null, env = null, envW = 0;

  function envelope(width) {
    if (env && envW === width) return env;
    const fs = a.fs, n = a.decoded.event[0].length;
    env = a.decoded.event.map((ch) => {
      const lo = new Float32Array(width), hi = new Float32Array(width);
      for (let x = 0; x < width; x++) {
        const s = Math.floor((x / width) * n), e = Math.max(s + 1, Math.floor(((x + 1) / width) * n));
        let mn = Infinity, mx = -Infinity;
        for (let i = s; i < e; i++) { const v = ch[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
        lo[x] = mn; hi[x] = mx;
      }
      return { lo, hi };
    });
    envW = width;
    return env;
  }

  function draw() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = r.width, H = r.height;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
    if (!a) { g.fillStyle = '#aab5c0'; g.font = '14px system-ui, sans-serif'; g.fillText('Press “Run the replay” to load the recording.', 18, H / 2); return; }
    const left = 58, right = 12, top = 8, strip = 26, axis = 20;
    const pw = W - left - right, ph = H - top - strip - axis;
    const total = a.event[a.event.length - 1].endS;
    const tx = (s) => left + (s / total) * pw;
    const d = Number(delay.value);
    const from = a.seizureEndS + d;
    g.fillStyle = 'rgba(180,88,79,0.22)'; g.fillRect(tx(a.seizureStartS), top, tx(a.seizureEndS) - tx(a.seizureStartS), ph);
    g.fillStyle = 'rgba(192,118,74,0.14)'; g.fillRect(tx(from), top, tx(Math.min(total, from + RULE.spanSeconds)) - tx(from), ph + strip);
    const e = envelope(Math.max(50, Math.floor(pw)));
    const chH = ph / 4;
    g.lineWidth = 1;
    e.forEach((c, k) => {
      const mid = top + chH * (k + 0.5), scale = (chH * 0.46) / 220; // 220 uV fills most of a lane
      g.strokeStyle = '#e6e1d4'; g.beginPath();
      for (let x = 0; x < c.lo.length; x++) { g.moveTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.hi[x] * scale))); g.lineTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.lo[x] * scale))); }
      g.stroke();
      g.fillStyle = '#aab5c0'; g.font = '11px ui-monospace, Consolas, monospace'; g.fillText(CHANNELS[k], 6, mid + 4);
    });
    // flagged windows
    a.event.forEach((w) => { if (!w.flag) return; g.fillStyle = w.startS >= from && w.endS <= from + RULE.spanSeconds ? '#c0764a' : 'rgba(192,118,74,0.45)'; g.fillRect(tx(w.startS), top + ph + 5, Math.max(1, tx(w.endS) - tx(w.startS) - 0.5), strip - 10); });
    g.fillStyle = '#aab5c0'; g.font = '11px system-ui, sans-serif';
    g.fillText('flagged', 6, top + ph + strip - 8);
    for (let s = 0; s <= total; s += 60) g.fillText(`${s} s`, tx(s) - (s === 0 ? 0 : 10), H - 4);
  }

  function showDecision() {
    if (!a) { mount(result); return; }
    const d = Number(delay.value);
    delayOut.textContent = `${d} s`;
    const dec = decide(a.event, { fromS: a.seizureEndS + d });
    mount(result,
      h('div', { class: 'state' }, STATE_LABEL[dec.state] + (dec.state === 'borderline' ? ' (not used)' : '')),
      dec.fraction === null ? h('p', { class: 'muted' }, `Only ${dec.windowsUsed} windows fall in the 2 minutes after the headband went on: no result.`)
        : h('p', {}, `${dec.flagged} of ${dec.windowsUsed} windows flagged (${(dec.fraction * 100).toFixed(0)}%).`),
      h('p', { class: 'muted small' }, EEG.rule),
      h('p', {}, h('strong', {}, 'Experimental. It does not change the probability.')),
      h('p', { class: 'warn small' }, EEG.inSample),
    );
    draw();
  }

  delay.addEventListener('input', () => { delayOut.textContent = `${delay.value} s`; showDecision(); });
  run.addEventListener('click', async () => {
    run.disabled = true;
    try {
      status.textContent = 'Loading the recording (about 1.9 MB)…';
      const res = await fetch('./data/demo_eeg.json');
      if (!res.ok) throw new Error(`data/demo_eeg.json not found (${res.status})`);
      const demo = await res.json();
      status.textContent = 'Filtering, windowing and scoring on this device (a second or two)…';
      await new Promise((r) => setTimeout(r, 30));
      const { analyse } = await import('./lib/eeg-pipeline.js');
      a = analyse(demo); env = null;
      status.textContent = `${a.baselineWindows} baseline windows and ${a.event.length} event windows analysed on this device. ${EEG.label}`;
      showDecision();
    } catch (err) {
      status.textContent = `Could not run the replay: ${err && err.message ? err.message : err}`;
    } finally { run.disabled = false; run.textContent = 'Run the replay again'; }
  });
  new ResizeObserver(draw).observe(cv);
  draw();
  window.__eeg = { get analysis() { return a; } };
}
