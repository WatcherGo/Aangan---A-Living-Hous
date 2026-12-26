import { GoogleGenAI } from '@google/genai';

function getApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MissingApiKeyError(
      'GEMINI_API_KEY is not configured. Check Settings > Secrets.',
    );
  }
  return apiKey;
}

export class MissingApiKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingApiKeyError';
  }
}

export function createGeminiClient(timeoutMs = 180_000): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    httpOptions: {
      timeout: timeoutMs,
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export function formatGeminiError(error: unknown): {
  statusCode: number;
  message: string;
} {
  if (error instanceof MissingApiKeyError) {
    return { statusCode: 500, message: error.message };
  }

  const rawMessage =
    error instanceof Error ? error.message : 'Unexpected Gemini API error.';
  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('403')
  ) {
    return {
      statusCode: 403,
      message:
        'Gemini API key was rejected or lacks permission. Check Settings > Secrets.',
    };
  }

  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      statusCode: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }

  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      statusCode: 404,
      message: 'Requested Gemini model is unavailable on this endpoint.',
    };
  }

  if (isTransientGeminiError(error)) {
    return {
      statusCode: 503,
      message: 'Gemini is temporarily busy due to high demand. Please try again in a moment.',
    };
  }

  return {
    statusCode: 502,
    message: rawMessage,
  };
}

export function isTransientGeminiError(error: unknown): boolean {
  const rawMessage = error instanceof Error ? error.message : String(error ?? '');
  const upper = rawMessage.toUpperCase();
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : NaN;
  return (
    status === 503 ||
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  );
}

const WAIT_BEFORE_RETRY_MS = 1200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function createInteractionWithFallback<TResult>(
  primaryModel: string,
  call: (model: string) => Promise<TResult>,
  label: string,
  fallbackModels: readonly string[] = ['gemini-helium'],
): Promise<{ result: TResult; modelUsed: string }> {
  const candidates = [primaryModel, ...fallbackModels.filter((m) => m !== primaryModel)];
  let lastError: unknown;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const result = await call(model);
        return { result, modelUsed: model };
      } catch (error) {
        lastError = error;
        if (!isTransientGeminiError(error)) {
          throw error;
        }
        if (attempt < maxAttempts) {
          console.warn(`[${label}] ${model} returned 503 (attempt ${attempt}), retrying...`);
          await sleep(WAIT_BEFORE_RETRY_MS);
        } else if (i < candidates.length - 1) {
          console.warn(`[${label}] ${model} still unavailable, falling back to ${candidates[i + 1]}`);
        }
      }
    }
  }

  throw lastError;
}
