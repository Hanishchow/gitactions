/**
 * The whole sequence is one number, progress 0..1. This file says what
 * happens in which part of it, so the website team can retime it in one place.
 */

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const mix = (a, b, t) => a + (b - a) * t;

export const PHASE = {
  neuronsIn: [0.0, 0.12], // neurons fade in
  cascade: [0.1, 0.76], // first neuron fires, activity spreads
  leads: [0.3, 0.4], // sensor leads appear
  dock: [0.38, 0.6], // pads travel in and touch the shell
  eegIn: [0.52, 0.6], // traces start to stream
  slowing: [0.78, 0.92], // traces slow and flatten (see eeg.js keyframes)
  chip: [0.93, 0.97], // result chip
  orbitDegrees: [-25, 15], // camera swing, 40 degrees in total
};

export const CAPTIONS = [
  [0.0, 'Spontaneous neural activity inside a transparent cortex'],
  [0.1, 'One neuron fires and the activity spreads'],
  [0.38, 'Two sensor pads dock on the temples'],
  [0.6, 'Replayed example: rhythmic burst across four channels'],
  [0.78, 'After the event the traces slow and flatten'],
  [0.93, 'Example result'],
];

export const captionAt = (p) => {
  let text = CAPTIONS[0][1];
  for (const [from, label] of CAPTIONS) if (p >= from) text = label;
  return text;
};
