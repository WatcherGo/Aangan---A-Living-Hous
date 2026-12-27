export const FLOOR_TOP_Y = 0.04;
export const RUG_TOP_Y = 0.08;

const MIN_X = -2.38;
const MAX_X = 2.42;
const MIN_Z = -2.18;
const MAX_Z = 2.42;
const MAX_BALL_SPEED = 4.6;

function safeCoord(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

export function getFloorHeightAt(x: number, z: number, rugEnabled = true): number {
  if (!rugEnabled || !Number.isFinite(x) || !Number.isFinite(z)) return FLOOR_TOP_Y;
  const onRug = Math.abs(x - 0.05) <= 1.15 && Math.abs(z - 0.15) <= 0.9;
  return onRug ? RUG_TOP_Y : FLOOR_TOP_Y;
}

export function clampToOpenFloor(
  x: number,
  z: number,
  isLivingRoom = false,
): { x: number; z: number } {
  let cx = Math.max(MIN_X, Math.min(MAX_X, safeCoord(x, 0.05)));
  let cz = Math.max(MIN_Z, Math.min(MAX_Z, safeCoord(z, 0.15)));

  // Two passes resolve overlapping furniture corners cleanly without leaving a point inside another footprint
  for (let pass = 0; pass < 2; pass++) {
    // Outer room walls
    cx = Math.max(MIN_X, Math.min(MAX_X, cx));
    cz = Math.max(MIN_Z, Math.min(MAX_Z, cz));

    // Keep clear of bed / sofa corner (-2.7..-1.0, -2.6..-1.05)
    if (cx < -1.0 && cz < -1.05) {
      if (-1.0 - cx < -1.05 - cz) {
        cx = -1.0;
      } else {
        cz = -1.05;
      }
    }

    // Living room front-left armchair + woven pouf corner
    if (isLivingRoom && cx < -1.06 && cz > 1.52) {
      if (-1.06 - cx < cz - 1.52) {
        cx = -1.06;
      } else {
        cz = 1.52;
      }
    }

    // Keep clear of food bowl & water bowl corner
    if (cx > 1.38 && cz > 1.38) {
      if (cx - 1.38 < cz - 1.38) {
        cx = 1.38;
      } else {
        cz = 1.38;
      }
    }
    if (cx > 0.72 && cz > 1.75) {
      if (cx - 0.72 < cz - 1.75) {
        cx = 0.72;
      } else {
        cz = 1.75;
      }
    }

    // Keep clear of side table + lamp + bookshelf / TV credenza along back wall
    if (cz < -2.12 && cx > -1.15 && cx < 1.78) {
      cz = -2.12;
    }

    // Keep clear of potted plant (x > 1.82, z < -1.82)
    if (cx > 1.82 && cz < -1.82) {
      if (cx - 1.82 < -1.82 - cz) {
        cx = 1.82;
      } else {
        cz = -1.82;
      }
    }
  }

  return { x: cx, z: cz };
}

export function bounceInOpenFloor(
  x: number,
  z: number,
  vx: number,
  vz: number,
  isLivingRoom = false,
): { x: number; z: number; vx: number; vz: number } {
  let bx = safeCoord(x, 0.05);
  let bz = safeCoord(z, 0.15);
  let bvx = safeCoord(vx, 0);
  let bvz = safeCoord(vz, 0);

  // Two passes mirror clampToOpenFloor so stacked corner bounces stay strictly inside the open floor
  for (let pass = 0; pass < 2; pass++) {
    if (bx < -2.35) {
      bx = -2.35;
      bvx = Math.abs(bvx) * 0.82;
    } else if (bx > 2.4) {
      bx = 2.4;
      bvx = -Math.abs(bvx) * 0.82;
    }

    if (bz < -2.15) {
      bz = -2.15;
      bvz = Math.abs(bvz) * 0.82;
    } else if (bz > 2.4) {
      bz = 2.4;
      bvz = -Math.abs(bvz) * 0.82;
    }

    // Bed / sofa corner
    if (bx < -1.0 && bz < -1.05) {
      if (-1.0 - bx < -1.05 - bz) {
        bx = -1.0;
        bvx = Math.abs(bvx) * 0.82;
      } else {
        bz = -1.05;
        bvz = Math.abs(bvz) * 0.82;
      }
    }

    // Living room front-left armchair + pouf corner
    if (isLivingRoom && bx < -1.06 && bz > 1.52) {
      if (-1.06 - bx < bz - 1.52) {
        bx = -1.06;
        bvx = Math.abs(bvx) * 0.82;
      } else {
        bz = 1.52;
        bvz = -Math.abs(bvz) * 0.82;
      }
    }

    // Bowls corner
    if (bx > 1.38 && bz > 1.38) {
      if (bx - 1.38 < bz - 1.38) {
        bx = 1.38;
        bvx = -Math.abs(bvx) * 0.82;
      } else {
        bz = 1.38;
        bvz = -Math.abs(bvz) * 0.82;
      }
    }
    if (bx > 0.72 && bz > 1.75) {
      if (bx - 0.72 < bz - 1.75) {
        bx = 0.72;
        bvx = -Math.abs(bvx) * 0.82;
      } else {
        bz = 1.75;
        bvz = -Math.abs(bvz) * 0.82;
      }
    }

    // Potted plant corner
    if (bx > 1.82 && bz < -1.82) {
      if (bx - 1.82 < -1.82 - bz) {
        bx = 1.82;
        bvx = -Math.abs(bvx) * 0.82;
      } else {
        bz = -1.82;
        bvz = Math.abs(bvz) * 0.82;
      }
    }

    // Back wall side table + bookshelf / TV credenza
    if (bz < -2.12 && bx > -1.15 && bx < 1.78) {
      bz = -2.12;
      bvz = Math.abs(bvz) * 0.82;
    }
  }

  // Cap planar speed to avoid tunneling on rapid repeated nudges
  const speed = Math.hypot(bvx, bvz);
  if (speed > MAX_BALL_SPEED) {
    const scale = MAX_BALL_SPEED / speed;
    bvx *= scale;
    bvz *= scale;
  }

  return { x: bx, z: bz, vx: bvx, vz: bvz };
}


