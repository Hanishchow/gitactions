// Interactive Hospital EMU Video + Synchronized 4-Channel EEG Monitor Canvas (#exCanvas).
// Renders an infrared clinical ward camera view with live facial/pose tracking calipers on top
// and a synchronized 4-channel EEG telemetry strip below, driven by the active predefined case.

import { CHANNELS } from '../vendor/engine/eeg_features.js';

export function createEmuPlayer({ canvas, onTimeUpdate } = {}) {
  let activeCase = null;
  let playing = true;
  let showOverlay = true;
  let analysing = false;
  let playTime = 18;
  let lastMs = 0;
  let rafId = 0;
  let visible = false;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let hoverT = null;

  const motionMq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener() {} };
  const fineMq = typeof matchMedia === 'function' ? matchMedia('(hover: hover) and (pointer: fine)') : { matches: true, addEventListener() {} };
  let reduced = Boolean(motionMq.matches);
  if (reduced) playing = false;

  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  function dur() {
    return activeCase?.videoMeta?.durationS || 90;
  }

  function resize() {
    if (!canvas) return;
    const r = canvas.getBoundingClientRect();
    const nw = Math.round(r.width);
    const nh = Math.round(r.height);
    const ndpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!nw || !nh) return;
    if (nw === w && nh === h && ndpr === dpr) return;
    w = nw;
    h = nh;
    dpr = ndpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    draw();
  }

  function phaseInfo(t) {
    const start = activeCase?.eegMeta?.seizureStartS ?? 12;
    const end = activeCase?.eegMeta?.seizureEndS ?? Math.max(start + 20, dur() - 16);
    if (t < start) return { label: 'PRE-EVENT BASELINE', kind: 'baseline', active: false, postIctal: false };
    if (t <= end) return { label: 'ICTAL / MOTOR EVENT', kind: 'ictal', active: true, postIctal: false };
    return { label: 'POST-ICTAL PHASE', kind: 'post', active: false, postIctal: true };
  }

  // Deterministic pseudo-EEG signal shaped to match each clinical case's ictal & post-ictal physiology
  function eegSample(chIdx, tSec, caseId, startS, endS) {
    const ph = chIdx * 1.15;
    if (tSec >= startS && tSec <= endS) {
      if (caseId === 'epileptic_gtc') {
        const recruit = Math.sin(tSec * 24 + ph) * 0.55 + Math.sin(tSec * 41 + ph * 0.7) * 0.42;
        const burst = 0.75 + 0.25 * Math.sin(tSec * 3.4 * Math.PI * 2);
        return clamp(recruit * burst, -1, 1);
      }
      // PNES or mixed: movement artifact bursts on top of preserved background
      const inBurst = Math.sin(tSec * 0.28 + 0.4) > -0.15;
      const muscle = inBurst ? Math.sin(tSec * 31 + ph) * 0.35 : 0;
      const alpha = Math.sin(tSec * 9.8 * Math.PI * 2 + ph) * 0.24;
      return clamp(alpha + muscle, -1, 1);
    }
    if (tSec > endS) {
      if (caseId === 'epileptic_gtc') {
        const dt = tSec - endS;
        if (dt < 5.5) {
          // Transient PGES suppression
          return Math.sin(tSec * 6 + ph) * 0.05;
        }
        // High-amplitude 1.8 Hz rhythmic delta slowing
        return clamp(Math.sin(tSec * 1.8 * Math.PI * 2 + ph) * 0.74 + Math.sin(tSec * 3.1 + ph) * 0.16, -1, 1);
      }
      if (caseId === 'conflict_mixed') {
        // Moderate 4.9 Hz theta shift
        return clamp(Math.sin(tSec * 4.9 * Math.PI * 2 + ph) * 0.44 + Math.sin(tSec * 2.1 + ph) * 0.2, -1, 1);
      }
      // Preserved 9.8 Hz posterior-dominant alpha
      return clamp(Math.sin(tSec * 9.8 * Math.PI * 2 + ph) * 0.26 + Math.sin(tSec * 15 + ph) * 0.08, -1, 1);
    }
    // Calm baseline
    return clamp(Math.sin(tSec * 9.6 * Math.PI * 2 + ph) * 0.22 + Math.sin(tSec * 4.2 + ph) * 0.08, -1, 1);
  }

  function draw() {
    if (!canvas || !w || !h) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const total = dur();
    const t = clamp(hoverT !== null ? hoverT : playTime, 0, total);
    drawScene(g, w, h, dpr, t, activeCase, analysing);
  }

  function drawScene(g, W, H, targetDpr, tSec, c, isScanning) {
    g.setTransform(targetDpr, 0, 0, targetDpr, 0, 0);

    const total = c?.videoMeta?.durationS || 90;
    const t = clamp(tSec, 0, total);
    const cid = c?.id ?? 'epileptic_gtc';
    const startS = c?.eegMeta?.seizureStartS ?? 12;
    const endS = c?.eegMeta?.seizureEndS ?? Math.max(startS + 20, total - 16);
    const ph = t < startS
      ? { label: 'PRE-EVENT BASELINE', kind: 'baseline', active: false, postIctal: false }
      : t <= endS
        ? { label: 'ICTAL / MOTOR EVENT', kind: 'ictal', active: true, postIctal: false }
        : { label: 'POST-ICTAL PHASE', kind: 'post', active: false, postIctal: true };

    // Background
    g.fillStyle = '#090d12';
    g.fillRect(0, 0, W, H);

    const videoH = Math.round(H * 0.62);
    const eegTop = videoH + 2;
    const eegH = H - eegTop - 4;

    // ------------------------------------------------------------------ TOP: IR Ward Video Frame
    const vGrad = g.createRadialGradient(W * 0.5, videoH * 0.52, 16, W * 0.5, videoH * 0.52, W * 0.56);
    vGrad.addColorStop(0, '#18222e');
    vGrad.addColorStop(0.65, '#0f161f');
    vGrad.addColorStop(1, '#080c11');
    g.fillStyle = vGrad;
    g.fillRect(0, 0, W, videoH);

    // Subtle IR scanlines
    g.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let y = 0; y < videoH; y += 4) g.fillRect(0, y, W, 1);

    // Hospital bed frame silhouette
    const cx = W * 0.5;
    const cy = videoH * 0.56;
    g.strokeStyle = 'rgba(134, 162, 189, 0.16)';
    g.lineWidth = 1.25;
    g.beginPath();
    g.roundRect(cx - 108, 28, 216, videoH - 36, 14);
    g.stroke();

    // Pillow
    g.fillStyle = 'rgba(178, 189, 200, 0.08)';
    g.beginPath();
    g.roundRect(cx - 58, 36, 116, 54, 10);
    g.fill();

    // Patient motion kinematics synced to phase & case physiology
    const inIctal = ph.active;
    const isPnesLike = cid === 'pnes_prolonged' || cid === 'conflict_mixed';
    const burstActive = !isPnesLike || Math.sin(t * 0.28 + 0.4) > -0.15;

    let headYawDeg = 0;
    if (inIctal) {
      if (cid === 'epileptic_gtc') headYawDeg = 14 + Math.sin(t * 2.2) * 2;
      else if (burstActive) headYawDeg = Math.sin(t * (c?.videoMetrics?.headYawHz ?? 1.6) * Math.PI * 2) * 28;
    }
    const headShiftX = (headYawDeg / 35) * 11;

    // Clonic / asynchronous arm displacement
    let leftArmDy = 0;
    let rightArmDy = 0;
    if (inIctal && burstActive) {
      if (cid === 'epileptic_gtc') {
        const j = Math.sin(t * 21) * 7;
        leftArmDy = j;
        rightArmDy = j;
      } else {
        leftArmDy = Math.sin(t * 9.5) * 14;
        rightArmDy = Math.cos(t * 6.8 + 1.1) * 14;
      }
    }

    // Patient torso + shoulders
    g.fillStyle = 'rgba(220, 230, 240, 0.12)';
    g.strokeStyle = 'rgba(220, 230, 240, 0.34)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(cx - 50, cy - 16, 100, videoH - cy + 12, 22);
    g.fill();
    g.stroke();

    // Arms
    const lShoulder = [cx - 48, cy - 2];
    const rShoulder = [cx + 48, cy - 2];
    const lWrist = [cx - 72, cy + 44 + leftArmDy];
    const rWrist = [cx + 72, cy + 44 + rightArmDy];
    g.strokeStyle = 'rgba(220, 230, 240, 0.38)';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(lShoulder[0], lShoulder[1]);
    g.lineTo(cx - 68, cy + 20 + leftArmDy * 0.5);
    g.lineTo(lWrist[0], lWrist[1]);
    g.moveTo(rShoulder[0], rShoulder[1]);
    g.lineTo(cx + 68, cy + 20 + rightArmDy * 0.5);
    g.lineTo(rWrist[0], rWrist[1]);
    g.stroke();

    // Head
    const hx = cx + headShiftX;
    const hy = cy - 42;
    g.fillStyle = 'rgba(220, 230, 240, 0.16)';
    g.strokeStyle = 'rgba(243, 240, 232, 0.5)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.ellipse(hx, hy, 22, 27, (headYawDeg * Math.PI) / 180 * 0.35, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // Eyes (open in GTC, tightly closed in PNES/conflict during ictal phase)
    const eyesClosedNow = inIctal ? Boolean(c?.observations?.eyes_closed) : false;
    g.strokeStyle = eyesClosedNow ? '#86a2bd' : '#c0764a';
    g.fillStyle = '#f3f0e8';
    g.lineWidth = 1.6;
    for (const side of [-8, 8]) {
      if (eyesClosedNow) {
        g.beginPath();
        g.moveTo(hx + side - 4, hy - 3);
        g.quadraticCurveTo(hx + side, hy - 0.5, hx + side + 4, hy - 3);
        g.stroke();
      } else {
        g.beginPath();
        g.ellipse(hx + side, hy - 3, 3.8, 2.3, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // ------------------------------------------------------------------ MediaPipe / Vision-TCN Landmark Overlay
    if (showOverlay) {
      // Face bounding box + corner reticles
      g.strokeStyle = ph.active ? 'rgba(192, 118, 74, 0.85)' : 'rgba(134, 162, 189, 0.72)';
      g.lineWidth = 1.2;
      const bx = hx - 30;
      const by = hy - 33;
      const bw = 60;
      const bh = 66;
      const arm = 9;
      g.beginPath();
      g.moveTo(bx, by + arm); g.lineTo(bx, by); g.lineTo(bx + arm, by);
      g.moveTo(bx + bw - arm, by); g.lineTo(bx + bw, by); g.lineTo(bx + bw, by + arm);
      g.moveTo(bx, by + bh - arm); g.lineTo(bx, by + bh); g.lineTo(bx + arm, by + bh);
      g.moveTo(bx + bw - arm, by + bh); g.lineTo(bx + bw, by + bh); g.lineTo(bx + bw, by + bh - arm);
      g.stroke();

      // Pose skeleton overlay
      g.strokeStyle = 'rgba(134, 162, 189, 0.78)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(lShoulder[0], lShoulder[1]); g.lineTo(rShoulder[0], rShoulder[1]);
      g.moveTo(lShoulder[0], lShoulder[1]); g.lineTo(cx - 68, cy + 20 + leftArmDy * 0.5); g.lineTo(lWrist[0], lWrist[1]);
      g.moveTo(rShoulder[0], rShoulder[1]); g.lineTo(cx + 68, cy + 20 + rightArmDy * 0.5); g.lineTo(rWrist[0], rWrist[1]);
      g.stroke();

      for (const [px, py] of [lShoulder, rShoulder, lWrist, rWrist]) {
        g.fillStyle = ph.active ? '#c0764a' : '#86a2bd';
        g.beginPath();
        g.arc(px, py, 3.3, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Backend active scanline sweep
    if (isScanning) {
      const scanU = ((performance.now() / 900) % 1);
      const sy = scanU * videoH;
      const sGrad = g.createLinearGradient(0, sy - 22, 0, sy + 2);
      sGrad.addColorStop(0, 'rgba(192, 118, 74, 0)');
      sGrad.addColorStop(1, 'rgba(192, 118, 74, 0.28)');
      g.fillStyle = sGrad;
      g.fillRect(0, Math.max(0, sy - 22), W, 24);
      g.strokeStyle = '#e0a27c';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, sy);
      g.lineTo(W, sy);
      g.stroke();
    }

    // OSD Top-left camera badge + phase pill
    g.font = '600 10.5px ui-monospace, Consolas, monospace';
    const camText = `${c?.accession ?? 'EMU-CAM'} · 30 FPS · IR-1080P`;
    g.fillStyle = 'rgba(11, 15, 20, 0.8)';
    g.fillRect(10, 8, g.measureText(camText).width + 14, 20);
    g.fillStyle = '#dce6f0';
    g.fillText(camText, 17, 21.5);

    const phText = `${ph.label} · ${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    const phW = g.measureText(phText).width + 16;
    g.fillStyle = ph.active ? 'rgba(180, 88, 79, 0.88)' : ph.postIctal ? 'rgba(192, 118, 74, 0.85)' : 'rgba(53, 91, 125, 0.85)';
    g.beginPath();
    g.roundRect(W - phW - 10, 8, phW, 20, 4);
    g.fill();
    g.fillStyle = '#f3f0e8';
    g.fillText(phText, W - phW - 2, 21.5);

    // Bottom-left live telemetry HUD inside video pane
    if (showOverlay && c) {
      const earNow = eyesClosedNow ? 0.06 : c.videoMetrics.meanEar;
      const hud = `EAR ${earNow.toFixed(2)}  |  YAW ${c.videoMetrics.headYawHz.toFixed(1)} Hz  |  LIMB COH ${c.videoMetrics.limbCoherence.toFixed(2)}`;
      g.font = '600 10px ui-monospace, Consolas, monospace';
      const hw = g.measureText(hud).width + 14;
      g.fillStyle = 'rgba(11, 15, 20, 0.82)';
      g.fillRect(10, videoH - 26, hw, 18);
      g.fillStyle = '#b2bdc8';
      g.fillText(hud, 17, videoH - 13.5);
    }

    // ------------------------------------------------------------------ BOTTOM: Synchronized 4-Ch EEG Strip
    g.fillStyle = '#070a0e';
    g.fillRect(0, eegTop, W, eegH);
    g.strokeStyle = '#26313d';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, eegTop);
    g.lineTo(W, eegTop);
    g.stroke();

    const left = 54;
    const right = 10;
    const pw = Math.max(40, W - left - right);
    const chH = eegH / 4;
    const tx = (sec) => left + (sec / total) * pw;

    // Shaded ictal & post-ictal spans
    g.fillStyle = 'rgba(180, 88, 79, 0.2)';
    g.fillRect(tx(startS), eegTop, Math.max(2, tx(endS) - tx(startS)), eegH);
    if (endS < total) {
      g.fillStyle = 'rgba(192, 118, 74, 0.12)';
      g.fillRect(tx(endS), eegTop, tx(total) - tx(endS), eegH);
    }

    for (let k = 0; k < 4; k++) {
      const mid = eegTop + chH * (k + 0.5);
      g.fillStyle = k < 2 ? '#86a2bd' : '#c0764a';
      g.font = '600 9.5px ui-monospace, Consolas, monospace';
      g.fillText(CHANNELS[k], 6, mid + 3.5);

      g.strokeStyle = k < 2 ? '#dce6f0' : '#efe2d2';
      g.lineWidth = 1;
      g.beginPath();
      const samples = Math.min(260, Math.floor(pw));
      for (let i = 0; i <= samples; i++) {
        const sSec = (i / samples) * total;
        const val = eegSample(k, sSec, cid, startS, endS);
        const px = left + (i / samples) * pw;
        const py = mid - val * (chH * 0.42);
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }

    // Playhead vertical cursor across EEG strip
    const playX = tx(t);
    g.strokeStyle = '#e0a27c';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(playX, eegTop);
    g.lineTo(playX, eegTop + eegH);
    g.stroke();
  }

  function step(nowMs) {
    rafId = 0;
    const shouldTick = visible && (playing || analysing) && !reduced;
    if (!shouldTick) {
      lastMs = 0;
      return;
    }
    const dt = lastMs ? Math.min(0.1, (nowMs - lastMs) / 1000) : 1 / 60;
    lastMs = nowMs;
    if (playing) {
      playTime += dt * 4.5; // 4.5x speed clinical review scrub so a 90 s event completes cleanly in ~20 s
      if (playTime > dur()) playTime = 0;
      onTimeUpdate?.(playTime, dur());
    }
    draw();
    rafId = requestAnimationFrame(step);
  }

  function syncLoop() {
    if (visible && (playing || analysing) && !reduced) {
      if (!rafId) {
        lastMs = 0;
        rafId = requestAnimationFrame(step);
      }
    } else {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastMs = 0;
      draw();
    }
  }

  if (canvas) {
    if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(canvas);
    if (typeof IntersectionObserver === 'function') {
      new IntersectionObserver((entries) => {
        visible = entries.some((e) => e.isIntersecting);
        syncLoop();
      }, { threshold: 0.02 }).observe(canvas);
    }
    canvas.addEventListener('pointermove', (e) => {
      if (!fineMq.matches || !w || !h) return;
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const eegTop = Math.round(h * 0.62) + 2;
      const left = 54;
      const pw = Math.max(40, w - left - 10);
      if (my >= eegTop && mx >= left && mx <= left + pw) {
        hoverT = clamp(((mx - left) / pw) * dur(), 0, dur());
        draw();
      } else if (hoverT !== null) {
        hoverT = null;
        draw();
      }
    });
    canvas.addEventListener('pointerleave', () => {
      if (hoverT !== null) {
        hoverT = null;
        draw();
      }
    });
    canvas.addEventListener('click', (e) => {
      if (!w || !h) return;
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const eegTop = Math.round(h * 0.62) + 2;
      const left = 54;
      const pw = Math.max(40, w - left - 10);
      if (my >= eegTop && mx >= left && mx <= left + pw) {
        playTime = clamp(((mx - left) / pw) * dur(), 0, dur());
        onTimeUpdate?.(playTime, dur());
        draw();
      }
    });
  }

  motionMq.addEventListener?.('change', () => {
    reduced = Boolean(motionMq.matches);
    if (reduced) playing = false;
    syncLoop();
  });

  return {
    setCase(caseDef) {
      activeCase = caseDef;
      playTime = Math.min(dur(), (caseDef?.eegMeta?.seizureStartS ?? 12) + 8);
      onTimeUpdate?.(playTime, dur());
      resize();
      draw();
    },
    setPlaying(next) {
      playing = Boolean(next);
      syncLoop();
    },
    togglePlay() {
      playing = !playing;
      syncLoop();
      return playing;
    },
    seek(sec) {
      playTime = clamp(Number(sec) || 0, 0, dur());
      onTimeUpdate?.(playTime, dur());
      draw();
    },
    setOverlay(next) {
      showOverlay = Boolean(next);
      draw();
    },
    setAnalysing(next) {
      analysing = Boolean(next);
      syncLoop();
    },
    get playing() {
      return playing;
    },
    get time() {
      return playTime;
    },
    captureKeyframes(caseDef = activeCase) {
      const c = caseDef ?? activeCase;
      if (!c || typeof document === 'undefined') return [];
      const total = c.videoMeta?.durationS || 90;
      const specs = c.frameSpecs?.length
        ? c.frameSpecs
        : [
            { frac: 0.14, phase: 'Baseline', signObserved: 'Resting posture', metric: 'Baseline', confidence: '97.8%' },
            { frac: 0.48, phase: 'Peak Event', signObserved: c.videoMetrics?.eyeCall ?? 'Peak event', metric: `Limb Coh ${Number(c.videoMetrics?.limbCoherence ?? 0).toFixed(2)}`, confidence: '98.1%' },
            { frac: 0.86, phase: 'Post-Event', signObserved: c.eegAnalysis?.decisionLabel ?? 'Post-event check', metric: `DAR ${Number(c.eegAnalysis?.darRatio ?? 1).toFixed(2)}`, confidence: '97.9%' },
          ];
      const off = document.createElement('canvas');
      off.width = 480;
      off.height = 270;
      const octx = off.getContext('2d');
      if (!octx) return [];
      const prevOverlay = showOverlay;
      showOverlay = true;
      const out = specs.slice(0, 3).map((sp) => {
        const tSec = clamp(total * (sp.frac ?? 0.5), 0.5, total - 0.5);
        drawScene(octx, off.width, off.height, 1, tSec, c, false);
        const mm = String(Math.floor(tSec / 60)).padStart(2, '0');
        const ss = String(Math.floor(tSec % 60)).padStart(2, '0');
        return {
          timeLabel: `${mm}:${ss}`,
          phase: sp.phase,
          signObserved: sp.signObserved,
          metric: sp.metric,
          confidence: sp.confidence ?? '98.0%',
          dataUrl: off.toDataURL('image/jpeg', 0.84),
        };
      });
      showOverlay = prevOverlay;
      return out;
    },
    resize,
    draw,
  };
}
