// The print-ready report for the workbench, built as an HTML string from the same view the page shows, so the two
// cannot disagree. Everything inserted is escaped. The page prints it through a print stylesheet (see site.css).
import { esc, lrText, pct, doiUrl, findDois } from './format.js';
import { DISCLAIMER_LINE, ESTIMATE_LINE } from './disclaimers.js';
import { NEVER_CLAIM, EXAMPLE_BADGE } from '../content.js';

const FAVOURS = { pnes: 'a non-epileptic event', epileptic: 'an epileptic event' };

/** @param {{view:any, generated?:string}} input */
export function buildReportHtml({ view, generated }) {
  const r = view.result;
  const example = view.state.source === 'example';
  const rows = r.contributions
    .map((c) => {
      const present = view.observations[c.id];
      const spread = Math.exp(1.96 * c.sd);
      return `<tr><td>${esc(c.label)}</td><td>${present ? 'present' : 'absent'}</td><td>x${lrText(c.lr)} <span class="muted">(illustrative model range ${lrText(c.lr / spread)} to ${lrText(c.lr * spread)})</span></td><td>${esc(c.source)}</td></tr>`;
    })
    .join('');
  const chips = r.qualitative
    .map((q) => `<li>${esc(q.label)} <span class="muted">(favours ${FAVOURS[q.favours] ?? 'neither'}; no likelihood ratio, not in the probability)</span></li>`)
    .join('');
  const testName = { video_eeg: 'Video-EEG', prolactin: 'Prolactin' };
  const tests = view.suggestions.map((s) => `<li><strong>${esc(testName[s.test] ?? String(s.test).replace(/_/g, ' '))}</strong>: ${esc(s.reason)}</li>`).join('');
  const dois = findDois([...r.contributions.map((c) => c.source), ...r.qualitative.map((q) => q.source ?? '')].join(' '));
  return `<article class="report-doc">
  <header>
    <h1>SeizureLens report</h1>
    ${example ? `<p class="demo-label">${esc(EXAMPLE_BADGE)}</p>` : ''}
    <p class="muted">${esc(DISCLAIMER_LINE)}${generated ? ' Generated ' + esc(generated) + '.' : ''}</p>
  </header>
  <section>
    <h2>Probability that the event is epileptic</h2>
    <p class="big">${pct(r.probEpileptic)} <span class="muted">(range ${pct(r.interval[0])} to ${pct(r.interval[1])}; the prior was ${pct(view.state.prior)}, set by the doctor)</span></p>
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
