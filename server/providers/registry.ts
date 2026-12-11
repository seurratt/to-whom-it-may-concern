import type { ProviderId } from '../../src/types/os.ts';
import {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  GeminiTranslationProvider,
} from './geminiProvider.ts';
import { MockTranslationProvider } from './mockProvider.ts';
import type { TranslationProviderAdapter } from './types.ts';

const geminiProvider = new GeminiTranslationProvider();
const mockProvider = new MockTranslationProvider();

export function getActiveProviderId(): ProviderId {
  const configured = (process.env.TRANSLATION_PROVIDER || 'gemini').toLowerCase().trim();
  if (configured === 'mock') return 'mock';
  if (configured === 'openai' || configured === 'anthropic' || configured === 'ollama') {
    return configured;
  }
  return 'gemini';
}

export function resolveProvider(override?: ProviderId): TranslationProviderAdapter {
  const target = override || getActiveProviderId();
  if (target === 'mock') {
    return mockProvider;
  }
  if (target === 'gemini') {
    return geminiProvider;
  }
  const err = new Error(
    `Provider "${target}" adapter is not enabled in this runtime. Configure TRANSLATION_PROVIDER=gemini with GEMINI_API_KEY, or add an adapter in server/providers/.`,
  );
  (err as Error & { statusCode?: number; code?: string }).statusCode = 501;
  (err as Error & { statusCode?: number; code?: string }).code = 'PROVIDER_NOT_IMPLEMENTED';
  throw err;
}

export function getProviderHealth() {
  const active = getActiveProviderId();
  return {
    activeProvider: active,
    geminiConfigured: geminiProvider.isConfigured(),
    geminiModel: DEFAULT_GEMINI_MODEL,
    geminiFallbackModel: FALLBACK_GEMINI_MODEL,
    mockAvailable: true,
  };
}
