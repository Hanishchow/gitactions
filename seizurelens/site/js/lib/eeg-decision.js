// The rule that turns scored 4-second windows into one EXPERIMENTAL EEG result. It mirrors app/src/eegPipeline.ts (decide).
// The result is displayed only. It is never passed to the ledger: the EEG is not part of the epilepsy-versus-PNES probability.

export const RULE = Object.freeze({ spanSeconds: 120, minWindows: 10, presentAtOrAbove: 0.5, absentBelow: 0.25, trainedUpToSeconds: 300 });

/**
 * @param {Array<{startS:number,endS:number,flag:boolean}>} windows
 * @param {{fromS?:number}} [opts] when the headband went on, in the recording's own seconds
 */
export function decide(windows, { fromS = 0 } = {}) {
  const to = fromS + RULE.spanSeconds;
  const used = windows.filter((w) => w.startS >= fromS && w.endS <= to);
  const flagged = used.filter((w) => w.flag).length;
  const fraction = used.length > 0 ? flagged / used.length : null;
  let state = 'unknown';
  if (fraction !== null && used.length >= RULE.minWindows) {
    state = fraction >= RULE.presentAtOrAbove ? 'present' : fraction < RULE.absentBelow ? 'absent' : 'borderline';
  }
  return { state, windowsUsed: used.length, flagged, fraction };
}

export const STATE_LABEL = {
  present: 'Post-event slowing: present',
  absent: 'Post-event slowing: absent',
  borderline: 'Post-event slowing: borderline',
  unknown: 'Post-event slowing: no result',
};
