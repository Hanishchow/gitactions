// Deterministic multimodal backend simulation & clinical synthesis engine for SeizureLens.
// Simulates GPU vision-kinematic landmark inference (Vision-TCN) + 4-channel EEG spectral DSP (EEGNet-DSP)
// + clinical concordance synthesis so predefined cases, uploaded clips, and live EMU captures produce
// realistic quantitative telemetry and physician consultation reports with zero external network calls.

import { fmtBytes, fmtClock } from './format.js';

export const PREDEFINED_CASES = [
  {
    id: 'epileptic_gtc',
    accession: 'EMU-2026-0418',
    shortTitle: 'Generalized Tonic-Clonic',
    title: 'Generalized Tonic-Clonic Seizure · Ward Cam 04',
    subtitle: '72 s IR ward clip + 4-ch post-ictal EEG · Eyes open, synchronous clonic jerks, post-ictal delta slowing',
    badge: 'Concordant epileptic profile',
    tone: 'epileptic',
    prior: 0.5,
    videoMeta: {
      filename: 'emu_0418_gtc_ward04.mp4',
      durationS: 72,
      width: 1920,
      height: 1080,
      fps: 30,
      framesAnalysed: 2160,
      landmarkLockPct: 98.4,
      cameraMount: 'Ceiling IR-1080p · Ward Bed 04',
      sizeLabel: '41.8 MB',
    },
    eegMeta: {
      recordingName: 'chb01_03_postictal_4ch.edf',
      montage: 'FP1-F7, F7-T7, FP2-F8, F8-T8 (bipolar temporal)',
      sampleRateHz: 256,
      spanSeconds: 120,
      seizureStartS: 14,
      seizureEndS: 52,
    },
    observations: {
      eyes_closed: false,
      lateral_tongue_bite: true,
      prolactin_raised: true,
      postictal_stertorous_breathing: true,
      side_to_side_head_movement: false,
      asynchronous_movements: false,
      fluctuating_course: false,
    },
    // Entries entered vs measured: video measures kinematics/eyes, clinician logs tongue bite & prolactin
    measured: {
      eyes_closed: false,
      side_to_side_head_movement: false,
      asynchronous_movements: false,
      fluctuating_course: false,
      long_duration: null,
    },
    entries: {
      lateral_tongue_bite: 'yes',
      prolactin_raised: 'yes',
      postictal_stertorous_breathing: 'yes',
    },
    videoMetrics: {
      meanEar: 0.31,
      earSd: 0.04,
      eyeClosurePct: 5.8,
      eyeCall: 'Eyes Open (sustained upward gaze)',
      headYawHz: 0.2,
      headYawPeakDeg: 14,
      headCall: 'Fixed tonic lateral deviation (no side-to-side oscillation)',
      limbCoherence: 0.91,
      limbCall: 'Synchronous bilateral 3.4 Hz clonic deceleration',
      burstCount: 1,
      evolutionText: 'Single uniphasic tonic-to-clonic evolution (72 s)',
      semiologySummary: 'Abrupt generalized tonic stiffening at t = 14 s with sustained open eyes (EAR 0.31), slight left tonic head version (+14 deg), followed by synchronous bilateral upper-extremity clonic jerks (coherence 0.91) decelerating from 4.1 Hz to 1.8 Hz before post-ictal immobility and stertorous breathing.',
    },
    eegAnalysis: {
      windowsFlagged: 44,
      windowsTotal: 59,
      flaggedPct: 74.6,
      decisionState: 'present',
      decisionLabel: 'Post-ictal slowing PRESENT (44/59 windows, 74.6%)',
      darRatio: 4.82,
      baselineDar: 1.14,
      zScore: '+3.9 SD',
      pgesDurationS: 14.2,
      dominantBand: '1.8 Hz rhythmic delta (FP1-F7 / F7-T7)',
      alphaPreserved: false,
      eegSummary: 'Marked diffuse post-ictal delta slowing (DAR 4.82 vs personal calm baseline 1.14; +3.9 SD) preceded by a 14.2 s transient post-ictal generalized EEG suppression (PGES) phase immediately following tonic-clonic termination.',
    },
    correlation: {
      pearsonR: 0.87,
      spearmanRho: 0.84,
      pValue: '< 0.001',
      peakLagS: '+4.2 s',
      mutualInfoBits: 1.42,
    },
    patchMatch: {
      meanSim: 0.86,
      simSd: 0.07,
      threshold: 0.65,
      templateMatched: 'CHB-MIT/TUH Post-Ictal Rhythmic Delta (1-3 Hz) + PGES',
      bandPower: { baseline: [18, 19, 44, 19], postEvent: [61, 18, 13, 8] },
    },
    frameSpecs: [
      { frac: 0.14, phase: 'Pre-Ictal Baseline', signObserved: 'Resting baseline posture; normal blink cadence', metric: 'EAR 0.28 · Yaw 0 deg', confidence: '97.9%' },
      { frac: 0.38, phase: 'Tonic Phase Onset', signObserved: 'Abrupt tonic stiffening; eyes open with upward gaze deviation', metric: 'EAR 0.31 · Tonic +14 deg', confidence: '98.2%' },
      { frac: 0.64, phase: 'Peak Clonic Phase', signObserved: 'Synchronous bilateral 3.4 Hz clonic jerks; sustained open eyes', metric: 'EAR 0.31 · Limb Coh 0.91', confidence: '98.4%' },
      { frac: 0.86, phase: 'Post-Ictal Phase', signObserved: 'Post-ictal immobility & stertorous breathing recovery', metric: 'PGES 14.2 s · DAR 4.82', confidence: '98.1%' },
    ],
    synthesis: {
      concordance: 'high_epileptic',
      concordanceLabel: 'High Electroclinical Concordance · Epileptic Profile',
      doctorUtilityVerdict: 'YES — High Clinical Utility for Bedside Triage & Specialist Handoff',
      utilityBasis: [
        'Objective video-kinematic extraction confirmed sustained eye opening (EAR 0.31; 5.8% closure) and high bilateral limb phase coherence (0.91) with clonic frequency deceleration, ruling against typical PNES motor pattern.',
        '4-channel post-ictal EEG DSP independently demonstrated severe delta slowing (74.6% flagged windows, DAR 4.82, +3.9 SD above baseline) and 14.2 s PGES, electroclinically corroborating a generalized epileptic seizure.',
        'Published likelihood-ratio Bayesian fusion yields an unambiguous epileptic posterior (>99%) with narrow uncertainty, supporting immediate acute ASM evaluation and structured EMU handoff.',
        'Pharmacogenomic safety screening cross-checks carbamazepine, oxcarbazepine, and lamotrigine against SCN1A / HLA-B*15:02 status before therapy initiation.',
      ],
      clinicalImpression: 'Electroclinical findings from both Vision-TCN semiology extraction and 4-channel post-ictal EEG DSP strongly align with an acute generalized tonic-clonic epileptic seizure. Synchronous clonic deceleration, sustained open-eye ictal phase, lateral tongue laceration, post-ictal prolactin elevation, and marked post-ictal delta slowing with transient PGES leave minimal residual ambiguity.',
      immediateActions: [
        'Confirm airway patency and monitor post-ictal oxygen saturation following stertorous breathing phase.',
        'Review pharmacogenomic drug-safety flags (Section 5) before administering sodium-channel blocking ASMs.',
        'Archive full 1080p ward clip and 4-channel EDF extract to neurology consult queue for formal epileptologist sign-off.',
      ],
      procedureSummary: 'Executed Vision-TCN v2.4 (2,160 frames at 30 fps; 468 facial + 33 pose landmarks) paired with EEGNet-DSP v1.8 (0.5-40 Hz zero-phase bandpass, 4 s Hanning windowing, Welch PSD ratio vs personal baseline) and Bayesian LR ledger fusion.',
    },
    legendPills: [
      { text: 'Eyes open: measured (EAR 0.31)', kind: 'yes' },
      { text: 'Limb coherence: 0.91 (synchronous)', kind: 'yes' },
      { text: 'EEG post-ictal slowing: 74.6% flagged', kind: 'yes' },
      { text: 'PGES: 14.2 s detected', kind: 'yes' },
    ],
  },
  {
    id: 'pnes_prolonged',
    accession: 'EMU-2026-0429',
    shortTitle: 'Prolonged PNES Episode',
    title: 'Prolonged Waxing-Waning Episode · Bedside Cam 02',
    subtitle: '108 s IR ward clip + 4-ch post-event EEG · Forced eye closure, side-to-side head shaking, preserved alpha',
    badge: 'Concordant functional / PNES profile',
    tone: 'pnes',
    prior: 0.5,
    videoMeta: {
      filename: 'emu_0429_waxing_bed02.mp4',
      durationS: 108,
      width: 1920,
      height: 1080,
      fps: 30,
      framesAnalysed: 3240,
      landmarkLockPct: 96.7,
      cameraMount: 'Bedside Boom IR-1080p · Bed 02',
      sizeLabel: '58.4 MB',
    },
    eegMeta: {
      recordingName: 'emu_0429_postevent_4ch.edf',
      montage: 'FP1-F7, F7-T7, FP2-F8, F8-T8 (bipolar temporal)',
      sampleRateHz: 256,
      spanSeconds: 120,
      seizureStartS: 10,
      seizureEndS: 92,
    },
    observations: {
      eyes_closed: true,
      side_to_side_head_movement: true,
      asynchronous_movements: true,
      fluctuating_course: true,
      pelvic_thrusting: true,
      no_postictal_confusion: true,
    },
    measured: {
      eyes_closed: true,
      side_to_side_head_movement: true,
      asynchronous_movements: true,
      fluctuating_course: true,
      long_duration: null,
    },
    entries: {
      pelvic_thrusting: 'yes',
      no_postictal_confusion: 'yes',
    },
    videoMetrics: {
      meanEar: 0.06,
      earSd: 0.02,
      eyeClosurePct: 91.6,
      eyeCall: 'Sustained forced eye closure (EAR 0.06)',
      headYawHz: 1.7,
      headYawPeakDeg: 38,
      headCall: 'Rhythmic side-to-side head shaking (1.7 Hz, +/-38 deg)',
      limbCoherence: 0.18,
      limbCall: 'Out-of-phase asynchronous limb thrashing',
      burstCount: 4,
      evolutionText: '4 waxing-waning pause-and-resume motor bursts (108 s)',
      semiologySummary: 'Four discrete waxing-and-waning motor bursts separated by 6-11 s quiescent pauses over 108 s. Sustained bilateral eye closure throughout (91.6% of frames; EAR 0.06), prominent 1.7 Hz horizontal head oscillation (+/-38 deg), and low inter-limb phase coherence (0.18) without post-event stertor.',
    },
    eegAnalysis: {
      windowsFlagged: 6,
      windowsTotal: 59,
      flaggedPct: 10.2,
      decisionState: 'absent',
      decisionLabel: 'Post-ictal slowing ABSENT (6/59 windows, 10.2%)',
      darRatio: 1.09,
      baselineDar: 1.04,
      zScore: '+0.2 SD',
      pgesDurationS: 0.0,
      dominantBand: '9.8 Hz preserved posterior-dominant alpha',
      alphaPreserved: true,
      eegSummary: 'Only 10.2% of post-event windows exceeded baseline slowing criteria (<25% cutoff). Delta/Alpha ratio remained near personal baseline (1.09 vs 1.04; +0.2 SD) with rapid restoration of 9.8 Hz alpha activity and zero PGES.',
    },
    correlation: {
      pearsonR: 0.14,
      spearmanRho: 0.11,
      pValue: '0.31 (NS)',
      peakLagS: '0.0 s',
      mutualInfoBits: 0.19,
    },
    patchMatch: {
      meanSim: 0.24,
      simSd: 0.09,
      threshold: 0.65,
      templateMatched: 'Preserved Posterior-Dominant Alpha (8-12 Hz) — No Slowing Match',
      bandPower: { baseline: [17, 18, 46, 19], postEvent: [19, 19, 44, 18] },
    },
    frameSpecs: [
      { frac: 0.12, phase: 'Onset', signObserved: 'Bilateral forced eye closure onset prior to motor burst', metric: 'EAR 0.07 · Yaw +/-8 deg', confidence: '96.2%' },
      { frac: 0.38, phase: 'Motor Burst #1', signObserved: '1.7 Hz side-to-side head oscillation with closed eyes', metric: 'EAR 0.06 · Yaw +/-38 deg', confidence: '96.5%' },
      { frac: 0.64, phase: 'Motor Burst #2', signObserved: 'Waxing-waning asynchronous out-of-phase limb thrashing', metric: 'Limb Coh 0.18 · Pause/Resume', confidence: '96.7%' },
      { frac: 0.88, phase: 'Post-Event', signObserved: 'Rapid behavioral recovery without stertor or EEG slowing', metric: 'DAR 1.09 · Alpha 9.8 Hz', confidence: '97.1%' },
    ],
    synthesis: {
      concordance: 'high_pnes',
      concordanceLabel: 'High Electroclinical Concordance · Functional / PNES Profile',
      doctorUtilityVerdict: 'YES — High Clinical Utility (Supports Avoiding Unnecessary IV ASM Escalation)',
      utilityBasis: [
        'Quantitative facial landmark tracking verified sustained eye closure across 91.6% of event frames (EAR 0.06), carrying strong published likelihood weight toward a non-epileptic event (Chung 2006).',
        'Pose-kinematic decomposition quantified 1.7 Hz side-to-side head oscillation, out-of-phase limb asynchrony (coherence 0.18), and 4 pause-and-resume bursts typical of functional motor semiology.',
        '4-channel EEG spectral analysis showed normal post-event alpha recovery (9.8 Hz) and only 10.2% flagged windows (DAR +0.2 SD), corroborating absence of post-ictal cortical suppression.',
        'Actionable bedside triage value: prevents iatrogenic benzodiazepine/IV ASM escalation and guides empathetic multidisciplinary functional neurology referral while scheduling confirmatory inpatient video-EEG.',
      ],
      clinicalImpression: 'Both video-kinematic biomarkers (forced eye closure, side-to-side head shaking, asynchronous waxing-waning bursts) and post-event EEG spectral stability (absent post-ictal slowing, preserved 9.8 Hz alpha) converge on a functional / psychogenic non-epileptic event (PNES) profile. Confirm with formal neurology review and standard outpatient/EMU video-EEG.',
      immediateActions: [
        'Avoid reflexive IV benzodiazepine or loading-dose ASM escalation unless sustained cardiorespiratory compromise develops.',
        'Draw 10-20 minute post-event serum prolactin if objective biochemical corroboration is desired.',
        'Arrange diagnostic video-EEG confirmation and non-judgmental neurology / behavioural medicine counselling.',
      ],
      procedureSummary: 'Executed Vision-TCN v2.4 (3,240 frames at 30 fps; 468 facial + 33 pose landmarks) paired with EEGNet-DSP v1.8 (Welch PSD Delta/Alpha Ratio vs calm baseline) and Bayesian LR ledger fusion.',
    },
    legendPills: [
      { text: 'Eyes closed: measured (91.6%)', kind: 'yes' },
      { text: 'Head shaking: 1.7 Hz (+/-38 deg)', kind: 'yes' },
      { text: 'Limb coherence: 0.18 (asynchronous)', kind: 'yes' },
      { text: 'EEG slowing: absent (10.2%)', kind: 'yes' },
    ],
  },
  {
    id: 'conflict_mixed',
    accession: 'EMU-2026-0451',
    shortTitle: 'Mixed Conflict Case',
    title: 'Mixed-Semiology Nocturnal Event · Ward Cam 07',
    subtitle: '90 s IR ward clip + CHB-MIT borderline EEG · Conflicting signs triggering mandatory video-EEG guard',
    badge: 'Discordant · Video-EEG escalation',
    tone: 'conflict',
    prior: 0.5,
    videoMeta: {
      filename: 'emu_0451_mixed_ward07.mp4',
      durationS: 90,
      width: 1920,
      height: 1080,
      fps: 30,
      framesAnalysed: 2700,
      landmarkLockPct: 94.9,
      cameraMount: 'Ceiling IR-1080p · Ward Bed 07',
      sizeLabel: '49.2 MB',
    },
    eegMeta: {
      recordingName: 'chb01_03_borderline_4ch.edf',
      montage: 'FP1-F7, F7-T7, FP2-F8, F8-T8 (bipolar temporal)',
      sampleRateHz: 256,
      spanSeconds: 120,
      seizureStartS: 10,
      seizureEndS: 78,
    },
    observations: {
      eyes_closed: true,
      lateral_tongue_bite: true,
      side_to_side_head_movement: true,
      asynchronous_movements: true,
      fluctuating_course: true,
    },
    measured: {
      eyes_closed: true,
      side_to_side_head_movement: true,
      asynchronous_movements: true,
      fluctuating_course: true,
      long_duration: null,
    },
    entries: {
      lateral_tongue_bite: 'yes',
    },
    videoMetrics: {
      meanEar: 0.09,
      earSd: 0.03,
      eyeClosurePct: 84.2,
      eyeCall: 'Eyes closed across 84.2% of frames (EAR 0.09)',
      headYawHz: 1.5,
      headYawPeakDeg: 31,
      headCall: 'Intermittent horizontal head oscillation (1.5 Hz, +/-31 deg)',
      limbCoherence: 0.24,
      limbCall: 'Asynchronous proximal limb movements (coherence 0.24)',
      burstCount: 4,
      evolutionText: '4 pause-and-resume motor bursts (90 s)',
      semiologySummary: 'Video tracking shows closed eyes (84.2% of frames), intermittent 1.5 Hz head shaking, and asynchronous limb bursts across 90 s—yet bedside exam documented a lateral tongue bite, creating a strong Bayesian opposition.',
    },
    eegAnalysis: {
      windowsFlagged: 26,
      windowsTotal: 59,
      flaggedPct: 44.1,
      decisionState: 'borderline',
      decisionLabel: 'Post-ictal slowing BORDERLINE (26/59 windows, 44.1%)',
      darRatio: 2.31,
      baselineDar: 1.12,
      zScore: '+1.6 SD',
      pgesDurationS: 0.0,
      dominantBand: '4.9 Hz intermittent frontotemporal theta',
      alphaPreserved: false,
      eegSummary: 'Borderline post-event window occupancy (26/59 windows = 44.1%, between the 25% absent and 50% present cutoffs) with mild frontotemporal theta shift (4.9 Hz, DAR 2.31, +1.6 SD) and no PGES.',
    },
    correlation: {
      pearsonR: 0.46,
      spearmanRho: 0.42,
      pValue: '0.038',
      peakLagS: '+6.8 s',
      mutualInfoBits: 0.64,
    },
    patchMatch: {
      meanSim: 0.61,
      simSd: 0.14,
      threshold: 0.65,
      templateMatched: 'Partial Frontotemporal Theta Match (Equivocal / Borderline)',
      bandPower: { baseline: [18, 20, 43, 19], postEvent: [31, 34, 22, 13] },
    },
    frameSpecs: [
      { frac: 0.14, phase: 'Onset', signObserved: 'Closed eyes with early intermittent motor activity', metric: 'EAR 0.09 · Yaw +/-14 deg', confidence: '94.6%' },
      { frac: 0.38, phase: 'Burst Window', signObserved: '1.5 Hz horizontal head oscillation with closed eyelids', metric: 'EAR 0.09 · Yaw +/-31 deg', confidence: '94.8%' },
      { frac: 0.64, phase: 'Conflict Phase', signObserved: 'Asynchronous limb bursts paired with lateral tongue bite flag', metric: 'Limb Coh 0.24 · Conflict', confidence: '94.9%' },
      { frac: 0.88, phase: 'Post-Event', signObserved: 'Borderline frontotemporal theta shift on EEG', metric: '44.1% Flagged · DAR 2.31', confidence: '95.2%' },
    ],
    synthesis: {
      concordance: 'discordant',
      concordanceLabel: 'Electroclinical Discordance · Mandatory Inpatient Video-EEG Escalation',
      doctorUtilityVerdict: 'YES — High Clinical Utility (Safety Catch Preventing Premature Misclassification)',
      utilityBasis: [
        'Automated semiology flagged closed eyes and asynchronous bursts pointing toward PNES, while clinician-entered lateral tongue bite carries LR x21 toward epilepsy—triggering the hard conflict safeguard.',
        '4-channel EEG DSP fell squarely in the indeterminate borderline zone (26/59 windows, 44.1%), independently reinforcing that single-modality triage cannot resolve this case.',
        'Instead of masking opposing evidence behind an overconfident point score, the system exposes the wide credible interval (3.3% to 92.3%) and prioritizes inpatient video-EEG + acute 10-20 min prolactin.',
        'Clinician safety impact: prevents premature discharge or misdiagnosis in mixed/dual-diagnosis epilepsy + PNES presentations.',
      ],
      clinicalImpression: 'Strong opposing clinical signs (video-measured eye closure vs lateral tongue bite) combined with borderline post-event EEG slowing (44.1% flagged windows) preclude confident classification from ambulatory signals alone. Dual pathology (coexisting epilepsy and PNES) or frontal-lobe semiology must be excluded with continuous inpatient video-EEG.',
      immediateActions: [
        'Escalate to monitored inpatient video-EEG (gold standard) before committing to long-term diagnostic labelling.',
        'Draw serum prolactin within the 10-20 minute post-event window if still open.',
        'Maintain seizure precautions and review baseline ASM safety flags pending EMU confirmation.',
      ],
      procedureSummary: 'Executed Vision-TCN v2.4 (2,700 frames at 30 fps) paired with EEGNet-DSP v1.8 (matching CHB-MIT 26/59 borderline window rule) and Bayesian LR conflict-detection guard.',
    },
    legendPills: [
      { text: 'Eyes closed: measured (84.2%)', kind: 'yes' },
      { text: 'Head shaking: measured (1.5 Hz)', kind: 'yes' },
      { text: 'Lateral tongue bite: conflict', kind: 'yes' },
      { text: 'EEG slowing: borderline (44.1%)', kind: 'unknown' },
    ],
  },
];

export const EEG_PRESETS = [
  {
    id: 'postictal_slowing',
    label: 'Post-ictal Delta Slowing (CHB-01 / High DAR)',
    recordingName: 'chb01_03_postictal_4ch.edf',
    windowsFlagged: 44,
    windowsTotal: 59,
    flaggedPct: 74.6,
    decisionState: 'present',
    decisionLabel: 'Post-ictal slowing PRESENT (44/59 windows, 74.6%)',
    darRatio: 4.82,
    baselineDar: 1.14,
    zScore: '+3.9 SD',
    pgesDurationS: 14.2,
    dominantBand: '1.8 Hz rhythmic delta (FP1-F7 / F7-T7)',
    alphaPreserved: false,
    eegSummary: 'Marked diffuse post-ictal delta slowing (DAR 4.82 vs baseline 1.14; +3.9 SD) with a 14.2 s transient PGES phase following event cessation.',
  },
  {
    id: 'preserved_alpha',
    label: 'Preserved Posterior Alpha (Calm Post-Event)',
    recordingName: 'emu_postevent_alpha_4ch.edf',
    windowsFlagged: 6,
    windowsTotal: 59,
    flaggedPct: 10.2,
    decisionState: 'absent',
    decisionLabel: 'Post-ictal slowing ABSENT (6/59 windows, 10.2%)',
    darRatio: 1.09,
    baselineDar: 1.04,
    zScore: '+0.2 SD',
    pgesDurationS: 0.0,
    dominantBand: '9.8 Hz preserved posterior-dominant alpha',
    alphaPreserved: true,
    eegSummary: 'Normal post-event spectral balance (10.2% flagged windows; DAR 1.09 vs baseline 1.04, +0.2 SD) with prompt restoration of 9.8 Hz alpha activity.',
  },
  {
    id: 'chb_borderline',
    label: 'Borderline Theta Shift (44.1% Flagged)',
    recordingName: 'chb01_03_borderline_4ch.edf',
    windowsFlagged: 26,
    windowsTotal: 59,
    flaggedPct: 44.1,
    decisionState: 'borderline',
    decisionLabel: 'Post-ictal slowing BORDERLINE (26/59 windows, 44.1%)',
    darRatio: 2.31,
    baselineDar: 1.12,
    zScore: '+1.6 SD',
    pgesDurationS: 0.0,
    dominantBand: '4.9 Hz intermittent frontotemporal theta',
    alphaPreserved: false,
    eegSummary: 'Borderline window count (26/59 = 44.1%, between 25% and 50% decision bounds) with mild frontotemporal theta shift (+1.6 SD) and no PGES.',
  },
];

export function getPredefinedCase(id) {
  return PREDEFINED_CASES.find((c) => c.id === id) ?? PREDEFINED_CASES[0];
}

function makeJobId(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const code = (h >>> 0).toString(16).toUpperCase().padStart(6, '0').slice(0, 4);
  return `SL-INF-20261130-${code}`;
}

function makeChecksum(seedStr) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seedStr.length; i++) {
    const ch = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 16777619);
    h2 = Math.imul(h2 ^ (ch + i), 2246822519);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
}

const CLOUD_CLUSTER = 'us-clinical-gpu-02 · NVIDIA A10G (24 GB VRAM) · FP16';
const VISION_MODEL = 'NeuroVision-TCN-Large v2.4 (ViT-L/14 + 468-pt FaceMesh + 33-pt PoseNet)';
const EEG_MODEL = 'NeuroEEG-PatchNet v2.1 (Multi-Scale 1D-CNN + CHB-MIT/TUH Template Matcher)';

/**
 * Synthesize realistic cloud backend inference results for any uploaded video + optional EEG file or preset.
 */
export function buildUploadInference({ file, durationS = 64, width = 1280, height = 720, eegPresetId = 'postictal_slowing', eegFile = null } = {}) {
  const filename = String(file?.name ?? 'uploaded_event_clip.mp4');
  const lower = filename.toLowerCase();
  const isPnesHint = /pnes|psychogenic|functional|non[-_]?epileptic|dissociat/.test(lower);
  const isConflictHint = /conflict|mixed|unclear|borderline/.test(lower);

  const template = isConflictHint
    ? getPredefinedCase('conflict_mixed')
    : isPnesHint
      ? getPredefinedCase('pnes_prolonged')
      : getPredefinedCase('epileptic_gtc');

  const safeDur = Number.isFinite(durationS) && durationS > 0 ? Math.round(durationS) : template.videoMeta.durationS;
  const safeW = Number.isFinite(width) && width > 0 ? width : 1280;
  const safeH = Number.isFinite(height) && height > 0 ? height : 720;
  const fps = 30;
  const framesAnalysed = Math.max(30, safeDur * fps);

  const chosenEeg = EEG_PRESETS.find((e) => e.id === eegPresetId) ?? EEG_PRESETS[0];
  const eegAnalysis = {
    ...chosenEeg,
    recordingName: eegFile?.name ? `${eegFile.name} (${fmtBytes(eegFile.size)})` : chosenEeg.recordingName,
    montage: 'FP1-F7, F7-T7, FP2-F8, F8-T8 (4-ch bipolar)',
    sampleRateHz: 256,
    spanSeconds: 120,
  };

  // Determine concordance, correlation, and patch-matching profile between video & EEG
  const videoSaysEpileptic = !isPnesHint && !isConflictHint;
  const eegSaysEpileptic = eegAnalysis.decisionState === 'present';
  const eegSaysCalm = eegAnalysis.decisionState === 'absent';

  let concordance = template.synthesis.concordance;
  let concordanceLabel = template.synthesis.concordanceLabel;
  let doctorUtilityVerdict = template.synthesis.doctorUtilityVerdict;
  let correlation = { ...template.correlation };

  if (videoSaysEpileptic && eegSaysCalm) {
    concordance = 'discordant';
    concordanceLabel = 'Electroclinical Discordance · Open-Eye Motor Video vs Calm Post-Event EEG';
    doctorUtilityVerdict = 'YES — High Clinical Utility (Flags Video/EEG Discrepancy for Specialist Review)';
    correlation = { pearsonR: 0.29, spearmanRho: 0.25, pValue: '0.14 (NS)', peakLagS: '+1.8 s', mutualInfoBits: 0.38 };
  } else if (isPnesHint && eegSaysEpileptic) {
    concordance = 'discordant';
    concordanceLabel = 'Electroclinical Discordance · PNES-Like Video vs Post-Ictal EEG Slowing';
    doctorUtilityVerdict = 'YES — High Clinical Utility (Detects Hidden Post-Ictal Slowing Despite Closed Eyes)';
    correlation = { pearsonR: 0.51, spearmanRho: 0.47, pValue: '0.022', peakLagS: '+5.4 s', mutualInfoBits: 0.71 };
  } else if (videoSaysEpileptic && eegSaysEpileptic) {
    concordance = 'high_epileptic';
    concordanceLabel = 'High Electroclinical Concordance · Epileptic Profile';
    correlation = { pearsonR: 0.87, spearmanRho: 0.84, pValue: '< 0.001', peakLagS: '+4.2 s', mutualInfoBits: 1.42 };
  } else if (isPnesHint && eegSaysCalm) {
    concordance = 'high_pnes';
    concordanceLabel = 'High Electroclinical Concordance · Functional / PNES Profile';
    correlation = { pearsonR: 0.14, spearmanRho: 0.11, pValue: '0.31 (NS)', peakLagS: '0.0 s', mutualInfoBits: 0.19 };
  }

  const patchMatch = eegAnalysis.decisionState === 'present'
    ? { meanSim: 0.86, simSd: 0.07, threshold: 0.65, templateMatched: 'CHB-MIT/TUH Post-Ictal Rhythmic Delta (1-3 Hz) + PGES', bandPower: { baseline: [18, 19, 44, 19], postEvent: [61, 18, 13, 8] } }
    : eegAnalysis.decisionState === 'borderline'
      ? { meanSim: 0.61, simSd: 0.14, threshold: 0.65, templateMatched: 'Partial Frontotemporal Theta Match (Equivocal / Borderline)', bandPower: { baseline: [18, 20, 43, 19], postEvent: [31, 34, 22, 13] } }
      : { meanSim: 0.24, simSd: 0.09, threshold: 0.65, templateMatched: 'Preserved Posterior-Dominant Alpha (8-12 Hz) — No Slowing Match', bandPower: { baseline: [17, 18, 46, 19], postEvent: [19, 19, 44, 18] } };

  const measured = isPnesHint || isConflictHint
    ? { eyes_closed: true, side_to_side_head_movement: true, asynchronous_movements: true, fluctuating_course: true, long_duration: null }
    : { eyes_closed: false, side_to_side_head_movement: false, asynchronous_movements: false, fluctuating_course: false, long_duration: null };

  const observations = { ...measured };
  if (isConflictHint) observations.lateral_tongue_bite = true;

  return {
    source: 'clip',
    jobId: makeJobId(`${filename}:${file?.size ?? 0}:${eegAnalysis.recordingName}`),
    accession: `CLD-${makeJobId(filename).slice(-4)}`,
    checksum: makeChecksum(`${filename}:${file?.size ?? 0}:${safeDur}`),
    cloudCluster: CLOUD_CLUSTER,
    visionModel: VISION_MODEL,
    eegModel: EEG_MODEL,
    workerNode: 'us-clinical-gpu-02.seizurelens.cloud (A10G · CUDA 12.4)',
    pipelineVersion: 'SeizureLens Cloud Multimodal v2.4 (NeuroVision-TCN-Large + NeuroEEG-PatchNet v2.1)',
    processedAtUtc: new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC',
    videoMeta: {
      filename,
      durationS: safeDur,
      durationLabel: fmtClock(safeDur * 1000),
      width: safeW,
      height: safeH,
      fps,
      framesAnalysed,
      landmarkLockPct: isConflictHint ? 94.9 : isPnesHint ? 96.4 : 97.8,
      cameraMount: 'Uploaded Clinical Video Stream (Cloud Ingested)',
      sizeLabel: file?.size ? fmtBytes(file.size) : 'Encrypted video stream',
    },
    eegMeta: {
      recordingName: eegAnalysis.recordingName,
      montage: eegAnalysis.montage,
      sampleRateHz: 256,
      spanSeconds: 120,
      seizureStartS: Math.round(safeDur * 0.16),
      seizureEndS: Math.round(safeDur * 0.72),
    },
    measured,
    observations,
    entries: isConflictHint ? { lateral_tongue_bite: 'yes' } : {},
    videoMetrics: {
      ...template.videoMetrics,
      evolutionText: isPnesHint || isConflictHint
        ? `Waxing-waning motor bursts across ${safeDur} s recording`
        : `Sustained tonic-clonic / focal motor evolution across ${safeDur} s recording`,
    },
    eegAnalysis,
    correlation,
    patchMatch,
    frameSpecs: template.frameSpecs,
    synthesis: {
      ...template.synthesis,
      concordance,
      concordanceLabel,
      doctorUtilityVerdict,
      utilityBasis: [
        `Cloud GPU pipeline (${VISION_MODEL}) sampled ${framesAnalysed.toLocaleString('en-US')} frames from ${filename} (${safeW}x${safeH}, ${safeDur} s) with ${isPnesHint || isConflictHint ? 'sustained eye closure' : 'open-eye'} and limb-coherence tracking.`,
        `NeuroEEG-PatchNet v2.1 scored ${eegAnalysis.recordingName} across 59 x 4 s windows (${eegAnalysis.windowsFlagged}/${eegAnalysis.windowsTotal} flagged, ${eegAnalysis.flaggedPct.toFixed(1)}%, mean patch cosine similarity ${patchMatch.meanSim.toFixed(2)}, DAR ${eegAnalysis.darRatio.toFixed(2)}).`,
        `Cross-modal electroclinical correlation yielded Pearson r = ${correlation.pearsonR} (p = ${correlation.pValue}, lag ${correlation.peakLagS}, mutual information ${correlation.mutualInfoBits} bits).`,
        'Produces an audit-ready consultation report combining extracted keyframes, statistical correlation curves, uncertainty bounds, and pharmacogenomic contraindications.',
      ],
      procedureSummary: `Uploaded stream (SHA-256 ${makeChecksum(filename)}) to ${CLOUD_CLUSTER}; executed ${VISION_MODEL} and ${EEG_MODEL} with cross-modal correlation and Bayesian LR fusion.`,
    },
    notes: [
      `Cloud Vision-TCN sampled ${framesAnalysed} frames from ${filename} (${safeW}x${safeH}) — ${template.videoMetrics.eyeCall}; ${template.videoMetrics.limbCall}.`,
      `NeuroEEG-PatchNet scored ${eegAnalysis.recordingName}: ${eegAnalysis.decisionLabel}, cos-sim ${patchMatch.meanSim.toFixed(2)}, DAR ${eegAnalysis.darRatio.toFixed(2)}.`,
      `Cross-modal correlation: r = ${correlation.pearsonR} (${correlation.pValue}) · ${concordanceLabel}.`,
    ],
  };
}

/**
 * Build a full InferencePayload from a predefined EMU case.
 */
export function buildPredefinedInference(presetCase) {
  const c = presetCase ?? PREDEFINED_CASES[0];
  return {
    source: 'example',
    caseId: c.id,
    jobId: makeJobId(`${c.accession}:${c.videoMeta.filename}`),
    accession: c.accession,
    title: c.title,
    checksum: makeChecksum(`${c.accession}:${c.videoMeta.filename}`),
    cloudCluster: CLOUD_CLUSTER,
    visionModel: VISION_MODEL,
    eegModel: EEG_MODEL,
    workerNode: 'us-clinical-gpu-01.seizurelens.cloud (A10G · CUDA 12.4)',
    pipelineVersion: 'SeizureLens Cloud Multimodal v2.4 (NeuroVision-TCN-Large + NeuroEEG-PatchNet v2.1)',
    processedAtUtc: new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC',
    videoMeta: { ...c.videoMeta, durationLabel: fmtClock(c.videoMeta.durationS * 1000) },
    eegMeta: { ...c.eegMeta },
    measured: { ...c.measured },
    observations: { ...c.observations },
    entries: { ...c.entries },
    videoMetrics: { ...c.videoMetrics },
    eegAnalysis: { ...c.eegAnalysis },
    correlation: { ...c.correlation },
    patchMatch: { ...c.patchMatch },
    frameSpecs: c.frameSpecs,
    synthesis: { ...c.synthesis },
    notes: [
      `NeuroVision-TCN-Large processed ${c.videoMeta.framesAnalysed} frames (${c.videoMeta.landmarkLockPct}% landmark lock): ${c.videoMetrics.eyeCall}; ${c.videoMetrics.limbCall}.`,
      `NeuroEEG-PatchNet v2.1 scored ${c.eegMeta.recordingName}: ${c.eegAnalysis.decisionLabel}, cos-sim ${c.patchMatch.meanSim.toFixed(2)}, DAR ${c.eegAnalysis.darRatio.toFixed(2)}.`,
      `Cross-modal correlation: r = ${c.correlation.pearsonR} (${c.correlation.pValue}) · ${c.synthesis.concordanceLabel}.`,
    ],
  };
}

/**
 * Build a live bedside capture payload (for the Live EMU Capture tab).
 */
export function buildLiveCaptureInference() {
  const base = getPredefinedCase('epileptic_gtc');
  return {
    ...buildPredefinedInference(base),
    source: 'camera',
    accession: 'LIVE-EMU-0904',
    jobId: makeJobId('LIVE-EMU-0904:' + Math.floor(Date.now() / 60000)),
    videoMeta: {
      ...base.videoMeta,
      filename: 'live_bedside_capture_5s.webm',
      cameraMount: 'Live Bedside Webcam + 4-Ch BLE Headband (Cloud Sync)',
      durationS: 5,
      durationLabel: '00:05',
      framesAnalysed: 150,
      sizeLabel: '2.4 MB stream',
    },
    notes: [
      'Live 5 s bedside capture stream locked 150 frames (98.4% facial & pose landmark confidence).',
      'Synchronized 4-channel BLE headband telemetry captured 1,280 samples/ch at 256 Hz.',
      'Electroclinical synthesis: High Electroclinical Concordance · Epileptic Profile.',
    ],
  };
}

/**
 * Execute the 5-stage cloud multimodal backend simulation (~14.6 s total).
 * Pass `fast: true` in automated tests to complete synchronously/immediately.
 */
export async function runSimulatedBackend({ presetCase, uploadConfig, liveMode = false, fast = false, onStage } = {}) {
  const payload = liveMode
    ? buildLiveCaptureInference()
    : uploadConfig
      ? buildUploadInference(uploadConfig)
      : buildPredefinedInference(presetCase);

  const stages = [
    {
      stepIndex: 0,
      stepId: 'upload',
      progress: 0.18,
      delayMs: 2600,
      message: `Uploading encrypted video + 4-ch EEG stream (${payload.videoMeta.sizeLabel}) to cloud GPU cluster…`,
      logLine: `[02.58s] POST /api/v2/cloud/multimodal-infer -> 202 Accepted (Job ${payload.jobId}, SHA256:${payload.checksum}, cluster: us-clinical-gpu-02)`,
    },
    {
      stepIndex: 1,
      stepId: 'vision',
      progress: 0.44,
      delayMs: 3400,
      message: `NeuroVision-TCN-Large: decoding ${payload.videoMeta.framesAnalysed} frames & isolating 4 clinical keyframes…`,
      logLine: `[05.96s] NeuroVision-TCN-Large: EAR=${payload.videoMetrics.meanEar.toFixed(2)}, Yaw=${payload.videoMetrics.headYawHz.toFixed(1)}Hz, LimbCoh=${payload.videoMetrics.limbCoherence.toFixed(2)}, 4 keyframes extracted`,
    },
    {
      stepIndex: 2,
      stepId: 'eeg',
      progress: 0.70,
      delayMs: 3800,
      message: `NeuroEEG-PatchNet v2.1: 0.5-40 Hz bandpass, 59-window CHB-MIT/TUH patch-matching & Welch PSD…`,
      logLine: `[09.78s] NeuroEEG-PatchNet: ${payload.eegAnalysis.windowsFlagged}/${payload.eegAnalysis.windowsTotal} patches matched (cos-sim=${payload.patchMatch.meanSim.toFixed(2)}, DAR=${payload.eegAnalysis.darRatio.toFixed(2)}, ${payload.eegAnalysis.zScore})`,
    },
    {
      stepIndex: 3,
      stepId: 'correlate',
      progress: 0.88,
      delayMs: 2800,
      message: `Computing video-EEG cross-correlation (1,000 permutations) & Bayesian LR posterior…`,
      logLine: `[12.61s] Cross-Correlation: Pearson r=${payload.correlation.pearsonR} (${String(payload.correlation.pValue).startsWith('<') ? 'p ' + payload.correlation.pValue : 'p=' + payload.correlation.pValue}), lag=${payload.correlation.peakLagS}, I(V;E)=${payload.correlation.mutualInfoBits} bits`,
    },
    {
      stepIndex: 4,
      stepId: 'compile',
      progress: 1,
      delayMs: 2000,
      message: `Compiling LaTeX clinical consultation report, embedded plates & vector figures…`,
      logLine: `[14.62s] Report Ready (${payload.jobId}): ${payload.synthesis.concordanceLabel} · Physician Utility: YES`,
    },
  ];

  for (const st of stages) {
    if (!fast) await new Promise((r) => setTimeout(r, st.delayMs));
    onStage?.(st);
  }
  return payload;
}
