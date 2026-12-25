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

export function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getApiKey(),
    httpOptions: {
      timeout: 180_000,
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

  return {
    statusCode: 502,
    message: rawMessage,
  };
}
