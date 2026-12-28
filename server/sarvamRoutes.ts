import { ConvexHttpClient } from 'convex/browser';
import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { api } from '../convex/_generated/api.js';

const SARVAM_BASE_URL = 'https://api.sarvam.ai';
const ALLOWED_LANGUAGE_CODES = new Set([
  'en-IN',
  'hi-IN',
  'bn-IN',
  'ta-IN',
  'te-IN',
  'kn-IN',
  'ml-IN',
  'mr-IN',
  'gu-IN',
  'pa-IN',
  'od-IN',
]);
const ALLOWED_SPEAKERS = new Set(['priya', 'shubh']);
const MAX_TEXT_LENGTH = 1000;
const DEMO_MAX_TEXT_LENGTH = 240;
const REQUEST_TIMEOUT_MS = 25000;
const AUTH_TIMEOUT_MS = 10000;
const MAX_BEARER_TOKEN_LENGTH = 8192;

interface SarvamLocals {
  isDemoHouse?: boolean;
  convexClient?: ConvexHttpClient;
}

function getConvexUrl(): string | null {
  const raw = (process.env.CONVEX_URL || process.env.VITE_CONVEX_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

async function requireHouseAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  const match =
    typeof authHeader === 'string' ? authHeader.match(/^Bearer\s+(\S+)$/i) : null;
  const token = match?.[1] ?? '';
  if (!token || token.length > MAX_BEARER_TOKEN_LENGTH) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const convexUrl = getConvexUrl();
  if (!convexUrl) {
    res.status(503).json({ error: 'Convex URL is not configured on the server.' });
    return;
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const client = new ConvexHttpClient(convexUrl);
    client.setAuth(token);

    const queryPromise = client.query(api.houses.getMyHouse, {});
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => reject(new Error('AUTH_TIMEOUT')), AUTH_TIMEOUT_MS);
    });

    const house = await Promise.race([queryPromise, timeoutPromise]);
    if (!house || !house.houseId) {
      res.status(401).json({ error: 'You must belong to a house to use voice features.' });
      return;
    }

    const locals = res.locals as SarvamLocals;
    locals.isDemoHouse = Boolean(house.isDemo);
    locals.convexClient = client;

    next();
  } catch {
    // Do not log auth tokens or raw auth error payloads
    res.status(401).json({ error: 'Invalid or expired session.' });
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 4 * 1024 * 1024, // 4 MB max audio clip
    files: 1,
  },
});

function getSarvamApiKey(): string {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      'SARVAM_API_KEY is not configured. Add it in Settings > Secrets.',
    ) as Error & { statusCode?: number };
    err.statusCode = 503;
    throw err;
  }
  return apiKey;
}

async function parseSarvamError(res: globalThis.Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return `Sarvam API request failed with status ${res.status}.`;
    try {
      const json = JSON.parse(text) as {
        message?: string;
        detail?: string;
        error?: { message?: string } | string;
      };
      if (typeof json.error === 'string' && json.error) return json.error;
      if (typeof json.error === 'object' && json.error?.message) return json.error.message;
      if (typeof json.message === 'string' && json.message) return json.message;
      if (typeof json.detail === 'string' && json.detail) return json.detail;
    } catch {
      return text.slice(0, 220);
    }
    return text.slice(0, 220);
  } catch {
    return `Sarvam API request failed with status ${res.status}.`;
  }
}

async function readSarvamJson<T>(res: globalThis.Response, label: string): Promise<T> {
  const text = await res.text();
  if (!text.trim()) {
    const err = new Error(`${label} returned an empty response.`) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    const err = new Error(
      `${label} returned an unexpected non-JSON response (HTTP ${res.status}).`,
    ) as Error & { statusCode?: number };
    err.statusCode = 502;
    throw err;
  }
}

const AUDIO_EXT_MIME_MAP: Record<string, string> = {
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  mpeg: 'audio/mpeg',
  m4a: 'audio/mp4',
  mp4: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  flac: 'audio/flac',
  webm: 'audio/webm',
};

function resolveAudioMimeAndExt(
  audioFile: Express.Multer.File,
): { mime: string; extension: string } | null {
  let mime = (audioFile.mimetype || '').split(';')[0].trim().toLowerCase();
  const nameExtMatch = (audioFile.originalname || '').toLowerCase().match(/\.([a-z0-9]{2,5})$/);
  const nameExt = nameExtMatch?.[1] ?? '';

  if ((!mime || mime === 'application/octet-stream') && nameExt && AUDIO_EXT_MIME_MAP[nameExt]) {
    mime = AUDIO_EXT_MIME_MAP[nameExt];
  }
  if (!mime) {
    mime = 'audio/webm';
  }
  if (!mime.startsWith('audio/') && mime !== 'video/webm') {
    return null;
  }

  const extension = mime.includes('wav')
    ? 'wav'
    : mime.includes('mpeg') || mime.includes('mp3')
      ? 'mp3'
      : mime.includes('mp4') || mime.includes('m4a')
        ? 'm4a'
        : mime.includes('aac')
          ? 'aac'
          : mime.includes('flac')
            ? 'flac'
            : mime.includes('opus')
              ? 'opus'
              : mime.includes('ogg')
                ? 'ogg'
                : 'webm';

  return { mime, extension };
}

async function consumeDemoQuotaOrRespond(
  res: Response,
  units: 1 | 2,
): Promise<boolean> {
  const locals = res.locals as SarvamLocals;
  if (!locals.isDemoHouse) {
    return true;
  }
  if (!locals.convexClient) {
    res.status(503).json({ error: 'Demo limit check is temporarily unavailable.' });
    return false;
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const quotaPromise = locals.convexClient.mutation(api.demoLimits.consumeDemoSarvamQuota, {
      units,
    });
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timeoutId = setTimeout(() => reject(new Error('QUOTA_TIMEOUT')), AUTH_TIMEOUT_MS);
    });
    const quota = await Promise.race([quotaPromise, timeoutPromise]);
    if (!quota.allowed) {
      res.status(429).json({
        error:
          quota.reason === 'HOUSE_LIMIT'
            ? 'Demo voice limit reached (25 Sarvam calls). Sign up to keep using voice.'
            : 'Daily demo voice limit reached. Please try again tomorrow or sign up.',
      });
      return false;
    }
    return true;
  } catch {
    res.status(503).json({ error: 'Could not verify demo voice limit. Please try again.' });
    return false;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export function createSarvamRouter() {
  const router = express.Router();
  router.use(requireHouseAuth);

  router.post('/translate-and-speak', async (req: Request, res: Response) => {
    try {
      const apiKey = getSarvamApiKey();
      const maxTextLength = (res.locals as SarvamLocals).isDemoHouse
        ? DEMO_MAX_TEXT_LENGTH
        : MAX_TEXT_LENGTH;
      const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const targetLanguageCode =
        typeof req.body?.targetLanguageCode === 'string'
          ? req.body.targetLanguageCode.trim()
          : '';
      const requestedSpeaker =
        typeof req.body?.speaker === 'string' ? req.body.speaker.trim().toLowerCase() : 'priya';

      if (!rawText) {
        res.status(400).json({ error: 'Please enter a message to send.' });
        return;
      }
      if (rawText.length > maxTextLength) {
        res.status(400).json({ error: `Message must be ${maxTextLength} characters or less.` });
        return;
      }
      if (!ALLOWED_LANGUAGE_CODES.has(targetLanguageCode)) {
        res.status(400).json({ error: 'Please choose a supported Indian language.' });
        return;
      }
      const speaker = ALLOWED_SPEAKERS.has(requestedSpeaker) ? requestedSpeaker : 'priya';

      // Translate + TTS consumes 2 upstream Sarvam calls
      if (!(await consumeDemoQuotaOrRespond(res, 2))) {
        return;
      }

      let translatedText = rawText;
      let sourceLanguageCode = 'auto';
      let requestId = '';

      const translateRes = await fetch(`${SARVAM_BASE_URL}/translate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          input: rawText,
          source_language_code: 'auto',
          target_language_code: targetLanguageCode,
          model: 'mayura:v1',
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (translateRes.ok) {
        const translateJson = await readSarvamJson<{
          request_id?: string;
          translated_text?: string;
          source_language_code?: string;
        }>(translateRes, 'Sarvam translate');
        if (translateJson.translated_text?.trim()) {
          translatedText = translateJson.translated_text.trim();
        }
        if (translateJson.source_language_code) {
          sourceLanguageCode = translateJson.source_language_code;
        }
        if (translateJson.request_id) {
          requestId = translateJson.request_id;
        }
      } else {
        const errMessage = await parseSarvamError(translateRes);
        const isSameLanguageError =
          translateRes.status === 400 && /same/i.test(errMessage);
        if (!isSameLanguageError) {
          res.status(translateRes.status >= 500 ? 502 : translateRes.status).json({
            error: errMessage,
          });
          return;
        }
        sourceLanguageCode = targetLanguageCode;
      }

      const ttsRes = await fetch(`${SARVAM_BASE_URL}/text-to-speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          text: translatedText,
          target_language_code: targetLanguageCode,
          model: 'bulbul:v3',
          speaker,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!ttsRes.ok) {
        const ttsErr = await parseSarvamError(ttsRes);
        res.status(ttsRes.status >= 500 ? 502 : ttsRes.status).json({ error: ttsErr });
        return;
      }

      const ttsJson = await readSarvamJson<{
        request_id?: string;
        audios?: string[];
      }>(ttsRes, 'Sarvam text-to-speech');

      const audioBase64 =
        Array.isArray(ttsJson.audios) && typeof ttsJson.audios[0] === 'string'
          ? ttsJson.audios[0]
          : '';

      if (!audioBase64) {
        res.status(502).json({ error: 'Sarvam text-to-speech returned empty audio.' });
        return;
      }

      res.json({
        requestId: ttsJson.request_id || requestId,
        sourceLanguageCode,
        targetLanguageCode,
        translatedText,
        audioBase64,
      });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number };
      const statusCode =
        errObj.statusCode && errObj.statusCode >= 400 ? errObj.statusCode : 500;
      res.status(statusCode).json({
        error: errObj.message || 'Failed to process Sarvam AI translation and voice.',
      });
    }
  });

  router.post(
    '/transcribe',
    (req, res, next) => {
      upload.single('audio')(req, res, (err) => {
        if (err) {
          res.status(400).json({
            error: err.message || 'Invalid audio recording upload.',
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const audioFile = req.file;
      try {
        const apiKey = getSarvamApiKey();
        if (!audioFile || audioFile.buffer.length === 0) {
          res.status(400).json({ error: 'Please record a short audio clip first.' });
          return;
        }

        const resolvedAudio = resolveAudioMimeAndExt(audioFile);
        if (!resolvedAudio) {
          res.status(400).json({ error: 'Unsupported audio format.' });
          return;
        }

        if (!(await consumeDemoQuotaOrRespond(res, 1))) {
          return;
        }

        const { mime, extension } = resolvedAudio;

        const formData = new FormData();
        const blob = new Blob([new Uint8Array(audioFile.buffer)], { type: mime });
        formData.append('file', blob, `voice-note.${extension}`);
        formData.append('model', 'saaras:v4');
        formData.append('mode', 'transcribe');

        const sttRes = await fetch(`${SARVAM_BASE_URL}/speech-to-text`, {
          method: 'POST',
          headers: {
            'api-subscription-key': apiKey,
          },
          body: formData,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        if (!sttRes.ok) {
          const sttErr = await parseSarvamError(sttRes);
          res.status(sttRes.status >= 500 ? 502 : sttRes.status).json({ error: sttErr });
          return;
        }

        const sttJson = await readSarvamJson<{
          request_id?: string;
          transcript?: string;
          language_code?: string;
        }>(sttRes, 'Sarvam speech-to-text');

        const transcript = sttJson.transcript?.trim() || '';
        if (!transcript) {
          res.status(502).json({ error: 'Could not hear speech clearly. Please try again.' });
          return;
        }

        res.json({
          requestId: sttJson.request_id || '',
          transcript,
          languageCode: sttJson.language_code || 'unknown',
        });
      } catch (error) {
        const errObj = error as Error & { statusCode?: number };
        const statusCode =
          errObj.statusCode && errObj.statusCode >= 400 ? errObj.statusCode : 500;
        res.status(statusCode).json({
          error: errObj.message || 'Failed to transcribe audio with Sarvam Saaras.',
        });
      } finally {
        if (audioFile?.buffer) {
          audioFile.buffer.fill(0);
        }
        req.file = undefined;
      }
    },
  );

  router.post(
    '/dictate',
    (req, res, next) => {
      upload.single('audio')(req, res, (err) => {
        if (err) {
          res.status(400).json({
            error: err.message || 'Invalid audio recording upload.',
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const audioFile = req.file;
      try {
        const apiKey = getSarvamApiKey();
        if (!audioFile || audioFile.buffer.length === 0) {
          res.status(400).json({ error: 'Please record a short audio clip first.' });
          return;
        }

        const resolvedAudio = resolveAudioMimeAndExt(audioFile);
        if (!resolvedAudio) {
          res.status(400).json({ error: 'Unsupported audio format.' });
          return;
        }

        if (!(await consumeDemoQuotaOrRespond(res, 1))) {
          return;
        }

        const { mime, extension } = resolvedAudio;

        const names: string[] = [];
        if (typeof req.body?.vocabulary === 'string' && req.body.vocabulary.trim()) {
          try {
            const parsed = JSON.parse(req.body.vocabulary) as unknown;
            if (Array.isArray(parsed)) {
              const seen = new Set<string>();
              for (const item of parsed) {
                if (typeof item !== 'string') continue;
                const word = item.trim().slice(0, 40);
                if (!word) continue;
                const key = word.toLowerCase();
                if (seen.has(key)) continue;
                seen.add(key);
                names.push(word);
                if (names.length >= 50) break;
              }
            }
          } catch {
            // Ignore malformed optional vocabulary
          }
        }

        const requestedLang =
          typeof req.body?.languageCode === 'string' ? req.body.languageCode.trim() : '';
        const languageCode = ALLOWED_LANGUAGE_CODES.has(requestedLang) ? requestedLang : 'auto';

        const formData = new FormData();
        const blob = new Blob([new Uint8Array(audioFile.buffer)], { type: mime });
        formData.append('file', blob, `voice-note.${extension}`);
        formData.append('model', 'dictate-v1');
        formData.append('language_code', languageCode);
        if (names.length > 0) {
          formData.append('vocabulary', JSON.stringify(names.map((word) => ({ word }))));
        }

        const dictateRes = await fetch(`${SARVAM_BASE_URL}/v2/dictate`, {
          method: 'POST',
          headers: {
            'api-subscription-key': apiKey,
          },
          body: formData,
          signal: AbortSignal.timeout(30000),
        });

        if (!dictateRes.ok) {
          const errMsg = await parseSarvamError(dictateRes);
          res.status(dictateRes.status >= 500 ? 502 : dictateRes.status).json({ error: errMsg });
          return;
        }

        const dictateJson = await readSarvamJson<{
          request_id?: string;
          text?: string;
          transcript?: string;
          language_code?: string | null;
        }>(dictateRes, 'Sarvam dictate');

        const cleanedText = (dictateJson.text || dictateJson.transcript || '').trim();
        if (!cleanedText) {
          res.status(502).json({ error: 'Could not hear speech clearly. Please try again.' });
          return;
        }

        res.json({
          requestId: dictateJson.request_id || '',
          text: cleanedText,
          transcript: (dictateJson.transcript || cleanedText).trim(),
          languageCode: dictateJson.language_code || 'auto',
        });
      } catch (error) {
        const errObj = error as Error & { statusCode?: number };
        const statusCode =
          errObj.statusCode && errObj.statusCode >= 400 ? errObj.statusCode : 500;
        res.status(statusCode).json({
          error: errObj.message || 'Failed to dictate audio with Sarvam Dictate.',
        });
      } finally {
        if (audioFile?.buffer) {
          audioFile.buffer.fill(0);
        }
        req.file = undefined;
      }
    },
  );

  router.post('/ask-aangan', async (req: Request, res: Response) => {
    try {
      const apiKey = getSarvamApiKey();
      const maxTextLength = (res.locals as SarvamLocals).isDemoHouse
        ? DEMO_MAX_TEXT_LENGTH
        : MAX_TEXT_LENGTH;
      const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({ error: 'Please speak or type a request first.' });
        return;
      }
      if (prompt.length > maxTextLength) {
        res.status(400).json({ error: `Request must be ${maxTextLength} characters or less.` });
        return;
      }

      if (!(await consumeDemoQuotaOrRespond(res, 1))) {
        return;
      }

      const rawNowIso = typeof req.body?.nowIso === 'string' ? req.body.nowIso.trim().slice(0, 40) : '';
      const parsedNowMs = rawNowIso ? Date.parse(rawNowIso) : NaN;
      const nowIso = Number.isFinite(parsedNowMs)
        ? new Date(parsedNowMs).toISOString()
        : new Date().toISOString();
      const rawTimeZone =
        typeof req.body?.timeZone === 'string' ? req.body.timeZone.trim().slice(0, 64) : '';
      const timeZone = /^[A-Za-z0-9_/+.-]{1,64}$/.test(rawTimeZone) ? rawTimeZone : 'UTC';
      const rawCallerMemberId =
        typeof req.body?.callerMemberId === 'string'
          ? req.body.callerMemberId.trim().slice(0, 48)
          : '';
      const rawLocalDateTime =
        typeof req.body?.localDateTime === 'string'
          ? req.body.localDateTime.trim().slice(0, 48)
          : '';
      const rawUtcOffset =
        typeof req.body?.utcOffset === 'string'
          ? req.body.utcOffset.trim().slice(0, 12)
          : '';

      interface CleanMember {
        id: string;
        name: string;
        relation: string;
        defaultLanguageCode: string;
        speaker: 'priya' | 'shubh';
      }

      const rawMembers: unknown[] = Array.isArray(req.body?.members) ? req.body.members : [];
      const cleanMembers: CleanMember[] = rawMembers
        .slice(0, 20)
        .map((entry): CleanMember => {
          const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
          const id = typeof item.id === 'string' ? item.id.trim().slice(0, 48) : '';
          const name = typeof item.name === 'string' ? item.name.trim().slice(0, 32) : '';
          const relation =
            typeof item.relation === 'string' ? item.relation.trim().slice(0, 32) : 'Family';
          const langRaw =
            typeof item.defaultLanguageCode === 'string' ? item.defaultLanguageCode.trim() : '';
          const defaultLanguageCode = ALLOWED_LANGUAGE_CODES.has(langRaw) ? langRaw : 'en-IN';
          const speaker: 'priya' | 'shubh' = item.voiceSpeaker === 'shubh' ? 'shubh' : 'priya';
          return { id, name, relation, defaultLanguageCode, speaker };
        })
        .filter((m) => Boolean(m.id && m.name));

      type MemberMatchResult =
        | { status: 'empty' }
        | { status: 'family-group' }
        | { status: 'living-room' }
        | { status: 'member'; member: CleanMember }
        | { status: 'unclear' };

      const resolveMemberStrict = (candidate?: string): MemberMatchResult => {
        const needle = (candidate || '').trim().toLowerCase();
        if (!needle) {
          return { status: 'empty' };
        }
        if (
          needle === 'family-group' ||
          needle === 'family group' ||
          needle === 'family' ||
          needle === 'everyone' ||
          needle === 'all'
        ) {
          return { status: 'family-group' };
        }
        if (needle === 'living-room' || needle === 'living room' || needle === 'hall') {
          return { status: 'living-room' };
        }

        const byId = cleanMembers.filter((m) => m.id.toLowerCase() === needle);
        if (byId.length === 1) return { status: 'member', member: byId[0] };
        if (byId.length > 1) return { status: 'unclear' };

        const byName = cleanMembers.filter((m) => m.name.toLowerCase() === needle);
        if (byName.length === 1) return { status: 'member', member: byName[0] };
        if (byName.length > 1) return { status: 'unclear' };

        const byRelation = cleanMembers.filter((m) => m.relation.toLowerCase() === needle);
        if (byRelation.length === 1) return { status: 'member', member: byRelation[0] };

        return { status: 'unclear' };
      };

      const memberDirectory =
        cleanMembers.length > 0
          ? cleanMembers
              .map(
                (m) =>
                  `- id="${m.id}", name="${m.name}", relation="${m.relation}", defaultLanguage="${m.defaultLanguageCode}"${
                    rawCallerMemberId && m.id === rawCallerMemberId ? ' (this is the current user / "me")' : ''
                  }`,
              )
              .join('\n')
          : '- No individual members listed; only "family-group".';

      const tools = [
        {
          type: 'function',
          function: {
            name: 'send_message',
            description:
              'Draft a chat message when the user wants to send, tell, text, ask, or wish a family member or the whole family group right now (not a future timed reminder).',
            parameters: {
              type: 'object',
              properties: {
                recipientScope: {
                  type: 'string',
                  enum: ['member', 'family-group', 'unclear'],
                  description:
                    'Use "member" only if a specific member above is clearly named, "family-group" only if clearly addressed to the whole family or everyone, and "unclear" if no recipient is mentioned or the name is ambiguous.',
                },
                recipientQuery: {
                  type: 'string',
                  description:
                    'Exact member id or name from the family list, "family-group" when whole family, or "" when unclear.',
                },
                messageText: {
                  type: 'string',
                  description:
                    'Clear, warm, concise message body to send to the recipient (without extra wrapper chatter).',
                },
                targetLanguageCode: {
                  type: 'string',
                  description:
                    'Optional language code if the user explicitly requested a language (e.g. hi-IN, ta-IN, en-IN).',
                },
              },
              required: ['recipientScope', 'messageText'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'schedule_reminder',
            description:
              'Schedule a future reminder in chat when the user asks to remind someone or set a reminder for a future time/date.',
            parameters: {
              type: 'object',
              properties: {
                recipientScope: {
                  type: 'string',
                  enum: ['member', 'family-group', 'unclear'],
                  description:
                    'Target for the reminder: "member", "family-group", or "unclear" if unspecified.',
                },
                recipientQuery: {
                  type: 'string',
                  description: 'Exact member id or name, "family-group", or "".',
                },
                reminderText: {
                  type: 'string',
                  description: 'Short reminder text (e.g. "Take evening medicine").',
                },
                remindAtIso: {
                  type: 'string',
                  description:
                    'ISO-8601 timestamp with timezone offset resolved relative to the current local time and timezone, or "" if time/date is missing or unclear.',
                },
                timeUnclear: {
                  type: 'boolean',
                  description: 'True if no clear future date or time was given.',
                },
                targetLanguageCode: {
                  type: 'string',
                  description: 'Optional explicit language code.',
                },
              },
              required: ['reminderText', 'timeUnclear'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'call',
            description:
              'Start a phone call when the user asks to call, phone, dial, or ring a family member.',
            parameters: {
              type: 'object',
              properties: {
                recipientQuery: {
                  type: 'string',
                  description:
                    'Exact member id or name from the family list, or "" if no person was named or it is unclear.',
                },
              },
              required: ['recipientQuery'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'open_screen',
            description:
              'Navigate to a screen or room in the app when the user asks to open/go to Home (Living Room), Chat, Memory (photos and shelf cutouts), Family list, Phonebook, or a member room.',
            parameters: {
              type: 'object',
              properties: {
                screen: {
                  type: 'string',
                  enum: ['home', 'chat', 'build', 'family', 'phone', 'room'],
                  description: 'Target screen in the app.',
                },
                memberQuery: {
                  type: 'string',
                  description:
                    'Optional exact member id or name if opening a specific person room or chat, "family-group" for group chat, or "" if unspecified.',
                },
              },
              required: ['screen'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'unknown',
            description:
              'Use when the request is unclear, unrelated, or cannot be mapped to send_message, schedule_reminder, call, or open_screen.',
            parameters: {
              type: 'object',
              properties: {
                reply: {
                  type: 'string',
                  description:
                    'One short friendly sentence explaining what you can help with (send a message, call someone, or open a room/screen).',
                },
              },
              required: ['reply'],
            },
          },
        },
      ];

      const systemPrompt = [
        'You are Aangan, a warm family assistant inside a shared home app.',
        `Current UTC time: ${nowIso}. User timezone: ${timeZone}${rawUtcOffset ? ` (UTC${rawUtcOffset})` : ''}.${rawLocalDateTime ? ` User local time: ${rawLocalDateTime}.` : ''}`,
        'Read the user request and call exactly ONE tool: send_message, schedule_reminder, call, open_screen, or unknown.',
        'Family members in this house:',
        memberDirectory,
        'Strict Rules:',
        '- NEVER guess a family member or fallback to "family-group" when the recipient is omitted or ambiguous.',
        '- Only use recipientScope="family-group" when the user explicitly addresses everyone, the family, or family group.',
        '- If a recipient name/relation does not clearly match a member above or is omitted, set recipientScope="unclear" and recipientQuery="" (or keep the spoken name in recipientQuery for calls/rooms).',
        '- For schedule_reminder: if the user says "remind me", match the member marked as current user / "me" (or recipientScope="unclear" if none is marked). NEVER guess a reminder date or time: only set remindAtIso (with explicit timezone offset) and timeUnclear=false when a specific time, date, or relative delay (e.g. "in 15 minutes", "tonight at 8pm", "tomorrow 9am") is clearly given; otherwise set remindAtIso="" and timeUnclear=true.',
        '- Supported language codes: en-IN, hi-IN, bn-IN, ta-IN, te-IN, kn-IN, ml-IN, mr-IN, gu-IN, pa-IN, od-IN.',
        '- Keep output concise, practical, and friendly. Never invent member IDs.',
      ].join('\n');

      const chatRes = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          model: 'sarvam-105b',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
          tools,
          tool_choice: 'required',
          reasoning_effort: 'low',
          temperature: 0.2,
          max_tokens: 700,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!chatRes.ok) {
        const chatErr = await parseSarvamError(chatRes);
        res.status(chatRes.status >= 500 ? 502 : chatRes.status).json({ error: chatErr });
        return;
      }

      const chatJson = await readSarvamJson<{
        choices?: Array<{
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              function?: {
                name?: string;
                arguments?: string;
              };
            }>;
          };
        }>;
      }>(chatRes, 'Sarvam chat');

      const toolCall = chatJson.choices?.[0]?.message?.tool_calls?.[0]?.function;
      const toolName = toolCall?.name?.trim();
      const allowedTools = new Set([
        'send_message',
        'schedule_reminder',
        'call',
        'open_screen',
        'unknown',
      ]);
      if (!toolName || !allowedTools.has(toolName)) {
        res.json({
          action: 'unknown',
          reply: 'I can help send a message, place a call, or open a room. Please try again.',
        });
        return;
      }

      let parsedArgs: Record<string, unknown> = {};
      try {
        const rawArgs = typeof toolCall?.arguments === 'string' ? toolCall.arguments : '{}';
        const decoded = JSON.parse(rawArgs) as unknown;
        if (decoded && typeof decoded === 'object') {
          parsedArgs = decoded as Record<string, unknown>;
        }
      } catch {
        res.status(502).json({ error: 'Sarvam returned unreadable tool arguments. Please try again.' });
        return;
      }

      if (toolName === 'send_message') {
        const scope =
          typeof parsedArgs.recipientScope === 'string' ? parsedArgs.recipientScope.trim() : '';
        const rawTarget =
          typeof parsedArgs.recipientQuery === 'string' ? parsedArgs.recipientQuery.trim() : '';
        const rawMessage =
          typeof parsedArgs.messageText === 'string' ? parsedArgs.messageText.trim() : '';
        const messageText = (rawMessage || prompt).slice(0, maxTextLength);
        const rawLang =
          typeof parsedArgs.targetLanguageCode === 'string'
            ? parsedArgs.targetLanguageCode.trim()
            : '';
        const explicitLanguageCode = ALLOWED_LANGUAGE_CODES.has(rawLang) ? rawLang : undefined;

        const match = resolveMemberStrict(rawTarget);
        if (scope === 'member' && match.status === 'member') {
          res.json({
            action: 'send_message',
            recipientUnclear: false,
            threadId: match.member.id,
            recipientLabel: match.member.name,
            messageText,
            targetLanguageCode: explicitLanguageCode || match.member.defaultLanguageCode,
            speaker: match.member.speaker,
          });
          return;
        }
        if (
          scope === 'family-group' &&
          (match.status === 'family-group' || match.status === 'empty')
        ) {
          res.json({
            action: 'send_message',
            recipientUnclear: false,
            threadId: 'family-group',
            recipientLabel: 'Family Group',
            messageText,
            targetLanguageCode: explicitLanguageCode || 'hi-IN',
            speaker: 'priya',
          });
          return;
        }

        // Fallback check if tool passed an exact member id/name in recipientQuery while scope differed
        if (scope !== 'unclear' && match.status === 'member') {
          res.json({
            action: 'send_message',
            recipientUnclear: false,
            threadId: match.member.id,
            recipientLabel: match.member.name,
            messageText,
            targetLanguageCode: explicitLanguageCode || match.member.defaultLanguageCode,
            speaker: match.member.speaker,
          });
          return;
        }

        res.json({
          action: 'send_message',
          recipientUnclear: true,
          ...(rawTarget && match.status === 'unclear'
            ? { requestedName: rawTarget.slice(0, 32) }
            : {}),
          messageText,
          ...(explicitLanguageCode ? { explicitLanguageCode } : {}),
        });
        return;
      }

      if (toolName === 'schedule_reminder') {
        const scope =
          typeof parsedArgs.recipientScope === 'string' ? parsedArgs.recipientScope.trim() : '';
        const rawTarget =
          typeof parsedArgs.recipientQuery === 'string' ? parsedArgs.recipientQuery.trim() : '';
        const rawReminder =
          typeof parsedArgs.reminderText === 'string' ? parsedArgs.reminderText.trim() : '';
        const reminderText = (rawReminder || prompt).slice(0, maxTextLength);
        const rawLang =
          typeof parsedArgs.targetLanguageCode === 'string'
            ? parsedArgs.targetLanguageCode.trim()
            : '';
        const explicitLanguageCode = ALLOWED_LANGUAGE_CODES.has(rawLang) ? rawLang : undefined;

        const rawRemindAt =
          typeof parsedArgs.remindAtIso === 'string' ? parsedArgs.remindAtIso.trim().slice(0, 48) : '';
        const parsedRemindMs = rawRemindAt ? Date.parse(rawRemindAt) : NaN;
        const nowMs = Date.now();
        const maxHorizonMs = 366 * 24 * 60 * 60 * 1000;
        const hasValidFutureTime =
          !Boolean(parsedArgs.timeUnclear) &&
          Number.isFinite(parsedRemindMs) &&
          parsedRemindMs > nowMs + 5_000 &&
          parsedRemindMs <= nowMs + maxHorizonMs;
        const remindAtIso = hasValidFutureTime
          ? new Date(parsedRemindMs).toISOString()
          : undefined;
        const timeUnclear = !remindAtIso;

        const match = resolveMemberStrict(rawTarget);
        let recipientPayload:
          | {
              recipientUnclear: false;
              threadId: string;
              recipientLabel: string;
              targetLanguageCode: string;
              speaker: 'priya' | 'shubh';
            }
          | {
              recipientUnclear: true;
              requestedName?: string;
              explicitLanguageCode?: string;
            };

        if (
          (scope === 'member' && match.status === 'member') ||
          (scope !== 'unclear' && match.status === 'member')
        ) {
          recipientPayload = {
            recipientUnclear: false,
            threadId: match.member.id,
            recipientLabel: match.member.name,
            targetLanguageCode: explicitLanguageCode || match.member.defaultLanguageCode,
            speaker: match.member.speaker,
          };
        } else if (
          scope === 'family-group' &&
          (match.status === 'family-group' || match.status === 'empty')
        ) {
          recipientPayload = {
            recipientUnclear: false,
            threadId: 'family-group',
            recipientLabel: 'Family Group',
            targetLanguageCode: explicitLanguageCode || 'hi-IN',
            speaker: 'priya',
          };
        } else {
          recipientPayload = {
            recipientUnclear: true,
            ...(rawTarget && match.status === 'unclear'
              ? { requestedName: rawTarget.slice(0, 32) }
              : {}),
            ...(explicitLanguageCode ? { explicitLanguageCode } : {}),
          };
        }

        res.json({
          action: 'schedule_reminder',
          ...recipientPayload,
          reminderText,
          ...(remindAtIso ? { remindAtIso } : {}),
          timeUnclear,
        });
        return;
      }

      if (toolName === 'call') {
        const rawTarget =
          typeof parsedArgs.recipientQuery === 'string' ? parsedArgs.recipientQuery.trim() : '';
        const match = resolveMemberStrict(rawTarget);
        if (match.status === 'member') {
          res.json({
            action: 'call',
            recipientUnclear: false,
            memberId: match.member.id,
            recipientLabel: match.member.name,
          });
          return;
        }
        res.json({
          action: 'call',
          recipientUnclear: true,
          ...(rawTarget && match.status === 'unclear'
            ? { requestedName: rawTarget.slice(0, 32) }
            : {}),
        });
        return;
      }

      if (toolName === 'open_screen') {
        const rawScreen = typeof parsedArgs.screen === 'string' ? parsedArgs.screen.trim() : '';
        const rawMember =
          typeof parsedArgs.memberQuery === 'string' ? parsedArgs.memberQuery.trim() : '';
        const validScreens = new Set(['home', 'chat', 'build', 'family', 'phone', 'room']);
        if (!validScreens.has(rawScreen)) {
          res.json({
            action: 'unknown',
            reply: 'Tell me which screen to open: Home, Chat, Memory, Family, Phone, or a member room.',
          });
          return;
        }

        const screen = rawScreen as 'home' | 'chat' | 'build' | 'family' | 'phone' | 'room';
        const match = resolveMemberStrict(rawMember);

        if (screen === 'room') {
          if (match.status === 'living-room') {
            res.json({ action: 'open_screen', screen: 'home', recipientUnclear: false });
            return;
          }
          if (match.status === 'member') {
            res.json({
              action: 'open_screen',
              screen: 'room',
              memberId: match.member.id,
              label: match.member.name,
              recipientUnclear: false,
            });
            return;
          }
          res.json({
            action: 'open_screen',
            screen: 'room',
            recipientUnclear: true,
            ...(rawMember && match.status === 'unclear'
              ? { requestedName: rawMember.slice(0, 32) }
              : {}),
          });
          return;
        }

        if (screen === 'chat') {
          if (!rawMember) {
            res.json({ action: 'open_screen', screen: 'chat', recipientUnclear: false });
            return;
          }
          if (match.status === 'family-group') {
            res.json({
              action: 'open_screen',
              screen: 'chat',
              memberId: 'family-group',
              label: 'Family Group',
              recipientUnclear: false,
            });
            return;
          }
          if (match.status === 'member') {
            res.json({
              action: 'open_screen',
              screen: 'chat',
              memberId: match.member.id,
              label: match.member.name,
              recipientUnclear: false,
            });
            return;
          }
          res.json({
            action: 'open_screen',
            screen: 'chat',
            recipientUnclear: true,
            requestedName: rawMember.slice(0, 32),
          });
          return;
        }

        res.json({ action: 'open_screen', screen, recipientUnclear: false });
        return;
      }

      const rawReply = typeof parsedArgs.reply === 'string' ? parsedArgs.reply.trim() : '';
      res.json({
        action: 'unknown',
        reply: (
          rawReply ||
          'Try asking me to message someone, call a family member, or open a room or screen.'
        ).slice(0, maxTextLength),
      });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number };
      const statusCode =
        errObj.statusCode && errObj.statusCode >= 400 ? errObj.statusCode : 500;
      res.status(statusCode).json({
        error: errObj.message || 'Failed to process Ask Aangan request.',
      });
    }
  });

  router.post('/call-opener', async (req: Request, res: Response) => {
    try {
      const apiKey = getSarvamApiKey();
      const memberName =
        typeof req.body?.memberName === 'string'
          ? req.body.memberName.trim().slice(0, 32)
          : '';
      const relation =
        typeof req.body?.relation === 'string'
          ? req.body.relation.trim().slice(0, 32)
          : 'Family';
      const rawLang =
        typeof req.body?.targetLanguageCode === 'string'
          ? req.body.targetLanguageCode.trim()
          : '';
      const targetLanguageCode = ALLOWED_LANGUAGE_CODES.has(rawLang) ? rawLang : 'en-IN';
      const rawDays = req.body?.lastCalledDaysAgo;
      const lastCalledDaysAgo =
        typeof rawDays === 'number' && Number.isFinite(rawDays) && rawDays >= 0
          ? Math.min(3650, Math.floor(rawDays))
          : null;

      if (!memberName) {
        res.status(400).json({ error: 'Please choose a family member first.' });
        return;
      }

      const cleanList = (input: unknown, maxItems: number, maxLen: number): string[] => {
        if (!Array.isArray(input)) return [];
        const items: string[] = [];
        for (const entry of input) {
          if (typeof entry !== 'string') continue;
          const trimmed = entry.replace(/\s+/g, ' ').trim().slice(0, maxLen);
          if (!trimmed) continue;
          items.push(trimmed);
          if (items.length >= maxItems) break;
        }
        return items;
      };

      const recentMessages = cleanList(req.body?.recentMessages, 5, 140);
      const recentMemories = cleanList(req.body?.recentMemories, 4, 80);

      // Uses 1 sarvam-105b call
      if (!(await consumeDemoQuotaOrRespond(res, 1))) {
        return;
      }

      const contextLines: string[] = [
        `Recipient: ${memberName} (${relation}), preferred language: ${targetLanguageCode}.`,
        lastCalledDaysAgo === null
          ? 'Call cadence: have not logged a call yet.'
          : lastCalledDaysAgo === 0
            ? 'Call cadence: already called today.'
            : `Call cadence: last called ${lastCalledDaysAgo} day(s) ago.`,
      ];
      if (recentMessages.length > 0) {
        contextLines.push(
          'Recent chat snippets:\n' + recentMessages.map((m) => `- "${m}"`).join('\n'),
        );
      }
      if (recentMemories.length > 0) {
        contextLines.push(
          'Shared house memories/photos:\n' + recentMemories.map((m) => `- "${m}"`).join('\n'),
        );
      }

      const systemPrompt = [
        'You help family members overcome awkwardness before making a phone call.',
        'Return ONLY valid JSON with this exact shape: {"starters":["...","...","..."],"openerEn":"..."}',
        'Rules:',
        '- Provide exactly 3 short, warm, specific talking points (max 14 words each).',
        '- Reference the provided recent messages or memories naturally when available; otherwise suggest gentle everyday Indian family check-ins.',
        '- "openerEn" must be ONE warm, natural first sentence to say when they pick up the phone (max 22 words, simple English that translates cleanly into Indian languages).',
        '- No markdown fences, no extra keys, no commentary.',
      ].join('\n');

      const chatRes = await fetch(`${SARVAM_BASE_URL}/v2/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': apiKey,
        },
        body: JSON.stringify({
          model: 'sarvam-105b',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: contextLines.join('\n') },
          ],
          reasoning_effort: 'low',
          temperature: 0.45,
          max_tokens: 320,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (!chatRes.ok) {
        const chatErr = await parseSarvamError(chatRes);
        res.status(chatRes.status >= 500 ? 502 : chatRes.status).json({ error: chatErr });
        return;
      }

      const chatJson = await readSarvamJson<{
        choices?: Array<{
          message?: {
            content?: string | null;
          };
        }>;
      }>(chatRes, 'Sarvam call opener');

      const rawContent = (chatJson.choices?.[0]?.message?.content || '').trim();
      const jsonMatch = rawContent.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        res.status(502).json({ error: 'Sarvam returned an unexpected opener format.' });
        return;
      }

      let parsed: { starters?: unknown; openerEn?: unknown } = {};
      try {
        parsed = JSON.parse(jsonMatch[0]) as { starters?: unknown; openerEn?: unknown };
      } catch {
        res.status(502).json({ error: 'Sarvam returned unreadable opener JSON.' });
        return;
      }

      const starters = cleanList(parsed.starters, 3, 120);
      const openerEn =
        typeof parsed.openerEn === 'string' && parsed.openerEn.trim()
          ? parsed.openerEn.trim().slice(0, 220)
          : `Hi ${memberName}, I was thinking of you and wanted to hear your voice for a minute.`;

      if (starters.length === 0) {
        res.status(502).json({ error: 'Could not generate call starters. Please try again.' });
        return;
      }

      res.json({
        starters,
        openerEn,
      });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number };
      const statusCode =
        errObj.statusCode && errObj.statusCode >= 400 ? errObj.statusCode : 500;
      res.status(statusCode).json({
        error: errObj.message || 'Failed to generate call opener.',
      });
    }
  });

  return router;
}
