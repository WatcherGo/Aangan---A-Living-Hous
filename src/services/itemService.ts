import { VoxelModelPart } from '../types/itemCapture';

const MAX_MODEL_PARTS = 40;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function toVec3(raw: unknown, min: number, max: number): [number, number, number] | null {
  if (!Array.isArray(raw) || raw.length !== 3) return null;
  const out: number[] = [];
  for (let i = 0; i < 3; i++) {
    const n = raw[i];
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    out.push(Math.max(min, Math.min(max, n)));
  }
  return [out[0], out[1], out[2]];
}

export function sanitizeModelParts(raw: unknown): VoxelModelPart[] {
  if (!Array.isArray(raw)) return [];
  const parts: VoxelModelPart[] = [];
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
