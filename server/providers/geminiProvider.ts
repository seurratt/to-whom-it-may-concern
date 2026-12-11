import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';
import type {
  ProviderGenerateInput,
  ProviderGenerateOutput,
  TranslationProviderAdapter,
} from './types.ts';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';

function extractReadableError(err: unknown): {
  statusCode: number;
  code: string;
  message: string;
  transient: boolean;
} {
  const raw = err instanceof Error ? err.message : String(err);
  const statusProp =
    (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  const codeProp = (err as { code?: string })?.code;

  let parsedMsg = raw;
  let parsedStatus = statusProp ?? 502;
  let parsedCode = codeProp ?? 'GEMINI_API_ERROR';

  try {
    const json = JSON.parse(raw) as {
      error?: { code?: number; message?: string; status?: string };
    };
    if (json?.error?.message) {
      parsedMsg = json.error.message;
      parsedStatus = json.error.code ?? parsedStatus;
      parsedCode = json.error.status ?? parsedCode;
    }
  } catch {
    // raw is already plain text
  }

  const transient =
    parsedStatus === 503 ||
    parsedStatus === 504 ||
    parsedStatus === 429 ||
    parsedCode === 'UNAVAILABLE' ||
    parsedCode === 'TIMEOUT' ||
    /high demand|temporarily unavailable|rate limit|timed out/i.test(parsedMsg);

  return {
    statusCode: parsedStatus,
    code: parsedCode,
    message: parsedMsg,
    transient,
  };
}

export class GeminiTranslationProvider implements TranslationProviderAdapter {
  readonly id = 'gemini' as const;

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
  }

  private async callModel(
    ai: GoogleGenAI,
    model: string,
    input: ProviderGenerateInput,
    timeoutMs: number,
  ): Promise<string> {
    const isLite = /flash-lite/i.test(model);

    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        clearTimeout(timer);
        const timeoutErr = new Error('Translation request timed out.');
        (timeoutErr as Error & { statusCode?: number; code?: string }).statusCode = 504;
        (timeoutErr as Error & { statusCode?: number; code?: string }).code = 'TIMEOUT';
        reject(timeoutErr);
      }, timeoutMs);
    });

    const callPromise = ai.models.generateContent({
      model,
      contents: input.userPrompt,
      config: {
        systemInstruction: input.systemInstruction,
        ...(input.responseMimeType ? { responseMimeType: input.responseMimeType } : {}),
        ...(input.responseSchema ? { responseSchema: input.responseSchema as Schema } : {}),
        thinkingConfig: {
          thinkingLevel: isLite ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
        },
      },
    });

    const response = await Promise.race([callPromise, timeoutPromise]);
    return (response.text ?? '').trim();
  }

  async generate(input: ProviderGenerateInput): Promise<ProviderGenerateOutput> {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      const err = new Error(
        'GEMINI_API_KEY is not configured. Add it in Settings > Secrets or test with the explicit development mock provider.',
      );
      (err as Error & { statusCode?: number; code?: string }).statusCode = 503;
      (err as Error & { statusCode?: number; code?: string }).code = 'MISSING_API_KEY';
      throw err;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const primaryModel = input.modelOverride?.trim() || DEFAULT_GEMINI_MODEL;
    const candidateModels =
      input.modelOverride?.trim() || primaryModel === FALLBACK_GEMINI_MODEL
        ? [{ model: primaryModel, attempts: 2, timeoutMs: input.timeoutMs ?? 12000 }]
        : [
            { model: primaryModel, attempts: 1, timeoutMs: 10000 },
            { model: FALLBACK_GEMINI_MODEL, attempts: 2, timeoutMs: 12000 },
          ];

    let lastFailure: { statusCode: number; code: string; message: string } | null = null;

    for (const candidate of candidateModels) {
      for (let attempt = 0; attempt < candidate.attempts; attempt++) {
        try {
          const rawText = await this.callModel(ai, candidate.model, input, candidate.timeoutMs);
          if (!rawText) {
            const emptyErr = new Error('Language model returned an empty translation.');
            (emptyErr as Error & { statusCode?: number; code?: string }).statusCode = 502;
            (emptyErr as Error & { statusCode?: number; code?: string }).code = 'EMPTY_RESPONSE';
            throw emptyErr;
          }

          return {
            text: rawText,
            model: candidate.model,
            provider: 'gemini',
            isMock: false,
          };
        } catch (err) {
          const info = extractReadableError(err);
          lastFailure = info;
          if (!info.transient) {
            const finalErr = new Error(info.message);
            (finalErr as Error & { statusCode?: number; code?: string }).statusCode =
              info.statusCode;
            (finalErr as Error & { statusCode?: number; code?: string }).code = info.code;
            throw finalErr;
          }
          if (attempt + 1 < candidate.attempts) {
            await new Promise((r) => setTimeout(r, 300));
          }
        }
      }
    }

    const finalErr = new Error(
      lastFailure?.message || 'Gemini translation service is temporarily unavailable.',
    );
    (finalErr as Error & { statusCode?: number; code?: string }).statusCode =
      lastFailure?.statusCode || 503;
    (finalErr as Error & { statusCode?: number; code?: string }).code =
      lastFailure?.code || 'UNAVAILABLE';
    throw finalErr;
  }
}
