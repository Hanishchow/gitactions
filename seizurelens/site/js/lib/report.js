// The print-ready report for the workbench, built as an HTML string from the same view the page shows, so the two
// cannot disagree. Everything inserted is escaped. The page prints it through a print stylesheet (see site.css).
import { esc, lrText, lrInterval, pct, doiUrl, findDois, TEST_LABEL } from './format.js';
import { DISCLAIMER_LINE, ESTIMATE_LINE } from './disclaimers.js';
import { NEVER_CLAIM, EXAMPLE_BADGE, GENES } from '../content.js';

const FAVOURS = { pnes: 'a non-epileptic event', epileptic: 'an epileptic event' };
const LIGHT_WORD = { red: 'RED: avoid', amber: 'AMBER: caution', green: 'GREEN: no flag' };

/** @param {{view:any, generated?:string, genetics?:{presetLabel:string, lights:Record<string,any>, unused:Array<any>}}} input */
export function buildReportHtml({ view, generated, genetics }) {
  const r = view.result;
  const example = view.state.source === 'example';
  const hasEvidence = r.contributions.length > 0;
  const rows = r.contributions
    .map((c) => {
      const present = view.observations[c.id];
      const { lo, hi } = lrInterval(c);
      return `<tr><td>${esc(c.label)}</td><td>${present ? 'present' : 'absent'}</td><td>x${lrText(c.lr)} <span class="muted">(illustrative model range ${lrText(lo)} to ${lrText(hi)})</span></td><td>${esc(c.source)}</td></tr>`;
    })
    .join('');
  const chips = r.qualitative
    .map((q) => `<li>${esc(q.label)} <span class="muted">(favours ${FAVOURS[q.favours] ?? 'neither'}; no likelihood ratio, not in the probability)</span></li>`)
    .join('');
  const tests = view.suggestions.map((s) => `<li><strong>${esc(TEST_LABEL[s.test] ?? String(s.test).replace(/_/g, ' '))}</strong>: ${esc(s.reason)}</li>`).join('');

  const geneticsDois = [];
  let geneticsHtml = '';
  if (genetics && genetics.lights) {
    const flagged = Object.entries(genetics.lights).filter(([, v]) => v.light !== 'green' || v.matched);
    const gRows = flagged.map(([drug, v]) => {
      const reasons = v.reasons.map((rs) => {
        if (rs.doi) geneticsDois.push(rs.doi);
        if (Array.isArray(rs.otherDois)) geneticsDois.push(...rs.otherDois);
        return `${esc(rs.gene)}: ${esc(rs.advice)}${rs.citation ? ' (' + esc(rs.citation) + ')' : ''}`;
      }).join('; ');
      return `<tr><td>${esc(drug)}</td><td>${esc(LIGHT_WORD[v.light] ?? v.light)}${v.conflict ? ' (conflict)' : ''}</td><td>${reasons}</td></tr>`;
    }).join('');
    const unusedHtml = (genetics.unused ?? []).map((u) => `<li>${esc(u.variant.gene)} (${esc(u.variant.classification)}): ${esc(u.reason)}</li>`).join('');
    geneticsHtml = `<section>
    <h2>Genetics lookup (illustrative)</h2>
    <p class="muted">Selected preset: ${esc(genetics.presetLabel)}. ${esc(GENES.note)}</p>
    ${gRows ? `<table><thead><tr><th>Drug</th><th>Flag</th><th>Rationale</th></tr></thead><tbody>${gRows}</tbody></table>` : '<p class="muted">No drug flagged for this preset.</p>'}
    ${unusedHtml ? `<ul>${unusedHtml}</ul>` : ''}
  </section>`;
  }

  const dois = findDois([...r.contributions.map((c) => c.source), ...r.qualitative.map((q) => q.source ?? ''), ...geneticsDois].join(' '));
  const sourceBanner = example
    ? `<p class="demo-label">${esc(EXAMPLE_BADGE)}</p>`
    : `<p class="demo-label">Case source: ${esc(view.state.source === 'clip' ? 'local clip review' : 'manual clinician entry')} (browser-local, not uploaded)</p>`;
  const rangeSummary = hasEvidence
    ? `(range ${pct(r.interval[0])} to ${pct(r.interval[1])}; the prior was ${pct(view.state.prior)}, set by the doctor)`
    : `(doctor's starting estimate; no range until a scored sign is entered)`;

  return `<article class="report-doc">
  <header>
    <h1>SeizureLens report</h1>
    ${sourceBanner}
    <p class="muted">${esc(DISCLAIMER_LINE)}${generated ? ' Generated ' + esc(generated) + '.' : ''}</p>
  </header>
  <section>
    <h2>Probability that the event is epileptic</h2>
    <p class="big">${pct(r.probEpileptic)} <span class="muted">${rangeSummary}</span></p>
    <p>${esc(ESTIMATE_LINE)}</p>
    ${r.conflict ? '<p class="warn"><strong>The signs disagree: video-EEG is needed.</strong> A strong sign for each side is present.</p>' : ''}
    ${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>
  <section>
    <h2>Evidence that moved the probability</h2>
    ${rows ? `<table><thead><tr><th>Sign</th><th>Finding</th><th>Likelihood ratio</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No sign with a likelihood ratio was entered, so the probability is the prior.</p>'}
    ${chips ? `<h3>Signs listed for the clinician</h3><ul>${chips}</ul>` : ''}
  </section>
  <section>
    <h2>What to do next</h2>
    <ul>${tests || '<li>No further test suggested by the ledger.</li>'}</ul>
  </section>
  ${geneticsHtml}
  <section>
    <h2>EEG</h2>
    <p>The experimental EEG screen is not part of this probability. It was trained on epileptic recordings only and has not been validated against PNES.</p>
  </section>
  <section>
    <h2>What this tool will never claim</h2>
    <ul>${NEVER_CLAIM.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
  </section>
  <section>
    <h2>Sources</h2>
    <ol>${dois.map((d) => `<li>doi:${esc(d)} <span class="muted">${esc(doiUrl(d) ?? '')}</span></li>`).join('')}</ol>
  </section>
  <footer><p><strong>${esc(DISCLAIMER_LINE)}</strong></p></footer>
</article>`;
}
