import express, { Request, Response } from 'express';
import multer from 'multer';
import { createGeminiClient, formatGeminiError } from './geminiClient.ts';

const ENERGY_STYLES = ['zoomies', 'balanced', 'chill', 'sleepy'] as const;
const SOCIAL_STYLES = ['bold', 'curious', 'gentle', 'shy'] as const;
const IDLE_HABITS = ['wander', 'curled_nap', 'window_watch', 'sit_alert'] as const;

const COAT_STYLES = ['apricot', 'cream', 'cocoa', 'tuxedo', 'dalmatian'] as const;
const EAR_STYLES = ['floppy', 'pointy', 'long'] as const;
const TAIL_STYLES = ['curved', 'curly', 'stubby'] as const;
const COLLAR_STYLES = ['red', 'teal', 'gold', 'berry', 'none'] as const;
const SIZE_STYLES = ['small', 'medium', 'large'] as const;
const VOICE_STYLES = ['puppy', 'medium', 'big'] as const;

const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);
const MAX_VIDEO_SECONDS = 30.5;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 45 * 1024 * 1024, // 45 MB cap per file
    files: 5,
  },
});

const BEHAVIOR_SCHEMA = {
  type: 'object',
  properties: {
    species: {
      type: 'string',
      description: 'Specific animal species and breed/type, e.g. orange tabby cat or pembroke corgi.',
    },
    coatColors: {
      type: 'array',
      items: { type: 'string' },
      description: '4 to 6 dominant coat/fur/feather hex colors formatted as #RRGGBB.',
    },
    markings: {
      type: 'string',
      description: 'Brief visual description of ears, tail, spots, stripes, muzzle, and paws.',
    },
    energyLevel: {
      type: 'number',
      description: 'Normalized energy level between 0.0 (very calm) and 1.0 (very energetic).',
    },
    energyStyle: {
      type: 'string',
      enum: ['zoomies', 'balanced', 'chill', 'sleepy'],
    },
    socialStyle: {
      type: 'string',
      enum: ['bold', 'curious', 'gentle', 'shy'],
    },
    idleHabit: {
      type: 'string',
      enum: ['wander', 'curled_nap', 'window_watch', 'sit_alert'],
    },
    signatureQuirks: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 short snake_case habits spotted in the video.',
    },
    personalitySummary: {
      type: 'string',
      description: 'Concise 1-sentence summary of the pet appearance and behavior.',
    },
    appearance: {
      type: 'object',
      description: 'Closest parametric appearance match for the 3D voxel companion.',
      properties: {
        coat: {
          type: 'string',
          enum: ['apricot', 'cream', 'cocoa', 'tuxedo', 'dalmatian'],
        },
        ears: {
          type: 'string',
          enum: ['floppy', 'pointy', 'long'],
        },
        tail: {
          type: 'string',
          enum: ['curved', 'curly', 'stubby'],
        },
        collar: {
          type: 'string',
          enum: ['red', 'teal', 'gold', 'berry', 'none'],
        },
        size: {
          type: 'string',
          enum: ['small', 'medium', 'large'],
        },
        voice: {
          type: 'string',
          enum: ['puppy', 'medium', 'big'],
        },
      },
      required: ['coat', 'ears', 'tail', 'collar', 'size', 'voice'],
    },
  },
  required: [
    'species',
    'coatColors',
    'markings',
    'energyLevel',
    'energyStyle',
    'socialStyle',
    'idleHabit',
    'signatureQuirks',
    'personalitySummary',
    'appearance',
  ],
};

function normalizeHexList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const hexes = raw
    .map((item) => (typeof item === 'string' ? item.trim().toUpperCase() : ''))
    .filter((item) => /^#[0-9A-F]{6}$/.test(item));
  return hexes.slice(0, 6);
}

function normalizeQuirks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) =>
      typeof item === 'string'
        ? item
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '')
        : '',
    )
    .filter((item) => item.length > 0)
    .slice(0, 4);
}

function pickEnum<T extends readonly string[]>(
  value: unknown,
  allowed: T,
  fallback: T[number],
): T[number] {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T[number];
  }
  return fallback;
}

function zeroUploadedFiles(req: Request): void {
  const files = req.files as
    | {
        photos?: Express.Multer.File[];
        video?: Express.Multer.File[];
      }
    | undefined;
  if (!files) return;

  if (Array.isArray(files.video)) {
    for (const file of files.video) {
      if (file?.buffer) file.buffer.fill(0);
    }
    files.video = undefined;
  }
  if (Array.isArray(files.photos)) {
    for (const file of files.photos) {
      if (file?.buffer) file.buffer.fill(0);
    }
    files.photos = undefined;
  }
  req.files = undefined;
}

export function createPetRouter() {
  const router = express.Router();

  router.post(
    '/learn-behavior',
    (req, res, next) => {
      upload.fields([
        { name: 'photos', maxCount: 4 },
        { name: 'video', maxCount: 1 },
      ])(req, res, (err) => {
        if (err) {
          zeroUploadedFiles(req);
          res.status(400).json({
            error:
              err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
                ? 'Uploaded media exceeds the 45 MB limit.'
                : err.message || 'Invalid multipart upload.',
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const files = req.files as
        | {
            photos?: Express.Multer.File[];
            video?: Express.Multer.File[];
          }
        | undefined;

      const photoFiles = files?.photos ?? [];
      const videoFile = files?.video?.[0];
      const multimodalInput: Array<
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'video'; mime_type: string; data: string }
        | { type: 'text'; text: string }
      > = [];

      try {
        if (photoFiles.length < 3 || photoFiles.length > 4) {
          res.status(400).json({
            error: 'Please provide 3 to 4 pet photos.',
          });
          return;
        }

        if (!videoFile || videoFile.buffer.length === 0) {
          res.status(400).json({
            error: 'Please provide a short pet behavior video clip.',
          });
          return;
        }

        const rawDuration = req.body?.durationSeconds;
        if (rawDuration !== undefined && rawDuration !== '') {
          const parsedDuration = Number(rawDuration);
          if (!Number.isFinite(parsedDuration) || parsedDuration < 0) {
            res.status(400).json({ error: 'Invalid video duration value.' });
            return;
          }
          if (parsedDuration > MAX_VIDEO_SECONDS) {
            res.status(400).json({ error: 'Video exceeds the 30 second maximum.' });
            return;
          }
        }

        for (const photo of photoFiles) {
          const photoMime = photo.mimetype.split(';')[0].trim().toLowerCase();
          if (!ALLOWED_PHOTO_MIMES.has(photoMime) || photo.buffer.length === 0) {
            res.status(400).json({
              error: 'All uploaded photos must be valid JPEG, PNG, or WebP images.',
            });
            return;
          }
        }

        const normalizedVideoMime = videoFile.mimetype.split(';')[0].trim().toLowerCase();
        if (!ALLOWED_VIDEO_MIMES.has(normalizedVideoMime)) {
          res.status(400).json({
            error: 'Uploaded clip must be an MP4, WebM, or QuickTime video.',
          });
          return;
        }

        const ai = createGeminiClient();

        for (const photo of photoFiles) {
          multimodalInput.push({
            type: 'image',
            mime_type: photo.mimetype.split(';')[0].trim().toLowerCase(),
            data: photo.buffer.toString('base64'),
          });
        }
        multimodalInput.push({
          type: 'video',
          mime_type: normalizedVideoMime,
          data: videoFile.buffer.toString('base64'),
        });
        multimodalInput.push({
          type: 'text',
          text:
            'Analyze these 3-4 reference photos and short behavior video clip of one real pet. ' +
            'Identify exact species/breed, 4 to 6 dominant coat hex colors (#RRGGBB), markings ' +
            '(ears, tail, spots, stripes, muzzle, paws), energyLevel (0.0 to 1.0), energyStyle, ' +
            'socialStyle, idleHabit, 2 to 4 short snake_case signatureQuirks spotted in the video, ' +
            'a concise 1-sentence personalitySummary, and the closest parametric 3D appearance ' +
            '(coat, ears, tail, collar, size, voice).',
        });

        const interaction = await ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: multimodalInput,
          system_instruction:
            'You are a careful pet behavior and appearance analyst. Base every field strictly on what is visible in the submitted photos and video.',
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: BEHAVIOR_SCHEMA,
          },
        });

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          res.status(502).json({
            error: 'Gemini returned an empty behavior response.',
          });
          return;
        }

        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        const rawEnergy =
          typeof parsed.energyLevel === 'number' && Number.isFinite(parsed.energyLevel)
            ? parsed.energyLevel
            : 0.5;
        const clampedEnergy = Math.max(0, Math.min(1, Number(rawEnergy.toFixed(2))));

        const coatColors = normalizeHexList(parsed.coatColors);
        if (coatColors.length < 4) {
          res.status(502).json({
            error: 'Behavior model did not return at least 4 valid coat hex colors.',
          });
          return;
        }

        const signatureQuirks = normalizeQuirks(parsed.signatureQuirks);
        if (signatureQuirks.length < 2) {
          res.status(502).json({
            error: 'Behavior model did not return at least 2 signature quirks.',
          });
          return;
        }

        const species =
          typeof parsed.species === 'string' && parsed.species.trim()
            ? parsed.species.trim()
            : '';
        const markings =
          typeof parsed.markings === 'string' && parsed.markings.trim()
            ? parsed.markings.trim()
            : '';
        const personalitySummary =
          typeof parsed.personalitySummary === 'string' &&
          parsed.personalitySummary.trim()
            ? parsed.personalitySummary.trim()
            : '';

        if (!species || !markings || !personalitySummary) {
          res.status(502).json({
            error: 'Incomplete behavior profile returned by Gemini.',
          });
          return;
        }

        const rawAppearance =
          parsed.appearance && typeof parsed.appearance === 'object'
            ? (parsed.appearance as Record<string, unknown>)
            : {};

        res.json({
          videoDeleted: true,
          behavior: {
            species,
            coatColors,
            markings,
            energyLevel: clampedEnergy,
            energyStyle: pickEnum(parsed.energyStyle, ENERGY_STYLES, 'balanced'),
            socialStyle: pickEnum(parsed.socialStyle, SOCIAL_STYLES, 'curious'),
            idleHabit: pickEnum(parsed.idleHabit, IDLE_HABITS, 'wander'),
            signatureQuirks,
            personalitySummary,
            learnedAtIso: new Date().toISOString(),
            analysisSource: 'gemini',
          },
          appearance: {
            coat: pickEnum(rawAppearance.coat, COAT_STYLES, 'apricot'),
            ears: pickEnum(rawAppearance.ears, EAR_STYLES, 'floppy'),
            tail: pickEnum(rawAppearance.tail, TAIL_STYLES, 'curved'),
            collar: pickEnum(rawAppearance.collar, COLLAR_STYLES, 'red'),
            size: pickEnum(rawAppearance.size, SIZE_STYLES, 'medium'),
            voice: pickEnum(rawAppearance.voice, VOICE_STYLES, 'medium'),
          },
        });
      } catch (error) {
        const formatted = formatGeminiError(error);
        res.status(formatted.statusCode).json({ error: formatted.message });
      } finally {
        // Wipe base64 copies, drop references, and zero all in-memory file buffers unconditionally
        for (const item of multimodalInput) {
          if ('data' in item) {
            item.data = '';
          }
        }
        multimodalInput.length = 0;
        zeroUploadedFiles(req);
      }
    },
  );

  return router;
}
