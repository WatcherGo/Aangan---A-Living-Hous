import * as THREE from 'three';
import {
  DEFAULT_CUSTOMIZATION,
  LookCustomization,
} from '../../../types/customization';
import {
  DEFAULT_HOUSE_PET,
  HousePet,
  MAX_HOUSE_PETS,
  PetSpecies,
} from '../../../types/pet';
import {
  evaluateInstinct,
  MicroHabitId,
  RoomGazeTarget,
} from '../../../utils/localInstinctEngine';
import { PetHabitHistory } from '../../../services/storage';
import { normalizeAngle, shortestAngleDiff } from './voxelMath';
import { VoxelResourceTracker } from './voxelMaterials';
import { VoxelEffectsController } from './voxelParticles';
import { buildVoxelPet, VoxelPetRefs } from './voxelPetBuilder';
import {
  bounceInOpenFloor,
  clampToOpenFloor,
  FLOOR_TOP_Y,
  getFloorHeightAt,
} from './voxelRoomBounds';
import { VoxelRoomRefs } from './voxelRoomBuilder';

export type MultiPetActionType = 'feed' | 'pet' | 'play';

export type PetFsmState =
  | 'idle'
  | 'walking'
  | 'eating'
  | 'playing'
  | 'petted'
  | 'sleeping';

type WalkSubPhase = 'wander' | 'social_wait' | 'social_retreat';
type EatSubPhase = 'approach' | 'nibble';
type PlaySubPhase = 'play_bow' | 'chase';
type SleepSubPhase = 'entering' | 'curled' | 'exiting';
type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

const BALL_RADIUS = 0.2;
const MIN_PET_SEPARATION = 0.78;
const SLOT_BALL_COLORS = ['#B93524', '#2F8F8B', '#DFA022'] as const;

const SLOT_SPAWN_SPOTS: readonly [number, number, number][] = [
  [0.05, 0.15, 0.45],
  [-0.95, 0.58, -0.55],
  [0.98, -0.38, 1.15],
];

const SLOT_NAP_SPOTS: readonly [number, number][] = [
  [0.05, 0.15],
  [-0.74, -0.28],
  [0.78, 0.56],
];

const SLOT_EAT_CONFIGS: readonly {
  eatX: number;
  eatZ: number;
  treatX: number;
  treatY: number;
  treatZ: number;
  usesBowlGroup: boolean;
}[] = [
  {
    eatX: 1.32,
    eatZ: 1.32,
    treatX: 1.95,
    treatY: 0.2,
    treatZ: 1.95,
    usesBowlGroup: true,
  },
  {
    eatX: 2.16,
    eatZ: 1.32,
    treatX: 2.16,
    treatY: 0.05,
    treatZ: 1.64,
    usesBowlGroup: false,
  },
  {
    eatX: 0.66,
    eatZ: 1.94,
    treatX: 1.04,
    treatY: 0.05,
    treatZ: 1.94,
    usesBowlGroup: false,
  },
];

interface PetBallController {
  ballGroup: THREE.Group;
  ballPos: THREE.Vector3;
  ballVel: THREE.Vector3;
  ballActive: boolean;
  tossBall: (fromX: number, fromZ: number, highEnergy: boolean) => void;
  nudgeBall: (petX: number, petZ: number, highEnergy: boolean) => void;
  hideBall: () => void;
  update: (dt: number, rugVisible: boolean) => void;
}

function createPetBall(
  roomGroup: THREE.Group,
  tracker: VoxelResourceTracker,
  unitBox: THREE.BoxGeometry,
  colorHex: string,
  isLivingRoom: boolean,
): PetBallController {
  const ballMainMat = tracker.makeMat(colorHex, { roughness: 0.8 });
  const ballCreamMat = tracker.makeMat('#F6F2E8', { roughness: 0.85 });
  const ballGroup = new THREE.Group();
  ballGroup.visible = false;

  const core = new THREE.Mesh(unitBox, ballMainMat);
  core.scale.set(0.34, 0.34, 0.34);
  core.castShadow = true;
  core.receiveShadow = true;
  ballGroup.add(core);

  const stripeX = new THREE.Mesh(unitBox, ballCreamMat);
  stripeX.scale.set(0.37, 0.13, 0.37);
  stripeX.castShadow = true;
  ballGroup.add(stripeX);

  const stripeY = new THREE.Mesh(unitBox, ballCreamMat);
  stripeY.scale.set(0.13, 0.37, 0.13);
  stripeY.castShadow = true;
  ballGroup.add(stripeY);

  roomGroup.add(ballGroup);

  const ballPos = new THREE.Vector3(1.1, FLOOR_TOP_Y + BALL_RADIUS, 1.1);
  const ballVel = new THREE.Vector3(0, 0, 0);
  let ballActive = false;

  const tossBall = (fromX: number, fromZ: number, highEnergy: boolean) => {
    ballActive = true;
    ballGroup.visible = true;
    const spawnPt = clampToOpenFloor(
      fromX > 0 ? -0.95 : 1.05,
      fromZ > 0 ? -0.35 : 0.95,
      isLivingRoom,
    );
    ballPos.set(spawnPt.x, 1.25, spawnPt.z);
    const speedScale = highEnergy ? 2.6 : 1.95;
    ballVel.set(
      (fromX > 0 ? 1 : -1) * speedScale + (Math.random() - 0.5) * 0.7,
      2.4,
      (fromZ > 0 ? 1 : -1) * (speedScale * 0.72) + (Math.random() - 0.5) * 0.7,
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
    const boost = highEnergy ? 3.1 : 2.2;
    ballVel.set((dx / norm) * boost, highEnergy ? 2.6 : 2.0, (dz / norm) * boost);
  };

  const hideBall = () => {
    ballActive = false;
    ballGroup.visible = false;
  };

  const update = (dt: number, rugVisible: boolean) => {
    if (!ballActive) return;
    ballVel.y = Math.max(-12, Math.min(12, ballVel.y - 13.5 * dt));
    ballPos.x += ballVel.x * dt;
    ballPos.y += ballVel.y * dt;
    ballPos.z += ballVel.z * dt;

    const bounced = bounceInOpenFloor(
      ballPos.x,
      ballPos.z,
      ballVel.x,
      ballVel.z,
      isLivingRoom,
    );
    ballPos.x = bounced.x;
    ballPos.z = bounced.z;
    ballVel.x = bounced.vx;
    ballVel.z = bounced.vz;

    const minY = getFloorHeightAt(ballPos.x, ballPos.z, rugVisible) + BALL_RADIUS;
    if (ballPos.y <= minY) {
      ballPos.y = minY;
      if (Math.abs(ballVel.y) > 0.72) {
        ballVel.y = Math.abs(ballVel.y) * 0.7;
      } else {
        ballVel.y = 0;
      }
      ballVel.x *= 0.962;
      ballVel.z *= 0.962;
    }

    ballGroup.position.copy(ballPos);
    ballGroup.rotation.x += ballVel.z * dt * 2.2;
    ballGroup.rotation.z -= ballVel.x * dt * 2.2;
  };

  return {
    ballGroup,
    ballPos,
    ballVel,
    get ballActive() {
      return ballActive;
    },
    tossBall,
    nudgeBall,
    hideBall,
    update,
  };
}

function createFloorTreatCluster(
  roomGroup: THREE.Group,
  tracker: VoxelResourceTracker,
  unitBox: THREE.BoxGeometry,
  x: number,
  y: number,
  z: number,
): THREE.Group {
  const dishMat = tracker.makeMat('#EFE8D6', { roughness: 0.85 });
  const treatMat = tracker.makeMat('#F4B41B', { roughness: 0.85 });
  const group = new THREE.Group();
  group.position.set(x, y, z);

  const dish = new THREE.Mesh(unitBox, dishMat);
  dish.scale.set(0.32, 0.04, 0.32);
  dish.position.set(0, 0.015, 0);
  dish.castShadow = true;
  dish.receiveShadow = true;
  group.add(dish);

  const nuggets: [number, number, number, number][] = [
    [-0.06, 0.055, -0.04, 0.09],
    [0.05, 0.06, 0.03, 0.1],
    [-0.02, 0.055, 0.07, 0.085],
    [0.07, 0.055, -0.06, 0.09],
    [0.0, 0.105, 0.0, 0.08],
  ];
  for (const [nx, ny, nz, s] of nuggets) {
    const mesh = new THREE.Mesh(unitBox, treatMat);
    mesh.scale.set(s, s * 0.85, s);
    mesh.position.set(nx, ny, nz);
    mesh.castShadow = true;
    group.add(mesh);
  }

  group.visible = false;
  roomGroup.add(group);
  return group;
}

interface PetActor {
  slotIndex: number;
  active: boolean;
  petId: string;
  species: PetSpecies;
  rig: VoxelPetRefs;
  ball: PetBallController;
  treatGroup: THREE.Group;
  eatSpot: THREE.Vector3;
  eatLook: THREE.Vector3;
  napSpot: THREE.Vector3;
  fsmState: PetFsmState;
  walkSubPhase: WalkSubPhase;
  eatSubPhase: EatSubPhase;
  playSubPhase: PlaySubPhase;
  sleepSubPhase: SleepSubPhase;
  pos: THREE.Vector3;
  targetPos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  stateTimer: number;
  blinkTimer: number;
  earTwitchTimer: number;
  earTwitchSide: 'left' | 'right';
  happyTimer: number;
  sleepyBlinkTimer: number;
  treatsTimer: number;
  ballTimer: number;
  playBowTimer: number;
  playActionCooldown: number;
  ballNudgeCooldown: number;
  hopY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  lidClose: number;
  jawAngle: number;
  playBowAmount: number;
  bodyPitch: number;
  leftEarBaseZ: number;
  rightEarBaseZ: number;
  leftEarTipZ: number;
  rightEarTipZ: number;
  leftBrowY: number;
  rightBrowY: number;
  leftBrowRotZ: number;
  rightBrowRotZ: number;
  particleCooldown: number;
  prevHopY: number;
  petSizeScale: number;
  idleSecondsSinceAction: number;
  activeMicroHabit: MicroHabitId;
  microHabitTimer: number;
  microHabitCooldown: number;
  instinctGazeTarget: RoomGazeTarget;
  instinctGazeTimer: number;
  restlessnessBias: number;
  curiosityBias: number;
  tapFocus: THREE.Vector3;
  tapFocusTimer: number;
  lastReactionAt: number;
}

export interface MultiPetSimContext {
  dt: number;
  elapsed: number;
  reducedMotion: boolean;
  rugVisible: boolean;
  period: DayPeriod;
  weather: 'clear' | 'rain' | 'night';
  lampOn: boolean;
  habitHistory: PetHabitHistory | null;
  cameraPosition: THREE.Vector3;
  selectedPetId: string | null;
  humanObstacles?: readonly { x: number; z: number }[];
}

export interface MultiPetSimController {
  syncPets: (pets: HousePet[], rugVisible: boolean) => void;
  getActiveHitBoxes: () => { petId: string; hitBox: THREE.Mesh }[];
  triggerAction: (petId: string, type: MultiPetActionType) => void;
  onFloorTap: (pt: { x: number; z: number }, rugVisible: boolean) => void;
  update: (ctx: MultiPetSimContext) => void;
}

export function createMultiPetSimulation(opts: {
  scene: THREE.Scene;
  room: VoxelRoomRefs;
  tracker: VoxelResourceTracker;
  effects: VoxelEffectsController;
  isLivingRoom: boolean;
}): MultiPetSimController {
  const { scene, room, tracker, effects, isLivingRoom } = opts;
  const unitBox = tracker.trackGeometry(new THREE.BoxGeometry(1, 1, 1));
  const pool: PetActor[] = [];

  const createSlot = (slotIndex: number): PetActor => {
    const rig = buildVoxelPet(tracker);
    rig.rootGroup.visible = false;
    scene.add(rig.rootGroup);

    const ball = createPetBall(
      room.roomGroup,
      tracker,
      unitBox,
      SLOT_BALL_COLORS[slotIndex % SLOT_BALL_COLORS.length],
      isLivingRoom,
    );

    const eatCfg = SLOT_EAT_CONFIGS[slotIndex % SLOT_EAT_CONFIGS.length];
    const treatGroup = eatCfg.usesBowlGroup
      ? room.treatGroup
      : createFloorTreatCluster(
          room.roomGroup,
          tracker,
          unitBox,
          eatCfg.treatX,
          eatCfg.treatY,
          eatCfg.treatZ,
        );
    treatGroup.visible = false;

    const spawn = SLOT_SPAWN_SPOTS[slotIndex % SLOT_SPAWN_SPOTS.length];
    const nap = SLOT_NAP_SPOTS[slotIndex % SLOT_NAP_SPOTS.length];

    return {
      slotIndex,
      active: false,
      petId: '',
      species: 'dog',
      rig,
      ball,
      treatGroup,
      eatSpot: new THREE.Vector3(eatCfg.eatX, FLOOR_TOP_Y, eatCfg.eatZ),
      eatLook: new THREE.Vector3(eatCfg.treatX, eatCfg.treatY, eatCfg.treatZ),
      napSpot: new THREE.Vector3(nap[0], FLOOR_TOP_Y, nap[1]),
      fsmState: 'idle',
      walkSubPhase: 'wander',
      eatSubPhase: 'approach',
      playSubPhase: 'play_bow',
      sleepSubPhase: 'entering',
      pos: new THREE.Vector3(spawn[0], FLOOR_TOP_Y, spawn[1]),
      targetPos: new THREE.Vector3(spawn[0], FLOOR_TOP_Y, spawn[1]),
      yaw: spawn[2],
      targetYaw: spawn[2],
      stateTimer: 1.4 + slotIndex * 0.9,
      blinkTimer: 1.8 + slotIndex * 0.8,
      earTwitchTimer: 1.5 + slotIndex * 0.7,
      earTwitchSide: slotIndex % 2 === 0 ? 'left' : 'right',
      happyTimer: 0,
      sleepyBlinkTimer: 0,
      treatsTimer: 0,
      ballTimer: 0,
      playBowTimer: 0,
      playActionCooldown: 0,
      ballNudgeCooldown: 0,
      hopY: 0,
      scaleX: 1,
      scaleY: 1,
      scaleZ: 1,
      lidClose: 0,
      jawAngle: 0,
      playBowAmount: 0,
      bodyPitch: 0,
      leftEarBaseZ: -0.24,
      rightEarBaseZ: 0.24,
      leftEarTipZ: 0.16,
      rightEarTipZ: -0.16,
      leftBrowY: 0.315,
      rightBrowY: 0.315,
      leftBrowRotZ: 0,
      rightBrowRotZ: 0,
      particleCooldown: 0,
      prevHopY: 0,
      petSizeScale: 1,
      idleSecondsSinceAction: slotIndex * 1.2,
      activeMicroHabit: 'none',
      microHabitTimer: 0,
      microHabitCooldown: 2.8 + slotIndex * 1.3,
      instinctGazeTarget: null,
      instinctGazeTimer: 0,
      restlessnessBias: 0.45,
      curiosityBias: 0.55,
      tapFocus: new THREE.Vector3(),
      tapFocusTimer: 0,
      lastReactionAt: 0,
    };
  };

  for (let i = 0; i < MAX_HOUSE_PETS; i++) {
    pool.push(createSlot(i));
  }

  const transitionTo = (actor: PetActor, nextState: PetFsmState, nextTimer: number) => {
    if (actor.fsmState !== nextState) {
      if (actor.fsmState === 'playing') {
        actor.ballTimer = 0;
        actor.playBowTimer = 0;
        actor.ball.hideBall();
      }
      if (actor.fsmState === 'eating') {
        actor.treatsTimer = 0;
        actor.treatGroup.visible = false;
      }
    }
    actor.fsmState = nextState;
    actor.stateTimer = nextTimer;
  };

  const resetActorPose = (actor: PetActor, rugVisible: boolean) => {
    const spawn = SLOT_SPAWN_SPOTS[actor.slotIndex % SLOT_SPAWN_SPOTS.length];
    const safe = clampToOpenFloor(spawn[0], spawn[1], isLivingRoom);
    const floorY = getFloorHeightAt(safe.x, safe.z, rugVisible);
    actor.pos.set(safe.x, floorY, safe.z);
    actor.targetPos.copy(actor.pos);
    actor.yaw = spawn[2];
    actor.targetYaw = spawn[2];
    actor.fsmState = 'idle';
    actor.stateTimer = 1.2 + actor.slotIndex * 0.8;
    actor.treatsTimer = 0;
    actor.ballTimer = 0;
    actor.happyTimer = 0;
    actor.treatGroup.visible = false;
    actor.ball.hideBall();
    actor.rig.setMoodIcon('none');
    actor.rig.rootGroup.position.copy(actor.pos);
    actor.rig.rootGroup.rotation.y = actor.yaw;
  };

  const syncPets = (inputPets: HousePet[], rugVisible: boolean) => {
    const resolved =
      inputPets.length > 0 ? inputPets.slice(0, MAX_HOUSE_PETS) : [DEFAULT_HOUSE_PET];

    // Snapshot previous active actor state by petId so edits/reorders keep live motion
    const prevById = new Map<
      string,
      {
        pos: THREE.Vector3;
        targetPos: THREE.Vector3;
        yaw: number;
        targetYaw: number;
        fsmState: PetFsmState;
        stateTimer: number;
      }
    >();
    for (const slot of pool) {
      if (slot.active && slot.petId) {
        prevById.set(slot.petId, {
          pos: slot.pos.clone(),
          targetPos: slot.targetPos.clone(),
          yaw: slot.yaw,
          targetYaw: slot.targetYaw,
          fsmState: slot.fsmState,
          stateTimer: slot.stateTimer,
        });
      }
    }

    for (let i = 0; i < pool.length; i++) {
      const slot = pool[i];
      const pet = resolved[i];
      if (!pet) {
        slot.active = false;
        slot.petId = '';
        slot.rig.rootGroup.visible = false;
        slot.rig.setSelected(false);
        slot.rig.setMoodIcon('none');
        slot.ball.hideBall();
        slot.treatGroup.visible = false;
        slot.fsmState = 'idle';
        continue;
      }

      const wasSameId = slot.active && slot.petId === pet.id;
      const saved = prevById.get(pet.id);
      slot.active = true;
      slot.petId = pet.id;
      slot.species = pet.species;

      const lookWithVoice: LookCustomization = {
        ...pet.look,
        voice: DEFAULT_CUSTOMIZATION.look.voice,
      };
      slot.rig.applyLookCustomization(lookWithVoice, pet.species);
      slot.petSizeScale = slot.rig.getSizeScale();
      slot.rig.rootGroup.visible = true;
      slot.rig.tonguePivot.visible = false;

      if (wasSameId) {
        continue;
      }

      if (saved) {
        slot.pos.copy(saved.pos);
        slot.targetPos.copy(saved.targetPos);
        slot.yaw = saved.yaw;
        slot.targetYaw = saved.targetYaw;
        slot.fsmState = 'idle';
        slot.stateTimer = Math.max(0.8, saved.stateTimer);
        slot.treatsTimer = 0;
        slot.ballTimer = 0;
        slot.treatGroup.visible = false;
        slot.ball.hideBall();
        slot.rig.setMoodIcon('none');
      } else {
        resetActorPose(slot, rugVisible);
      }
    }
  };

  const getActiveHitBoxes = (): { petId: string; hitBox: THREE.Mesh }[] => {
    const out: { petId: string; hitBox: THREE.Mesh }[] = [];
    for (const actor of pool) {
      if (actor.active) {
        out.push({ petId: actor.petId, hitBox: actor.rig.petHitBox });
      }
    }
    return out;
  };

  const triggerAction = (petId: string, type: MultiPetActionType) => {
    const actor = pool.find((slot) => slot.active && slot.petId === petId);
    if (!actor) return;

    actor.idleSecondsSinceAction = 0;

    if (type === 'pet') {
      const now = performance.now();
      if (now - actor.lastReactionAt < 350) return;
      actor.lastReactionAt = now;

      if (actor.fsmState === 'sleeping' && actor.sleepSubPhase === 'curled') {
        actor.sleepyBlinkTimer = 0.75;
        effects.spawnSparkle(actor.pos.x, actor.pos.y + 0.1, actor.pos.z);
        return;
      }

      transitionTo(actor, 'petted', 1.45);
      actor.happyTimer = 1.45;
      for (let i = 0; i < 4; i++) {
        effects.spawnSparkle(actor.pos.x, actor.pos.y, actor.pos.z);
      }
      return;
    }

    if (type === 'feed') {
      actor.treatsTimer = 5.5;
      actor.treatGroup.visible = true;
      actor.targetPos.copy(actor.eatSpot);
      actor.eatSubPhase = 'approach';
      transitionTo(actor, 'eating', 4.5);
      return;
    }

    if (type === 'play') {
      if (actor.playActionCooldown > 0) return;
      if (actor.fsmState === 'playing' && actor.ball.ballActive) {
        actor.playActionCooldown = 0.45;
        actor.ballTimer = Math.max(actor.ballTimer, 4.8);
        actor.stateTimer = Math.max(actor.stateTimer, 4.8);
        actor.ball.nudgeBall(actor.pos.x, actor.pos.z, false);
      } else {
        actor.playActionCooldown = 0.45;
        actor.ballNudgeCooldown = 0.45;
        actor.ballTimer = 6.2;
        actor.playBowTimer = 0.65;
        actor.playSubPhase = 'play_bow';
        transitionTo(actor, 'playing', 6.2);
        actor.ball.tossBall(actor.pos.x, actor.pos.z, false);
      }
    }
  };

  const onFloorTap = (pt: { x: number; z: number }, rugVisible: boolean) => {
    const offsets: readonly [number, number][] = [
      [0, 0],
      [-0.84, 0.36],
      [0.84, 0.36],
    ];
    let activeIdx = 0;
    for (const actor of pool) {
      if (!actor.active) continue;
      const offset = offsets[activeIdx % offsets.length];
      activeIdx++;
      actor.idleSecondsSinceAction = 0;
      actor.tapFocus.set(pt.x, 0.15, pt.z);
      actor.tapFocusTimer = 2.4;

      if (actor.fsmState === 'eating' || actor.fsmState === 'playing') continue;

      const dest = clampToOpenFloor(pt.x + offset[0], pt.z + offset[1], isLivingRoom);
      actor.targetPos.set(dest.x, getFloorHeightAt(dest.x, dest.z, rugVisible), dest.z);
      actor.targetYaw = Math.atan2(dest.x - actor.pos.x, dest.z - actor.pos.z);
      actor.walkSubPhase = 'wander';
      transitionTo(actor, 'walking', 4.0);
      actor.happyTimer = 0.85;
    }
  };

  const pickSafeWanderPoint = (
    actor: PetActor,
    rugVisible: boolean,
    humanObstacles?: readonly { x: number; z: number }[],
  ) => {
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidate = clampToOpenFloor(
        (Math.random() - 0.5) * 4.2,
        (Math.random() - 0.5) * 4.2,
        isLivingRoom,
      );
      let tooClose = false;
      for (const other of pool) {
        if (!other.active || other.slotIndex === actor.slotIndex) continue;
        if (Math.hypot(candidate.x - other.pos.x, candidate.z - other.pos.z) < 0.85) {
          tooClose = true;
          break;
        }
        if (
          Math.hypot(candidate.x - other.targetPos.x, candidate.z - other.targetPos.z) < 0.85
        ) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose && humanObstacles) {
        for (const h of humanObstacles) {
          if (Math.hypot(candidate.x - h.x, candidate.z - h.z) < 0.9) {
            tooClose = true;
            break;
          }
        }
      }
      if (!tooClose || attempt === 7) {
        return {
          x: candidate.x,
          y: getFloorHeightAt(candidate.x, candidate.z, rugVisible),
          z: candidate.z,
        };
      }
    }
    return { x: actor.pos.x, y: actor.pos.y, z: actor.pos.z };
  };

  const pickNextIdleAction = (actor: PetActor, ctx: MultiPetSimContext) => {
    const decision = evaluateInstinct({
      traits: {
        energyStyle: 'balanced',
        socialStyle: 'curious',
        idleHabit: 'wander',
      },
      period: ctx.period,
      weather: ctx.weather,
      lampOn: ctx.lampOn,
      sleepLightsOff: false,
      localHour: new Date().getHours(),
      habitHistory: ctx.habitHistory,
      idleSeconds: actor.idleSecondsSinceAction,
      nowMs: Date.now() + actor.slotIndex * 1700,
    });

    actor.restlessnessBias = decision.restlessnessBias;
    actor.curiosityBias = decision.curiosityBias;
    if (decision.gazeTarget) {
      actor.instinctGazeTarget = decision.gazeTarget;
      actor.instinctGazeTimer = 2.6;
    }

    // Occasional gentle nap on the rug (never inside the sofa)
    if (decision.preferredIdleHabit === 'curled_nap' || Math.random() < 0.16) {
      actor.sleepSubPhase = 'entering';
      transitionTo(actor, 'sleeping', 6.0 * decision.idleCadenceMultiplier);
      return;
    }

    if (decision.preferredIdleHabit === 'window_watch' && actor.slotIndex === 0) {
      const winPt = clampToOpenFloor(room.windowSpot.x, room.windowSpot.z, isLivingRoom);
      if (Math.hypot(actor.pos.x - winPt.x, actor.pos.z - winPt.z) > 0.3) {
        actor.targetPos.set(
          winPt.x,
          getFloorHeightAt(winPt.x, winPt.z, ctx.rugVisible),
          winPt.z,
        );
        actor.walkSubPhase = 'wander';
        transitionTo(actor, 'walking', 4.8);
      } else {
        actor.activeMicroHabit = ctx.weather === 'rain' ? 'window_tilt' : 'ear_perk_scan';
        actor.microHabitTimer = 2.1;
        actor.instinctGazeTarget = 'window';
        actor.instinctGazeTimer = 3.0;
        transitionTo(actor, 'idle', 3.0);
        actor.targetYaw = -Math.PI / 2;
      }
      return;
    }

    if (decision.preferredIdleHabit === 'wander' || Math.random() < 0.65) {
      const dest = pickSafeWanderPoint(actor, ctx.rugVisible, ctx.humanObstacles);
      actor.targetPos.set(dest.x, dest.y, dest.z);
      actor.walkSubPhase = 'wander';
      transitionTo(actor, 'walking', 4.4);
      return;
    }

    actor.activeMicroHabit = decision.microHabit;
    actor.microHabitTimer = 1.9;
    transitionTo(actor, 'idle', 2.2 + Math.random() * 1.1);
  };

  const stepToward = (
    actor: PetActor,
    destX: number,
    destZ: number,
    speed: number,
    dt: number,
  ): boolean => {
    const clampedDest = clampToOpenFloor(destX, destZ, isLivingRoom);
    const dx = clampedDest.x - actor.pos.x;
    const dz = clampedDest.z - actor.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.08) {
      actor.pos.x = clampedDest.x;
      actor.pos.z = clampedDest.z;
      return true;
    }
    actor.targetYaw = Math.atan2(dx, dz);
    const step = Math.min(dist, speed * dt);
    const nextPt = clampToOpenFloor(
      actor.pos.x + (dx / dist) * step,
      actor.pos.z + (dz / dist) * step,
      isLivingRoom,
    );
    actor.pos.x = nextPt.x;
    actor.pos.z = nextPt.z;
    return false;
  };

  const applyPairwiseSeparation = (
    humanObstacles?: readonly { x: number; z: number }[],
  ) => {
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < pool.length; i++) {
        const a = pool[i];
        if (!a.active) continue;
        for (let j = i + 1; j < pool.length; j++) {
          const b = pool[j];
          if (!b.active) continue;

          const dx = b.pos.x - a.pos.x;
          const dz = b.pos.z - a.pos.z;
          const dist = Math.hypot(dx, dz);
          const minDist = MIN_PET_SEPARATION * 0.5 * (a.petSizeScale + b.petSizeScale);
          if (dist >= minDist) continue;

          const overlap = minDist - dist;
          let nx = 0;
          let nz = 0;
          if (dist > 0.001) {
            nx = dx / dist;
            nz = dz / dist;
          } else {
            const angle = (i + j + 1) * 1.9;
            nx = Math.cos(angle);
            nz = Math.sin(angle);
          }

          const aLocked =
            (a.fsmState === 'sleeping' && a.sleepSubPhase === 'curled') ||
            (a.fsmState === 'eating' && a.eatSubPhase === 'nibble');
          const bLocked =
            (b.fsmState === 'sleeping' && b.sleepSubPhase === 'curled') ||
            (b.fsmState === 'eating' && b.eatSubPhase === 'nibble');

          let weightA = 0.5;
          let weightB = 0.5;
          if (aLocked && !bLocked) {
            weightA = 0.1;
            weightB = 0.9;
          } else if (bLocked && !aLocked) {
            weightA = 0.9;
            weightB = 0.1;
          }

          const nextA = clampToOpenFloor(
            a.pos.x - nx * overlap * weightA,
            a.pos.z - nz * overlap * weightA,
            isLivingRoom,
          );
          const nextB = clampToOpenFloor(
            b.pos.x + nx * overlap * weightB,
            b.pos.z + nz * overlap * weightB,
            isLivingRoom,
          );

          a.pos.x = nextA.x;
          a.pos.z = nextA.z;
          b.pos.x = nextB.x;
          b.pos.z = nextB.z;
        }

        if (humanObstacles && humanObstacles.length > 0) {
          for (const h of humanObstacles) {
            const dx = a.pos.x - h.x;
            const dz = a.pos.z - h.z;
            const dist = Math.hypot(dx, dz);
            const minHumanDist = 0.78;
            if (dist >= minHumanDist) continue;
            const overlap = minHumanDist - dist;
            const nx = dist > 0.001 ? dx / dist : 0.707;
            const nz = dist > 0.001 ? dz / dist : 0.707;
            const pushed = clampToOpenFloor(
              a.pos.x + nx * overlap,
              a.pos.z + nz * overlap,
              isLivingRoom,
            );
            a.pos.x = pushed.x;
            a.pos.z = pushed.z;
          }
        }
      }
    }
  };

  const update = (ctx: MultiPetSimContext) => {
    const { dt, elapsed, reducedMotion, rugVisible } = ctx;

    // 1. Update each active pet's own FSM, timers, and ball physics
    for (const actor of pool) {
      if (!actor.active) continue;

      actor.ball.update(dt, rugVisible);

      if (actor.treatsTimer > 0) {
        actor.treatsTimer = Math.max(0, actor.treatsTimer - dt);
        if (actor.treatsTimer === 0 && actor.fsmState !== 'eating') {
          actor.treatGroup.visible = false;
        }
      }
      if (actor.ballTimer > 0) {
        actor.ballTimer = Math.max(0, actor.ballTimer - dt);
        if (actor.ballTimer === 0 && actor.fsmState !== 'playing') {
          actor.ball.hideBall();
        }
      }
      if (actor.happyTimer > 0) actor.happyTimer = Math.max(0, actor.happyTimer - dt);
      if (actor.sleepyBlinkTimer > 0) actor.sleepyBlinkTimer = Math.max(0, actor.sleepyBlinkTimer - dt);
      if (actor.tapFocusTimer > 0) actor.tapFocusTimer = Math.max(0, actor.tapFocusTimer - dt);
      if (actor.playBowTimer > 0) actor.playBowTimer = Math.max(0, actor.playBowTimer - dt);
      if (actor.playActionCooldown > 0) actor.playActionCooldown = Math.max(0, actor.playActionCooldown - dt);
      if (actor.ballNudgeCooldown > 0) actor.ballNudgeCooldown = Math.max(0, actor.ballNudgeCooldown - dt);
      if (actor.particleCooldown > 0) actor.particleCooldown -= dt;
      if (actor.instinctGazeTimer > 0) {
        actor.instinctGazeTimer = Math.max(0, actor.instinctGazeTimer - dt);
        if (actor.instinctGazeTimer === 0) actor.instinctGazeTarget = null;
      }
      if (actor.microHabitTimer > 0) {
        actor.microHabitTimer = Math.max(0, actor.microHabitTimer - dt);
        if (actor.microHabitTimer === 0) actor.activeMicroHabit = 'none';
      }
      if (actor.fsmState === 'idle') {
        actor.idleSecondsSinceAction += dt;
        actor.microHabitCooldown -= dt;
      }

      actor.blinkTimer -= dt;
      if (actor.blinkTimer <= -0.16) {
        actor.blinkTimer = 2.1 + Math.random() * 2.2;
      }

      actor.earTwitchTimer -= dt;
      if (actor.earTwitchTimer <= -0.18) {
        actor.earTwitchTimer = 1.8 + Math.random() * 2.4;
        actor.earTwitchSide = Math.random() > 0.5 ? 'left' : 'right';
      }

      const localElapsed = elapsed + actor.slotIndex * 1.35;
      let hopYTarget = 0;
      let scaleXTarget = 1;
      let scaleYTarget = 1;
      let scaleZTarget = 1;
      let stridePhase = 0;
      let strideAmp = 0;
      let legsTucked = false;
      let bodyRollTarget = 0;
      let bodyPitchTarget = 0;
      let headPitchTarget = 0;
      let headRollTarget = 0;
      let headYawTarget = 0;
      let earPerkTarget = 0;
      let tailWagSpeed = actor.species === 'cat' ? 2.6 : 4.5;
      let tailWagAmp = actor.species === 'cat' ? 0.16 : 0.25;
      let tailLift = actor.species === 'cat' ? 0.14 : 0;
      let targetLidClose = actor.blinkTimer <= 0 ? 1 : 0;
      let targetPlayBow = 0;

      switch (actor.fsmState) {
        case 'sleeping': {
          // Nap on the rug in Living Room, never inside the sofa
          const napPt = clampToOpenFloor(actor.napSpot.x, actor.napSpot.z, isLivingRoom);
          if (actor.sleepSubPhase === 'entering') {
            const arrived = stepToward(actor, napPt.x, napPt.z, 1.45, dt);
            stridePhase = localElapsed * 9.5;
            strideAmp = 0.55;
            hopYTarget = Math.abs(Math.sin(localElapsed * 9.5)) * 0.07;
            if (arrived) {
              actor.sleepSubPhase = 'curled';
              actor.stateTimer = 6.2;
              actor.targetYaw = 0.65 + actor.slotIndex * 0.35;
            }
          } else if (actor.sleepSubPhase === 'curled') {
            legsTucked = true;
            hopYTarget = -0.14;
            headPitchTarget = 0.28;
            earPerkTarget = -0.18;
            tailWagSpeed = 1.2;
            tailWagAmp = 0.06;
            tailLift = actor.species === 'cat' ? -0.82 : -0.55;
            targetLidClose = actor.sleepyBlinkTimer > 0 ? 0.34 : 1.0;

            const breath = reducedMotion ? 0 : Math.sin(localElapsed * 2.2) * 0.036;
            scaleXTarget = 1 + breath;
            scaleYTarget = 1 - breath * 0.75;
            scaleZTarget = 1 + breath;

            if (!reducedMotion && actor.particleCooldown <= 0) {
              actor.particleCooldown = 0.9;
              effects.spawnZ(actor.pos.x + 0.1, actor.pos.y + 0.72, actor.pos.z + 0.1);
            }

            actor.stateTimer -= dt;
            if (actor.stateTimer <= 0) {
              actor.sleepSubPhase = 'exiting';
              actor.stateTimer = 0.45;
            }
          } else {
            actor.stateTimer -= dt;
            if (actor.stateTimer <= 0) {
              transitionTo(actor, 'idle', 1.4);
            }
          }
          break;
        }

        case 'petted': {
          const hop = Math.abs(Math.sin(localElapsed * 9));
          hopYTarget = hop * 0.18;
          scaleXTarget = 1 + (1 - hop) * 0.08 - hop * 0.04;
          scaleYTarget = 1 - (1 - hop) * 0.08 + hop * 0.07;
          scaleZTarget = scaleXTarget;
          headRollTarget = Math.sin(localElapsed * 7) * 0.28;
          earPerkTarget = 0.32;
          tailWagSpeed = 14;
          tailWagAmp = 0.5;
          targetLidClose = Math.sin(localElapsed * 8) > 0.15 ? 0.86 : 0.0;
          actor.stateTimer -= dt;
          if (actor.stateTimer <= 0) {
            transitionTo(actor, 'idle', 1.5);
          }
          break;
        }

        case 'eating': {
          if (actor.eatSubPhase === 'approach') {
            const arrived = stepToward(actor, actor.eatSpot.x, actor.eatSpot.z, 1.8, dt);
            stridePhase = localElapsed * 12;
            strideAmp = 0.65;
            hopYTarget = Math.abs(Math.sin(localElapsed * 12)) * 0.08;
            tailWagSpeed = 9;
            if (arrived) {
              actor.targetYaw = Math.atan2(
                actor.eatLook.x - actor.pos.x,
                actor.eatLook.z - actor.pos.z,
              );
              actor.eatSubPhase = 'nibble';
              actor.stateTimer = 3.4;
            }
          } else {
            actor.targetYaw = Math.atan2(
              actor.eatLook.x - actor.pos.x,
              actor.eatLook.z - actor.pos.z,
            );
            const nibble = Math.abs(Math.sin(localElapsed * 10));
            if (actor.stateTimer > 0.7) {
              headPitchTarget = 0.42 + nibble * 0.18;
              bodyPitchTarget = 0.15;
              hopYTarget = nibble * 0.04;
            } else {
              headPitchTarget = -0.1;
              hopYTarget = nibble * 0.2;
              earPerkTarget = 0.25;
            }
            tailWagSpeed = 11;
            tailWagAmp = 0.44;

            if (!reducedMotion && actor.stateTimer > 0.7 && actor.particleCooldown <= 0) {
              actor.particleCooldown = 0.36;
              effects.spawnCrumb(actor.eatLook.x, 0.08, actor.eatLook.z);
            }

            actor.stateTimer -= dt;
            if (actor.stateTimer <= 0) {
              actor.treatsTimer = 0;
              actor.treatGroup.visible = false;
              transitionTo(actor, 'idle', 1.6);
            }
          }
          break;
        }

        case 'playing': {
          if (actor.ballTimer <= 0 || !actor.ball.ballActive) {
            transitionTo(actor, 'idle', 1.5);
            break;
          }
          const clampedBall = clampToOpenFloor(
            actor.ball.ballPos.x,
            actor.ball.ballPos.z,
            isLivingRoom,
          );
          const dx = clampedBall.x - actor.pos.x;
          const dz = clampedBall.z - actor.pos.z;
          const dist = Math.hypot(dx, dz);

          if (actor.playSubPhase === 'play_bow') {
            actor.targetYaw = Math.atan2(dx, dz);
            targetPlayBow = 1;
            bodyPitchTarget = 0.32;
            headPitchTarget = -0.22;
            earPerkTarget = 0.38;
            tailLift = 0.22;
            if (actor.playBowTimer <= 0 || dist <= 0.65) {
              actor.playSubPhase = 'chase';
            }
          } else if (dist < 0.65 && actor.ball.ballPos.y < 0.55 && actor.ballNudgeCooldown <= 0) {
            actor.ballNudgeCooldown = 0.52;
            actor.ball.nudgeBall(actor.pos.x, actor.pos.z, false);
            hopYTarget = 0.2;
            earPerkTarget = 0.34;
          } else if (dist >= 0.35) {
            stepToward(actor, clampedBall.x, clampedBall.z, 2.25, dt);
            stridePhase = localElapsed * 10.5;
            strideAmp = 0.74;
            hopYTarget = Math.abs(Math.sin(localElapsed * 10.5)) * 0.11;
          } else {
            actor.targetYaw = Math.atan2(dx, dz);
          }

          tailWagSpeed = 14;
          tailWagAmp = 0.5;

          actor.stateTimer -= dt;
          if (actor.stateTimer <= 0) {
            actor.ballTimer = 0;
            actor.ball.hideBall();
            transitionTo(actor, 'idle', 1.5);
          }
          break;
        }

        case 'walking': {
          const arrived = stepToward(actor, actor.targetPos.x, actor.targetPos.z, 1.55, dt);
          stridePhase = localElapsed * 9.5;
          strideAmp = actor.species === 'cat' ? 0.56 : 0.66;
          hopYTarget = Math.abs(Math.sin(localElapsed * 9.5)) * (actor.species === 'cat' ? 0.035 : 0.08);
          tailWagSpeed = actor.species === 'cat' ? 3.2 : 7.5;

          actor.stateTimer -= dt;
          if (arrived || actor.stateTimer <= 0) {
            transitionTo(actor, 'idle', 1.8 + Math.random() * 1.2);
          }
          break;
        }

        case 'idle':
        default: {
          const breath = reducedMotion ? 0 : Math.sin(localElapsed * 2.6) * 0.024;
          scaleXTarget = 1 + breath;
          scaleYTarget = 1 - breath;
          scaleZTarget = 1 + breath;

          if (actor.microHabitCooldown <= 0 && !reducedMotion && actor.activeMicroHabit === 'none') {
            const inst = evaluateInstinct({
              traits: {
                energyStyle: 'balanced',
                socialStyle: 'curious',
                idleHabit: 'wander',
              },
              period: ctx.period,
              weather: ctx.weather,
              lampOn: ctx.lampOn,
              sleepLightsOff: false,
              localHour: new Date().getHours(),
              habitHistory: ctx.habitHistory,
              idleSeconds: actor.idleSecondsSinceAction,
              nowMs: Date.now() + actor.slotIndex * 1100,
            });
            actor.activeMicroHabit = inst.microHabit;
            actor.microHabitTimer = 1.8;
            actor.microHabitCooldown = (4.0 + Math.random() * 2.6) * inst.idleCadenceMultiplier;
            if (inst.gazeTarget) {
              actor.instinctGazeTarget = inst.gazeTarget;
              actor.instinctGazeTimer = 2.4;
            }
          }

          if (actor.activeMicroHabit === 'stretch') {
            targetPlayBow = 0.58;
            bodyPitchTarget = 0.22;
            headPitchTarget = -0.16;
            tailLift = 0.28;
          } else if (actor.activeMicroHabit === 'sniff_floor') {
            headPitchTarget = 0.4;
            headYawTarget = Math.sin(localElapsed * 7) * 0.22;
          } else if (actor.activeMicroHabit === 'ear_perk_scan') {
            earPerkTarget = 0.34;
            headYawTarget = Math.sin(localElapsed * 2.1) * 0.26;
          } else if (actor.activeMicroHabit === 'cozy_sigh') {
            targetLidClose = 0.52;
            earPerkTarget = -0.12;
          }

          actor.stateTimer -= dt;
          if (actor.stateTimer <= 0 && !reducedMotion) {
            pickNextIdleAction(actor, ctx);
          }
          break;
        }
      }

      if (actor.happyTimer > 0 && actor.fsmState !== 'sleeping') {
        tailWagSpeed = Math.max(tailWagSpeed, 11);
        tailWagAmp = Math.max(tailWagAmp, 0.42);
        earPerkTarget = Math.max(earPerkTarget, 0.2);
      }

      // Look-at tracking toward own ball, own treats, floor tap, or camera
      if (actor.fsmState !== 'sleeping') {
        let lookPt: THREE.Vector3 | null = null;
        if (actor.fsmState === 'playing' && actor.ball.ballActive) {
          lookPt = actor.ball.ballPos;
        } else if (actor.fsmState === 'eating') {
          lookPt = actor.eatLook;
        } else if (actor.tapFocusTimer > 0 && actor.fsmState === 'idle') {
          lookPt = actor.tapFocus;
        } else if (actor.instinctGazeTimer > 0 && actor.instinctGazeTarget && actor.fsmState === 'idle') {
          if (actor.instinctGazeTarget === 'camera') lookPt = ctx.cameraPosition;
        }
        if (lookPt) {
          const desiredLookYaw = Math.atan2(lookPt.x - actor.pos.x, lookPt.z - actor.pos.z);
          headYawTarget = THREE.MathUtils.clamp(
            shortestAngleDiff(actor.yaw, desiredLookYaw),
            -0.52,
            0.52,
          );
        }
      }

      // Mood bubble
      if (actor.fsmState === 'eating') {
        actor.rig.setMoodIcon('treat');
      } else if (actor.fsmState === 'playing' && actor.ballTimer > 0) {
        actor.rig.setMoodIcon('ball');
      } else {
        actor.rig.setMoodIcon('none');
      }
      if (actor.rig.moodBubbleGroup.visible) {
        const bubbleBaseY = actor.species === 'cat' ? 1.14 : 1.36;
        actor.rig.moodBubbleGroup.position.y =
          (bubbleBaseY + Math.sin(localElapsed * 5) * 0.05) * actor.petSizeScale;
        actor.rig.moodBubbleGroup.rotation.y =
          Math.atan2(ctx.cameraPosition.x - actor.pos.x, ctx.cameraPosition.z - actor.pos.z) -
          actor.yaw;
      }

      // Store transient per-frame animation targets onto actor for post-separation transform pass
      actor.hopY = THREE.MathUtils.damp(actor.hopY, hopYTarget, 22, dt);
      actor.scaleX = THREE.MathUtils.damp(actor.scaleX, scaleXTarget, 16, dt);
      actor.scaleY = THREE.MathUtils.damp(actor.scaleY, scaleYTarget, 16, dt);
      actor.scaleZ = THREE.MathUtils.damp(actor.scaleZ, scaleZTarget, 16, dt);
      actor.petSizeScale = THREE.MathUtils.damp(actor.petSizeScale, actor.rig.getSizeScale(), 12, dt);
      actor.playBowAmount = THREE.MathUtils.damp(actor.playBowAmount, targetPlayBow, 14, dt);
      actor.bodyPitch = THREE.MathUtils.damp(actor.bodyPitch, bodyPitchTarget, 14, dt);

      // Update limb, ear, tail, lid, and brow transforms
      if (legsTucked) {
        actor.rig.legFL.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legFL.hip.rotation.x, -1.22, 16, dt);
        actor.rig.legFL.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legFL.knee.rotation.x, -0.25, 16, dt);
        actor.rig.legFR.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legFR.hip.rotation.x, -1.22, 16, dt);
        actor.rig.legFR.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legFR.knee.rotation.x, -0.25, 16, dt);
        actor.rig.legBL.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legBL.hip.rotation.x, 1.22, 16, dt);
        actor.rig.legBL.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legBL.knee.rotation.x, 0.25, 16, dt);
        actor.rig.legBR.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legBR.hip.rotation.x, 1.22, 16, dt);
        actor.rig.legBR.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legBR.knee.rotation.x, 0.25, 16, dt);
      } else {
        const flStride = Math.sin(stridePhase) * strideAmp;
        const frStride = -flStride;
        const flHip = THREE.MathUtils.lerp(flStride, -0.92, actor.playBowAmount);
        const frHip = THREE.MathUtils.lerp(frStride, -0.92, actor.playBowAmount);
        const flKnee = THREE.MathUtils.lerp(Math.max(0, -flStride) * 0.72, 0.92, actor.playBowAmount);
        const frKnee = THREE.MathUtils.lerp(Math.max(0, -frStride) * 0.72, 0.92, actor.playBowAmount);

        actor.rig.legFL.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legFL.hip.rotation.x, flHip, 22, dt);
        actor.rig.legFL.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legFL.knee.rotation.x, flKnee, 22, dt);
        actor.rig.legFR.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legFR.hip.rotation.x, frHip, 22, dt);
        actor.rig.legFR.knee.rotation.x = THREE.MathUtils.damp(actor.rig.legFR.knee.rotation.x, frKnee, 22, dt);
        actor.rig.legBL.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legBL.hip.rotation.x, frStride, 22, dt);
        actor.rig.legBL.knee.rotation.x = THREE.MathUtils.damp(
          actor.rig.legBL.knee.rotation.x,
          Math.max(0, -frStride) * 0.65,
          22,
          dt,
        );
        actor.rig.legBR.hip.rotation.x = THREE.MathUtils.damp(actor.rig.legBR.hip.rotation.x, flStride, 22, dt);
        actor.rig.legBR.knee.rotation.x = THREE.MathUtils.damp(
          actor.rig.legBR.knee.rotation.x,
          Math.max(0, -flStride) * 0.65,
          22,
          dt,
        );
      }

      actor.rig.bodyGroup.rotation.x = actor.bodyPitch;
      actor.rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
        actor.rig.bodyGroup.rotation.z,
        bodyRollTarget,
        18,
        dt,
      );

      const motionEnergy = Math.min(
        1,
        strideAmp + Math.abs(actor.hopY) * 2.5 + Math.abs(actor.rig.bodyGroup.rotation.z) * 1.6,
      );
      actor.rig.collarTagPivot.rotation.z =
        Math.sin(localElapsed * 14) * (0.04 + motionEnergy * 0.3) +
        actor.rig.bodyGroup.rotation.z * 0.7;
      actor.rig.collarTagPivot.rotation.x =
        -0.08 - Math.abs(actor.hopY) * 1.3 - Math.max(0, actor.bodyPitch) * 0.7;

      actor.rig.headGroup.position.y = 0.51 - actor.playBowAmount * 0.085;
      actor.rig.headGroup.rotation.x = THREE.MathUtils.damp(
        actor.rig.headGroup.rotation.x,
        headPitchTarget,
        12,
        dt,
      );
      actor.rig.headGroup.rotation.z = THREE.MathUtils.damp(
        actor.rig.headGroup.rotation.z,
        headRollTarget,
        12,
        dt,
      );
      actor.rig.headGroup.rotation.y = THREE.MathUtils.damp(
        actor.rig.headGroup.rotation.y,
        headYawTarget,
        10,
        dt,
      );

      const leftTwitch = actor.earTwitchTimer <= 0 && actor.earTwitchSide === 'left' ? 0.32 : 0;
      const rightTwitch = actor.earTwitchTimer <= 0 && actor.earTwitchSide === 'right' ? 0.32 : 0;
      const runBounce = strideAmp * Math.sin(stridePhase * 2) * 0.14;
      const earStyle = actor.rig.getEarStyle();
      const baseEarOut =
        actor.species === 'cat'
          ? 0.0
          : earStyle === 'pointy'
            ? 0.07
            : earStyle === 'long'
              ? 0.28
              : 0.24;
      const tipRest =
        actor.species === 'cat'
          ? 0.0
          : earStyle === 'pointy'
            ? 0.02
            : earStyle === 'long'
              ? 0.21
              : 0.16;
      const earFlexMul = actor.species === 'cat' ? 0.14 : 0.38;
      const bounceMul = actor.species === 'cat' ? 0.12 : earStyle === 'pointy' ? 0.35 : 0.9;

      actor.leftEarBaseZ = THREE.MathUtils.damp(
        actor.leftEarBaseZ,
        -baseEarOut - (earPerkTarget + leftTwitch) * earFlexMul - runBounce,
        16,
        dt,
      );
      actor.rightEarBaseZ = THREE.MathUtils.damp(
        actor.rightEarBaseZ,
        baseEarOut + (earPerkTarget + rightTwitch) * earFlexMul + runBounce,
        16,
        dt,
      );
      actor.leftEarTipZ = THREE.MathUtils.damp(
        actor.leftEarTipZ,
        tipRest +
          Math.abs(actor.hopY) * bounceMul -
          actor.rig.headGroup.rotation.z * 0.32 -
          actor.rig.bodyGroup.rotation.z * 0.45,
        14,
        dt,
      );
      actor.rightEarTipZ = THREE.MathUtils.damp(
        actor.rightEarTipZ,
        -tipRest -
          Math.abs(actor.hopY) * bounceMul -
          actor.rig.headGroup.rotation.z * 0.32 -
          actor.rig.bodyGroup.rotation.z * 0.45,
        14,
        dt,
      );

      actor.rig.leftEarBasePivot.rotation.z = actor.leftEarBaseZ;
      actor.rig.rightEarBasePivot.rotation.z = actor.rightEarBaseZ;
      actor.rig.leftEarBasePivot.rotation.x = Math.max(
        -0.16,
        (earPerkTarget + leftTwitch) * (actor.species === 'cat' ? 0.16 : 0.35),
      );
      actor.rig.rightEarBasePivot.rotation.x = Math.max(
        -0.16,
        (earPerkTarget + rightTwitch) * (actor.species === 'cat' ? 0.16 : 0.35),
      );
      actor.rig.leftEarTipPivot.rotation.z = actor.leftEarTipZ;
      actor.rig.rightEarTipPivot.rotation.z = actor.rightEarTipZ;

      // Tail animation (cat upright stepped sway vs dog wag)
      if (actor.species === 'cat') {
        actor.rig.tailBasePivot.rotation.z = Math.sin(localElapsed * tailWagSpeed) * tailWagAmp;
        actor.rig.tailBasePivot.rotation.x =
          -0.16 + tailLift + Math.cos(localElapsed * tailWagSpeed * 0.5) * 0.04;
        actor.rig.tailMidPivot.rotation.z =
          Math.sin(localElapsed * tailWagSpeed - 0.55) * tailWagAmp * 0.85;
        actor.rig.tailTipPivot.rotation.z =
          Math.sin(localElapsed * tailWagSpeed - 1.1) * tailWagAmp * 0.9;
      } else {
        actor.rig.tailBasePivot.rotation.z = Math.sin(localElapsed * tailWagSpeed) * tailWagAmp;
        actor.rig.tailBasePivot.rotation.x =
          -0.25 + tailLift + Math.cos(localElapsed * tailWagSpeed * 0.5) * 0.08;
        actor.rig.tailMidPivot.rotation.z =
          Math.sin(localElapsed * tailWagSpeed - 0.7) * tailWagAmp * 0.9;
        actor.rig.tailTipPivot.rotation.z =
          Math.sin(localElapsed * tailWagSpeed - 1.4) * tailWagAmp * 0.95;
      }

      actor.lidClose = THREE.MathUtils.damp(actor.lidClose, targetLidClose, 26, dt);
      const lidScaleY = 0.08 + actor.lidClose * 0.97;
      actor.rig.leftEyelid.scale.y = lidScaleY;
      actor.rig.rightEyelid.scale.y = lidScaleY;

      let targetBrowY = 0.315;
      let targetLeftBrowRotZ = 0;
      let targetRightBrowRotZ = 0;
      if (
        actor.fsmState === 'petted' ||
        actor.fsmState === 'playing' ||
        actor.fsmState === 'eating' ||
        actor.happyTimer > 0
      ) {
        targetBrowY = 0.336;
        targetLeftBrowRotZ = -0.14;
        targetRightBrowRotZ = 0.14;
      } else if (actor.fsmState === 'sleeping') {
        targetBrowY = 0.298;
        targetLeftBrowRotZ = 0.16;
        targetRightBrowRotZ = -0.16;
      }

      actor.leftBrowY = THREE.MathUtils.damp(actor.leftBrowY, targetBrowY, 12, dt);
      actor.rightBrowY = THREE.MathUtils.damp(actor.rightBrowY, targetBrowY, 12, dt);
      actor.leftBrowRotZ = THREE.MathUtils.damp(actor.leftBrowRotZ, targetLeftBrowRotZ, 12, dt);
      actor.rightBrowRotZ = THREE.MathUtils.damp(actor.rightBrowRotZ, targetRightBrowRotZ, 12, dt);

      actor.rig.leftBrow.position.y = actor.leftBrowY;
      actor.rig.rightBrow.position.y = actor.rightBrowY;
      actor.rig.leftBrow.rotation.z = actor.leftBrowRotZ;
      actor.rig.rightBrow.rotation.z = actor.rightBrowRotZ;

      actor.jawAngle = THREE.MathUtils.damp(actor.jawAngle, 0, 28, dt);
      actor.rig.jawPivot.rotation.x = actor.jawAngle;
    }

    // 2. Pairwise separation so pets stay apart from each other and floor humans
    applyPairwiseSeparation(ctx.humanObstacles);

    // 3. Final ground height, yaw damping, dust puff, and selection ring
    for (const actor of pool) {
      if (!actor.active) continue;

      const safePos = clampToOpenFloor(actor.pos.x, actor.pos.z, isLivingRoom);
      actor.pos.x = safePos.x;
      actor.pos.z = safePos.z;
      const groundY = getFloorHeightAt(actor.pos.x, actor.pos.z, rugVisible);
      actor.pos.y = THREE.MathUtils.damp(actor.pos.y, groundY, 20, dt);

      actor.yaw = normalizeAngle(
        actor.yaw + shortestAngleDiff(actor.yaw, actor.targetYaw) * (1 - Math.exp(-11 * dt)),
      );

      actor.rig.rootGroup.position.copy(actor.pos);
      actor.rig.rootGroup.rotation.y = actor.yaw;

      const isCurledSleeping =
        actor.fsmState === 'sleeping' && actor.sleepSubPhase === 'curled';
      if (!reducedMotion && !isCurledSleeping && actor.prevHopY > 0.11 && actor.hopY <= 0.025) {
        effects.spawnDust(actor.pos.x, actor.pos.y, actor.pos.z, 0, 0);
      }
      actor.prevHopY = actor.hopY;

      actor.rig.scaleGroup.position.y = actor.hopY * actor.petSizeScale;
      actor.rig.scaleGroup.scale.set(
        actor.scaleX * actor.petSizeScale,
        actor.scaleY * actor.petSizeScale,
        actor.scaleZ * actor.petSizeScale,
      );

      const shadowScale = Math.max(0.65, 1 - Math.max(0, actor.hopY) * 1.4) * actor.petSizeScale;
      actor.rig.shadowMesh.scale.set(shadowScale, shadowScale, 1);
      actor.rig.shadowMesh.visible = !isCurledSleeping;
      actor.rig.setSelected(ctx.selectedPetId === actor.petId);
    }
  };

  return {
    syncPets,
    getActiveHitBoxes,
    triggerAction,
    onFloorTap,
    update,
  };
}
