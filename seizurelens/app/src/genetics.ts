/**
 * The genetics step: turn text the user pastes (lab-called variants and HLA
 * results) into the objects engine/genes.js expects, and give the drug lights
 * a shape the page can draw. The tool never classifies a variant.
 */
import { drugLights, unusedVariants } from '../../engine/genes.js';

export interface VariantInput {
  gene: string;
  classification: string;
  zygosity?: string;
}

export interface ParseResult {
  variants: VariantInput[];
  errors: string[];
}

const ZYGOSITY = new Set(['homozygous', 'heterozygous', 'hemizygous']);

/**
 * One variant per line (or separated by semicolons): GENE, then the lab's
 * classification, then optionally the zygosity.
 *   SCN1A pathogenic
 *   POLG likely pathogenic homozygous
 *   HLA-B*15:02 positive
 *   CYP2C9 poor metabolizer
 */
export function parseVariants(text: string): ParseResult {
  const variants: VariantInput[] = [];
  const errors: string[] = [];
  const lines = text.split(/[\n;]+/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const line of lines) {
    const tokens = line.split(/[\s,]+/).filter(Boolean);
    const gene = tokens.shift();
    if (!gene) continue;
    let zygosity: string | undefined;
    const rest: string[] = [];
    for (const tok of tokens) {
      if (ZYGOSITY.has(tok.toLowerCase())) zygosity = tok.toLowerCase();
      else rest.push(tok);
    }
    if (rest.length === 0) {
      errors.push(`"${line}": the lab's classification is missing (for example "pathogenic", "VUS", "carrier").`);
      continue;
    }
    const v: VariantInput = { gene, classification: rest.join(' ') };
    if (zygosity) v.zygosity = zygosity;
    variants.push(v);
  }
  return { variants, errors };
}

export const EXAMPLES: { label: string; text: string }[] = [
  { label: 'SCN1A pathogenic + HLA-B*15:02', text: 'SCN1A pathogenic\nHLA-B*15:02 carrier' },
  { label: 'POLG pathogenic (two alleles)', text: 'POLG pathogenic homozygous' },
  { label: 'KCNQ2 pathogenic', text: 'KCNQ2 pathogenic' },
  { label: 'Only a variant of uncertain significance', text: 'SCN1A VUS' },
];

export type Light = 'green' | 'amber' | 'red';

export interface DrugRow {
  drug: string;
  light: Light;
  favoured: boolean;
  considered: boolean;
  conflict: boolean;
  matched: boolean;
  reasons: {
    gene: string;
    advice: string;
    rowAdvice: string;
    zygosityUnconfirmed: boolean;
    evidence: string;
    doi: string | null;
    otherDois: string[];
    citation: string | null;
    note: string;
  }[];
}

export interface GeneticsView {
  rows: DrugRow[];
  unused: { variant: VariantInput; reason: string }[];
  /** drugs with at least one matching row, worst light first */
  flagged: DrugRow[];
}

const RANK: Record<Light, number> = { red: 0, amber: 1, green: 2 };

/** Only verified rows (drugLights ignores the rest unless asked), sorted so red comes first. */
export function geneticsView(variants: VariantInput[]): GeneticsView {
  const lights = drugLights(variants) as Record<string, Omit<DrugRow, 'drug'>>;
  const rows: DrugRow[] = Object.entries(lights).map(([drug, v]) => ({ drug, ...v }));
  rows.sort((a, b) => RANK[a.light] - RANK[b.light] || Number(b.matched) - Number(a.matched) || a.drug.localeCompare(b.drug));
  return {
    rows,
    unused: unusedVariants(variants) as { variant: VariantInput; reason: string }[],
    flagged: rows.filter((r) => r.matched),
  };
}

export const UNUSED_REASONS: Record<string, string> = {
  not_usable_class: 'Not used: uncertain or benign variants never change a light.',
  single_allele_recessive: 'Not used: this gene needs two alleles (or a homozygous call) and only one is shown.',
  no_matching_row: 'Not used: no verified row in the table for this gene and classification.',
};

export const NO_FLAG_NOTE = 'No flag does not mean safe. The table covers a handful of genes and drugs, and the lab, not this tool, classifies variants.';
