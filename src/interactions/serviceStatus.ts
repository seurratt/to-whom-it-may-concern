/**
 * Participant-safe service status.
 *
 * Provider and network detail never reaches the participant. Every failure is
 * expressed in the workstation's own administrative vocabulary; the detail is
 * written to the browser console for the operator only.
 */

export const SERVICE_UNAVAILABLE_LINE = 'Translation Services unavailable. Expression not delivered.';
export const PASTE_UNAVAILABLE_LINE = 'No text was inserted. Your original clipboard remains intact.';
export const PROFILE_IMPORT_UNAVAILABLE_LINE = 'No profile was imported. The existing profile remains unchanged.';

export function compatibilityFailureLine(operationKind: 'paste' | 'profile_import'): string {
  return operationKind === 'profile_import' ? PROFILE_IMPORT_UNAVAILABLE_LINE : PASTE_UNAVAILABLE_LINE;
}

export const PROVIDER_FAILURE_EVENT = 'twimc-provider-failure';
export const PROVIDER_RECOVERED_EVENT = 'twimc-provider-recovered';

/** Failures that indicate the service itself is unreachable, not a cancelled or rate-limited request. */
export function isSystemLevelFailure(err: unknown): boolean {
  const e = err as { name?: string; status?: number; code?: string } | null;
  if (!e) return false;
  if (e.name === 'AbortError' || e.name === 'SessionEndedError') return false;
  if (e.status === 429 || e.status === 400) return false;
  return true;
}

export function reportProviderFailure(err: unknown): void {
  if (typeof window === 'undefined') return;
  const e = err as { message?: string; status?: number; code?: string } | null;
  // Operator-only detail.
  console.warn('[translation-services]', e?.status ?? 'network', e?.code ?? '', e?.message ?? '');
  if (isSystemLevelFailure(err)) {
    window.dispatchEvent(new CustomEvent(PROVIDER_FAILURE_EVENT));
  }
}

export function reportProviderRecovered(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(PROVIDER_RECOVERED_EVENT));
}
