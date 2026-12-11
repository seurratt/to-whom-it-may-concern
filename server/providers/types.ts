import type { ProviderId } from '../../src/types/os.ts';

export interface ProviderGenerateInput {
  systemInstruction: string;
  userPrompt: string;
  modelOverride?: string;
  timeoutMs?: number;
  responseSchema?: unknown;
  responseMimeType?: 'application/json' | 'text/plain';
  policyKey?: string;
  sourceText?: string;
  interactionType?: string;
}

export interface ProviderGenerateOutput {
  text: string;
  model: string;
  provider: ProviderId;
  isMock: boolean;
}

export interface TranslationProviderAdapter {
  id: ProviderId;
  isConfigured(): boolean;
  generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput>;
}
