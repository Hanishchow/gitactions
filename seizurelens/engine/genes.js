/**
 * Gene and drug check (task T7).
 *
 * `drugLights(variants)` turns variants that a lab has ALREADY classified into
 * a green / amber / red light per anti-seizure drug, using the sourced rows in
 * `genes.json`. The tool never classifies variants itself, and variants of
 * uncertain significance (or benign ones) never match any row, so they can
 * never turn a light red.
 *
 * Input:  [{ gene: 'SCN1A', classification: 'pathogenic', zygosity?: 'heterozygous' }, ...]
 *         HLA results use { gene: 'HLA-B*15:02', classification: 'carrier' }.
 *         CYP2C9 uses the lab's phenotype: 'poor_metabolizer' / 'intermediate_metabolizer'.
 * Output: { [drug]: { light, favoured, considered, conflict, matched, reasons: [...] } }
 *         for every drug that appears in a verified row (sorted by name).
 *         `matched: false` means "no genetic flag in our table", which is not a
 *         safety guarantee.
 */

import GENES from './genes.json' with { type: 'json' };

// avoid = red, caution = amber, prefer = green and favoured, consider = green and "worth considering" (weak evidence).
export const ADVICE = ['avoid', 'caution', 'prefer', 'consider'];

/** Classifications that must never trigger anything. */
export const NEVER_USABLE = new Set([
  'uncertain_significance',
  'likely_benign',
  'benign',
]);

const SYNONYMS = {
  vus: 'uncertain_significance',
  variant_of_uncertain_significance: 'uncertain_significance',
  positive: 'carrier',
  present: 'carrier',
};

const ZYGOSITY_ALLELES = { homozygous: 2, heterozygous: 1, hemizygous: 1 };

const LIGHT_RANK = { green: 0, amber: 1, red: 2 };

const DOI_PATTERN = /^10\.\d{4,9}\/\S+$/;
const GENE_PATTERN = /^[A-Z][A-Z0-9-]*(\*[0-9]+:[0-9]+)?$/;
const CLASS_PATTERN = /^[a-z_]+$/;

export const normaliseGene = (gene) => String(gene ?? '').trim().toUpperCase();

export const normaliseClass = (classification) => {
  const key = String(classification ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  return SYNONYMS[key] ?? key;
};

const normaliseZygosity = (zygosity) => {
  const key = String(zygosity ?? '').trim().toLowerCase();
  return key in ZYGOSITY_ALLELES ? key : null;
};

const isNonEmptyString = (x) => typeof x === 'string' && x.trim().length > 0;

/**
 * Check a gene table. Returns a list of problems (empty when the table is fine).
 * Used by genes.test.js and usable in CI.
 */
export function validateTable(table) {
  const problems = [];
  if (!table || !Array.isArray(table.rows)) {
    return ['table.rows must be an array'];
  }

  const classes = table.drugClasses ?? {};
  for (const [name, members] of Object.entries(classes)) {
    if (
      !Array.isArray(members) ||
      members.length === 0 ||
      !members.every(isNonEmptyString)
    ) {
      problems.push(`drugClasses["${name}"] must be a non-empty array of drug names`);
    }
  }

  const seen = new Set();
  table.rows.forEach((row, i) => {
    const where = `row ${i} (${row?.gene}/${row?.drug})`;
    if (!row || typeof row !== 'object') {
      problems.push(`${where}: not an object`);
      return;
    }
    if (!isNonEmptyString(row.gene) || !GENE_PATTERN.test(row.gene)) {
      problems.push(`${where}: gene must look like SCN1A or HLA-B*15:02`);
    }
    if (!isNonEmptyString(row.drug)) problems.push(`${where}: drug missing`);
    if (!ADVICE.includes(row.advice)) {
      problems.push(`${where}: advice must be one of ${ADVICE.join(', ')}`);
    }
    if (!isNonEmptyString(row.evidence)) problems.push(`${where}: evidence missing`);
    if (!isNonEmptyString(row.note)) problems.push(`${where}: note missing`);
    if (typeof row.verified !== 'boolean') {
      problems.push(`${where}: verified must be true or false`);
    }
    if (
      !Array.isArray(row.variantClasses) ||
      row.variantClasses.length === 0 ||
      !row.variantClasses.every((c) => typeof c === 'string' && CLASS_PATTERN.test(c))
    ) {
      problems.push(`${where}: variantClasses must be a non-empty list of snake_case names`);
    } else {
      for (const c of row.variantClasses) {
        if (NEVER_USABLE.has(c)) {
          problems.push(`${where}: variantClasses may not contain "${c}"`);
        }
      }
    }
    if (row.verified === true) {
      if (!isNonEmptyString(row.doi) || !DOI_PATTERN.test(row.doi)) {
        problems.push(`${where}: a verified row needs a DOI`);
      }
      if (!isNonEmptyString(row.citation)) {
        problems.push(`${where}: a verified row needs a citation`);
      }
    } else if (row.doi != null && !DOI_PATTERN.test(row.doi)) {
      problems.push(`${where}: doi is present but malformed`);
    }
    if (row.otherDois !== undefined) {
      if (
        !Array.isArray(row.otherDois) ||
        !row.otherDois.every((d) => typeof d === 'string' && DOI_PATTERN.test(d))
      ) {
        problems.push(`${where}: otherDois must be a list of DOIs`);
      }
    }
    if (row.recessive !== undefined && typeof row.recessive !== 'boolean') {
      problems.push(`${where}: recessive must be true or false`);
    }
    const key = `${normaliseGene(row.gene)}|${String(row.drug).toLowerCase()}`;
    if (seen.has(key)) problems.push(`${where}: duplicate gene+drug`);
    seen.add(key);
  });
  return problems;
}

const toRecords = (variants) => {
  if (!Array.isArray(variants)) {
    throw new TypeError('variants must be an array');
  }
  return variants.map((v, index) => {
    if (!v || typeof v !== 'object') {
      throw new TypeError(`variants[${index}] must be an object`);
    }
    return {
      index,
      input: v,
      gene: normaliseGene(v.gene),
      cls: normaliseClass(v.classification),
      zygosity: normaliseZygosity(v.zygosity),
    };
  });
};

/**
 * For a recessive row, decide whether the matching records show two alleles.
 * Returns 'full' (two alleles), 'unconfirmed' (zygosity unknown, so maybe)
 * or 'carrier' (exactly one known allele).
 */
function recessiveStatus(matching) {
  let alleles = 0; // alleles whose zygosity the lab stated
  let unknown = 0; // records with no stated zygosity
  for (const r of matching) {
    if (r.zygosity === null) unknown += 1;
    else alleles += ZYGOSITY_ALLELES[r.zygosity];
  }
  if (alleles >= 2) return 'full';
  if (unknown > 0) return 'unconfirmed';
  return 'carrier';
}

function evaluate(variants, { table = GENES, includeUnverified = false } = {}) {
  const records = toRecords(variants);
  const rows = table.rows.filter((r) => includeUnverified || r.verified === true);
  const classes = table.drugClasses ?? {};
  const membersOf = (drug) => classes[drug] ?? [drug];

  const lights = {};
  for (const row of rows) {
    for (const drug of membersOf(row.drug)) {
      lights[drug] ??= { light: 'green', favoured: false, considered: false, conflict: false, matched: false, reasons: [] };
    }
  }

  const status = new Map(); // record index -> 'used' | 'single_allele_recessive'
  for (const row of rows) {
    const geneKey = normaliseGene(row.gene);
    const wanted = new Set(row.variantClasses.map(normaliseClass));
    const matching = records.filter(
      (r) => r.gene === geneKey && !NEVER_USABLE.has(r.cls) && wanted.has(r.cls),
    );
    if (matching.length === 0) continue;

    let advice = row.advice;
    let unconfirmed = false;
    if (row.recessive) {
      const zygosity = recessiveStatus(matching);
      if (zygosity === 'carrier') {
        for (const r of matching) {
          if (!status.has(r.index)) status.set(r.index, 'single_allele_recessive');
        }
        continue;
      }
      if (zygosity === 'unconfirmed') {
        // We cannot show two alleles: never go red on a maybe, and never call
        // a drug favoured on a maybe.
        unconfirmed = true;
        if (advice === 'prefer' || advice === 'consider') {
          for (const r of matching) {
            if (!status.has(r.index)) status.set(r.index, 'single_allele_recessive');
          }
          continue;
        }
        advice = 'caution';
      }
    }

    for (const r of matching) status.set(r.index, 'used');

    for (const drug of membersOf(row.drug)) {
      const entry = lights[drug];
      entry.matched = true;
      entry.reasons.push({
        gene: row.gene,
        advice,
        rowAdvice: row.advice,
        zygosityUnconfirmed: unconfirmed,
        viaClass: classes[row.drug] ? row.drug : null,
        evidence: row.evidence,
        doi: row.doi ?? null,
        otherDois: row.otherDois ?? [],
        citation: row.citation ?? null,
        note: row.note,
      });
      const light = advice === 'avoid' ? 'red' : advice === 'caution' ? 'amber' : 'green';
      if (LIGHT_RANK[light] > LIGHT_RANK[entry.light]) entry.light = light;
    }
  }

  const sorted = {};
  for (const drug of Object.keys(lights).sort()) {
    const entry = lights[drug];
    const hasPrefer = entry.reasons.some((r) => r.advice === 'prefer');
    const hasConsider = entry.reasons.some((r) => r.advice === 'consider');
    entry.favoured = hasPrefer && entry.light === 'green';
    entry.considered = hasConsider && !hasPrefer && entry.light === 'green';
    // a positive reason that a warning overrides: the person should see both
    entry.conflict = (hasPrefer || hasConsider) && entry.light !== 'green';
    sorted[drug] = entry;
  }
  return { lights: sorted, records, status };
}

/**
 * Green / amber / red per drug. See the file header for the input format.
 *
 * @param {Array<{gene:string, classification:string, zygosity?:string}>} variants
 * @param {{table?:object, includeUnverified?:boolean}} [options]
 */
export function drugLights(variants, options) {
  return evaluate(variants, options).lights;
}

/**
 * Variants that did not feed any light, with the reason, so the report can say
 * "reported but not used" instead of hiding them.
 * reason: 'not_usable_class' (uncertain/benign), 'single_allele_recessive',
 *         or 'no_matching_row'.
 */
export function unusedVariants(variants, options) {
  const { records, status } = evaluate(variants, options);
  const out = [];
  for (const r of records) {
    if (status.get(r.index) === 'used') continue;
    const reason = NEVER_USABLE.has(r.cls)
      ? 'not_usable_class'
      : (status.get(r.index) ?? 'no_matching_row');
    out.push({ variant: r.input, reason });
  }
  return out;
}

export { GENES };
