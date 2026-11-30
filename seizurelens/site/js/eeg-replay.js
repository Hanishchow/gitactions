// Experimental EEG replay: CHB-MIT chb01 recording run locally through the vendored DSP pipeline.
// Displayed only; excluded from the epilepsy-vs-PNES probability everywhere.
import { $, h, mount } from './lib/dom.js';
import { CHANNELS } from '../vendor/engine/eeg_features.js';
import { decide, STATE_LABEL, RULE } from './lib/eeg-decision.js';
import { EEG } from './content.js';

export function initEegReplay() {
  const fileInput = $('eegFile');
  const fileStatus = $('eegFileStatus');
  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileStatus.textContent = file
      ? `Selected: ${file.name} (${(file.size / 1024 / 1024).toFixed(2)} MB). Local check only; not uploaded or analysed.`
      : 'No file selected. Files remain strictly on this device.';
  });

  const run = $('eegRun');
  const status = $('eegStatus');
  const cv = $('eegCv');
  const delay = $('eegDelay');
  const delayOut = $('eegDelayOut');
  const result = $('eegResult');
  const presets = [...document.querySelectorAll('#eegPresets button')];

  let a = null, env = null, envW = 0;
  let cw = 0, ch = 0, cdpr = 1;

  function envelope(width) {
    if (env && envW === width) return env;
    const n = a.decoded.event[0].length;
    env = a.decoded.event.map((chData) => {
      const lo = new Float32Array(width), hi = new Float32Array(width);
      for (let x = 0; x < width; x++) {
        const s = Math.floor((x / width) * n);
        const e = Math.max(s + 1, Math.floor(((x + 1) / width) * n));
        let mn = Infinity, mx = -Infinity;
        for (let i = s; i < e; i++) { const v = chData[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
        lo[x] = mn; hi[x] = mx;
      }
      return { lo, hi };
    });
    envW = width;
    return env;
  }

  function resizeCanvas() {
    const r = cv.getBoundingClientRect();
    const nw = Math.round(r.width), nh = Math.round(r.height);
    const ndpr = Math.min(devicePixelRatio || 1, 2);
    if (!nw || !nh) return;
    if (nw === cw && nh === ch && ndpr === cdpr) return;
    cw = nw; ch = nh; cdpr = ndpr;
    cv.width = Math.round(cw * cdpr);
    cv.height = Math.round(ch * cdpr);
    draw();
  }

  function draw() {
    if (!cw || !ch) return;
    const g = cv.getContext('2d');
    g.setTransform(cdpr, 0, 0, cdpr, 0, 0);
    const W = cw, H = ch;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
    if (!a) {
      g.fillStyle = '#b2bdc8';
      g.font = '14px system-ui, sans-serif';
      g.fillText('Press “Load CHB-MIT EEG replay” to inspect the 4-channel recording.', 18, H / 2);
      return;
    }

    const compact = W < 460;
    const left = compact ? 48 : 60, right = 14, top = 10, strip = 26, axis = 22;
    const pw = W - left - right, ph = H - top - strip - axis;
    const total = a.event[a.event.length - 1].endS;
    const tx = (s) => left + (s / total) * pw;
    const d = Number(delay.value);
    const from = a.seizureEndS + d;
    const horizonS = a.seizureEndS + RULE.trainedUpToSeconds;

    // Seizure span + active 120s scoring span
    g.fillStyle = 'rgba(180,88,79,0.26)';
    g.fillRect(tx(a.seizureStartS), top, tx(a.seizureEndS) - tx(a.seizureStartS), ph);
    const winStart = Math.min(total, from), winEnd = Math.min(total, from + RULE.spanSeconds);
    if (winEnd > winStart) {
      g.fillStyle = 'rgba(192,118,74,0.16)';
      g.fillRect(tx(winStart), top, tx(winEnd) - tx(winStart), ph + strip);
    }

    // 5-minute trained limit line (or note when clip ends before +300 s)
    if (horizonS <= total) {
      g.save();
      g.strokeStyle = '#dfb04f';
      g.lineWidth = 1.5;
      g.setLineDash([4, 4]);
      const hx = tx(horizonS);
      g.beginPath(); g.moveTo(hx, top); g.lineTo(hx, top + ph + strip); g.stroke();
      g.restore();
    } else if (!compact) {
      g.fillStyle = '#dfb04f';
      g.font = '10px ui-monospace, Consolas, monospace';
      g.fillText(`5-min limit: ${horizonS} s >`, W - 120, H - 5);
    }

    // 4 EEG channels
    const e = envelope(Math.max(50, Math.floor(pw)));
    const chH = ph / 4;
    g.lineWidth = 1;
    e.forEach((c, k) => {
      const mid = top + chH * (k + 0.5), scale = (chH * 0.46) / 220;
      g.strokeStyle = '#e6e1d4'; g.beginPath();
      for (let x = 0; x < c.lo.length; x++) {
        g.moveTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.hi[x] * scale)));
        g.lineTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.lo[x] * scale)));
      }
      g.stroke();
      g.fillStyle = '#b2bdc8';
      g.font = `${compact ? 10 : 11}px ui-monospace, Consolas, monospace`;
      g.fillText(CHANNELS[k], 6, mid + 4);
    });

    // Flagged windows strip
    a.event.forEach((w) => {
      if (!w.flag) return;
      g.fillStyle = w.startS >= from && w.endS <= from + RULE.spanSeconds ? '#c0764a' : 'rgba(192,118,74,0.45)';
      g.fillRect(tx(w.startS), top + ph + 5, Math.max(1, tx(w.endS) - tx(w.startS) - 0.5), strip - 10);
    });
    g.fillStyle = '#b2bdc8';
    g.font = `${compact ? 10 : 11}px system-ui, sans-serif`;
    g.fillText('flagged', 6, top + ph + strip - 8);

    const step = compact ? 120 : 60;
    for (let s = 0; s <= total; s += step) {
      g.fillText(`${s} s`, tx(s) - (s === 0 ? 0 : 10), H - 5);
    }
  }

  function syncPresetButtons() {
    presets.forEach((btn) => btn.setAttribute('aria-pressed', String(btn.dataset.delay === delay.value)));
  }

  function showDecision() {
    syncPresetButtons();
    if (!a) { mount(result); return; }
    const d = Number(delay.value);
    delayOut.textContent = `${d} s`;
    const dec = decide(a.event, { fromS: a.seizureEndS + d });
    const overHorizon = d > RULE.trainedUpToSeconds;
    mount(result,
      h('div', { class: 'state' }, STATE_LABEL[dec.state] + (dec.state === 'borderline' ? ' (not used)' : '')),
      dec.windowsUsed < RULE.minWindows
        ? h('p', { class: 'muted' }, `Only ${dec.windowsUsed} windows fall inside the 2 minutes after placement (at least ${RULE.minWindows} required): no result.`)
        : h('p', {}, `${dec.flagged} of ${dec.windowsUsed} windows flagged (${(dec.fraction * 100).toFixed(0)}%).`),
      overHorizon ? h('p', { class: 'warn small' }, `Delay exceeds the ${RULE.trainedUpToSeconds} s (5-minute) trained post-ictal horizon for this model.`) : null,
      h('p', { class: 'muted small' }, EEG.rule),
      h('p', {}, h('strong', {}, 'Experimental. It does not change the probability.')),
      h('p', { class: 'warn small' }, EEG.inSample),
    );
    draw();
  }

  delay.addEventListener('input', () => { delayOut.textContent = `${delay.value} s`; showDecision(); });
  presets.forEach((btn) => btn.addEventListener('click', () => {
    delay.value = btn.dataset.delay;
    delayOut.textContent = `${delay.value} s`;
    showDecision();
  }));

  run.addEventListener('click', async () => {
    if (a) { showDecision(); return; }
    run.disabled = true;
    let ok = false;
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
      ok = true;
    } catch (err) {
      status.textContent = `Could not run the replay: ${err && err.message ? err.message : err}`;
    } finally {
      run.disabled = false;
      run.textContent = ok ? 'Replay loaded (refresh view)' : 'Retry CHB-MIT replay';
    }
  });

  new ResizeObserver(resizeCanvas).observe(cv);
  resizeCanvas();
  syncPresetButtons();
  window.__eeg = { get analysis() { return a; } };
}
