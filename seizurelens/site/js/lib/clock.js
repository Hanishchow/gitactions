// The event clock: a 5-minute emergency banner while an event runs, and the prolactin blood-draw window (10 to 20 minutes
// after the event ended). Pure: the page passes the times in.
//   ILAE 2015 (Trinka): a convulsive seizure becomes an emergency at 5 minutes. doi:10.1111/epi.13121
//   AAN (Chen 2005): prolactin is informative when drawn 10 to 20 minutes after the event. doi:10.1212/01.wnl.0000178391.96957.d0

export const EMERGENCY_MS = 5 * 60 * 1000;
export const PROLACTIN_OPEN_MS = 10 * 60 * 1000;
export const PROLACTIN_CLOSE_MS = 20 * 60 * 1000;

/**
 * @param {{startedAt:number|null, endedAt:number|null, now:number}} t   times in ms (any shared origin)
 * @returns {{phase:'idle'|'running'|'ended', elapsedMs:number, emergency:boolean,
 *            prolactin:'none'|'waiting'|'open'|'closed', prolactinMs:number}}
 */
export function clockView({ startedAt, endedAt, now }) {
  if (startedAt == null) return { phase: 'idle', elapsedMs: 0, emergency: false, prolactin: 'none', prolactinMs: 0 };
  if (endedAt == null) {
    const elapsedMs = Math.max(0, now - startedAt);
    return { phase: 'running', elapsedMs, emergency: elapsedMs >= EMERGENCY_MS, prolactin: 'none', prolactinMs: 0 };
  }
  const elapsedMs = Math.max(0, endedAt - startedAt);
  const since = Math.max(0, now - endedAt);
  let prolactin = 'waiting';
  let prolactinMs = PROLACTIN_OPEN_MS - since; // time until the window opens
  if (since >= PROLACTIN_CLOSE_MS) { prolactin = 'closed'; prolactinMs = 0; }
  else if (since >= PROLACTIN_OPEN_MS) { prolactin = 'open'; prolactinMs = PROLACTIN_CLOSE_MS - since; } // time left
  return { phase: 'ended', elapsedMs, emergency: elapsedMs >= EMERGENCY_MS, prolactin, prolactinMs };
}
