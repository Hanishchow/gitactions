/**
 * Probability ledger for seizure-like events: epileptic vs psychogenic
 * non-epileptic seizures (PNES).
 *
 * Each quantitative sign contributes a log likelihood ratio (log LR) toward
 * "epileptic". The posterior is obtained by adding those log LRs to the
 * logit of a prior. Qualitative signs are listed for the clinician but never
 * change the probability.
 */

const Z = 1.96;
const LN5 = Math.log(5);

const sigmoid = (x) =>
  x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));

const logit = (p) => Math.log(p / (1 - p));

/**
 * Convert 2x2 counts to likelihood ratios and standard deviations of their
 * logs. A 0.5 continuity correction is added to every cell.
 *
 * @param {{pnesYes:number,pnesNo:number,esYes:number,esNo:number}} counts
 * @returns {{lrPresent:number,lrAbsent:number,sdPresent:number,sdAbsent:number}}
 *   `present` means the sign is true.
 */
export function lrFromCounts({ pnesYes, pnesNo, esYes, esNo }) {
  const a = pnesYes + 0.5;
  const b = pnesNo + 0.5;
  const c = esYes + 0.5;
  const d = esNo + 0.5;
  const n1 = a + b; // PNES group
  const n2 = c + d; // epileptic group

  const lrPresent = c / n2 / (a / n1);
  const lrAbsent = d / n2 / (b / n1);

  const sdPresent = Math.sqrt(1 / a - 1 / n1 + (1 / c - 1 / n2));
  const sdAbsent = Math.sqrt(1 / b - 1 / n1 + (1 / d - 1 / n2));

  return { lrPresent, lrAbsent, sdPresent, sdAbsent };
}

const sdFromCI = (lo, hi) => (Math.log(hi) - Math.log(lo)) / (2 * Z);

const fromSensSpec = (sens, spec) => ({
  lrPresent: sens / (1 - spec),
  lrAbsent: (1 - sens) / spec,
});

const chung = lrFromCounts({ pnesYes: 50, pnesNo: 2, esYes: 4, esNo: 152 });

const QUAL_SOURCE =
  'Avbersek & Sisodiya 2010, J Neurol Neurosurg Psychiatry, doi:10.1136/jnnp.2009.197996';

const qualitative = (id, label, favours, source = QUAL_SOURCE) => ({
  id,
  label,
  favours,
  source,
  qualitative: true,
});

/**
 * The sign table. Quantitative signs carry lrPresent / lrAbsent and the
 * standard deviation of their log LR; qualitative signs carry `favours` and
 * are never multiplied into the odds.
 */
export const SIGNS = [
  {
    id: 'eyes_closed',
    group: 'eyes',
    label: 'Eyes closed during the event',
    source: 'Chung 2006, Neurology, doi:10.1212/01.wnl.0000218160.31537.87',
    lrPresent: chung.lrPresent,
    lrAbsent: chung.lrAbsent,
    sdPresent: chung.sdPresent,
    sdAbsent: chung.sdAbsent,
    ci: 'published',
  },
  {
    id: 'lateral_tongue_bite',
    group: 'injury',
    label: 'Bite on the side of the tongue',
    source: 'Brigo 2012, Epilepsy Behav, doi:10.1016/j.yebeh.2012.06.020',
    lrPresent: 21.386,
    lrAbsent: 0.785,
    sdPresent: sdFromCI(1.325, 345.169),
    sdAbsent: sdFromCI(0.705, 0.875),
    ci: 'published',
  },
  {
    id: 'prolactin_raised',
    group: 'lab',
    label: 'Serum prolactin raised 10-20 min after the event',
    source:
      'Chen 2005, AAN guideline, Neurology, doi:10.1212/01.wnl.0000178391.96957.d0',
    ...fromSensSpec(0.6, 0.96),
    sdPresent: 0.5,
    sdAbsent: 0.5,
    ci: 'assumed',
  },
  {
    id: 'hrv_csi_high',
    group: 'autonomic',
    label: 'Cardiosympathetic index high (heart-rate variability)',
    source:
      'Ponnusamy 2012, Epilepsia, doi:10.1111/j.1528-1167.2012.03518.x',
    ...fromSensSpec(0.88, 0.73),
    sdPresent: 0.6,
    sdAbsent: 0.6,
    ci: 'assumed',
    warning: 'small in-sample study',
  },
  qualitative('long_duration', 'Long duration of the event', 'pnes'),
  qualitative('fluctuating_course', 'Fluctuating course', 'pnes'),
  qualitative('asynchronous_movements', 'Asynchronous movements', 'pnes'),
  qualitative('pelvic_thrusting', 'Pelvic thrusting', 'pnes'),
  qualitative(
    'side_to_side_head_movement',
    'Side-to-side head movement',
    'pnes',
  ),
  qualitative('ictal_crying', 'Ictal crying', 'pnes'),
  qualitative('memory_of_event', 'Memory of the event', 'pnes'),
  qualitative('no_postictal_confusion', 'No postictal confusion', 'pnes'),
  qualitative(
    'postictal_stertorous_breathing',
    'Postictal stertorous breathing',
    'epileptic',
    'Rosemergy 2013, Epilepsy Behav, doi:10.1016/j.yebeh.2012.12.024',
  ),
];

const byId = new Map(SIGNS.map((sign) => [sign.id, sign]));

/** Stable, locale-independent string ordering. */
const compareIds = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Combine a prior probability with observed clinical signs.
 *
 * `observations` maps sign id -> true / false / undefined. Missing or
 * undefined signs contribute nothing. Custom signs ({id,label,logLR,sd,group})
 * contribute their logLR when observed true and -logLR when observed false.
 * Only one sign per group is kept (the one with the largest |logLR|).
 *
 * @param {{prior?:number,observations?:Object<string,boolean|undefined>,custom?:Array}} options
 * @returns {{
 *   probEpileptic:number,
 *   interval:[number,number],
 *   logOdds:number,
 *   contributions:Array,
 *   qualitative:Array,
 *   conflict:boolean,
 *   warnings:string[]
 * }}
 */
export function posterior({ prior = 0.5, observations = {}, custom = [] } = {}) {
  if (typeof prior !== 'number' || !Number.isFinite(prior) || prior <= 0 || prior >= 1) {
    throw new RangeError(`prior must be strictly between 0 and 1 (got ${prior})`);
  }

  const signs = new Map(byId);
  for (const c of custom) signs.set(c.id, { ...c, custom: true });

  // Sort ids so the result never depends on observation insertion order.
  const candidates = [];
  const qualitativeOut = [];

  for (const id of Object.keys(observations).sort(compareIds)) {
    const sign = signs.get(id);
    if (!sign) throw new Error(`Unknown sign id: ${id}`);

    const value = observations[id];
    // undefined and null both mean "not observed" (the sign extractor reports unknown as null).
    // Without this, Boolean(null) was false and an unknown sign was scored as "absent".
    if (value === undefined || value === null) continue;
    if (typeof value !== 'boolean') {
      throw new TypeError(`Observation ${id} must be true, false, null, or undefined`);
    }

    if (sign.qualitative) {
      if (Boolean(value)) {
        qualitativeOut.push({
          id: sign.id,
          label: sign.label,
          favours: sign.favours,
          source: sign.source,
        });
      }
      continue;
    }

    const present = Boolean(value);
    let logLR;
    let sd;
    if (sign.custom) {
      // A custom sign may give separate logLR/sd for "present" and "absent"
      // (logLRAbsent, sdAbsent), because a test's LR+ and LR- are not mirror images.
      // Without them, absent is the mirror image of present.
      const fin = (v) => Number.isFinite(v);
      logLR = present ? sign.logLR : fin(sign.logLRAbsent) ? sign.logLRAbsent : -sign.logLR;
      sd = present
        ? (fin(sign.sd) ? sign.sd : 0)
        : fin(sign.sdAbsent) ? sign.sdAbsent : fin(sign.sd) ? sign.sd : 0;
    } else {
      logLR = Math.log(present ? sign.lrPresent : sign.lrAbsent);
      sd = present ? sign.sdPresent : sign.sdAbsent;
    }

    candidates.push({
      id: sign.id,
      label: sign.label,
      group: sign.group,
      logLR,
      lr: Math.exp(logLR),
      sd,
      source: sign.source,
      ci: sign.ci,
      warning: sign.warning,
    });
  }

  // Correlation guard: one contribution per group, largest |logLR| wins.
  const groupKey = (c) =>
    c.group === undefined || c.group === null ? `\u0000${c.id}` : c.group;
  const keptByGroup = new Map();
  const dropped = [];

  for (const c of candidates) {
    const key = groupKey(c);
    const current = keptByGroup.get(key);
    if (!current) {
      keptByGroup.set(key, c);
      continue;
    }
    const better =
      Math.abs(c.logLR) > Math.abs(current.logLR) ||
      (Math.abs(c.logLR) === Math.abs(current.logLR) &&
        compareIds(c.id, current.id) < 0);
    if (better) {
      dropped.push(current);
      keptByGroup.set(key, c);
    } else {
      dropped.push(c);
    }
  }

  const kept = [...keptByGroup.values()].sort((a, b) => compareIds(a.id, b.id));

  const warnings = dropped
    .map(
      (c) =>
        `${c.id} ignored: same group as ${keptByGroup.get(groupKey(c)).id}`,
    )
    .sort(compareIds);
  for (const c of kept) if (c.warning) warnings.push(c.warning);

  const logOdds =
    logit(prior) + kept.reduce((sum, c) => sum + c.logLR, 0);
  const sdTotal = Math.sqrt(
    kept.reduce((sum, c) => sum + c.sd * c.sd, 0),
  );

  const result = {
    probEpileptic: sigmoid(logOdds),
    interval: [
      sigmoid(logOdds - Z * sdTotal),
      sigmoid(logOdds + Z * sdTotal),
    ],
    logOdds,
    contributions: kept.map((c) => ({
      id: c.id,
      label: c.label,
      group: c.group,
      logLR: c.logLR,
      lr: c.lr,
      sd: c.sd,
      source: c.source,
      ci: c.ci,
    })),
    qualitative: qualitativeOut,
    conflict:
      kept.some((c) => c.logLR >= LN5) &&
      kept.some((c) => c.logLR <= -LN5),
    warnings,
  };

  // Keep the raw observations available to nextBestTest without changing the
  // documented, serialisable shape of the result.
  Object.defineProperty(result, 'observations', {
    value: { ...observations },
    enumerable: false,
  });

  return result;
}

/** Expected information gain (bits) of a binary test at probability p. */
function expectedInfoGainBits(p, sens, spec) {
  const clamp = (x) => Math.min(1 - 1e-12, Math.max(1e-12, x));
  const entropy = (q) => {
    q = clamp(q);
    return -(q * Math.log2(q) + (1 - q) * Math.log2(1 - q));
  };

  const pPositive = sens * p + (1 - spec) * (1 - p);
  const pNegative = 1 - pPositive;
  const postPositive = pPositive > 0 ? clamp((sens * p) / pPositive) : 0.5;
  const postNegative =
    pNegative > 0 ? clamp(((1 - sens) * p) / pNegative) : 0.5;

  const gain =
    entropy(p) -
    (pPositive * entropy(postPositive) + pNegative * entropy(postNegative));
  return Math.max(0, gain);
}

/**
 * Suggest the next useful test(s), most important first.
 *
 * @param {ReturnType<typeof posterior>} result
 * @param {string[]} [done] tests already performed (accepts "prolactin" or
 *   "prolactin_raised")
 * @returns {Array<{test:string,reason:string,expectedInfoGain?:number}>}
 */
export function nextBestTest(result, done = []) {
  const doneSet = new Set(done.map(String));
  const observations = result.observations || {};
  const wasObserved = (id) =>
    (Object.prototype.hasOwnProperty.call(observations, id) &&
      observations[id] !== undefined &&
      observations[id] !== null) ||
    (result.contributions || []).some((c) => c.id === id);

  const suggestions = [];
  const p = result.probEpileptic;
  const [lo, hi] = result.interval;
  const keptCount = (result.contributions || []).length;

  const videoReasons = [];
  if (result.conflict) videoReasons.push('the signs conflict');
  if (hi - lo > 0.5) videoReasons.push('the uncertainty interval is wide');
  if (keptCount >= 2 && p > 0.2 && p < 0.8) {
    videoReasons.push('the probability remains equivocal');
  }
  if (videoReasons.length > 0) {
    suggestions.push({
      test: 'video_eeg',
      reason:
        'Video-EEG is the gold standard for distinguishing epileptic from ' +
        `non-epileptic events (${videoReasons.join('; ')}).`,
      priority: result.conflict ? 0 : 2,
    });
  }

  const prolactinDone =
    doneSet.has('prolactin') || doneSet.has('prolactin_raised');
  if (!wasObserved('prolactin_raised') && !prolactinDone) {
    suggestions.push({
      test: 'prolactin',
      reason:
        'Serum prolactin measured in the 10-20 minute window after the event ' +
        'adds information (sensitivity 0.60, specificity 0.96).',
      expectedInfoGain: expectedInfoGainBits(p, 0.6, 0.96),
      priority: 1,
    });
  }

  suggestions.sort(
    (a, b) =>
      a.priority - b.priority ||
      compareIds(a.test, b.test),
  );

  return suggestions.map(({ priority, ...suggestion }) => suggestion);
}
