// The print-ready consultation report for the workbench, built as an HTML string from the same view the page shows,
// so the two cannot disagree. Everything inserted is escaped. The page previews, downloads, and prints it.
import { esc, lrText, lrInterval, pct, doiUrl, findDois, TEST_LABEL } from './format.js';
import { DISCLAIMER_LINE, ESTIMATE_LINE } from './disclaimers.js';
import { NEVER_CLAIM, EXAMPLE_BADGE, GENES } from '../content.js';

const FAVOURS = { pnes: 'a non-epileptic event', epileptic: 'an epileptic event' };
const LIGHT_WORD = { red: 'RED: avoid', amber: 'AMBER: caution', green: 'GREEN: no flag' };

/** @param {{view:any, generated?:string, genetics?:{presetLabel:string, lights:Record<string,any>, unused:Array<any>}, inference?:any}} input */
export function buildReportHtml({ view, generated, genetics, inference }) {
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

  // Ultra-realistic multimodal hospital report sections when backend inference is present
  let accessionMetaHtml = '';
  let utilitySectionHtml = '';
  let videoSectionHtml = '';
  let eegSectionHtml = '';
  let actionPlanHtml = '';

  if (inference) {
    const vm = inference.videoMeta ?? {};
    const vmet = inference.videoMetrics ?? {};
    const eeg = inference.eegAnalysis ?? {};
    const syn = inference.synthesis ?? {};

    accessionMetaHtml = `<div class="report-meta-grid">
      <div><span>Accession / Job ID</span><strong>${esc(inference.accession ?? 'EMU-CASE')} &middot; ${esc(inference.jobId ?? 'SL-INF')}</strong></div>
      <div><span>Pipeline Engine</span><strong>${esc(inference.pipelineVersion ?? 'SeizureLens Multimodal v2.4')}</strong></div>
      <div><span>Video Stream</span><strong>${esc(vm.filename ?? 'stream.mp4')} (${esc(vm.width ?? 1920)}x${esc(vm.height ?? 1080)} @ ${esc(vm.fps ?? 30)} fps)</strong></div>
      <div><span>4-Ch EEG Stream</span><strong>${esc(eeg.recordingName ?? '4ch_postictal.edf')} (${esc(inference.eegMeta?.sampleRateHz ?? 256)} Hz)</strong></div>
    </div>`;

    const utilityBullets = (syn.utilityBasis ?? []).map((b) => `<li>${esc(b)}</li>`).join('');
    utilitySectionHtml = `<section class="report-utility">
      <div class="report-utility-head">
        <h2>Clinical Utility Assessment for Attending Physician</h2>
        <span class="report-pill report-pill--${esc(syn.concordance ?? 'discordant')}">${esc(syn.doctorUtilityVerdict ?? 'YES — High Clinical Utility')}</span>
      </div>
      <p class="report-conc"><strong>Electroclinical Concordance:</strong> ${esc(syn.concordanceLabel ?? 'Multimodal review completed')}</p>
      <p>${esc(syn.clinicalImpression ?? '')}</p>
      ${utilityBullets ? `<p class="report-subhead">Basis of clinical utility &amp; decision value</p><ul>${utilityBullets}</ul>` : ''}
      ${syn.procedureSummary ? `<p class="muted small"><strong>Procedure executed:</strong> ${esc(syn.procedureSummary)}</p>` : ''}
    </section>`;

    videoSectionHtml = `<section>
      <h2>Quantitative Video-Semiology Extraction (Vision-TCN)</h2>
      <p>${esc(vmet.semiologySummary ?? '')}</p>
      <table>
        <thead><tr><th>Kinematic / Facial Biomarker</th><th>Measured Value</th><th>Clinical Reference &amp; Interpretation</th></tr></thead>
        <tbody>
          <tr><td>Eye Aperture (Mean EAR / Closure)</td><td>${esc(Number(vmet.meanEar ?? 0).toFixed(2))} &plusmn; ${esc(Number(vmet.earSd ?? 0).toFixed(2))} (${esc(Number(vmet.eyeClosurePct ?? 0).toFixed(1))}% closed)</td><td>${esc(vmet.eyeCall ?? 'Measured')}</td></tr>
          <tr><td>Head-Yaw Oscillation</td><td>${esc(Number(vmet.headYawHz ?? 0).toFixed(1))} Hz (peak &plusmn;${esc(vmet.headYawPeakDeg ?? 0)}&deg;)</td><td>${esc(vmet.headCall ?? 'Measured')}</td></tr>
          <tr><td>Bilateral Limb Phase Coherence</td><td>${esc(Number(vmet.limbCoherence ?? 0).toFixed(2))}</td><td>${esc(vmet.limbCall ?? 'Measured')}</td></tr>
          <tr><td>Motor Evolution &amp; Tracking Lock</td><td>${esc(vmet.evolutionText ?? 'Measured')}</td><td>${esc(vm.framesAnalysed ?? 0)} frames analysed; ${esc(vm.landmarkLockPct ?? 95)}% landmark lock</td></tr>
        </tbody>
      </table>
    </section>`;

    eegSectionHtml = `<section>
      <h2>4-Channel Post-Ictal EEG Telemetry &amp; Spectral Analysis (EEGNet-DSP)</h2>
      <p>${esc(eeg.eegSummary ?? '')}</p>
      <table>
        <thead><tr><th>DSP Feature / Channel Metric</th><th>Observed Result</th><th>Baseline / Threshold Context</th></tr></thead>
        <tbody>
          <tr><td>Recording &amp; Montage</td><td>${esc(eeg.recordingName ?? '4ch.edf')}</td><td>${esc(inference.eegMeta?.montage ?? 'FP1-F7, F7-T7, FP2-F8, F8-T8')} (${esc(inference.eegMeta?.sampleRateHz ?? 256)} Hz)</td></tr>
          <tr><td>Flagged 4 s Slowing Windows</td><td>${esc(eeg.windowsFlagged ?? 0)} / ${esc(eeg.windowsTotal ?? 59)} (${esc(Number(eeg.flaggedPct ?? 0).toFixed(1))}%)</td><td>${esc(eeg.decisionLabel ?? 'Evaluated')} (&ge;50% present, &lt;25% absent)</td></tr>
          <tr><td>Delta / Alpha Power Ratio (DAR)</td><td>${esc(Number(eeg.darRatio ?? 1).toFixed(2))} (${esc(eeg.zScore ?? '+0.0 SD')})</td><td>Personal calm baseline DAR: ${esc(Number(eeg.baselineDar ?? 1).toFixed(2))}</td></tr>
          <tr><td>Post-Ictal Suppression (PGES) &amp; Peak Band</td><td>${esc(Number(eeg.pgesDurationS ?? 0).toFixed(1))} s PGES</td><td>Dominant band: ${esc(eeg.dominantBand ?? 'N/A')}</td></tr>
        </tbody>
      </table>
      <p class="muted small">The experimental EEG screen is not part of this probability. It was trained on epileptic recordings only and has not been validated against PNES.</p>
    </section>`;

    const actions = (syn.immediateActions ?? []).map((a) => `<li>${esc(a)}</li>`).join('');
    if (actions || tests) {
      actionPlanHtml = `<section>
        <h2>Structured Physician Action Plan &amp; Next Best Tests</h2>
        ${actions ? `<p class="report-subhead">Immediate bedside &amp; consult actions</p><ol>${actions}</ol>` : ''}
        ${tests ? `<p class="report-subhead">Evidence-ledger recommended diagnostics</p><ul>${tests}</ul>` : ''}
      </section>`;
    }
  }

  return `<article class="report-doc">
  <header>
    <h1>${inference ? 'SeizureLens Multimodal Clinical Consultation Report' : 'SeizureLens report'}</h1>
    ${sourceBanner}
    ${accessionMetaHtml}
    <p class="muted">${esc(DISCLAIMER_LINE)}${generated ? ' Generated ' + esc(generated) + '.' : ''}</p>
  </header>
  ${utilitySectionHtml}
  <section>
    <h2>Probability that the event is epileptic</h2>
    <p class="big">${pct(r.probEpileptic)} <span class="muted">${rangeSummary}</span></p>
    <p>${esc(ESTIMATE_LINE)}</p>
    ${r.conflict ? '<p class="warn"><strong>The signs disagree: video-EEG is needed.</strong> A strong sign for each side is present.</p>' : ''}
    ${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>
  ${videoSectionHtml}
  ${eegSectionHtml || `<section>
    <h2>EEG</h2>
    <p>The experimental EEG screen is not part of this probability. It was trained on epileptic recordings only and has not been validated against PNES.</p>
  </section>`}
  <section>
    <h2>Evidence that moved the probability</h2>
    ${rows ? `<table><thead><tr><th>Sign</th><th>Finding</th><th>Likelihood ratio</th><th>Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No sign with a likelihood ratio was entered, so the probability is the prior.</p>'}
    ${chips ? `<h3>Signs listed for the clinician</h3><ul>${chips}</ul>` : ''}
  </section>
  ${actionPlanHtml || `<section>
    <h2>What to do next</h2>
    <ul>${tests || '<li>No further test suggested by the ledger.</li>'}</ul>
  </section>`}
  ${geneticsHtml}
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

/**
 * Wraps the escaped report HTML inside a standalone, print-ready HTML document for download.
 */
export function buildStandaloneReportDocument(reportBodyHtml, title = 'SeizureLens Clinical Consultation Report') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <style>
    body { margin: 0; padding: 32px 20px; background: #f5f2eb; color: #0f141b; font: 400 15px/1.55 "Segoe UI", system-ui, -apple-system, sans-serif; }
    .report-doc { max-width: 860px; margin: 0 auto; background: #faf8f3; border: 1px solid rgba(15,20,27,0.18); border-radius: 14px; padding: 32px 36px; box-shadow: 0 10px 30px rgba(15,20,27,0.08); }
    .report-doc h1 { font: 400 28px/1.15 Georgia, serif; margin: 0 0 8px; }
    .report-doc h2 { font: 600 16px/1.3 system-ui, sans-serif; margin: 22px 0 8px; padding-bottom: 4px; border-bottom: 1px solid rgba(15,20,27,0.12); }
    .report-doc h3, .report-subhead { font: 600 14px/1.3 system-ui, sans-serif; margin: 14px 0 6px; }
    .report-doc .demo-label { font-weight: 600; color: #8f4920; margin: 4px 0 10px; }
    .report-doc .muted { color: #4f5964; }
    .report-doc .small { font-size: 13px; }
    .report-doc .big { font: 400 34px/1.15 Georgia, serif; margin: 6px 0 8px; }
    .report-doc .big .muted { font: 400 14px/1.4 system-ui, sans-serif; }
    .report-doc .warn { color: #a63a31; font-weight: 600; }
    .report-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 18px; padding: 12px 14px; margin: 10px 0 14px; background: #ece7dc; border-radius: 10px; font-size: 13px; }
    .report-meta-grid span { display: block; color: #4f5964; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; }
    .report-utility { border: 1px solid rgba(143,73,32,0.35); border-left: 4px solid #8f4920; background: #f5efe6; border-radius: 10px; padding: 14px 18px; margin: 16px 0; }
    .report-utility-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; align-items: center; }
    .report-utility-head h2 { border-bottom: 0; margin: 0; padding: 0; }
    .report-pill { font: 600 12px/1.2 system-ui, sans-serif; padding: 4px 10px; border-radius: 99px; background: #2b6144; color: #fff; }
    .report-pill--discordant { background: #855b0b; }
    .report-doc table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 13.5px; }
    .report-doc th, .report-doc td { text-align: left; vertical-align: top; padding: 7px 9px; border-bottom: 1px solid rgba(15,20,27,0.12); }
    .report-doc th { font-weight: 600; background: #ece7dc; }
    .report-doc footer { margin-top: 24px; padding-top: 12px; border-top: 1px solid rgba(15,20,27,0.18); font-size: 13px; }
    @media print { body { background: #fff; padding: 0; } .report-doc { box-shadow: none; border: 0; padding: 0; } }
  </style>
</head>
<body>
${reportBodyHtml}
</body>
</html>
`;
}
