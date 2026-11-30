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
  let visible = false;
  const motionMq = matchMedia('(prefers-reduced-motion: reduce)');
  const fineMq = matchMedia('(hover: hover) and (pointer: fine)');
  let reduced = motionMq.matches;
  let displayDelay = Number(delay.value);
  let targetDelay = displayDelay;
  let hoverS = null;
  let rafId = 0, lastFrameMs = 0, animTime = 0;

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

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

  function findHoveredWindow(s) {
    if (!a || s == null) return null;
    let best = null, bestDist = Infinity;
    for (const w of a.event) {
      if (s >= w.startS && s <= w.endS) {
        const dist = Math.abs((w.startS + w.endS) * 0.5 - s);
        if (dist < bestDist) { bestDist = dist; best = w; }
      }
    }
    return best;
  }

  function drawIdle(g, W, H) {
    const compact = W < 460;
    const left = compact ? 48 : 60, right = 14, top = 10, strip = 26, axis = 22;
    const pw = Math.max(40, W - left - right), ph = Math.max(40, H - top - strip - axis);
    const chH = ph / 4;

    // Faint clinical vertical gridlines
    g.strokeStyle = 'rgba(178, 189, 200, 0.08)';
    g.lineWidth = 1;
    const cols = compact ? 4 : 8;
    for (let i = 0; i <= cols; i++) {
      const gx = left + (pw * i) / cols;
      g.beginPath(); g.moveTo(gx, top); g.lineTo(gx, top + ph); g.stroke();
    }

    // 4-channel baselines and faint labels
    for (let k = 0; k < 4; k++) {
      const mid = top + chH * (k + 0.5);
      g.strokeStyle = 'rgba(178, 189, 200, 0.1)';
      g.beginPath(); g.moveTo(left, mid); g.lineTo(left + pw, mid); g.stroke();
      g.fillStyle = 'rgba(178, 189, 200, 0.48)';
      g.font = `${compact ? 10 : 11}px ui-monospace, Consolas, monospace`;
      g.fillText(CHANNELS[k], 6, mid + 4);
    }

    // Gentle copper sweep bar (frozen when reduced-motion or offscreen)
    const sweepU = reduced || !visible ? 0.34 : (animTime / 4.4) % 1;
    const sx = left + sweepU * pw;
    g.save();
    g.beginPath();
    g.rect(left, top, pw, ph);
    g.clip();
    const grad = g.createLinearGradient(sx - 56, 0, sx, 0);
    grad.addColorStop(0, 'rgba(192, 118, 74, 0)');
    grad.addColorStop(1, 'rgba(192, 118, 74, 0.16)');
    g.fillStyle = grad;
    g.fillRect(sx - 56, top, 56, ph);
    g.strokeStyle = 'rgba(192, 118, 74, 0.55)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(sx, top); g.lineTo(sx, top + ph); g.stroke();
    g.restore();

    // Crisp prompt text with subtle dark pill backing
    const prompt = compact
      ? 'Load CHB-MIT replay to inspect 4 channels.'
      : 'Press “Load CHB-MIT EEG replay” to inspect the 4-channel recording.';
    g.font = `${compact ? 12 : 13.5}px system-ui, sans-serif`;
    const tw = g.measureText(prompt).width;
    const boxW = Math.min(pw - 12, tw + 24);
    const bx = left + Math.max(6, (pw - boxW) * 0.5);
    const by = top + ph * 0.5 - 15;
    g.fillStyle = 'rgba(11, 15, 20, 0.86)';
    g.strokeStyle = 'rgba(178, 189, 200, 0.2)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(bx, by, boxW, 30, 6);
    g.fill();
    g.stroke();
    g.fillStyle = '#dce6f0';
    g.fillText(prompt, bx + 12, by + 19, boxW - 24);
  }

  function draw() {
    if (!cw || !ch) return;
    const g = cv.getContext('2d');
    g.setTransform(cdpr, 0, 0, cdpr, 0, 0);
    const W = cw, H = ch;
    g.fillStyle = '#0b0f14'; g.fillRect(0, 0, W, H);
    if (!a) {
      drawIdle(g, W, H);
      return;
    }

    const compact = W < 460;
    const left = compact ? 48 : 60, right = 14, top = 10, strip = 26, axis = 22;
    const pw = W - left - right, ph = H - top - strip - axis;
    const total = a.event[a.event.length - 1].endS;
    const tx = (s) => left + (s / total) * pw;
    const from = a.seizureEndS + displayDelay;
    const horizonS = a.seizureEndS + RULE.trainedUpToSeconds;

    // Subtle clinical vertical gridlines
    g.lineWidth = 1;
    for (let s = 0; s <= total; s += 30) {
      const gx = tx(s);
      g.strokeStyle = s % 60 === 0 ? 'rgba(178, 189, 200, 0.12)' : 'rgba(178, 189, 200, 0.06)';
      g.beginPath(); g.moveTo(gx, top); g.lineTo(gx, top + ph); g.stroke();
    }

    // Seizure span + active 120s scoring span
    g.fillStyle = 'rgba(180,88,79,0.26)';
    g.fillRect(tx(a.seizureStartS), top, tx(a.seizureEndS) - tx(a.seizureStartS), ph);
    const winStart = Math.min(total, from), winEnd = Math.min(total, from + RULE.spanSeconds);
    if (winEnd > winStart) {
      g.fillStyle = 'rgba(192,118,74,0.16)';
      g.fillRect(tx(winStart), top, tx(winEnd) - tx(winStart), ph + strip);
    }

    // 5-minute trained limit line
    if (horizonS <= total) {
      g.save();
      g.strokeStyle = '#dfb04f';
      g.lineWidth = 1.5;
      g.setLineDash([4, 4]);
      const hx = tx(horizonS);
      g.beginPath(); g.moveTo(hx, top); g.lineTo(hx, top + ph + strip); g.stroke();
      g.restore();
    }

    // Hovered 4 s window highlight behind traces
    const hovWin = fineMq.matches && hoverS !== null ? findHoveredWindow(hoverS) : null;
    if (hovWin) {
      const hx0 = tx(hovWin.startS), hx1 = tx(hovWin.endS);
      g.fillStyle = hovWin.flag ? 'rgba(192, 118, 74, 0.14)' : 'rgba(243, 240, 232, 0.07)';
      g.fillRect(hx0, top, hx1 - hx0, ph);
    }

    // 4 EEG channels with subtle alternating hemisphere tinting (left 0,1; right 2,3)
    const e = envelope(Math.max(50, Math.floor(pw)));
    const chH = ph / 4;
    g.lineWidth = 1;
    e.forEach((c, k) => {
      const mid = top + chH * (k + 0.5), scale = (chH * 0.46) / 220;
      g.strokeStyle = 'rgba(178, 189, 200, 0.06)';
      g.beginPath(); g.moveTo(left, mid); g.lineTo(left + pw, mid); g.stroke();

      g.strokeStyle = k < 2 ? '#dce6f0' : '#efe2d2';
      g.beginPath();
      for (let x = 0; x < c.lo.length; x++) {
        g.moveTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.hi[x] * scale)));
        g.lineTo(left + x + 0.5, mid - Math.max(-chH * 0.48, Math.min(chH * 0.48, c.lo[x] * scale)));
      }
      g.stroke();
      g.fillStyle = k < 2 ? '#b8c8d8' : '#d2c2ae';
      g.font = `${compact ? 10 : 11}px ui-monospace, Consolas, monospace`;
      g.fillText(CHANNELS[k], 6, mid + 4);
    });

    // Flagged windows strip
    a.event.forEach((w) => {
      if (!w.flag) return;
      g.fillStyle = w.startS >= from && w.endS <= from + RULE.spanSeconds ? '#c0764a' : 'rgba(192,118,74,0.45)';
      g.fillRect(tx(w.startS), top + ph + 5, Math.max(1, tx(w.endS) - tx(w.startS) - 0.5), strip - 10);
    });
    if (hovWin) {
      const hx0 = tx(hovWin.startS), hx1 = tx(hovWin.endS);
      g.strokeStyle = hovWin.flag ? '#e6a57e' : 'rgba(243, 240, 232, 0.55)';
      g.lineWidth = 1.25;
      g.strokeRect(hx0 + 0.5, top + ph + 4.5, Math.max(2, hx1 - hx0 - 1), strip - 9);
    }
    g.fillStyle = '#b2bdc8';
    g.font = `${compact ? 10 : 11}px system-ui, sans-serif`;
    g.fillText('flagged', 6, top + ph + strip - 8);

    // Compact dark-backed amber pill when 5-min limit falls past the clip end
    if (horizonS > total && !compact) {
      const noteText = `5-min limit: ${horizonS} s >`;
      g.font = '600 10px ui-monospace, Consolas, monospace';
      const padX = 7;
      const bw = g.measureText(noteText).width + padX * 2;
      const bh = Math.max(16, strip - 8);
      const bx = W - right - 2 - bw;
      const by = top + ph + 4;
      g.fillStyle = 'rgba(11, 15, 20, 0.92)';
      g.strokeStyle = 'rgba(223, 176, 79, 0.55)';
      g.lineWidth = 1;
      g.beginPath(); g.roundRect(bx, by, bw, bh, 4); g.fill(); g.stroke();
      g.fillStyle = '#dfb04f';
      g.fillText(noteText, bx + padX, by + bh * 0.5 + 3.5);
    }

    // Subtle animated replay playhead sweeping across active 120 s scoring window
    if (visible && !reduced && winEnd > winStart) {
      const playU = (animTime / 8.5) % 1;
      const playX = tx(winStart + playU * (winEnd - winStart));
      g.fillStyle = 'rgba(192, 118, 74, 0.14)';
      g.fillRect(playX - 3, top, 6, ph + strip);
      g.strokeStyle = 'rgba(224, 162, 124, 0.72)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(playX, top); g.lineTo(playX, top + ph + strip); g.stroke();
      g.fillStyle = '#e0a27c';
      g.beginPath(); g.arc(playX, top + 3, 2.2, 0, Math.PI * 2); g.fill();
    }

    // Fine-pointer hover crosshair & compact readout badge
    if (fineMq.matches && hoverS !== null) {
      const cx = tx(hoverS);
      g.strokeStyle = 'rgba(243, 240, 232, 0.65)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(cx, top); g.lineTo(cx, top + ph + strip); g.stroke();

      const badgeText = `${Math.round(hoverS)} s · ${hovWin?.flag ? 'flagged' : 'quiet'}`;
      g.font = '600 11px ui-monospace, Consolas, monospace';
      const padX = 8, bw = g.measureText(badgeText).width + padX * 2, bh = 20;
      const bx = W - right - bw - 4, by = top + 4;
      g.fillStyle = 'rgba(11, 15, 20, 0.92)';
      g.strokeStyle = hovWin?.flag ? 'rgba(192, 118, 74, 0.8)' : 'rgba(178, 189, 200, 0.4)';
      g.lineWidth = 1;
      g.beginPath(); g.roundRect(bx, by, bw, bh, 4); g.fill(); g.stroke();
      g.fillStyle = hovWin?.flag ? '#e8b393' : '#dce6f0';
      g.fillText(badgeText, bx + padX, by + 13.5);
    }

    g.fillStyle = '#b2bdc8';
    g.font = `${compact ? 10 : 11}px system-ui, sans-serif`;
    const step = compact ? 120 : 60;
    const minX = left;
    let prevRight = -Infinity;
    for (let s = 0; s <= total; s += step) {
      const label = `${s} s`;
      const lw = g.measureText(label).width;
      const maxX = Math.max(minX, W - right - lw);
      const lx = clamp(tx(s) - (s === 0 ? 0 : lw * 0.5), minX, maxX);
      if (lx < prevRight + 8) continue;
      g.fillText(label, lx, H - 5);
      prevRight = lx + lw;
    }
  }

  function stepFrame(nowMs) {
    rafId = 0;
    if (!visible || reduced) { lastFrameMs = 0; return; }
    const dt = lastFrameMs ? Math.min(0.1, (nowMs - lastFrameMs) / 1000) : 1 / 60;
    lastFrameMs = nowMs;
    animTime += dt;

    if (Math.abs(targetDelay - displayDelay) > 0.05) {
      displayDelay += (targetDelay - displayDelay) * (1 - Math.exp(-dt / 0.055));
    } else {
      displayDelay = targetDelay;
    }

    draw();
    rafId = requestAnimationFrame(stepFrame);
  }

  function syncLoop() {
    if (visible && !reduced) {
      if (!rafId) { lastFrameMs = 0; rafId = requestAnimationFrame(stepFrame); }
    } else {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      lastFrameMs = 0;
      displayDelay = targetDelay;
      draw();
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

  delay.addEventListener('input', () => {
    targetDelay = Number(delay.value);
    displayDelay = targetDelay;
    delayOut.textContent = `${delay.value} s`;
    showDecision();
  });
  presets.forEach((btn) => btn.addEventListener('click', () => {
    delay.value = btn.dataset.delay;
    targetDelay = Number(delay.value);
    if (reduced || !visible) displayDelay = targetDelay;
    delayOut.textContent = `${delay.value} s`;
    showDecision();
  }));

  cv.addEventListener('pointermove', (e) => {
    if (!fineMq.matches || !a || !cw || !ch) return;
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const compact = cw < 460;
    const left = compact ? 48 : 60, right = 14, top = 10, strip = 26, axis = 22;
    const pw = cw - left - right, ph = ch - top - strip - axis;
    if (mx >= left && mx <= left + pw && my >= top && my <= top + ph + strip) {
      const total = a.event[a.event.length - 1].endS;
      hoverS = clamp(((mx - left) / pw) * total, 0, total);
    } else {
      hoverS = null;
    }
    if (!rafId) draw();
  });
  cv.addEventListener('pointerleave', () => {
    if (hoverS === null) return;
    hoverS = null;
    if (!rafId) draw();
  });

  motionMq.addEventListener('change', () => {
    reduced = motionMq.matches;
    syncLoop();
  });
  fineMq.addEventListener('change', () => {
    if (!fineMq.matches && hoverS !== null) { hoverS = null; if (!rafId) draw(); }
  });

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
  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    syncLoop();
  }, { threshold: 0.02 }).observe(cv);
  resizeCanvas();
  syncPresetButtons();
  window.__eeg = { get analysis() { return a; } };
}
