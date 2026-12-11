import { refuseIfCapacityExhausted } from './capacityGate';
import { reportProviderFailure, reportProviderRecovered } from './serviceStatus';
import type {
  ApplicationPolicy,
  ProviderId,
  TranslationRequestPayload,
  TranslationResponsePayload,
} from '../types/os';

export async function requestTranslation(
  payload: TranslationRequestPayload,
  signal?: AbortSignal,
): Promise<TranslationResponsePayload> {
  // Without emotional capacity nothing is sent; this is not a service failure.
  refuseIfCapacityExhausted();
  let response: Response;
  try {
    response = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (networkErr) {
    reportProviderFailure(networkErr);
    throw networkErr;
  }

  const data = (await response.json().catch(() => ({}))) as Partial<
    TranslationResponsePayload & { error?: string; code?: string }
  >;

  if (!response.ok) {
    const err = new Error(data.error || `Translation failed (${response.status})`);
    (err as Error & { code?: string; status?: number }).code = data.code;
    (err as Error & { code?: string; status?: number }).status = response.status;
    reportProviderFailure(err);
    throw err;
  }

  reportProviderRecovered();
  return data as TranslationResponsePayload;
}

export async function fetchPolicies(): Promise<ApplicationPolicy[]> {
  const res = await fetch('/api/policies');
  if (!res.ok) throw new Error('Failed to load policies');
  const data = (await res.json()) as { policies: ApplicationPolicy[] };
  return data.policies;
}

export async function updatePolicyRemote(
  key: string,
  patch: Partial<ApplicationPolicy>,
): Promise<ApplicationPolicy> {
  const res = await fetch(`/api/policies/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('Failed to update policy');
  const data = (await res.json()) as { policy: ApplicationPolicy };
  return data.policy;
}

export async function resetPoliciesRemote(): Promise<ApplicationPolicy[]> {
  const res = await fetch('/api/policies/reset', { method: 'POST' });
  if (!res.ok) throw new Error('Failed to reset policies');
  const data = (await res.json()) as { policies: ApplicationPolicy[] };
  return data.policies;
}

export async function fetchHealth(): Promise<{
  status: string;
  devTools?: boolean;
  activeProvider?: ProviderId;
  geminiConfigured: boolean;
  geminiModel?: string;
  mockAvailable?: boolean;
}> {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}
