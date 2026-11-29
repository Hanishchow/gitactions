// Drug-safety lights for an example lab report, straight from the engine (vendor/engine/genes.js = engine/genes.js).
// The lab classifies variants; this only looks them up. No flag never means safe, and the page says so.
import { $, h, mount, doiLink } from './lib/dom.js';
import { drugLights, unusedVariants } from '../vendor/engine/genes.js';
import { GENES } from './content.js';

const WORD = { red: 'RED: avoid', amber: 'AMBER: caution', green: 'GREEN: no flag' };
const ORDER = { red: 0, amber: 1, green: 2 };
const UNUSED = {
  not_usable_class: 'A variant of uncertain significance never flags a drug.',
  single_allele_recessive: 'A recessive gene needs two alleles to flag a drug.',
  no_matching_row: 'There is no row in the table for this gene.',
};

export function initGenes() {
  const box = $('genePresets'), out = $('geneOut');
  let current = GENES.presets[0].id;

  function render() {
    const preset = GENES.presets.find((p) => p.id === current);
    const lights = drugLights(preset.variants);
    const entries = Object.entries(lights).sort((x, y) => ORDER[x[1].light] - ORDER[y[1].light] || x[0].localeCompare(y[0]));
    const shown = entries.filter(([, v]) => v.light !== 'green' || v.matched);
    const quiet = entries.length - shown.length;
    const unused = unusedVariants(preset.variants);
    mount(out,
      shown.map(([drug, v]) => h('article', { class: 'drug', dataset: { light: v.light } },
        h('span', { class: 'word' }, WORD[v.light] + (v.favoured ? ' (favoured)' : '')),
        h('h3', {}, drug),
        v.reasons.map((r) => h('details', {},
          h('summary', {}, `${r.gene}: ${r.advice}`),
          h('p', {}, r.note),
          h('p', { class: 'cite' }, `${r.citation ?? ''}. Evidence: ${r.evidence}. `, [r.doi, ...(r.otherDois ?? [])].filter(Boolean).map((d, i) => [i ? ' ' : '', doiLink(d, `doi:${d}`)])),
        )),
      )),
      shown.length === 0 ? h('article', { class: 'drug', dataset: { light: 'green' } }, h('span', { class: 'word' }, 'No drug flagged'), h('h3', {}, 'No flag'), h('p', {}, 'No verified row matches this report. That does not mean any drug is safe.')) : null,
      unused.length ? h('article', { class: 'drug', dataset: { light: 'green' } }, h('span', { class: 'word' }, 'Reported, not used'), unused.map((u) => h('p', {}, `${u.variant.gene} (${u.variant.classification}): ${UNUSED[u.reason] ?? u.reason}`))) : null,
      quiet > 0 ? h('p', { class: 'muted small', style: 'grid-column:1/-1' }, `${quiet} other drug${quiet === 1 ? '' : 's'} in the table ${quiet === 1 ? 'has' : 'have'} no flag for this report. No flag does not mean safe.`) : null,
    );
    box.querySelectorAll('button').forEach((b) => { const on = b.dataset.id === current; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
  }

  mount(box, GENES.presets.map((p, i) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(p.id === current), tabindex: p.id === current ? 0 : -1, dataset: { id: p.id },
    onClick: () => { current = p.id; render(); },
    onKeydown: (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = GENES.presets[(i + (e.key === 'ArrowRight' ? 1 : GENES.presets.length - 1)) % GENES.presets.length];
      current = next.id; render(); box.querySelector(`[data-id="${next.id}"]`).focus();
    },
  }, p.label)));
  render();
}
