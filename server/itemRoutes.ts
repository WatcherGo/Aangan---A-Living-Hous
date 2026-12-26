import express, { Request, Response } from 'express';
import multer from 'multer';
import {
  createGeminiClient,
  createInteractionWithFallback,
  formatGeminiError,
} from './geminiClient.ts';

const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VALID_SPOTS = ['wall', 'table', 'floor', 'shelf'] as const;
type ItemSpot = (typeof VALID_SPOTS)[number];

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB cap
const MIN_POLYGON_POINTS = 20;
const MAX_POLYGON_POINTS = 80;
const MAX_MODEL_PARTS = 40;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

const ITEM_CUTOUT_SCHEMA = {
  type: 'object',
  properties: {
    itemName: {
      type: 'string',
      description: 'Short 1 to 4 word name of the single main object in the photo.',
    },
    spot: {
      type: 'string',
      enum: ['wall', 'table', 'floor', 'shelf'],
      description: 'Most natural room placement spot for this object.',
    },
    box2d: {
      type: 'array',
      items: { type: 'number' },
      description: 'Bounding box [y0, x0, y1, x1] normalized from 0 to 1000.',
    },
    polygon: {
      type: 'array',
      description:
        'Ordered outline polygon around the single main foreground object only: 30 to 60 [y, x] integer pairs normalized from 0 to 1000 relative to the FULL image, following the full outline including the bottom base and both sides.',
      items: {
        type: 'array',
        items: { type: 'number' },
      },
    },
  },
  required: ['itemName', 'spot', 'box2d', 'polygon'],
};

const ITEM_MODEL_SCHEMA = {
  type: 'object',
  properties: {
    itemName: {
      type: 'string',
      description: 'Short 1 to 4 word name of the single main object in the photo.',
    },
    spot: {
      type: 'string',
      enum: ['wall', 'table', 'floor', 'shelf'],
      description: 'Most natural room placement spot for this object.',
    },
    parts: {
      type: 'array',
      description:
        'Up to 40 primitive 3D parts (box or cylinder) composing the single main object, Y-up, resting on y=0.',
      items: {
        type: 'object',
        properties: {
          shape: {
            type: 'string',
            enum: ['box', 'cylinder'],
          },
          position: {
            type: 'array',
            items: { type: 'number' },
            description: 'Center position [x, y, z] in units (Y-up, resting on y=0).',
          },
          size: {
            type: 'array',
            items: { type: 'number' },
            description: 'Dimensions [widthX, heightY, depthZ], positive numbers.',
          },
          rotation: {
            type: 'array',
            items: { type: 'number' },
            description: 'Euler rotation [rx, ry, rz] in degrees.',
          },
          color: {
            type: 'string',
            description: 'Hex color string formatted as #RRGGBB.',
          },
        },
        required: ['shape', 'position', 'size', 'rotation', 'color'],
      },
    },
  },
  required: ['itemName', 'spot', 'parts'],
};

interface SanitizedModelPart {
  shape: 'box' | 'cylinder';
  position: [number, number, number];
  size: [number, number, number];
  rotation: [number, number, number];
  color: string;
}

function toVec3(
  raw: unknown,
  min: number,
  max: number,
): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const vals: number[] = [];
  for (let i = 0; i < 3; i++) {
    const n = raw[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    vals.push(Math.max(min, Math.min(max, Number(n.toFixed(4)))));
  }
  return [vals[0], vals[1], vals[2]];
}

function sanitizeModelParts(raw: unknown): SanitizedModelPart[] {
  if (!Array.isArray(raw)) return [];
  const parts: SanitizedModelPart[] = [];
  const limit = Math.min(raw.length, MAX_MODEL_PARTS);
  for (let i = 0; i < limit; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const shape = obj.shape === 'box' || obj.shape === 'cylinder' ? obj.shape : null;
    if (!shape) continue;

    const position = toVec3(obj.position, -10, 10);
    const size = toVec3(obj.size, 0.02, 10);
    const rotation = toVec3(obj.rotation ?? [0, 0, 0], -360, 360);
    const rawColor = typeof obj.color === 'string' ? obj.color.trim() : '';
    const color = HEX_COLOR_RE.test(rawColor) ? rawColor.toUpperCase() : null;
    if (!position || !size || !rotation || !color) continue;

    parts.push({ shape, position, size, rotation, color });
  }
  return parts;
}

function hasValidImageMagicBytes(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 12) return false;
  if (mime === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mime === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function normalizeBox2d(raw: unknown): [number, number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const nums = raw.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN));
  if (nums.some((n) => Number.isNaN(n))) return null;
  const [rawY0, rawX0, rawY1, rawX1] = nums;
  const clamp = (n: number) => Math.max(0, Math.min(1000, Math.round(n)));
  const y0 = clamp(Math.min(rawY0, rawY1));
  const x0 = clamp(Math.min(rawX0, rawX1));
  const y1 = clamp(Math.max(rawY0, rawY1));
  const x1 = clamp(Math.max(rawX0, rawX1));
  if (y1 - y0 < 10 || x1 - x0 < 10) return null;
  return [y0, x0, y1, x1];
}

function polygonArea(points: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [y1, x1] = points[i];
    const [y2, x2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

function sanitizePolygon(
  raw: unknown,
): { polygon: [number, number][] | null; maskError?: string } {
  if (!Array.isArray(raw)) {
    return {
      polygon: null,
      maskError: 'Outline polygon was missing from the response.',
    };
  }

  if (raw.length < MIN_POLYGON_POINTS || raw.length > MAX_POLYGON_POINTS) {
    return {
      polygon: null,
      maskError: `Outline polygon needs ${MIN_POLYGON_POINTS}-${MAX_POLYGON_POINTS} points (got ${raw.length}).`,
    };
  }

  const points: [number, number][] = [];
  let minY = 1000;
  let maxY = 0;
  let minX = 1000;
  let maxX = 0;

  for (let i = 0; i < raw.length; i++) {
    const pt = raw[i];
    if (!Array.isArray(pt) || pt.length !== 2) {
      return {
        polygon: null,
        maskError: 'Outline polygon contained a malformed point.',
      };
    }
    const y = pt[0];
    const x = pt[1];
    if (
      typeof y !== 'number' ||
      typeof x !== 'number' ||
      !Number.isFinite(y) ||
      !Number.isFinite(x) ||
      y < 0 ||
      y > 1000 ||
      x < 0 ||
      x > 1000
    ) {
      return {
        polygon: null,
        maskError: 'Outline polygon had coordinates outside 0..1000.',
      };
    }
    const ry = Math.round(y);
    const rx = Math.round(x);
    points.push([ry, rx]);
    if (ry < minY) minY = ry;
    if (ry > maxY) maxY = ry;
    if (rx < minX) minX = rx;
    if (rx > maxX) maxX = rx;
  }

  if (maxX - minX < 20 || maxY - minY < 20) {
    return {
      polygon: null,
      maskError: 'Outline polygon was too small to frame the object.',
    };
  }

  if (polygonArea(points) < 250) {
    return {
      polygon: null,
      maskError: 'Outline polygon area was too small or self-collapsed.',
    };
  }

  return { polygon: points };
}

function pickSpot(raw: unknown): ItemSpot {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if ((VALID_SPOTS as readonly string[]).includes(normalized)) {
      return normalized as ItemSpot;
    }
  }
  return 'table';
}

function zeroUploadedPhoto(req: Request): void {
  const file = req.file;
  if (file?.buffer) {
    file.buffer.fill(0);
  }
  req.file = undefined;
}

export function createItemRouter() {
  const router = express.Router();

  router.post(
    '/cutout',
    (req, res, next) => {
      upload.single('photo')(req, res, (err) => {
        if (err) {
          zeroUploadedPhoto(req);
          res.status(400).json({
            error:
              err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
                ? 'Uploaded photo exceeds the 10 MB limit.'
                : err.message || 'Invalid photo upload.',
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const photoFile = req.file;
      let base64Image = '';

      try {
        if (!photoFile || photoFile.buffer.length === 0) {
          res.status(400).json({ error: 'Please upload a photo of one item.' });
          return;
        }

        const photoMime = photoFile.mimetype.split(';')[0].trim().toLowerCase();
        if (!ALLOWED_PHOTO_MIMES.has(photoMime)) {
          res.status(400).json({
            error: 'Photo must be a valid JPEG, PNG, or WebP image.',
          });
          return;
        }

        if (!hasValidImageMagicBytes(photoFile.buffer, photoMime)) {
          res.status(400).json({
            error: 'Uploaded file contents do not match the image type.',
          });
          return;
        }

        const ai = createGeminiClient();
        base64Image = photoFile.buffer.toString('base64');

        const geminiStartedAt = Date.now();
        const { result: interaction, modelUsed } = await createInteractionWithFallback(
          'gemini-4-hydrogen',
          (model) =>
            ai.interactions.create({
              model,
              input: [
                {
                  type: 'image',
                  mime_type: photoMime,
                  data: base64Image,
                },
                {
                  type: 'text',
                  text:
                    'Identify the single main household/decor object in this photo. ' +
                    'Return strictly valid JSON with: ' +
                    '1. itemName: short 1 to 4 word name. ' +
                    '2. spot: one of "wall", "table", "floor", or "shelf" for where it naturally goes in a room. ' +
                    '3. box2d: [y0, x0, y1, x1] integers normalized from 0 to 1000 tightly framing the main object. ' +
                    '4. polygon: an ordered closed outline of 30 to 60 [y, x] integer pairs (0..1000, relative to the FULL image). ' +
                    'Follow the full outline including the bottom base and both sides, tracing smoothly around ONLY the outer contour of the single main object. Do not include background or other objects.',
                },
              ],
              system_instruction:
                'You are a precise object segmentation assistant for a home room builder. Focus only on the single main foreground object and keep itemName concise.',
              store: false,
              generation_config: {
                thinking_level: 'low',
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: ITEM_CUTOUT_SCHEMA,
              },
            }),
          'item-cutout',
        );
        console.log(`[item-cutout] ${modelUsed} took ${Date.now() - geminiStartedAt}ms`);

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          res.status(502).json({
            error: 'Gemini returned an empty response for this photo.',
          });
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          res.status(502).json({
            error: 'Could not parse detection data from Gemini.',
          });
          return;
        }

        const rawName = typeof parsed.itemName === 'string' ? parsed.itemName.trim() : '';
        const itemName = rawName ? rawName.slice(0, 48) : 'Room item';
        const spot = pickSpot(parsed.spot);
        const box2d = normalizeBox2d(parsed.box2d);
        const { polygon, maskError } = sanitizePolygon(parsed.polygon);

        if (maskError) {
          console.warn('[item-cutout] polygon rejected:', maskError);
        }

        res.json({
          itemName,
          spot,
          box2d,
          polygon,
          ...(maskError ? { maskError } : {}),
        });
      } catch (error) {
        const formatted = formatGeminiError(error);
        console.warn('[item-cutout] request failed:', formatted.statusCode, formatted.message);
        res.status(formatted.statusCode).json({ error: formatted.message });
      } finally {
        base64Image = '';
        zeroUploadedPhoto(req);
      }
    },
  );

  router.post(
    '/model',
    (req, res, next) => {
      upload.single('photo')(req, res, (err) => {
        if (err) {
          zeroUploadedPhoto(req);
          res.status(400).json({
            error:
              err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
                ? 'Uploaded photo exceeds the 10 MB limit.'
                : err.message || 'Invalid photo upload.',
          });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const photoFile = req.file;
      let base64Image = '';

      try {
        if (!photoFile || photoFile.buffer.length === 0) {
          res.status(400).json({ error: 'Please upload a photo of one item.' });
          return;
        }

        const photoMime = photoFile.mimetype.split(';')[0].trim().toLowerCase();
        if (!ALLOWED_PHOTO_MIMES.has(photoMime)) {
          res.status(400).json({
            error: 'Photo must be a valid JPEG, PNG, or WebP image.',
          });
          return;
        }

        if (!hasValidImageMagicBytes(photoFile.buffer, photoMime)) {
          res.status(400).json({
            error: 'Uploaded file contents do not match the image type.',
          });
          return;
        }

        const ai = createGeminiClient();
        base64Image = photoFile.buffer.toString('base64');

        const geminiStartedAt = Date.now();
        const { result: interaction, modelUsed } = await createInteractionWithFallback(
          'gemini-4-hydrogen',
          (model) =>
            ai.interactions.create({
              model,
              input: [
                {
                  type: 'image',
                  mime_type: photoMime,
                  data: base64Image,
                },
                {
                  type: 'text',
                  text:
                    'Identify the single main household/decor object in this photo and reconstruct it as a clean 3D voxel-style primitive model. ' +
                    'Ignore the background and other items. Return strictly valid JSON with: ' +
                    '1. itemName: short 1 to 4 word name. ' +
                    '2. spot: one of "wall", "table", "floor", or "shelf" for where it naturally goes in a room. ' +
                    '3. parts: array of at most 40 parts capturing the real silhouette, proportions, and main colors. ' +
                    'Each part has: shape ("box" or "cylinder"), position ([x, y, z] center, Y-up, object base resting near y=0), ' +
                    'size ([widthX, heightY, depthZ], positive numbers), rotation ([rx, ry, rz] in degrees), and color ("#RRGGBB").',
                },
              ],
              system_instruction:
                'You are a precise 3D prop modeler for a cozy voxel room builder. Reconstruct only the single main object using clean, sturdy box and cylinder primitives.',
              store: false,
              generation_config: {
                thinking_level: 'low',
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: ITEM_MODEL_SCHEMA,
              },
            }),
          'item-model',
        );
        console.log(`[item-model] ${modelUsed} took ${Date.now() - geminiStartedAt}ms`);

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          res.status(502).json({
            error: 'Gemini returned an empty model response for this photo.',
          });
          return;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          res.status(502).json({
            error: 'Could not parse 3D model JSON from Gemini.',
          });
          return;
        }

        const rawName = typeof parsed.itemName === 'string' ? parsed.itemName.trim() : '';
        const itemName = rawName ? rawName.slice(0, 48) : 'Room item';
        const spot = pickSpot(parsed.spot);
        const parts = sanitizeModelParts(parsed.parts);

        if (parts.length === 0) {
          res.status(502).json({
            error: 'Gemini returned no valid 3D parts for this photo.',
          });
          return;
        }

        res.json({ itemName, spot, parts });
      } catch (error) {
        const formatted = formatGeminiError(error);
        console.warn('[item-model] request failed:', formatted.statusCode, formatted.message);
        res.status(formatted.statusCode).json({ error: formatted.message });
      } finally {
        base64Image = '';
        zeroUploadedPhoto(req);
      }
    },
  );

  return router;
}
