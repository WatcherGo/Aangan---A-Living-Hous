const TWO_PI = Math.PI * 2;

export function clampDeltaTime(rawDelta: number, minDt = 0.001, maxDt = 0.05): number {
  if (!Number.isFinite(rawDelta)) return 0.016;
  return Math.min(Math.max(rawDelta, minDt), maxDt);
}

export function normalizeAngle(rad: number): number {
  if (!Number.isFinite(rad)) return 0;
  let a = ((rad + Math.PI) % TWO_PI + TWO_PI) % TWO_PI;
  a -= Math.PI;
  if (a <= -Math.PI) a += TWO_PI;
  return a;
}

export function shortestAngleDiff(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  let diff = ((to - from + Math.PI) % TWO_PI + TWO_PI) % TWO_PI;
  diff -= Math.PI;
  if (diff <= -Math.PI) diff += TWO_PI;
  return diff;
}
