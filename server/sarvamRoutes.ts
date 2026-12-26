import express, { Request, Response } from 'express';
import multer from 'multer';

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
const REQUEST_TIMEOUT_MS = 25000;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max audio clip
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

export function createSarvamRouter() {
  const router = express.Router();

  router.post('/translate-and-speak', async (req: Request, res: Response) => {
    try {
      const apiKey = getSarvamApiKey();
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
      if (rawText.length > MAX_TEXT_LENGTH) {
        res.status(400).json({ error: `Message must be ${MAX_TEXT_LENGTH} characters or less.` });
        return;
      }
      if (!ALLOWED_LANGUAGE_CODES.has(targetLanguageCode)) {
        res.status(400).json({ error: 'Please choose a supported Indian language.' });
        return;
      }
      const speaker = ALLOWED_SPEAKERS.has(requestedSpeaker) ? requestedSpeaker : 'priya';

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
        const translateJson = (await translateRes.json()) as {
          request_id?: string;
          translated_text?: string;
          source_language_code?: string;
        };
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

      const ttsJson = (await ttsRes.json()) as {
        request_id?: string;
        audios?: string[];
      };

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

        const mime = (audioFile.mimetype || 'audio/webm').split(';')[0].trim().toLowerCase();
        if (!mime.startsWith('audio/') && mime !== 'video/webm') {
          res.status(400).json({ error: 'Unsupported audio format.' });
          return;
        }

        const extension = mime.includes('wav')
          ? 'wav'
          : mime.includes('mpeg') || mime.includes('mp3')
            ? 'mp3'
            : mime.includes('mp4') || mime.includes('m4a')
              ? 'm4a'
              : mime.includes('ogg')
                ? 'ogg'
                : 'webm';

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

        const sttJson = (await sttRes.json()) as {
          request_id?: string;
          transcript?: string;
          language_code?: string;
        };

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

  return router;
}
