import type { SignReport } from './types.ts';

/**
 * Converts a SignReport into the `observations` object for `posterior()` in
 * `engine/ledger.js`.
 *
 * Unknown signs (null) are LEFT OUT. This matters: ledger.js only skips
 * `undefined`, so a `null` passed through would be read as "sign absent" and
 * would shift the probability, which breaks the rule that unknown contributes
 * nothing. Always pass the ledger the result of this function, never
 * `report.observations` directly.
 */
export function toLedgerObservations(report: SignReport): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [id, value] of Object.entries(report.observations)) {
    if (value === true || value === false) out[id] = value;
  }
  return out;
}
