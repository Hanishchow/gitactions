/** Draws the replayed EEG (four channels) with the seizure, the model's flagged windows and the decision span. */
import type { DemoEeg, EegAnalysis } from './eegPipeline.ts';
import { DECISION_SPAN_S } from './eegPipeline.ts';

const BONE = '#e8e3d6';
const COPPER = '#c0764a';
const INK = '#0b0f14';

export interface DrawOptions {
  which: 'baseline' | 'event';
  decoded: { baseline: number[][]; event: number[][] };
  demo: DemoEeg;
  analysis: EegAnalysis | null;
  headbandOnAfterS: number;
}

export function drawEeg(canvas: HTMLCanvasElement, o: DrawOptions): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(200, Math.round(rect.width));
  const h = Math.max(160, Math.round(rect.height));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, w, h);

  const x = o.which === 'event' ? o.decoded.event : o.decoded.baseline;
  const fs = o.demo.fs;
  const seconds = (x[0]?.length ?? 0) / fs;
  if (!seconds) return;
  const left = 64;
  const right = w - 10;
  const top = 8;
  const stripH = o.which === 'event' && o.analysis ? 14 : 0;
  const axisH = 22;
  const rowH = (h - top - stripH - axisH) / x.length;
  const sx = (t: number) => left + ((right - left) * t) / seconds;

  // seizure and decision span behind the traces
  if (o.which === 'event') {
    ctx.fillStyle = 'rgba(181,82,74,0.18)';
    ctx.fillRect(sx(o.demo.event.seizure_start_s), top, sx(o.demo.event.seizure_end_s) - sx(o.demo.event.seizure_start_s), h - top - axisH);
    const from = o.demo.event.seizure_end_s + o.headbandOnAfterS;
    ctx.fillStyle = 'rgba(192,118,74,0.12)';
    ctx.fillRect(sx(from), top, sx(Math.min(seconds, from + DECISION_SPAN_S)) - sx(from), h - top - axisH);
  }

  ctx.font = '12px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  x.forEach((ch, c) => {
    const cy = top + rowH * (c + 0.5);
    ctx.fillStyle = 'rgba(232,227,214,0.7)';
    ctx.textAlign = 'left';
    ctx.fillText(o.demo.channels[c] ?? `ch ${c + 1}`, 6, cy);
    // robust scale: 3.5 times the 90th percentile of |value| on a stride, so calm stretches stay readable and the seizure clips
    const sample: number[] = [];
    for (let i = 0; i < ch.length; i += 97) sample.push(Math.abs(ch[i]!));
    sample.sort((a, b) => a - b);
    const scale = Math.max(20, 3.5 * (sample[Math.floor(sample.length * 0.9)] ?? 30));
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    const cols = Math.floor(right - left);
    for (let px = 0; px < cols; px++) {
      const i0 = Math.floor((px / cols) * ch.length);
      const i1 = Math.max(i0 + 1, Math.floor(((px + 1) / cols) * ch.length));
      let mn = Infinity;
      let mx = -Infinity;
      for (let i = i0; i < i1; i++) {
        const v = ch[i]!;
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const clampY = (v: number) => cy - Math.max(-1, Math.min(1, v / scale)) * rowH * 0.45;
      ctx.moveTo(left + px + 0.5, clampY(mn));
      ctx.lineTo(left + px + 0.5, clampY(mx));
    }
    ctx.stroke();
  });

  // flagged windows
  if (o.which === 'event' && o.analysis) {
    const y = top + rowH * x.length + 2;
    for (const win of o.analysis.event) {
      ctx.fillStyle = win.flag ? COPPER : 'rgba(232,227,214,0.12)';
      ctx.fillRect(sx(win.startS), y, Math.max(1, sx(win.startS + 2) - sx(win.startS) - 0.5), stripH - 4);
    }
    ctx.fillStyle = 'rgba(232,227,214,0.7)';
    ctx.textAlign = 'left';
    ctx.fillText('flagged', 6, y + (stripH - 4) / 2);
  }

  // time axis
  ctx.strokeStyle = 'rgba(232,227,214,0.3)';
  ctx.fillStyle = 'rgba(232,227,214,0.7)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const step = seconds > 300 ? 60 : 30;
  for (let t = 0; t <= seconds; t += step) {
    ctx.beginPath();
    ctx.moveTo(sx(t) + 0.5, h - axisH);
    ctx.lineTo(sx(t) + 0.5, h - axisH + 4);
    ctx.stroke();
    ctx.fillText(`${t} s`, sx(t), h - axisH + 6);
  }
}
