import test from 'node:test';
import assert from 'node:assert/strict';

import { EXAMPLES, geneticsView, parseVariants, NO_FLAG_NOTE } from '../src/genetics.ts';
import { clock } from './_clock.ts';

test('parseVariants reads gene, the lab\'s classification and an optional zygosity', () => {
  const { variants, errors } = parseVariants('SCN1A pathogenic\nPOLG likely pathogenic homozygous\nHLA-B*15:02 positive\nCYP2C9 poor metabolizer\n# a comment\n');
  assert.deepEqual(errors, []);
  assert.deepEqual(variants, [
    { gene: 'SCN1A', classification: 'pathogenic' },
    { gene: 'POLG', classification: 'likely pathogenic', zygosity: 'homozygous' },
    { gene: 'HLA-B*15:02', classification: 'positive' },
    { gene: 'CYP2C9', classification: 'poor metabolizer' },
  ]);
});

test('a line without a classification is reported, not guessed', () => {
  const r = parseVariants('SCN1A');
  assert.equal(r.variants.length, 0);
  assert.equal(r.errors.length, 1);
});

test('example 1 (SCN1A pathogenic + HLA-B*15:02): lamotrigine red, carbamazepine red, oxcarbazepine red, phenytoin amber', () => {
  const v = geneticsView(parseVariants(EXAMPLES[0]!.text).variants);
  const light = (drug: string) => v.rows.find((r) => r.drug === drug)!.light;
  assert.equal(light('lamotrigine'), 'red');
  assert.equal(light('carbamazepine'), 'red');
  assert.equal(light('oxcarbazepine'), 'red');
  assert.equal(light('phenytoin'), 'amber');
  assert.equal(light('valproate'), 'green');
  assert.equal(v.rows[0]!.light, 'red', 'red rows come first');
});

test('every red or amber light comes with a DOI from a verified row', () => {
  const v = geneticsView(parseVariants(EXAMPLES[0]!.text).variants);
  for (const row of v.flagged.filter((r) => r.light !== 'green')) {
    assert.ok(row.reasons.length > 0);
    for (const reason of row.reasons) assert.match(reason.doi ?? '', /^10\./, `${row.drug}: ${reason.gene}`);
  }
});

test('variants of uncertain significance never flag anything, and are listed as not used', () => {
  const v = geneticsView(parseVariants('SCN1A VUS\nPOLG uncertain significance homozygous\nHLA-B*15:02 VUS').variants);
  assert.equal(v.flagged.length, 0);
  assert.ok(v.rows.every((r) => r.light === 'green'));
  assert.deepEqual(v.unused.map((u) => u.reason), ['not_usable_class', 'not_usable_class', 'not_usable_class']);
});

test('POLG needs two alleles: one heterozygous call changes nothing', () => {
  const v = geneticsView(parseVariants('POLG pathogenic heterozygous').variants);
  assert.equal(v.rows.find((r) => r.drug === 'valproate')!.light, 'green');
  assert.equal(v.unused[0]!.reason, 'single_allele_recessive');
  const two = geneticsView(parseVariants('POLG pathogenic homozygous').variants);
  assert.equal(two.rows.find((r) => r.drug === 'valproate')!.light, 'red');
});

test('hidden (unverified) rows never reach the page', () => {
  const v = geneticsView(parseVariants('SCN1A pathogenic').variants);
  for (const drug of ['carbamazepine', 'oxcarbazepine', 'phenytoin']) {
    assert.equal(v.rows.find((r) => r.drug === drug)!.matched, false, drug);
  }
});

test('"consider" and "prefer" stay green; the page can tell them apart', () => {
  const v = geneticsView(parseVariants('KCNQ2 pathogenic').variants);
  const cbz = v.rows.find((r) => r.drug === 'carbamazepine')!;
  const pht = v.rows.find((r) => r.drug === 'phenytoin')!;
  assert.deepEqual({ l: cbz.light, f: cbz.favoured }, { l: 'green', f: true });
  assert.deepEqual({ l: pht.light, c: pht.considered, f: pht.favoured }, { l: 'green', c: true, f: false });
});

test('the "no flag does not mean safe" sentence is in place', () => {
  assert.match(NO_FLAG_NOTE, /No flag does not mean safe/);
});

test('the two clocks: emergency banner at 5 minutes, prolactin window from 10 to 20 minutes', () => {
  assert.equal(clock.emergencyBanner(299, true).show, false);
  assert.equal(clock.emergencyBanner(300, true).show, true);
  assert.match(clock.emergencyBanner(305, true).message, /emergency/i);
  assert.equal(clock.emergencyBanner(900, false).show, false, 'only while an event is running');
  assert.equal(clock.prolactin(0).phase, 'before');
  assert.equal(clock.prolactin(599).phase, 'before');
  assert.equal(clock.prolactin(600).phase, 'open');
  assert.equal(clock.prolactin(1200).phase, 'open');
  assert.equal(clock.prolactin(1201).phase, 'closed');
  assert.equal(clock.formatMmSs(125), '02:05');
});
