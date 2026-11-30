/**
 * The print-ready report, built as an HTML string from the same CaseView the
 * page shows, so the two can never disagree. Everything inserted is escaped.
 */
import type { CaseView } from './ledgerState.ts';
import { pct } from './ledgerState.ts';
import type { Decision } from './eegPipeline.ts';
import type { GeneticsView } from './genetics.ts';
import { UNUSED_REASONS } from './genetics.ts';
import { DISCLAIMER, EEG_CAVEAT, EEG_IN_SAMPLE, EEG_LABEL, ESTIMATE_CAVEAT, GENES_NOTE, NEVER_CLAIM, CONFLICT_TEXT } from './texts.ts';
import { EMERGENCY_SOURCE } from './clock.ts';

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const DOI = /10\.\d{4,9}\/[^\s,;()"<>]+[^\s,;.()"<>]/g;

/** Every DOI mentioned in the given strings, once each, in order of first appearance. */
export function collectDois(texts: (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  for (const t of texts) for (const m of (t ?? '').matchAll(DOI)) seen.add(m[0]);
  return [...seen];
}

const lrText = (lr: number) => (lr >= 10 ? lr.toFixed(0) : lr >= 1 ? lr.toFixed(1) : lr.toFixed(2));

export interface ReportInput {
  view: CaseView;
  genetics: GeneticsView | null;
  variantsText: string;
  eeg: Decision | null;
  /** when the case is the built-in demo */
  demoLabel: string | null;
  generated?: string;
}

export function buildReport(input: ReportInput): string {
  const { view, genetics, variantsText, eeg, demoLabel } = input;
  const r = view.result;
  const obs = view.observations;
  const lo = pct(r.interval[0]);
  const hi = pct(r.interval[1]);

  const rows = r.contributions
    .map((c) => {
      const present = obs[c.id];
      const spread = Math.exp(1.96 * c.sd);
      return `<tr><td>${esc(c.label)}</td><td>${present ? 'present' : 'absent'}</td><td>x${lrText(c.lr)} <span class="muted">(95% ${lrText(c.lr / spread)} to ${lrText(c.lr * spread)})</span></td><td>${esc(c.source)}</td></tr>`;
    })
    .join('');

  const qual = r.qualitative
    .map((q) => `<li>${esc(q.label)} <span class="muted">(favours ${q.favours === 'pnes' ? 'a non-epileptic event' : 'an epileptic event'}; no likelihood ratio, not in the probability) ${esc(q.source)}</span></li>`)
    .join('');

  const tests = view.suggestions.map((s) => `<li><strong>${esc(s.test.replace(/_/g, ' '))}</strong>: ${esc(s.reason)}</li>`).join('');

  const eegHtml = eeg
    ? `<p>${esc(EEG_LABEL)}</p>
       <p>Result: <strong>${esc(eeg.state)}</strong>${eeg.fraction === null ? '' : ` (${eeg.flagged} of ${eeg.windowsUsed} windows flagged, ${(eeg.fraction * 100).toFixed(0)}%)`}.
       Experimental result; it is not used in the probability.</p>
       <p class="muted">Rule: ${esc(eeg.rule)}</p>
       ${eeg.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}`
    : '<p class="muted">The EEG step was not run.</p>';
  const eegCaveat = `<p>${esc(EEG_CAVEAT)}</p>${eeg ? `<p class="warn">${esc(EEG_IN_SAMPLE)}</p>` : ''}`;

  const flagged = genetics ? genetics.flagged : [];
  const genesHtml = genetics
    ? `<p class="muted">Lab-called variants entered: ${variantsText.trim() ? esc(variantsText.trim().replace(/\n/g, '; ')) : 'none'}</p>
       ${genetics.unused.length ? '<p class="warn">NOT ASSESSED: some entries were not interpreted; no drug results are shown.</p>' : flagged.length === 0 ? '<p>No matching table row; this does not establish drug safety.</p>' : `<table><thead><tr><th>Drug</th><th>Light</th><th>Why</th></tr></thead><tbody>${flagged
         .map(
           (d) =>
             `<tr><td>${esc(d.drug)}</td><td class="light-${d.light}">${esc(d.light)}${d.favoured ? ' (favoured)' : d.considered ? ' (worth considering)' : ''}</td><td>${d.reasons
               .map((x) => `${esc(x.gene)}: ${esc(x.advice)}. ${esc(x.note)} <span class="muted">${esc(x.citation ?? '')}${x.citation && (x.doi || x.otherDois.length) ? '. DOIs in the same order: ' : ' '}${[x.doi, ...x.otherDois].filter(Boolean).map((d) => 'doi:' + esc(d)).join(', ')}</span>`)
               .join('<br>')}</td></tr>`,
         )
         .join('')}</tbody></table>`}
       ${genetics.unused.length ? `<ul class="muted">${genetics.unused.map((u) => `<li>${esc(u.variant.gene)} ${esc(u.variant.classification)}: ${esc(UNUSED_REASONS[u.reason] ?? u.reason)}</li>`).join('')}</ul>` : ''}`
    : '<p class="muted">The genetics step was not run.</p>';

  const dois = collectDois([
    ...r.contributions.map((c) => c.source),
    ...r.qualitative.map((q) => q.source),
    EMERGENCY_SOURCE,
    ...(genetics ? genetics.flagged.flatMap((d) => d.reasons.flatMap((x) => [x.doi, ...x.otherDois])) : []),
  ]);

  return `<article class="report-doc">
  <header>
    <h1>SeizureLens report</h1>
    ${demoLabel ? `<p class="demo-label">${esc(demoLabel)}</p>` : ''}
    <p class="muted">${esc(DISCLAIMER)}${input.generated ? ' Generated ' + esc(input.generated) + '.' : ''}</p>
  </header>

  <section>
    <h2>Probability that the event is epileptic</h2>
    <p class="big">${pct(r.probEpileptic)} <span class="muted">(range ${lo} to ${hi}; the prior was ${pct(view.state.prior)}, set by the doctor)</span></p>
    <p>${esc(ESTIMATE_CAVEAT)}</p>
    ${r.conflict ? `<p class="warn"><strong>${esc(CONFLICT_TEXT)}</strong> A strong sign for each side is present.</p>` : ''}
    ${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>

  <section>
    <h2>Evidence that moved the probability</h2>
    ${rows ? `<table><thead><tr><th>Sign</th><th>Finding</th><th>Likelihood ratio</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No sign with a likelihood ratio was entered, so the probability is the prior.</p>'}
    ${qual ? `<h3>Signs listed for the clinician</h3><ul>${qual}</ul>` : ''}
  </section>

  <section>
    <h2>What to do next</h2>
    <ul>${tests || '<li>No further test suggested by the ledger.</li>'}</ul>
  </section>

  <section>
    <h2>EEG step</h2>
    ${eegHtml}
    ${eegCaveat}
  </section>

  <section>
    <h2>Genetics</h2>
    ${genesHtml}
    <p><strong>${esc(GENES_NOTE)}</strong></p>
  </section>

  <section>
    <h2>What this tool will never claim</h2>
    <ul>${NEVER_CLAIM.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
  </section>

  <section>
    <h2>Sources</h2>
    <ol>${dois.map((d) => `<li>doi:${esc(d)}</li>`).join('')}</ol>
  </section>

  <footer><p><strong>${esc(DISCLAIMER)}</strong></p></footer>
</article>`;
}
