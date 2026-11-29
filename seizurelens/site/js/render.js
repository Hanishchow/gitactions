// Fills the page's static, source-backed blocks from content.js: statistics, the pipeline diagram, the progress timeline,
// the limits and the source list. The copy lives in content.js so it can be checked in one place.
import { $, h, mount, doiLink } from './lib/dom.js';
import * as C from './content.js';

export function renderStatic() {
  mount($('stats'), C.STATS.map((s) =>
    h('article', { class: 'stat' },
      h('div', { class: 'stat-value' }, s.value),
      h('div', { class: 'stat-label' }, s.label),
      h('p', { class: 'stat-detail' }, s.detail),
      h('p', { class: 'stat-src' }, `${s.cite} · `, doiLink(s.doi)),
    )));

  const P = C.PIPELINE;
  mount($('pipeline'),
    h('div', { class: 'pipe-col' }, P.inputs.map((n) => h('div', { class: `node${n.id === 'eeg' ? ' node--exp' : ''}` }, h('strong', {}, n.title), h('span', {}, n.body)))),
    h('div', { class: 'link', 'aria-hidden': 'true' }),
    h('div', { class: 'node node--ledger' }, h('strong', {}, P.ledger.title), h('span', {}, P.ledger.body)),
    h('div', { class: 'link', 'aria-hidden': 'true' }),
    h('div', { class: 'pipe-col' }, P.outputs.map((o) => h('div', { class: 'node node--out' }, h('strong', {}, o)))),
  );

  mount($('progressList'), C.PROGRESS.map((p) =>
    h('li', { class: 'tl', dataset: { state: p.state } },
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
  mount($('eegFacts'), C.EEG.facts.map((f) => h('div', { class: 'fact' }, h('div', { class: 'fact-value' }, f.value), h('div', { class: 'fact-label' }, f.label), h('p', { class: 'fact-detail' }, f.detail))));
}
