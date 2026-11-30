// Fills the page's static, source-backed blocks from content.js: statistics, air-gapped pipeline diagram,
// progress timeline, limits and source list.
import { $, h, mount, doiLink } from './lib/dom.js';
import * as C from './content.js';

function svgEl(tag, attrs = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of children) if (c != null) el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

function buildPipelineSchematic() {
  const P = C.PIPELINE;
  const svg = svgEl('svg', { class: 'pipe-svg', viewBox: '0 0 1004 248', role: 'img', 'aria-label': 'Signal flow showing phone video and clinician prior feeding the evidence ledger, lab variants feeding the drug table, and headband EEG isolated behind a zero-weight barrier.' });

  const box = (x, y, w, ht, fill, stroke, dash) => {
    const r = svgEl('rect', { x, y, width: w, height: ht, rx: 10, fill, stroke, 'stroke-width': 1.5 });
    if (dash) r.setAttribute('stroke-dasharray', dash);
    return r;
  };
  const label = (x, y, text, fill, weight = 600, size = 14) => {
    const t = svgEl('text', { x, y, fill, 'font-size': size, 'font-weight': weight, 'font-family': 'system-ui, sans-serif' }, text);
    return t;
  };
  const dot = (cx, cy, fill) => svgEl('circle', { cx, cy, r: 3, fill });

  // Left inputs
  svg.append(
    box(24, 20, 240, 56, '#faf8f3', '#c0764a'),
    label(42, 44, 'Phone video signs', '#0f141b', 600, 14),
    label(42, 63, 'Rules run locally in browser', '#4f5964', 400, 12),

    box(24, 92, 240, 56, '#faf8f3', '#8f4920'),
    label(42, 116, 'Lab-reported variants', '#0f141b', 600, 14),
    label(42, 135, 'Gene + drug safety table', '#4f5964', 400, 12),

    box(24, 172, 240, 56, '#f0f4f8', '#355b7d', '5 4'),
    label(42, 196, 'Headband EEG (experimental)', '#0f141b', 600, 14),
    label(42, 215, 'Displayed only — 0.00 weight', '#355b7d', 600, 12),
  );

  // Conduits: Video -> Ledger, Variants -> Drug Table, EEG -> Isolation Barrier
  svg.append(
    svgEl('path', { class: 'pipe-flow pipe-flow--copper', d: 'M264 48 H366 V60 H424', fill: 'none', stroke: '#8f4920', 'stroke-width': 2 }),
    svgEl('path', { class: 'pipe-flow pipe-flow--steel', d: 'M264 120 H424', fill: 'none', stroke: '#355b7d', 'stroke-width': 1.8 }),
    svgEl('path', { class: 'pipe-flow pipe-flow--blocked', d: 'M264 200 H336', fill: 'none', stroke: '#355b7d', 'stroke-width': 1.8, 'stroke-dasharray': '5 4' }),
    svgEl('line', { class: 'pipe-barrier', x1: 340, y1: 178, x2: 340, y2: 222, stroke: '#a63a31', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    dot(264, 48, '#8f4920'),
    dot(424, 60, '#8f4920'),
    dot(264, 120, '#355b7d'),
    dot(424, 120, '#355b7d'),
    dot(264, 200, '#355b7d'),
    label(350, 196, '0.00 weight', '#a63a31', 600, 11),
    label(350, 211, 'Isolated', '#a63a31', 600, 11),
  );

  // Center processors
  svg.append(
    box(424, 22, 234, 74, '#faf8f3', '#8f4920'),
    label(440, 50, P.ledger.title, '#0f141b', 600, 16),
    label(440, 71, 'Prior × published likelihood ratios', '#4f5964', 400, 12),

    box(424, 108, 234, 54, '#faf8f3', '#355b7d'),
    label(440, 132, 'Pharmacogenomic lookup', '#0f141b', 600, 14),
    label(440, 150, 'Red / Amber / No-flag drug rules', '#4f5964', 400, 12),

    box(424, 174, 234, 52, '#f0f4f8', '#355b7d', '5 4'),
    label(440, 198, 'Separate EEG screen', '#0f141b', 600, 14),
    label(440, 215, 'Excluded from probability', '#355b7d', 400, 12),
  );

  // Outputs
  svg.append(
    svgEl('path', { class: 'pipe-flow pipe-flow--copper', d: 'M658 58 H708', fill: 'none', stroke: '#8f4920', 'stroke-width': 2 }),
    svgEl('path', { class: 'pipe-flow pipe-flow--steel', d: 'M658 135 H708', fill: 'none', stroke: '#355b7d', 'stroke-width': 1.8 }),
    dot(658, 58, '#8f4920'),
    dot(708, 58, '#8f4920'),
    dot(658, 135, '#355b7d'),
    dot(708, 135, '#355b7d'),
    box(708, 20, 272, 46, '#faf8f3', '#cbd2d9'),
    label(724, 47, P.outputs[0], '#0f141b', 600, 13),
    box(708, 74, 272, 46, '#faf8f3', '#cbd2d9'),
    label(724, 101, P.outputs[1], '#0f141b', 600, 13),
    box(708, 128, 272, 46, '#faf8f3', '#cbd2d9'),
    label(724, 155, P.outputs[2], '#0f141b', 600, 13),
    box(708, 182, 272, 46, '#faf8f3', '#cbd2d9'),
    label(724, 209, P.outputs[3], '#0f141b', 600, 13),
  );

  const cards = h('div', { class: 'pipe-cards' },
    h('div', { class: 'pipe-col' },
      P.inputs.map((n) => h('div', { class: `node${n.id === 'eeg' ? ' node--exp' : ''}` },
        h('strong', {}, n.title),
        h('span', {}, n.body),
        n.id === 'eeg' ? h('span', { class: 'node-tag' }, '0.00 weight · air-gapped') : null,
      )),
    ),
    h('div', { class: 'pipe-col' },
      h('div', { class: 'node node--ledger' }, h('strong', {}, P.ledger.title), h('span', {}, P.ledger.body)),
      h('div', { class: 'node node--exp' }, h('strong', {}, 'Separate EEG telemetry'), h('span', {}, 'Never feeds the Bayesian ledger.')),
    ),
    h('div', { class: 'pipe-col' },
      P.outputs.map((o) => h('div', { class: 'node' }, h('strong', {}, o))),
    ),
  );

  return h('div', { class: 'pipe-schematic' }, svg, cards);
}

export function renderStatic() {
  mount($('stats'), C.STATS.map((s) =>
    h('article', { class: 'stat', dataset: { reveal: '' } },
      h('div', { class: 'stat-value' }, s.value),
      h('div', { class: 'stat-label' }, s.label),
      h('p', { class: 'stat-detail' }, s.detail),
      h('p', { class: 'stat-src' }, `${s.cite} · `, doiLink(s.doi)),
    )));

  mount($('pipeline'), buildPipelineSchematic());

  mount($('progressList'), C.PROGRESS.map((p) =>
    h('li', { class: 'tl', dataset: { state: p.state, reveal: '' } },
      h('h3', {}, p.title),
      p.meta ? h('div', { class: 'meta-r' }, p.meta) : null,
      h('p', {}, p.body),
    )));

  mount($('neverList'), C.NEVER_CLAIM.map((t) => h('li', {}, t)));
  mount($('limitList'), C.HONEST_LIMITS.map((t) => h('li', {}, t)));
  mount($('sourceList'), C.SOURCES.map((s) => h('li', {}, h('span', {}, s.cite), h('small', {}, s.use), doiLink(s.doi, `doi:${s.doi}`))));
  mount($('creditList'), C.CREDITS.map((t) => h('li', {}, t)));

  $('footerLine').append(h('strong', {}, C.FOOTER_LINE));
  $('privacyLine').textContent = C.PRIVACY_LINE;
  $('eegLede').textContent = C.EEG.lede;
  $('eegCaption').textContent = C.EEG.caption;
  $('eegLabel').textContent = C.EEG.label;
  $('geneNoteStrong').textContent = C.GENES.note;
  mount($('eegFacts'), C.EEG.facts.map((f) => h('div', { class: 'fact', dataset: { reveal: '' } }, h('div', { class: 'fact-value' }, f.value), h('div', { class: 'fact-label' }, f.label), h('p', { class: 'fact-detail' }, f.detail))));
}
