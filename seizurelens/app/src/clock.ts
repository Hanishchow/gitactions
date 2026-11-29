/**
 * Two clocks the coach needs: the 5-minute emergency banner and the 10-20
 * minute prolactin window. Pure functions of elapsed seconds so they can be
 * tested; the page just calls them once a second.
 */

/** ILAE 2015 operational definition of status epilepticus: t1 = 5 minutes of a generalised tonic-clonic event (doi:10.1111/epi.13121). */
export const EMERGENCY_AFTER_S = 5 * 60;
export const EMERGENCY_SOURCE = 'ILAE 2015, doi:10.1111/epi.13121';

export const PROLACTIN_OPENS_S = 10 * 60;
export const PROLACTIN_CLOSES_S = 20 * 60;

export function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export interface EmergencyBanner {
  show: boolean;
  message: string;
}

/** Shown while an event is running and has lasted 5 minutes or more. */
export function emergencyBanner(elapsedS: number, eventRunning: boolean): EmergencyBanner {
  if (!eventRunning) return { show: false, message: '' };
  if (elapsedS >= EMERGENCY_AFTER_S) {
    return {
      show: true,
      message: `The event has lasted ${formatMmSs(elapsedS)}. A seizure of 5 minutes or more is an emergency: call emergency services now (${EMERGENCY_SOURCE}).`,
    };
  }
  return { show: false, message: '' };
}

export interface ProlactinState {
  phase: 'before' | 'open' | 'closed';
  secondsToOpen: number;
  secondsLeft: number;
  label: string;
}

/** Blood for prolactin is drawn 10 to 20 minutes after the event (AAN guideline, doi:10.1212/01.wnl.0000178391.96957.d0). */
export function prolactin(secondsSinceEnd: number): ProlactinState {
  const t = Math.max(0, secondsSinceEnd);
  if (t < PROLACTIN_OPENS_S) {
    const toOpen = PROLACTIN_OPENS_S - t;
    return { phase: 'before', secondsToOpen: toOpen, secondsLeft: PROLACTIN_CLOSES_S - t, label: `Blood draw window opens in ${formatMmSs(toOpen)}` };
  }
  if (t <= PROLACTIN_CLOSES_S) {
    const left = PROLACTIN_CLOSES_S - t;
    return { phase: 'open', secondsToOpen: 0, secondsLeft: left, label: `Draw blood now: ${formatMmSs(left)} left in the window` };
  }
  return { phase: 'closed', secondsToOpen: 0, secondsLeft: 0, label: 'The 10-20 minute window has passed: a prolactin level is less informative now' };
}
