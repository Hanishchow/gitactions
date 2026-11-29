import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ADVICE,
  GENES,
  NEVER_USABLE,
  drugLights,
  unusedVariants,
  validateTable,
} from './genes.js';

const v = (gene, classification, zygosity) =>
  zygosity ? { gene, classification, zygosity } : { gene, classification };

const lightOf = (lights, drug) => lights[drug].light;

const row = (overrides = {}) => ({
  gene: 'SCN1A',
  variantClasses: ['pathogenic'],
  drug: 'lamotrigine',
  advice: 'avoid',
  evidence: 'case series',
  doi: '10.1111/j.1528-1157.1998.tb01413.x',
  citation: 'Guerrini 1998',
  verified: true,
  note: 'x',
  ...overrides,
});

// ---------------------------------------------------------------- schema

test('the shipped table passes the schema checks', () => {
  assert.deepEqual(validateTable(GENES), []);
});

test('every verified row has a DOI and a citation', () => {
  const verified = GENES.rows.filter((r) => r.verified === true);
  assert.ok(verified.length >= 2);
  for (const r of verified) {
    assert.match(r.doi, /^10\.\d{4,9}\/\S+$/, `${r.gene}/${r.drug} has no DOI`);
    assert.ok(r.citation && r.citation.length > 0, `${r.gene}/${r.drug} has no citation`);
    for (const d of r.otherDois ?? []) assert.match(d, /^10\.\d{4,9}\/\S+$/);
  }
});

test('advice values are limited to avoid / caution / prefer / consider', () => {
  assert.deepEqual(ADVICE, ['avoid', 'caution', 'prefer', 'consider']);
  for (const r of GENES.rows) assert.ok(ADVICE.includes(r.advice));
});

test('"consider" is used only for the tiny series, and tiny series never use "prefer"', () => {
  const consider = GENES.rows.filter((r) => r.advice === 'consider').map((r) => `${r.gene}/${r.drug}`);
  assert.deepEqual(consider.sort(), ['KCNQ2/phenytoin', 'SCN8A/phenytoin']);
  for (const r of GENES.rows) {
    if (/case series \((4|15) /.test(r.evidence)) assert.notEqual(r.advice, 'prefer', `${r.gene}/${r.drug}`);
  }
});

test('rows that rest on opinion only stay hidden: they are unverified', () => {
  const opinion = GENES.rows.filter((r) => /opinion/.test(r.evidence));
  assert.ok(opinion.length >= 1);
  for (const r of opinion) assert.equal(r.verified, false, `${r.gene}/${r.drug}`);
});

test('no row can ever match an uncertain or benign classification', () => {
  for (const r of GENES.rows) {
    for (const c of r.variantClasses) assert.ok(!NEVER_USABLE.has(c), `${r.gene}: ${c}`);
  }
});

test('the two rows verified before this task are still there with their papers', () => {
  const scn1a = GENES.rows.find((r) => r.gene === 'SCN1A' && r.drug === 'lamotrigine');
  assert.equal(scn1a.advice, 'avoid');
  assert.equal(scn1a.verified, true);
  assert.equal(scn1a.doi, '10.1111/j.1528-1157.1998.tb01413.x');

  const hla = GENES.rows.find((r) => r.gene === 'HLA-B*15:02' && r.drug === 'carbamazepine');
  assert.equal(hla.advice, 'avoid');
  assert.equal(hla.verified, true);
  // Round 2: the guideline (CPIC) is now the primary paper; the two earlier papers still back the row.
  assert.equal(hla.doi, '10.1002/cpt.1004');
  assert.ok(hla.otherDois.includes('10.1111/epi.12802'));
  assert.ok(hla.otherDois.includes('10.1111/epi.12564'));
});

test('every gene named in the brief has a row', () => {
  const genes = new Set(GENES.rows.map((r) => r.gene));
  for (const g of ['POLG', 'CYP2C9', 'SCN2A', 'SCN8A', 'KCNQ2', 'TSC1', 'TSC2', 'ALDH7A1', 'SLC2A1']) {
    assert.ok(genes.has(g), `missing ${g}`);
  }
});

test('the schema check catches the mistakes it exists for', () => {
  const bad = (overrides) => validateTable({ rows: [row(overrides)] });
  assert.ok(bad({ doi: undefined }).some((p) => /needs a DOI/.test(p)));
  assert.ok(bad({ doi: 'not-a-doi' }).some((p) => /needs a DOI/.test(p)));
  assert.ok(bad({ advice: 'maybe' }).some((p) => /advice/.test(p)));
  assert.ok(bad({ variantClasses: ['uncertain_significance'] }).some((p) => /may not contain/.test(p)));
  assert.ok(bad({ variantClasses: [] }).some((p) => /variantClasses/.test(p)));
  assert.ok(bad({ verified: 'yes' }).some((p) => /verified/.test(p)));
  assert.ok(bad({ gene: 'scn1a gene' }).some((p) => /gene must look like/.test(p)));
  assert.ok(
    validateTable({ rows: [row(), row()] }).some((p) => /duplicate/.test(p)),
  );
  // An unverified row may be missing its DOI.
  assert.deepEqual(validateTable({ rows: [row({ verified: false, doi: null })] }), []);
});

// ---------------------------------------------------------------- lights

test('with no variants every drug is green and nothing is flagged', () => {
  const lights = drugLights([]);
  assert.ok('lamotrigine' in lights && 'carbamazepine' in lights);
  for (const [drug, entry] of Object.entries(lights)) {
    assert.equal(entry.light, 'green', drug);
    assert.equal(entry.matched, false, drug);
    assert.deepEqual(entry.reasons, [], drug);
  }
});

test('SCN1A pathogenic turns lamotrigine red, with its paper', () => {
  const lights = drugLights([v('SCN1A', 'pathogenic')]);
  assert.equal(lightOf(lights, 'lamotrigine'), 'red');
  assert.equal(lights.lamotrigine.reasons[0].doi, '10.1111/j.1528-1157.1998.tb01413.x');
  assert.equal(lightOf(lights, 'carbamazepine'), 'green');
});

test('input is normalised: case, spaces and wording', () => {
  const lights = drugLights([v(' scn1a ', 'Likely pathogenic')]);
  assert.equal(lightOf(lights, 'lamotrigine'), 'red');
});

test('variants of uncertain significance never turn anything red or amber', () => {
  const lights = drugLights([
    v('SCN1A', 'uncertain_significance'),
    v('SCN1A', 'VUS'),
    v('SCN1A', 'Variant of uncertain significance'),
    v('POLG', 'uncertain significance', 'homozygous'),
    v('HLA-B*15:02', 'VUS'),
    v('SCN2A', 'likely benign'),
    v('KCNQ2', 'benign'),
  ]);
  for (const [drug, entry] of Object.entries(lights)) {
    assert.equal(entry.light, 'green', drug);
    assert.equal(entry.matched, false, drug);
  }
});

test('property: for every row, an uncertain or benign call leaves every light green', () => {
  for (const r of GENES.rows) {
    for (const cls of NEVER_USABLE) {
      const lights = drugLights([v(r.gene, cls, 'homozygous')]);
      for (const entry of Object.values(lights)) assert.equal(entry.light, 'green');
    }
  }
});

test('property: a red light always comes from a verified avoid row with a DOI', () => {
  for (const r of GENES.rows) {
    const cls = r.variantClasses[0];
    const lights = drugLights([v(r.gene, cls, 'homozygous')]);
    for (const [drug, entry] of Object.entries(lights)) {
      if (entry.light !== 'red') continue;
      const reds = entry.reasons.filter((x) => x.advice === 'avoid');
      assert.ok(reds.length > 0, `${r.gene} -> ${drug}`);
      for (const reason of reds) assert.match(reason.doi, /^10\./);
    }
  }
});

test('HLA-B*15:02 carrier: carbamazepine and oxcarbazepine red, phenytoin amber', () => {
  const lights = drugLights([v('HLA-B*15:02', 'carrier')]);
  assert.equal(lightOf(lights, 'carbamazepine'), 'red');
  assert.equal(lightOf(lights, 'oxcarbazepine'), 'red');
  assert.equal(lightOf(lights, 'phenytoin'), 'amber');
  assert.equal(lightOf(lights, 'lamotrigine'), 'green');
});

test('a positive HLA call is accepted as carrier', () => {
  const lights = drugLights([v('HLA-B*15:02', 'positive')]);
  assert.equal(lightOf(lights, 'carbamazepine'), 'red');
});

test('HLA-A*31:01 carrier: carbamazepine red (CPIC strong), oxcarbazepine untouched', () => {
  const lights = drugLights([v('HLA-A*31:01', 'carrier')]);
  assert.equal(lightOf(lights, 'carbamazepine'), 'red');
  assert.equal(lightOf(lights, 'oxcarbazepine'), 'green');
  assert.equal(lights.oxcarbazepine.matched, false);
});

test('SCN1A: only lamotrigine is flagged; the opinion-only sodium channel rows stay hidden', () => {
  const lights = drugLights([v('SCN1A', 'pathogenic')]);
  assert.equal(lightOf(lights, 'lamotrigine'), 'red');
  for (const drug of ['carbamazepine', 'oxcarbazepine', 'phenytoin']) {
    assert.equal(lights[drug].light, 'green', drug);
    assert.equal(lights[drug].matched, false, drug);
  }
  // they can be switched on for a developer who wants to see them
  const all = drugLights([v('SCN1A', 'pathogenic')], { includeUnverified: true });
  assert.equal(lightOf(all, 'carbamazepine'), 'amber');
});

test('CYP2C9 poor metabolizer: phenytoin amber; normal metabolizer: no flag', () => {
  const poor = drugLights([v('CYP2C9', 'poor_metabolizer')]);
  assert.equal(lightOf(poor, 'phenytoin'), 'amber');
  const normal = drugLights([v('CYP2C9', 'normal_metabolizer')]);
  assert.equal(lightOf(normal, 'phenytoin'), 'green');
  assert.equal(normal.phenytoin.matched, false);
});

test('the worst light wins when several genes speak about one drug', () => {
  const lights = drugLights([v('HLA-B*15:02', 'carrier'), v('CYP2C9', 'poor_metabolizer'), v('SCN1A', 'pathogenic')]);
  assert.equal(lightOf(lights, 'carbamazepine'), 'red');
  assert.equal(lightOf(lights, 'phenytoin'), 'amber');
  assert.equal(lightOf(lights, 'lamotrigine'), 'red');
});

test('a "prefer" row keeps the drug green and favoured; a "consider" row keeps it green and only "considered"', () => {
  const lights = drugLights([v('KCNQ2', 'pathogenic')]);
  for (const drug of ['carbamazepine', 'oxcarbazepine']) {
    assert.equal(lights[drug].light, 'green', drug);
    assert.equal(lights[drug].favoured, true, drug);
    assert.equal(lights[drug].considered, false, drug);
    assert.equal(lights[drug].conflict, false, drug);
  }
  assert.equal(lights.phenytoin.light, 'green');
  assert.equal(lights.phenytoin.favoured, false);
  assert.equal(lights.phenytoin.considered, true);
});

test('a positive row never hides a warning: the warning wins and the conflict is flagged', () => {
  const lights = drugLights([v('KCNQ2', 'pathogenic'), v('HLA-B*15:02', 'carrier')]);
  for (const drug of ['carbamazepine', 'oxcarbazepine']) {
    assert.equal(lights[drug].light, 'red', drug);
    assert.equal(lights[drug].favoured, false, drug);
    assert.equal(lights[drug].conflict, true, drug);
  }
  // phenytoin: "consider" (KCNQ2) against "caution" (HLA-B*15:02)
  assert.equal(lights.phenytoin.light, 'amber');
  assert.equal(lights.phenytoin.considered, false);
  assert.equal(lights.phenytoin.conflict, true);
});

test('SCN2A cautions the whole sodium channel blocker class, not other drugs', () => {
  const lights = drugLights([v('SCN2A', 'pathogenic')]);
  for (const drug of GENES.drugClasses['sodium channel blockers']) {
    assert.equal(lights[drug].light, 'amber', drug);
    assert.equal(lights[drug].reasons[0].viaClass, 'sodium channel blockers');
  }
  assert.equal(lights.vigabatrin.light, 'green');
  assert.equal(lights.valproate.light, 'green');
});

test('SCN2A caution outranks a KCNQ2 preference on the same drug', () => {
  const lights = drugLights([v('SCN2A', 'pathogenic'), v('KCNQ2', 'pathogenic')]);
  assert.equal(lights.carbamazepine.light, 'amber');
  assert.equal(lights.carbamazepine.conflict, true);
});

test('SCN8A only "considers" phenytoin; TSC1, TSC2 favour vigabatrin; SLC2A1 favours the ketogenic diet', () => {
  const scn8a = drugLights([v('SCN8A', 'likely_pathogenic')]).phenytoin;
  assert.equal(scn8a.light, 'green');
  assert.equal(scn8a.favoured, false);
  assert.equal(scn8a.considered, true);
  assert.equal(drugLights([v('TSC1', 'pathogenic')]).vigabatrin.favoured, true);
  assert.equal(drugLights([v('TSC2', 'pathogenic')]).vigabatrin.favoured, true);
  assert.equal(drugLights([v('SLC2A1', 'pathogenic')])['ketogenic diet'].favoured, true);
});

// ---------------------------------------------------------------- recessive genes

test('POLG: two alleles turn valproate red', () => {
  assert.equal(lightOf(drugLights([v('POLG', 'pathogenic', 'homozygous')]), 'valproate'), 'red');
  const compound = drugLights([
    v('POLG', 'pathogenic', 'heterozygous'),
    v('POLG', 'likely_pathogenic', 'heterozygous'),
  ]);
  assert.equal(lightOf(compound, 'valproate'), 'red');
});

test('POLG: a single heterozygous allele is a carrier and changes nothing', () => {
  const variants = [v('POLG', 'pathogenic', 'heterozygous')];
  const lights = drugLights(variants);
  assert.equal(lightOf(lights, 'valproate'), 'green');
  assert.equal(lights.valproate.matched, false);
  assert.deepEqual(
    unusedVariants(variants).map((u) => u.reason),
    ['single_allele_recessive'],
  );
});

test('POLG: unknown zygosity is amber at most, and says so', () => {
  const lights = drugLights([v('POLG', 'pathogenic')]);
  assert.equal(lightOf(lights, 'valproate'), 'amber');
  assert.equal(lights.valproate.reasons[0].zygosityUnconfirmed, true);
  assert.equal(lights.valproate.reasons[0].rowAdvice, 'avoid');
});

test('ALDH7A1: pyridoxine is favoured only when two alleles are shown', () => {
  assert.equal(drugLights([v('ALDH7A1', 'pathogenic', 'homozygous')]).pyridoxine.favoured, true);
  const unknown = drugLights([v('ALDH7A1', 'pathogenic')]);
  assert.equal(unknown.pyridoxine.favoured, false);
  assert.equal(unknown.pyridoxine.matched, false);
});

// ---------------------------------------------------------------- unverified rows, inputs

test('unverified rows are invisible unless explicitly requested', () => {
  const table = { drugClasses: {}, rows: [row({ verified: false, doi: null })] };
  const hidden = drugLights([v('SCN1A', 'pathogenic')], { table });
  assert.deepEqual(hidden, {});
  const shown = drugLights([v('SCN1A', 'pathogenic')], { table, includeUnverified: true });
  assert.equal(shown.lamotrigine.light, 'red');
});

test('unusedVariants says why a variant did not count', () => {
  const unused = unusedVariants([
    v('SCN1A', 'uncertain_significance'),
    v('NOTAGENE', 'pathogenic'),
    v('SCN1A', 'pathogenic'),
  ]);
  assert.deepEqual(
    unused.map((u) => u.reason),
    ['not_usable_class', 'no_matching_row'],
  );
});

test('bad input is rejected loudly instead of being ignored', () => {
  assert.throws(() => drugLights('SCN1A'), TypeError);
  assert.throws(() => drugLights([null]), TypeError);
  assert.throws(() => drugLights([42]), TypeError);
});

test('output order is stable (drugs sorted by name)', () => {
  const names = Object.keys(drugLights([]));
  assert.deepEqual(names, [...names].sort());
});
