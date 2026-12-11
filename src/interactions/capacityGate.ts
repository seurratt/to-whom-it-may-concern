/**
 * Emotional capacity as a computational resource.
 *
 * When capacity is spent, the workstation can still compute — open, type, copy,
 * navigate, inspect — but it can no longer translate. Every operation that requires
 * translation is refused here, before any request is made, and its own failure state
 * reports exhaustion rather than a service failure. Requests already in progress when
 * capacity runs out complete as initiated; nothing begun afterwards is sent.
 *
 * Capacity does not return within a session.
 */

export const CAPACITY_EXHAUSTED_CODE = 'CAPACITY_EXHAUSTED';
export const CAPACITY_REFUSED_EVENT = 'twimc-capacity-refused';
/** Dispatched once as the system shuts down at exhaustion: a final disturbance of the display. */
export const CAPACITY_FINAL_EVENT = 'twimc-capacity-final';

export const CAPACITY_EXHAUSTED_TITLE = 'Emotional capacity exhausted.';
export const CAPACITY_EXHAUSTED_LINES = {
  send: 'Emotional capacity exhausted. Expression not delivered.',
  submission: 'Emotional capacity exhausted. Not submitted. Your draft is unchanged.',
  revision: 'Emotional capacity exhausted. Text unchanged.',
} as const;

export type FailureReason = 'capacity' | 'service';

let exhausted = false;

/** Kept in step with the session's emotional capacity by SessionContext. */
export function setCapacityExhausted(value: boolean): void {
  exhausted = value;
}

export function isCapacityExhausted(): boolean {
  return exhausted;
}

export function isCapacityExhaustedError(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === CAPACITY_EXHAUSTED_CODE;
}

export function failureReasonOf(err: unknown): FailureReason {
  return isCapacityExhaustedError(err) ? 'capacity' : 'service';
}

/** An attempt to translate without capacity; the display registers it. */
export function noteCapacityRefusal(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CAPACITY_REFUSED_EVENT));
}

/** Throws (and registers the attempt) when capacity is spent. No request is made. */
export function refuseIfCapacityExhausted(): void {
  if (!exhausted) return;
  noteCapacityRefusal();
  const err = new Error('Emotional capacity exhausted.') as Error & { code?: string };
  err.name = 'CapacityExhaustedError';
  err.code = CAPACITY_EXHAUSTED_CODE;
  throw err;
}
