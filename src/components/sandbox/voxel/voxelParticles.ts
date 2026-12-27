import * as THREE from 'three';
import { clampDeltaTime } from './voxelMath';
import { VoxelResourceTracker } from './voxelMaterials';
import {
  bounceInOpenFloor,
  clampToOpenFloor,
  FLOOR_TOP_Y,
  getFloorHeightAt,
} from './voxelRoomBounds';

type SmallParticleKind = 'sparkle' | 'crumb' | 'dust' | 'leaf' | 'droplet';

interface SmallParticleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  kind: SmallParticleKind;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface BubbleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
  wobblePhase: number;
}

interface ZzzSlot {
  group: THREE.Group;
  active: boolean;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface RippleSlot {
  group: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
}

interface RaindropSlot {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speed: number;
}

export interface VoxelEffectsController {
  ballGroup: THREE.Group;
  ballPos: THREE.Vector3;
  ballActive: boolean;
  tossBall: (fromX: number, fromZ: number, highEnergy: boolean) => void;
  nudgeBall: (petX: number, petZ: number, highEnergy: boolean) => void;
  hideBall: () => void;
  spawnZ: (x: number, y: number, z: number) => void;
  spawnSparkle: (x: number, y: number, z: number) => void;
  spawnCrumb: (x: number, y: number, z: number) => void;
  spawnDust: (x: number, y: number, z: number, backDirX: number, backDirZ: number) => void;
  spawnLeafRustle: (x: number, y: number, z: number) => void;
  spawnBubble: (x: number, y: number, z: number) => void;
  spawnDroplet: (x: number, y: number, z: number) => void;
  spawnRipple: (x: number, z: number) => void;
  setRaining: (raining: boolean) => void;
  setRugVisible: (visible: boolean) => void;
  update: (dt: number) => void;
}

const BALL_RADIUS = 0.2;

export function createVoxelEffects(
  roomGroup: THREE.Group,
  tracker: VoxelResourceTracker,
  onBallBounce?: () => void,
  onBubblePop?: () => void,
): VoxelEffectsController {
  const unitBox = tracker.trackGeometry(new THREE.BoxGeometry(1, 1, 1));

  // 1. Bouncy 3D Voxel Ball
  const ballRedMat = tracker.makeMat('#B93524', { roughness: 0.8 });
  const ballCreamMat = tracker.makeMat('#F6F2E8', { roughness: 0.85 });
  const ballGroup = new THREE.Group();
  ballGroup.visible = false;

  const core = new THREE.Mesh(unitBox, ballRedMat);
  core.scale.set(0.36, 0.36, 0.36);
  core.castShadow = true;
  core.receiveShadow = true;
  ballGroup.add(core);

  const stripeX = new THREE.Mesh(unitBox, ballCreamMat);
  stripeX.scale.set(0.39, 0.14, 0.39);
  stripeX.castShadow = true;
  ballGroup.add(stripeX);

  const stripeY = new THREE.Mesh(unitBox, ballCreamMat);
  stripeY.scale.set(0.14, 0.39, 0.14);
  stripeY.castShadow = true;
  ballGroup.add(stripeY);

  roomGroup.add(ballGroup);

  const ballPos = new THREE.Vector3(1.1, FLOOR_TOP_Y + BALL_RADIUS, 1.1);
  const ballVel = new THREE.Vector3(0, 0, 0);
  let ballActive = false;
  let rugVisible = true;

  // 2. Pooled Small Voxel Particles (sparkles, crumbs, dust, leaves, droplets)
  const sparkleMat = tracker.makeMat('#F4B41B', {
    roughness: 0.6,
    emissive: '#F4B41B',
    emissiveIntensity: 0.55,
  });
  const crumbMat = tracker.makeMat('#E39A28', { roughness: 0.85 });
  const dustMat = tracker.makeMat('#EAE4D3', { roughness: 0.95 });
  const leafMat = tracker.makeMat('#68A84C', { roughness: 0.9 });
  const dropletMat = tracker.makeMat('#6EC5FF', {
    roughness: 0.35,
    emissive: '#6EC5FF',
    emissiveIntensity: 0.35,
  });

  const smallPool: SmallParticleSlot[] = [];
  for (let i = 0; i < 36; i++) {
    const mesh = new THREE.Mesh(unitBox, sparkleMat);
    mesh.visible = false;
    mesh.castShadow = false;
    roomGroup.add(mesh);
    smallPool.push({
      mesh,
      active: false,
      kind: 'sparkle',
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      baseScale: 0.1,
    });
  }

  // Translucent Soap Bubbles Pool
  const bubbleMat = tracker.makeMat('#D8F4FF', {
    roughness: 0.25,
    emissive: '#B6EAFF',
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.55,
  });

  const bubblePool: BubbleSlot[] = [];
  for (let i = 0; i < 14; i++) {
    const mesh = new THREE.Mesh(unitBox, bubbleMat);
    mesh.visible = false;
    mesh.castShadow = false;
    roomGroup.add(mesh);
    bubblePool.push({
      mesh,
      active: false,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1.2,
      baseScale: 0.16,
      wobblePhase: Math.random() * Math.PI * 2,
    });
  }

  // 3. Pooled 3D Floating Zzz Voxels
  const zMat = tracker.makeMat('#F6F2E8', {
    roughness: 0.6,
    emissive: '#9AB8FF',
    emissiveIntensity: 0.85,
  });

  const zPool: ZzzSlot[] = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group();
    const topBar = new THREE.Mesh(unitBox, zMat);
    topBar.scale.set(0.24, 0.055, 0.06);
    topBar.position.set(0, 0.1, 0);

    const midDiag = new THREE.Mesh(unitBox, zMat);
    midDiag.scale.set(0.22, 0.055, 0.06);
    midDiag.rotation.z = 0.62;

    const botBar = new THREE.Mesh(unitBox, zMat);
    botBar.scale.set(0.24, 0.055, 0.06);
    botBar.position.set(0, -0.1, 0);

    g.add(topBar, midDiag, botBar);
    g.rotation.y = Math.PI / 4;
    g.visible = false;
    roomGroup.add(g);

    zPool.push({
      group: g,
      active: false,
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1.7,
      baseScale: 0.85,
    });
  }

  // 4. Pooled Floor Tap Ripple Ring (crisp pixel square outline)
  const rippleSlots: RippleSlot[] = [];
  for (let i = 0; i < 3; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#F4B41B',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    tracker.materials.push(mat);

    const g = new THREE.Group();
    const barGeo = tracker.trackGeometry(new THREE.PlaneGeometry(0.46, 0.055));
    const n = new THREE.Mesh(barGeo, mat);
    n.rotation.x = -Math.PI / 2;
    n.position.set(0, 0, -0.2);
    const s = new THREE.Mesh(barGeo, mat);
    s.rotation.x = -Math.PI / 2;
    s.position.set(0, 0, 0.2);
    const e = new THREE.Mesh(barGeo, mat);
    e.rotation.x = -Math.PI / 2;
    e.rotation.z = Math.PI / 2;
    e.position.set(0.2, 0, 0);
    const w = new THREE.Mesh(barGeo, mat);
    w.rotation.x = -Math.PI / 2;
    w.rotation.z = Math.PI / 2;
    w.position.set(-0.2, 0, 0);

    g.add(n, s, e, w);
    g.visible = false;
    roomGroup.add(g);
    rippleSlots.push({ group: g, mat, active: false, life: 0, maxLife: 0.55 });
  }

  // 5. Outdoor Voxel Raindrops (rendered outside left-wall window during RAIN weather)
  const rainGroup = new THREE.Group();
  rainGroup.visible = false;
  roomGroup.add(rainGroup);
  const rainMat = new THREE.MeshBasicMaterial({
    color: '#A9D3FF',
    transparent: true,
    opacity: 0.78,
  });
  tracker.materials.push(rainMat);

  const raindrops: RaindropSlot[] = [];
  for (let i = 0; i < 26; i++) {
    const mesh = new THREE.Mesh(unitBox, rainMat);
    mesh.scale.set(0.035, 0.22, 0.035);
    const rx = -3.9 - Math.random() * 1.4;
    const ry = 0.7 + Math.random() * 2.3;
    const rz = -1.4 + Math.random() * 2.8;
    mesh.position.set(rx, ry, rz);
    rainGroup.add(mesh);
    raindrops.push({
      mesh,
      x: rx,
      y: ry,
      z: rz,
      speed: 3.6 + Math.random() * 1.4,
    });
  }

  const acquireSmallSlot = (): SmallParticleSlot => {
    for (const slot of smallPool) {
      if (!slot.active) return slot;
    }
    return smallPool[0];
  };

  const acquireZSlot = (): ZzzSlot => {
    for (const slot of zPool) {
      if (!slot.active) return slot;
    }
    return zPool[0];
  };

  const tossBall = (fromX: number, fromZ: number, highEnergy: boolean) => {
    ballActive = true;
    ballGroup.visible = true;
    const spawnPt = clampToOpenFloor(fromX > 0 ? -1.1 : 1.15, fromZ > 0 ? -0.35 : 1.1);
    ballPos.set(spawnPt.x, 1.25, spawnPt.z);
    const speedScale = highEnergy ? 2.75 : 2.05;
    ballVel.set(
      (fromX > 0 ? 1 : -1) * speedScale + (Math.random() - 0.5) * 0.8,
      2.5,
      (fromZ > 0 ? 1 : -1) * (speedScale * 0.72) + (Math.random() - 0.5) * 0.8,
    );
    ballGroup.position.copy(ballPos);
  };

  const nudgeBall = (petX: number, petZ: number, highEnergy: boolean) => {
    if (!ballActive) return;
    let dx = ballPos.x - petX;
    let dz = ballPos.z - petZ;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) {
      dx = -ballPos.x;
      dz = -ballPos.z;
    } else {
      dx /= len;
      dz /= len;
    }
    dx += -ballPos.x * 0.35;
    dz += -ballPos.z * 0.35;
    const norm = Math.hypot(dx, dz) || 1;
    const boost = highEnergy ? 3.2 : 2.25;
    ballVel.set((dx / norm) * boost, highEnergy ? 2.7 : 2.1, (dz / norm) * boost);
    onBallBounce?.();
  };

  const hideBall = () => {
    ballActive = false;
    ballGroup.visible = false;
  };

  const spawnZ = (x: number, y: number, z: number) => {
    const slot = acquireZSlot();
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.65;
    slot.baseScale = 0.68 + Math.random() * 0.35;
    slot.vel.set(0.14 + Math.random() * 0.1, 0.72, 0.1 + Math.random() * 0.08);
    slot.group.position.set(x, y, z);
    slot.group.scale.setScalar(slot.baseScale * 0.5);
    slot.group.visible = true;
  };

  const spawnSparkle = (x: number, y: number, z: number) => {
    const slot = acquireSmallSlot();
    slot.active = true;
    slot.kind = 'sparkle';
    slot.life = 0;
    slot.maxLife = 0.85;
    slot.baseScale = 0.09 + Math.random() * 0.05;
    slot.mesh.material = sparkleMat;
    slot.mesh.position.set(
      x + (Math.random() - 0.5) * 0.75,
      y + 0.55 + Math.random() * 0.45,
      z + (Math.random() - 0.5) * 0.75,
    );
    slot.vel.set((Math.random() - 0.5) * 0.6, 1.1 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;
  };

  const spawnCrumb = (x: number, y: number, z: number) => {
    const slot = acquireSmallSlot();
    slot.active = true;
    slot.kind = 'crumb';
    slot.life = 0;
    slot.maxLife = 0.6;
    slot.baseScale = 0.085;
    slot.mesh.material = crumbMat;
    slot.mesh.position.set(x + (Math.random() - 0.5) * 0.25, y + 0.22, z + (Math.random() - 0.5) * 0.25);
    slot.vel.set((Math.random() - 0.5) * 1.4, 1.6 + Math.random() * 0.8, (Math.random() - 0.5) * 1.4);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;
  };

  const spawnDust = (x: number, y: number, z: number, backDirX: number, backDirZ: number) => {
    const slot = acquireSmallSlot();
    slot.active = true;
    slot.kind = 'dust';
    slot.life = 0;
    slot.maxLife = 0.42;
    slot.baseScale = 0.11;
    slot.mesh.material = dustMat;
    slot.mesh.position.set(x, y + 0.08, z);
    slot.vel.set(
      backDirX * (0.7 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.3,
      0.45 + Math.random() * 0.35,
      backDirZ * (0.7 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.3,
    );
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;
  };

  const spawnLeafRustle = (x: number, y: number, z: number) => {
    for (let i = 0; i < 4; i++) {
      const slot = acquireSmallSlot();
      slot.active = true;
      slot.kind = 'leaf';
      slot.life = 0;
      slot.maxLife = 0.75;
      slot.baseScale = 0.085;
      slot.mesh.material = leafMat;
      slot.mesh.position.set(
        x + (Math.random() - 0.5) * 0.45,
        y + 0.75 + Math.random() * 0.25,
        z + (Math.random() - 0.5) * 0.45,
      );
      slot.vel.set((Math.random() - 0.5) * 0.9, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.9);
      slot.mesh.scale.setScalar(slot.baseScale);
      slot.mesh.visible = true;
    }
  };

  const spawnBubble = (x: number, y: number, z: number) => {
    const slot = bubblePool.find((b) => !b.active) ?? bubblePool[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.0 + Math.random() * 0.65;
    slot.baseScale = 0.13 + Math.random() * 0.11;
    slot.wobblePhase = Math.random() * Math.PI * 2;
    slot.mesh.position.set(
      x + (Math.random() - 0.5) * 0.85,
      y + 0.35 + Math.random() * 0.35,
      z + (Math.random() - 0.5) * 0.85,
    );
    slot.vel.set((Math.random() - 0.5) * 0.25, 0.72 + Math.random() * 0.4, (Math.random() - 0.5) * 0.25);
    slot.mesh.scale.setScalar(slot.baseScale * 0.5);
    slot.mesh.visible = true;
  };

  const spawnDroplet = (x: number, y: number, z: number) => {
    const slot = acquireSmallSlot();
    slot.active = true;
    slot.kind = 'droplet';
    slot.life = 0;
    slot.maxLife = 0.58;
    slot.baseScale = 0.085;
    slot.mesh.material = dropletMat;
    const angle = Math.random() * Math.PI * 2;
    const speedOut = 1.4 + Math.random() * 1.5;
    slot.mesh.position.set(x, y + 0.45 + Math.random() * 0.25, z);
    slot.vel.set(Math.cos(angle) * speedOut, 1.4 + Math.random() * 1.1, Math.sin(angle) * speedOut);
    slot.mesh.scale.setScalar(slot.baseScale);
    slot.mesh.visible = true;
  };

  const spawnRipple = (x: number, z: number) => {
    const slot = rippleSlots.find((s) => !s.active) ?? rippleSlots[0];
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.55;
    slot.group.position.set(x, 0.085, z);
    slot.group.scale.setScalar(0.5);
    slot.mat.opacity = 0.95;
    slot.group.visible = true;
  };

  const setRaining = (raining: boolean) => {
    rainGroup.visible = raining;
  };

  const setRugVisible = (visible: boolean) => {
    rugVisible = visible;
    if (ballActive) {
      const minY = getFloorHeightAt(ballPos.x, ballPos.z, rugVisible) + BALL_RADIUS;
      if (ballPos.y < minY) {
        ballPos.y = minY;
        ballGroup.position.y = minY;
      }
    }
  };

  const update = (rawDt: number) => {
    const dt = clampDeltaTime(rawDt);

    if (ballActive) {
      ballVel.y = Math.max(-12, Math.min(12, ballVel.y - 13.5 * dt));
      ballPos.x += ballVel.x * dt;
      ballPos.y += ballVel.y * dt;
      ballPos.z += ballVel.z * dt;

      const bounced = bounceInOpenFloor(ballPos.x, ballPos.z, ballVel.x, ballVel.z);
      ballPos.x = bounced.x;
      ballPos.z = bounced.z;
      ballVel.x = bounced.vx;
      ballVel.z = bounced.vz;

      const minY = getFloorHeightAt(ballPos.x, ballPos.z, rugVisible) + BALL_RADIUS;
      if (ballPos.y <= minY) {
        ballPos.y = minY;
        if (Math.abs(ballVel.y) > 0.72) {
          ballVel.y = Math.abs(ballVel.y) * 0.7;
          onBallBounce?.();
        } else {
          ballVel.y = 0;
        }
        ballVel.x *= 0.962;
        ballVel.z *= 0.962;
      }

      ballGroup.position.copy(ballPos);
      ballGroup.rotation.x += ballVel.z * dt * 2.2;
      ballGroup.rotation.z -= ballVel.x * dt * 2.2;
    }

    for (const slot of smallPool) {
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }
      if (slot.kind === 'crumb' || slot.kind === 'leaf' || slot.kind === 'droplet') {
        slot.vel.y -= (slot.kind === 'leaf' ? 3.2 : 7.5) * dt;
      }
      slot.mesh.position.x += slot.vel.x * dt;
      slot.mesh.position.y += slot.vel.y * dt;
      slot.mesh.position.z += slot.vel.z * dt;
      slot.mesh.rotation.y += dt * 4.5;

      const t = slot.life / slot.maxLife;
      slot.mesh.scale.setScalar(Math.max(0.01, slot.baseScale * (1 - t * 0.85)));
    }

    for (const b of bubblePool) {
      if (!b.active) continue;
      b.life += dt;
      if (b.life >= b.maxLife) {
        b.active = false;
        b.mesh.visible = false;
        onBubblePop?.();
        continue;
      }
      b.wobblePhase += dt * 5;
      b.mesh.position.x += (b.vel.x + Math.sin(b.wobblePhase) * 0.22) * dt;
      b.mesh.position.y += b.vel.y * dt;
      b.mesh.position.z += (b.vel.z + Math.cos(b.wobblePhase) * 0.22) * dt;

      const t = b.life / b.maxLife;
      const grow = t < 0.85 ? 0.6 + t * 0.65 : 1.15 + (t - 0.85) * 1.4;
      b.mesh.scale.setScalar(b.baseScale * grow);
    }

    for (const slot of zPool) {
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }
      slot.group.position.x += slot.vel.x * dt;
      slot.group.position.y += slot.vel.y * dt;
      slot.group.position.z += slot.vel.z * dt;

      const t = slot.life / slot.maxLife;
      const ease = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
      slot.group.scale.setScalar(Math.max(0.01, slot.baseScale * ease));
    }

    for (const slot of rippleSlots) {
      if (!slot.active) continue;
      slot.life += dt;
      if (slot.life >= slot.maxLife) {
        slot.active = false;
        slot.group.visible = false;
        continue;
      }
      const t = slot.life / slot.maxLife;
      slot.group.scale.setScalar(0.5 + t * 1.35);
      slot.mat.opacity = 0.9 * (1 - t);
    }

    if (rainGroup.visible) {
      for (const drop of raindrops) {
        drop.y -= drop.speed * dt;
        if (drop.y < 0.7) {
          drop.y = 3.0;
        }
        drop.mesh.position.set(drop.x, drop.y, drop.z);
      }
    }
  };

  return {
    ballGroup,
    ballPos,
    get ballActive() {
      return ballActive;
    },
    tossBall,
    nudgeBall,
    hideBall,
    spawnZ,
    spawnSparkle,
    spawnCrumb,
    spawnDust,
    spawnLeafRustle,
    spawnBubble,
    spawnDroplet,
    spawnRipple,
    setRaining,
    setRugVisible,
    update,
  };
}
