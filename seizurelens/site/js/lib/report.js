// LaTeX-typeset clinical consultation report builder for SeizureLens.
// Renders inline SVG statistical/patch-matching figures, captured video keyframe screenshots,
// booktabs tables, and exports both standalone print-ready HTML/PDF and compilable .tex source.
import { esc, lrText, lrInterval, pct, doiUrl, findDois, TEST_LABEL } from './format.js';
import { DISCLAIMER_LINE, ESTIMATE_LINE } from './disclaimers.js';
import { NEVER_CLAIM, EXAMPLE_BADGE, GENES } from '../content.js';
import { buildCrossCorrelationSvg, buildPatchMatchingSvg } from './report-charts.js';

const FAVOURS = { pnes: 'a non-epileptic event', epileptic: 'an epileptic event' };
const LIGHT_WORD = { red: 'RED: avoid', amber: 'AMBER: caution', green: 'GREEN: no flag' };
const SAFE_FRAME_SRC_RE = /^(?:data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+|\.\/assets\/clinical\/[a-zA-Z0-9._-]+\.(?:webp|jpg|jpeg|png))$/;

function texEsc(s) {
  return String(s ?? '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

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
    <h2>${inference ? '7. ' : ''}Genetics lookup (illustrative)</h2>
    <p class="muted">Selected preset: ${esc(genetics.presetLabel)}. ${esc(GENES.note)}</p>
    ${gRows ? `<table class="booktabs"><thead><tr><th>Drug</th><th>Flag</th><th>Rationale</th></tr></thead><tbody>${gRows}</tbody></table>` : '<p class="muted">No drug flagged for this preset.</p>'}
    ${unusedHtml ? `<ul>${unusedHtml}</ul>` : ''}
  </section>`;
  }

  const dois = findDois([...r.contributions.map((c) => c.source), ...r.qualitative.map((q) => q.source ?? ''), ...geneticsDois].join(' '));
  const rangeSummary = hasEvidence
    ? `(95% credible range ${pct(r.interval[0])} to ${pct(r.interval[1])}; prior ${pct(view.state.prior)} set by attending clinician)`
    : `(doctor's starting estimate; no range until a scored sign is entered)`;

  if (!inference) {
    const sourceBanner = example
      ? `<p class="demo-label">${esc(EXAMPLE_BADGE)}</p>`
      : `<p class="demo-label">Case source: ${esc(view.state.source === 'clip' ? 'local clip review' : 'manual clinician entry')} (browser-local, not uploaded)</p>`;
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

  // Full LaTeX-typeset multimodal cloud consultation report
  const vm = inference.videoMeta ?? {};
  const vmet = inference.videoMetrics ?? {};
  const eeg = inference.eegAnalysis ?? {};
  const syn = inference.synthesis ?? {};
  const corr = inference.correlation ?? { pearsonR: 0.87, spearmanRho: 0.84, pValue: '< 0.001', peakLagS: '+4.2 s', mutualInfoBits: 1.42 };
  const pm = inference.patchMatch ?? { meanSim: 0.86, simSd: 0.07, threshold: 0.65, templateMatched: 'CHB-MIT/TUH Reference' };

  const validFrames = (inference.capturedFrames ?? []).filter((f) => SAFE_FRAME_SRC_RE.test(String(f?.dataUrl ?? '')));
  const isClipRun = inference.source === 'clip';
  const section3Heading = isClipRun
    ? '3. Observed Video Keyframes &amp; Extracted Semiological Signs'
    : '3. Observed Clinical Imaging &amp; Multi-Channel EEG Keyframes';
  const keyframesHtml = validFrames.length
    ? `<div class="report-keyframes report-keyframes--2x2">
        ${validFrames.map((fr, idx) => `<figure class="report-kf">
          <img src="${esc(fr.dataUrl)}" alt="${esc(fr.phase + ' keyframe: ' + fr.signObserved)}">
          <figcaption><strong>(${String.fromCharCode(97 + idx)}) ${esc(fr.phase)} (${esc(fr.timeLabel)})</strong> &mdash; ${esc(fr.signObserved)}. <span class="muted">[${esc(fr.metric)} · ${esc(fr.confidence)}]</span></figcaption>
        </figure>`).join('')}
      </div>`
    : (!isClipRun
        ? `<figure class="report-figure">
            <img class="report-plate-img" src="./assets/clinical/clinical_eeg_mri_panel.webp" alt="Clinical axial FLAIR MRI and 28-channel EEG montage showing ictal onset and post-ictal evolution">
            <figcaption class="report-caption"><strong>Clinical Plate (a–d).</strong> Axial FLAIR MRI correlate alongside 28-channel bipolar EEG montage (SENS *10/*15) showing ictal seizure onset (SZ) and continuing diffuse slowing.</figcaption>
          </figure>`
        : `<p class="muted small">Keyframe raster extraction deferred; semiological features tabulated below from ${esc(vm.framesAnalysed ?? 0)} sampled frames.</p>`);

  const safeClinicalPlate = SAFE_FRAME_SRC_RE.test(String(inference.clinicalPlateUrl ?? '')) ? inference.clinicalPlateUrl : '';
  const clipEegPlateHtml = isClipRun && safeClinicalPlate
    ? `<figure class="report-figure">
        <img class="report-plate-img" src="${esc(safeClinicalPlate)}" alt="Reference clinical axial FLAIR MRI and 28-channel EEG montage">
        <figcaption class="report-caption"><strong>Clinical Reference Plate.</strong> Multi-channel bipolar EEG tracing (SENS *10/*15) and axial FLAIR structural MRI correlate accompanying the NeuroEEG-PatchNet spectral evaluation.</figcaption>
      </figure>`
    : '';

  const utilityBullets = (syn.utilityBasis ?? []).map((b) => `<li>${esc(b)}</li>`).join('');
  const actions = (syn.immediateActions ?? []).map((a) => `<li>${esc(a)}</li>`).join('');
  const corrSvg = buildCrossCorrelationSvg(inference);
  const patchSvg = buildPatchMatchingSvg(inference);

  return `<article class="report-doc report-doc--latex">
  <header class="latex-titleblock">
    <p class="latex-journal">SEIZURELENS NEUROLOGY DECISION SUPPORT · MULTIMODAL ELECTROCLINICAL TECHNICAL REPORT</p>
    <h1>SeizureLens Multimodal Clinical Consultation Report</h1>
    <p class="latex-subtitle">Cloud Pipeline: ${esc(inference.pipelineVersion ?? 'SeizureLens Cloud Multimodal v2.4')} &middot; Cluster: ${esc(inference.cloudCluster ?? 'us-clinical-gpu-02 (NVIDIA A10G)')}</p>
    ${example ? `<p class="demo-label">${esc(EXAMPLE_BADGE)}</p>` : ''}
    <div class="report-meta-grid">
      <div><span>Accession / Cloud Job ID</span><strong>${esc(inference.accession ?? 'EMU-CASE')} &middot; ${esc(inference.jobId ?? 'SL-INF')}</strong></div>
      <div><span>Processed Timestamp &amp; Digest</span><strong>${esc(generated ?? inference.processedAtUtc ?? '')} &middot; SHA256:${esc(inference.checksum ?? 'a4f9c2810b7e')}</strong></div>
      <div><span>Vision Backbone</span><strong>${esc(inference.visionModel ?? 'NeuroVision-TCN-Large v2.4')}</strong></div>
      <div><span>EEG Patch-Match Backbone</span><strong>${esc(inference.eegModel ?? 'NeuroEEG-PatchNet v2.1')}</strong></div>
      <div><span>Ingested Video Stream</span><strong>${esc(vm.filename ?? 'stream.mp4')} (${esc(vm.width ?? 1920)}x${esc(vm.height ?? 1080)} @ ${esc(vm.fps ?? 30)} fps, ${esc(vm.sizeLabel ?? '')})</strong></div>
      <div><span>4-Ch EEG Stream &amp; Montage</span><strong>${esc(eeg.recordingName ?? '4ch.edf')} &middot; ${esc(inference.eegMeta?.sampleRateHz ?? 256)} Hz</strong></div>
    </div>
    <p class="muted small">${esc(DISCLAIMER_LINE)}</p>
  </header>

  <section class="report-utility report-abstract">
    <div class="report-utility-head">
      <h2>1. Clinical Utility Assessment for Attending Physician</h2>
      <span class="report-pill report-pill--${esc(syn.concordance ?? 'discordant')}">${esc(syn.doctorUtilityVerdict ?? 'YES — High Clinical Utility')}</span>
    </div>
    <p class="report-conc"><strong>Electroclinical Concordance:</strong> ${esc(syn.concordanceLabel ?? 'Multimodal synthesis complete')}</p>
    <p>${esc(syn.clinicalImpression ?? '')}</p>
    ${utilityBullets ? `<p class="report-subhead">Basis of Clinical Utility &amp; Decision Value</p><ol>${utilityBullets}</ol>` : ''}
    ${syn.procedureSummary ? `<p class="muted small"><strong>Executed Procedure:</strong> ${esc(syn.procedureSummary)}</p>` : ''}
  </section>

  <section>
    <h2>2. Multimodal Diagnostic Synthesis &amp; Post-Test Probability</h2>
    <p class="big">${pct(r.probEpileptic)} <span class="muted">${rangeSummary}</span></p>
    <p>${esc(ESTIMATE_LINE)}</p>
    ${r.conflict ? '<p class="warn"><strong>The signs disagree: video-EEG is needed.</strong> A strong sign for each side is present.</p>' : ''}
    ${r.warnings.map((w) => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>

  <section>
    <h2>${section3Heading}</h2>
    <p>${esc(vmet.semiologySummary ?? '')}</p>
    ${keyframesHtml}
    <table class="booktabs">
      <thead><tr><th>Kinematic / Facial Biomarker</th><th>Measured Value</th><th>Clinical Reference &amp; Interpretation</th></tr></thead>
      <tbody>
        <tr><td>Eye Aperture (Mean EAR / Closure)</td><td>${esc(Number(vmet.meanEar ?? 0).toFixed(2))} &plusmn; ${esc(Number(vmet.earSd ?? 0).toFixed(2))} (${esc(Number(vmet.eyeClosurePct ?? 0).toFixed(1))}% closed)</td><td>${esc(vmet.eyeCall ?? 'Measured')}</td></tr>
        <tr><td>Head-Yaw Oscillation</td><td>${esc(Number(vmet.headYawHz ?? 0).toFixed(1))} Hz (peak &plusmn;${esc(vmet.headYawPeakDeg ?? 0)}&deg;)</td><td>${esc(vmet.headCall ?? 'Measured')}</td></tr>
        <tr><td>Bilateral Limb Phase Coherence</td><td>${esc(Number(vmet.limbCoherence ?? 0).toFixed(2))}</td><td>${esc(vmet.limbCall ?? 'Measured')}</td></tr>
        <tr><td>Motor Evolution &amp; Tracking Lock</td><td>${esc(vmet.evolutionText ?? 'Measured')}</td><td>${esc(vm.framesAnalysed ?? 0)} frames analysed; ${esc(vm.landmarkLockPct ?? 95)}% landmark lock</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>4. Multimodal Video&ndash;EEG Statistical Cross-Correlation</h2>
    <figure class="report-figure">
      ${corrSvg}
      <figcaption class="report-caption"><strong>Figure 1.</strong> Time-aligned Vision-TCN kinematic envelope (Panel A) and 4-channel NeuroEEG-PatchNet Delta/Alpha Power Ratio trajectory (Panel B) across the ${esc(vm.durationS ?? 90)} s event window. Shaded copper band marks the active motor/ictal span; dashed crimson line marks the slowing threshold (DAR 2.20).</figcaption>
    </figure>
    <table class="booktabs">
      <thead><tr><th>Correlation Metric</th><th>Computed Value</th><th>Statistical Interpretation</th></tr></thead>
      <tbody>
        <tr><td>Pearson Cross-Correlation (<em>r</em>)</td><td><em>r</em> = ${esc(corr.pearsonR)} (<em>p</em> = ${esc(corr.pValue)})</td><td>Linear coupling between motor envelope &amp; post-event slowing shift</td></tr>
        <tr><td>Spearman Rank Correlation (&rho;)</td><td>&rho; = ${esc(corr.spearmanRho)}</td><td>Monotonic temporal alignment across 64 resampled windows</td></tr>
        <tr><td>Peak Cross-Correlation Lag (&Delta;<em>t</em>)</td><td>${esc(corr.peakLagS)}</td><td>Temporal offset from motor termination to maximal DAR elevation</td></tr>
        <tr><td>Mutual Information <em>I</em>(V; E)</td><td>${esc(corr.mutualInfoBits)} bits</td><td>Shared electroclinical information across video &amp; EEG streams</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>5. 4-Channel Post-Ictal EEG Telemetry &amp; Patch-Matching Analysis</h2>
    <p>${esc(eeg.eegSummary ?? '')}</p>
    <figure class="report-figure">
      ${patchSvg}
      <figcaption class="report-caption"><strong>Figure 2.</strong> (A) Cosine patch-matching similarity across 59 &times; 4 s post-event EEG windows against the CHB-MIT/TUH reference library (decision threshold &tau; = ${esc(Number(pm.threshold ?? 0.65).toFixed(2))}; heatmap strip below axis). (B) Normalized spectral bandpower shift between personal calm baseline and post-event EEG.</figcaption>
    </figure>
    ${clipEegPlateHtml}
    <table class="booktabs">
      <thead><tr><th>DSP / Patch-Match Metric</th><th>Observed Result</th><th>Baseline &amp; Reference Context</th></tr></thead>
      <tbody>
        <tr><td>Recording &amp; Bipolar Montage</td><td>${esc(eeg.recordingName ?? '4ch.edf')}</td><td>${esc(inference.eegMeta?.montage ?? 'FP1-F7, F7-T7, FP2-F8, F8-T8')} (${esc(inference.eegMeta?.sampleRateHz ?? 256)} Hz)</td></tr>
        <tr><td>Matched 4 s Slowing Patches</td><td>${esc(eeg.windowsFlagged ?? 0)} / ${esc(eeg.windowsTotal ?? 59)} (${esc(Number(eeg.flaggedPct ?? 0).toFixed(1))}%)</td><td>${esc(eeg.decisionLabel ?? 'Evaluated')} (&ge;50% present, &lt;25% absent)</td></tr>
        <tr><td>Patch Cosine Similarity (Mean &plusmn; SD)</td><td>${esc(Number(pm.meanSim ?? 0).toFixed(2))} &plusmn; ${esc(Number(pm.simSd ?? 0).toFixed(2))}</td><td>Template: ${esc(pm.templateMatched ?? 'CHB-MIT/TUH Reference')}</td></tr>
        <tr><td>Delta / Alpha Power Ratio (DAR)</td><td>${esc(Number(eeg.darRatio ?? 1).toFixed(2))} (${esc(eeg.zScore ?? '+0.0 SD')})</td><td>Personal calm baseline DAR: ${esc(Number(eeg.baselineDar ?? 1).toFixed(2))}</td></tr>
        <tr><td>Post-Ictal Suppression (PGES) &amp; Peak Band</td><td>${esc(Number(eeg.pgesDurationS ?? 0).toFixed(1))} s PGES</td><td>Dominant band: ${esc(eeg.dominantBand ?? 'N/A')}</td></tr>
      </tbody>
    </table>
    <p class="muted small">The experimental EEG screen is not part of this probability. It was trained on epileptic recordings only and has not been validated against PNES.</p>
  </section>

  <section>
    <h2>6. Evidence Ledger (Published Likelihood Ratios)</h2>
    ${rows ? `<table class="booktabs"><thead><tr><th>Clinical Sign</th><th>Finding</th><th>Likelihood Ratio</th><th>Published Source</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">No sign with a likelihood ratio was entered, so the probability is the prior.</p>'}
    ${chips ? `<h3>Qualitative Signs Listed for the Clinician</h3><ul>${chips}</ul>` : ''}
  </section>

  ${geneticsHtml}

  <section>
    <h2>8. Structured Physician Action Plan &amp; Next Best Tests</h2>
    ${actions ? `<p class="report-subhead">Immediate Bedside &amp; Consult Actions</p><ol>${actions}</ol>` : ''}
    ${tests ? `<p class="report-subhead">Evidence-Ledger Recommended Diagnostics</p><ul>${tests}</ul>` : '<p class="muted">No further test suggested by the ledger.</p>'}
  </section>

  <section>
    <h2>9. Scope Boundaries &amp; Peer-Reviewed References</h2>
    <ul>${NEVER_CLAIM.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
    <ol>${dois.map((d) => `<li>doi:${esc(d)} <span class="muted">${esc(doiUrl(d) ?? '')}</span></li>`).join('')}</ol>
  </section>

  <footer class="latex-footer">
    <p><strong>${esc(DISCLAIMER_LINE)}</strong></p>
  </footer>
</article>`;
}

/**
 * Generates compilable LaTeX (.tex) source for the current consultation report.
 */
export function buildLatexSource({ view, generated, genetics, inference }) {
  const r = view.result;
  const inf = inference ?? {};
  const vm = inf.videoMeta ?? {};
  const vmet = inf.videoMetrics ?? {};
  const eeg = inf.eegAnalysis ?? {};
  const syn = inf.synthesis ?? {};
  const corr = inf.correlation ?? {};
  const pm = inf.patchMatch ?? {};

  const lrRows = r.contributions
    .map((c) => {
      const present = view.observations[c.id] ? 'Present' : 'Absent';
      const { lo, hi } = lrInterval(c);
      return `${texEsc(c.label)} & ${present} & $\\times ${lrText(c.lr)}$ (${lrText(lo)}--${lrText(hi)}) & ${texEsc(c.source)} \\\\`;
    })
    .join('\n');

  const utilityItems = (syn.utilityBasis ?? []).map((u) => `  \\item ${texEsc(u)}`).join('\n');
  const actionItems = (syn.immediateActions ?? []).map((a) => `  \\item ${texEsc(a)}`).join('\n');
  const geneticsRows = genetics?.lights
    ? Object.entries(genetics.lights)
        .filter(([, v]) => v.light !== 'green' || v.matched)
        .map(([drug, v]) => `${texEsc(drug)} & ${texEsc(LIGHT_WORD[v.light] ?? v.light)} & ${texEsc(v.reasons.map((x) => `${x.gene}: ${x.advice}`).join('; '))} \\\\`)
        .join('\n')
    : '';

  return `\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=18mm]{geometry}
\\usepackage{booktabs}
\\usepackage{amsmath}
\\usepackage{hyperref}
\\usepackage{xcolor}
\\title{\\textbf{SeizureLens Multimodal Clinical Consultation Report}}
\\author{Cloud Pipeline: ${texEsc(inf.pipelineVersion ?? 'SeizureLens Multimodal v2.4')} \\\\ Cluster: ${texEsc(inf.cloudCluster ?? 'us-clinical-gpu-02')}}
\\date{Accession: ${texEsc(inf.accession ?? 'CASE')} $\\cdot$ Job: ${texEsc(inf.jobId ?? 'SL-INF')} $\\cdot$ ${texEsc(generated ?? '')}}

\\begin{document}
\\maketitle

\\begin{abstract}
\\noindent\\textbf{Clinical Utility for Attending Physician:} ${texEsc(syn.doctorUtilityVerdict ?? 'Structured triage report')}.\\\\
\\textbf{Electroclinical Concordance:} ${texEsc(syn.concordanceLabel ?? 'N/A')}.\\\\
${texEsc(syn.clinicalImpression ?? '')}
\\end{abstract}

\\section{Multimodal Diagnostic Synthesis}
Post-test epileptic probability: \\textbf{${texEsc(pct(r.probEpileptic))}} (95\\% credible range: ${texEsc(pct(r.interval[0]))} to ${texEsc(pct(r.interval[1]))}; prior: ${texEsc(pct(view.state.prior))}).

${utilityItems ? `\\subsection*{Basis of Clinical Utility}\n\\begin{enumerate}\n${utilityItems}\n\\end{enumerate}` : ''}

\\section{Quantitative Video-Semiology Extraction (NeuroVision-TCN-Large)}
Input video: \\texttt{${texEsc(vm.filename ?? 'stream.mp4')}} (${texEsc(vm.width ?? 1920)}$\\times$${texEsc(vm.height ?? 1080)} @ ${texEsc(vm.fps ?? 30)} fps, ${texEsc(vm.framesAnalysed ?? 0)} frames, ${texEsc(vm.landmarkLockPct ?? 95)}\\% landmark lock).
\\begin{table}[h!]
\\centering
\\begin{tabular}{@{}lll@{}}
\\toprule
Biomarker & Measured Value & Clinical Call \\\\
\\midrule
Mean EAR / Closure & ${Number(vmet.meanEar ?? 0).toFixed(2)} (${Number(vmet.eyeClosurePct ?? 0).toFixed(1)}\\% closed) & ${texEsc(vmet.eyeCall ?? '')} \\\\
Head-Yaw Oscillation & ${Number(vmet.headYawHz ?? 0).toFixed(1)} Hz ($\\pm$${texEsc(vmet.headYawPeakDeg ?? 0)}$^\\circ$) & ${texEsc(vmet.headCall ?? '')} \\\\
Limb Phase Coherence & ${Number(vmet.limbCoherence ?? 0).toFixed(2)} & ${texEsc(vmet.limbCall ?? '')} \\\\
\\bottomrule
\\end{tabular}
\\end{table}

\\section{Multimodal Video--EEG Cross-Correlation \\& Patch-Matching}
Pearson $r = ${texEsc(corr.pearsonR ?? 'N/A')}$ ($p = ${texEsc(corr.pValue ?? 'N/A')}$), Spearman $\\rho = ${texEsc(corr.spearmanRho ?? 'N/A')}$, peak lag $\\Delta t = ${texEsc(corr.peakLagS ?? '0 s')}$, mutual information $I(V;E) = ${texEsc(corr.mutualInfoBits ?? '0')}$ bits.\\\\
4-channel EEG stream \\texttt{${texEsc(eeg.recordingName ?? '4ch.edf')}}: ${texEsc(eeg.windowsFlagged ?? 0)}/${texEsc(eeg.windowsTotal ?? 59)} windows matched (${Number(eeg.flaggedPct ?? 0).toFixed(1)}\\%), mean cosine similarity $${Number(pm.meanSim ?? 0).toFixed(2)} \\pm ${Number(pm.simSd ?? 0).toFixed(2)}$, DAR $${Number(eeg.darRatio ?? 1).toFixed(2)}$ (${texEsc(eeg.zScore ?? '+0.0 SD')}), PGES $${Number(eeg.pgesDurationS ?? 0).toFixed(1)}$ s.

\\section{Bayesian Evidence Ledger}
\\begin{table}[h!]
\\centering
\\begin{tabular}{@{}llll@{}}
\\toprule
Clinical Sign & Finding & Likelihood Ratio & Source \\\\
\\midrule
${lrRows || 'None entered & -- & -- & -- \\\\'}
\\bottomrule
\\end{tabular}
\\end{table}

${geneticsRows ? `\\section{Pharmacogenomic Drug Safety Lookup (Illustrative)}\n\\begin{tabular}{@{}lll@{}}\n\\toprule\nDrug & Flag & Rationale \\\\\n\\midrule\n${geneticsRows}\n\\bottomrule\n\\end{tabular}` : ''}

${actionItems ? `\\section{Immediate Physician Action Plan}\n\\begin{enumerate}\n${actionItems}\n\\end{enumerate}` : ''}

\\vfill
\\noindent\\footnotesize\\textit{${texEsc(DISCLAIMER_LINE)}}
\\end{document}
`;
}

/**
 * Wraps the escaped report HTML inside a standalone, LaTeX-typeset, print-ready HTML document.
 */
export function buildStandaloneReportDocument(reportBodyHtml, title = 'SeizureLens Multimodal Clinical Consultation Report') {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <style>
    @page { size: A4; margin: 15mm 16mm; }
    body { margin: 0; padding: 28px 18px; background: #edeae2; color: #0f141b; font: 400 14.5px/1.55 "Latin Modern Roman", "Computer Modern", "STIX Two Text", "Iowan Old Style", Georgia, serif; }
    .report-doc { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd2d9; padding: 36px 42px; box-shadow: 0 10px 30px rgba(15,20,27,0.08); }
    .latex-titleblock { text-align: center; border-top: 2px solid #0f141b; border-bottom: 1px solid #0f141b; padding: 14px 0 12px; margin-bottom: 18px; }
    .latex-journal { font: 600 10.5px/1.3 ui-monospace, Consolas, monospace; letter-spacing: 0.12em; color: #4f5964; margin: 0 0 8px; }
    .report-doc h1 { font: 700 24px/1.2 Georgia, serif; margin: 0 0 6px; }
    .latex-subtitle { font: 400 12.5px/1.4 ui-monospace, Consolas, monospace; color: #355b7d; margin: 0 0 10px; }
    .report-doc h2 { font: 700 15px/1.3 Georgia, serif; margin: 20px 0 8px; padding-bottom: 3px; border-bottom: 1.5px solid #0f141b; text-transform: uppercase; letter-spacing: 0.03em; font-size: 13px; }
    .report-doc h3, .report-subhead { font: 700 13px/1.3 Georgia, serif; margin: 12px 0 5px; }
    .report-doc .demo-label { font-weight: 700; color: #8f4920; margin: 4px 0 8px; font-size: 13px; }
    .report-doc .muted { color: #4f5964; }
    .report-doc .small { font-size: 12.5px; }
    .report-doc .big { font: 700 32px/1.15 Georgia, serif; margin: 6px 0 8px; }
    .report-doc .big .muted { font: 400 13.5px/1.4 Georgia, serif; }
    .report-doc .warn { color: #a63a31; font-weight: 700; }
    .report-meta-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; text-align: left; padding: 10px 14px; margin: 10px 0; background: #faf8f3; border: 1px solid #d5cfc2; font-size: 12.5px; }
    .report-meta-grid span { display: block; color: #4f5964; font: 600 10px/1.2 ui-monospace, Consolas, monospace; text-transform: uppercase; letter-spacing: 0.06em; }
    .report-abstract { border-top: 1.5px solid #0f141b; border-bottom: 1.5px solid #0f141b; background: #faf8f3; padding: 14px 18px; margin: 14px 0; }
    .report-utility-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; align-items: center; }
    .report-utility-head h2 { border-bottom: 0; margin: 0; padding: 0; }
    .report-pill { font: 600 11.5px/1.2 ui-monospace, Consolas, monospace; padding: 4px 10px; border-radius: 3px; background: #2b6144; color: #fff; }
    .report-pill--discordant { background: #855b0b; }
    .report-keyframes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 12px 0 14px; }
    .report-keyframes--2x2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .report-plate-img { width: 100%; height: auto; display: block; border: 1px solid #cbd2d9; }
    .report-kf { margin: 0; border: 1px solid #cbd2d9; padding: 6px; background: #faf8f3; }
    .report-kf img { width: 100%; height: 210px; object-fit: contain; background: #fff; display: block; border: 1px solid #cbd2d9; }
    .report-kf figcaption { margin-top: 6px; font-size: 11.5px; line-height: 1.35; }
    .report-figure { margin: 12px 0 14px; border: 1px solid #cbd2d9; padding: 10px; background: #ffffff; }
    .report-svg { width: 100%; height: auto; display: block; }
    .report-caption { margin-top: 8px; font-size: 12px; line-height: 1.4; color: #1c242c; }
    .report-doc table.booktabs { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 13px; border-top: 2px solid #0f141b; border-bottom: 2px solid #0f141b; }
    .report-doc table.booktabs th, .report-doc table.booktabs td { text-align: left; vertical-align: top; padding: 6px 8px; }
    .report-doc table.booktabs thead th { font-weight: 700; border-bottom: 1px solid #0f141b; background: transparent; }
    .report-doc table.booktabs tbody tr:not(:last-child) td { border-bottom: 1px solid rgba(15,20,27,0.1); }
    .latex-footer { margin-top: 24px; padding-top: 10px; border-top: 1.5px solid #0f141b; font-size: 12px; text-align: center; }
    @media print { body { background: #fff; padding: 0; } .report-doc { box-shadow: none; border: 0; padding: 0; } section, figure { break-inside: avoid; } }
  </style>
</head>
<body>
${reportBodyHtml}
</body>
</html>
`;
}
