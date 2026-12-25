import { HabitPeriod, HabitWeather, PetHabitHistory } from '../services/storage';
import { EnergyStyle, IdleHabit, SocialStyle } from '../types/pet';

export type MicroHabitId =
  | 'none'
  | 'stretch'
  | 'sniff_floor'
  | 'ear_perk_scan'
  | 'cozy_sigh'
  | 'window_tilt'
  | 'lamp_gaze'
  | 'bowl_check'
  | 'paw_shift'
  | 'rain_shake';

export type RoomGazeTarget =
  | 'window'
  | 'lamp'
  | 'plant'
  | 'bowl'
  | 'poster'
  | 'bed'
  | 'camera'
  | null;

export interface InstinctBehaviorTraits {
  energyStyle: EnergyStyle;
  socialStyle: SocialStyle;
  idleHabit: IdleHabit;
}

export interface InstinctContext {
  traits: InstinctBehaviorTraits;
  period: HabitPeriod;
  weather: HabitWeather;
  lampOn: boolean;
  sleepLightsOff: boolean;
  localHour: number;
  habitHistory: PetHabitHistory | null;
  idleSeconds: number;
  nowMs: number;
}

export interface InstinctDecision {
  preferredIdleHabit: IdleHabit;
  idleCadenceMultiplier: number;
  restlessnessBias: number; // Internal weighting only (0..1), never rendered as a meter
  curiosityBias: number; // Internal weighting only (0..1), never rendered as a meter
  microHabit: MicroHabitId;
  gazeTarget: RoomGazeTarget;
  statusHint: string;
}

export interface RoomReaction {
  gazeTarget: RoomGazeTarget;
  microHabit: MicroHabitId;
  headRoll: number;
  earPerk: number;
  tailBoost: number;
  hopImpulse: number;
  shouldWanderToWindow?: boolean;
  statusText: string;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function recentCountWithin(
  history: PetHabitHistory | null,
  action: string,
  windowMs: number,
  nowMs: number,
): number {
  if (!history || history.recent.length === 0) return 0;
  let total = 0;
  for (let i = history.recent.length - 1; i >= 0; i--) {
    const entry = history.recent[i];
    if (nowMs - entry.atMs > windowMs) break;
    if (entry.action === action) total++;
  }
  return total;
}

function hasHourlyHabit(
  history: PetHabitHistory | null,
  action: string,
  localHour: number,
): boolean {
  if (!history || history.recent.length < 2) return false;
  let matches = 0;
  for (const entry of history.recent) {
    if (entry.action !== action) continue;
    const diff = Math.abs(entry.hour - localHour);
    const wrappedDiff = Math.min(diff, 24 - diff);
    if (wrappedDiff <= 1) matches++;
  }
  return matches >= 2;
}

/**
 * Pure zero-LLM local instinct layer.
 * Reads time-of-day, weather, lamp state, and IndexedDB habit history to steer
 * subtle micro-habits, gaze targets, restlessness/curiosity weighting, and room mood.
 */
export function evaluateInstinct(ctx: InstinctContext): InstinctDecision {
  const {
    traits,
    period,
    weather,
    lampOn,
    sleepLightsOff,
    localHour,
    habitHistory,
    idleSeconds,
    nowMs,
  } = ctx;

  const isCozyEvening = (period === 'evening' || period === 'night') && lampOn;
  const isDarkRoom = (period === 'night' || weather === 'night') && !lampOn;
  const isRainy = weather === 'rain';

  // Read genuine IndexedDB habit signals
  const hourFamiliarity = habitHistory ? habitHistory.hourlyActivity[localHour] ?? 0 : 0;
  const recentPlays = recentCountWithin(habitHistory, 'play', 1000 * 60 * 25, nowMs);
  const recentWalks = recentCountWithin(habitHistory, 'walk', 1000 * 60 * 30, nowMs);
  const recentPets = recentCountWithin(habitHistory, 'pet', 1000 * 60 * 20, nowMs);
  const lastFeedAt = habitHistory?.lastActionAt.feed ?? 0;
  const lastPlayAt = habitHistory?.lastActionAt.play ?? 0;
  const habitualMealHour = hasHourlyHabit(habitHistory, 'feed', localHour);
  const habitualPlayHour = hasHourlyHabit(habitHistory, 'play', localHour);
  const habitualWalkHour = hasHourlyHabit(habitHistory, 'walk', localHour);

  const minutesSinceFeed = lastFeedAt > 0 ? (nowMs - lastFeedAt) / 60000 : -1;
  const minutesSincePlay = lastPlayAt > 0 ? (nowMs - lastPlayAt) / 60000 : -1;

  // Internal restlessness weighting (no stat bars, drives micro-motion & pacing only)
  let restlessness =
    traits.energyStyle === 'zoomies'
      ? 0.78
      : traits.energyStyle === 'balanced'
        ? 0.48
        : traits.energyStyle === 'chill'
          ? 0.28
          : 0.14;

  if (period === 'morning' && weather === 'clear') restlessness += 0.14;
  if (isRainy) restlessness -= 0.14;
  if (isCozyEvening) restlessness -= 0.12;
  if (isDarkRoom) restlessness -= 0.24;
  if (habitualPlayHour || habitualWalkHour) restlessness += 0.16;
  if (recentPlays >= 2 || recentWalks >= 1) restlessness += 0.08;
  if (idleSeconds > 40 && !isDarkRoom && !sleepLightsOff) restlessness += 0.1;
  if (minutesSincePlay > 20 && habitualPlayHour) restlessness += 0.12;
  restlessness = clamp01(restlessness);

  // Internal curiosity weighting (drives glances, ear perks, head tilts)
  let curiosity =
    traits.socialStyle === 'curious'
      ? 0.76
      : traits.socialStyle === 'bold'
        ? 0.6
        : traits.socialStyle === 'gentle'
          ? 0.48
          : 0.36;

  if (isRainy) curiosity += 0.14;
  if (hourFamiliarity >= 2) curiosity += 0.08;
  if (recentPets >= 2) curiosity += 0.06;
  if (habitualMealHour && (minutesSinceFeed < 0 || minutesSinceFeed > 45)) curiosity += 0.14;
  if (lampOn && period === 'evening') curiosity += 0.08;
  curiosity = clamp01(curiosity);

  // Blend room context + habit history into preferred idle habit
  let preferredIdleHabit: IdleHabit = traits.idleHabit;
  if (sleepLightsOff || (isDarkRoom && (traits.energyStyle === 'sleepy' || idleSeconds > 18))) {
    preferredIdleHabit = 'curled_nap';
  } else if (isRainy && !sleepLightsOff && curiosity >= 0.48) {
    preferredIdleHabit = 'window_watch';
  } else if (period === 'morning' && weather === 'clear' && (habitualWalkHour || restlessness > 0.62)) {
    preferredIdleHabit = 'wander';
  } else if (isCozyEvening && idleSeconds > 24 && traits.energyStyle !== 'zoomies') {
    preferredIdleHabit = 'curled_nap';
  } else if (habitualMealHour && minutesSinceFeed > 60) {
    preferredIdleHabit = 'sit_alert';
  }

  // Idle cadence: livelier when restless, unhurried when rainy/cozy
  const idleCadenceMultiplier = clamp01(0.45 + (1 - restlessness) * 0.55) * 0.85 + 0.65;

  // Pick a grounded micro-habit and room gaze target for idle moments
  const candidateRoll = Math.random();
  let microHabit: MicroHabitId = 'none';
  let gazeTarget: RoomGazeTarget = null;
  let statusHint = 'WANDERING ROOM';

  if (sleepLightsOff || isDarkRoom) {
    microHabit = 'cozy_sigh';
    gazeTarget = lampOn ? 'lamp' : 'bed';
    statusHint = isDarkRoom ? 'SETTLING IN' : 'LIGHTS OFF · SLEEPING';
  } else if (isRainy && candidateRoll < 0.42) {
    microHabit = candidateRoll < 0.24 ? 'window_tilt' : 'rain_shake';
    gazeTarget = 'window';
    statusHint = candidateRoll < 0.24 ? 'LISTENING TO RAIN' : 'RAIN WATCH';
  } else if (habitualMealHour && (minutesSinceFeed < 0 || minutesSinceFeed > 50) && candidateRoll < 0.36) {
    microHabit = 'bowl_check';
    gazeTarget = 'bowl';
    statusHint = 'CHECKING BOWL';
  } else if (isCozyEvening && candidateRoll < 0.38) {
    microHabit = candidateRoll < 0.2 ? 'lamp_gaze' : 'cozy_sigh';
    gazeTarget = 'lamp';
    statusHint = 'COZY BY LAMP';
  } else if (period === 'morning' && weather === 'clear' && candidateRoll < 0.35) {
    microHabit = candidateRoll < 0.22 ? 'stretch' : 'ear_perk_scan';
    gazeTarget = 'window';
    statusHint = candidateRoll < 0.22 ? 'MORNING STRETCH' : 'MORNING SUN';
  } else if (restlessness >= 0.64 && candidateRoll < 0.5) {
    microHabit = candidateRoll < 0.25 ? 'paw_shift' : 'sniff_floor';
    gazeTarget = candidateRoll < 0.25 ? 'camera' : 'bowl';
    statusHint = candidateRoll < 0.25 ? 'RESTLESS PAWS' : 'SNIFFING AROUND';
  } else if (curiosity >= 0.58 && candidateRoll < 0.56) {
    const targets: RoomGazeTarget[] = ['window', 'plant', 'poster', 'lamp', 'camera'];
    gazeTarget = targets[Math.floor(Math.random() * targets.length)];
    microHabit = gazeTarget === 'window' ? 'window_tilt' : 'ear_perk_scan';
    statusHint =
      gazeTarget === 'plant'
        ? 'EYING PLANT'
        : gazeTarget === 'poster'
          ? 'CHECKING POSTER'
          : gazeTarget === 'lamp'
            ? 'WARM LAMP GLOW'
            : 'CURIOUS GLANCE';
  } else if (recentPets >= 2 && candidateRoll < 0.45) {
    microHabit = 'cozy_sigh';
    gazeTarget = 'camera';
    statusHint = 'CONTENT & CALM';
  } else {
    microHabit = 'sniff_floor';
    gazeTarget = null;
    statusHint = 'QUIET SNIFF';
  }

  return {
    preferredIdleHabit,
    idleCadenceMultiplier,
    restlessnessBias: restlessness,
    curiosityBias: curiosity,
    microHabit,
    gazeTarget,
    statusHint,
  };
}

/**
 * Instant subtle room reactions when weather, lamp, or room props change.
 */
export function evaluateRoomReaction(
  trigger: 'lamp_on' | 'lamp_off' | 'weather_rain' | 'weather_clear' | 'weather_night' | 'plant_rustle',
  period: HabitPeriod,
  sleepLightsOff: boolean,
): RoomReaction | null {
  if (sleepLightsOff && trigger !== 'lamp_off') return null;

  switch (trigger) {
    case 'lamp_on':
      return {
        gazeTarget: 'lamp',
        microHabit: 'lamp_gaze',
        headRoll: 0.16,
        earPerk: 0.22,
        tailBoost: 0.4,
        hopImpulse: 0.04,
        statusText: period === 'evening' || period === 'night' ? 'COZY BY LAMP' : 'NOTICED LAMP',
      };
    case 'lamp_off':
      return {
        gazeTarget: period === 'night' ? 'bed' : 'lamp',
        microHabit: 'cozy_sigh',
        headRoll: -0.1,
        earPerk: -0.14,
        tailBoost: 0,
        hopImpulse: 0,
        statusText: period === 'night' ? 'DIM ROOM SETTLE' : 'LAMP OFF',
      };
    case 'weather_rain':
      return {
        gazeTarget: 'window',
        microHabit: 'window_tilt',
        headRoll: 0.26,
        earPerk: 0.28,
        tailBoost: 0.15,
        hopImpulse: 0.05,
        shouldWanderToWindow: true,
        statusText: 'LISTENING TO RAIN',
      };
    case 'weather_clear':
      return {
        gazeTarget: 'window',
        microHabit: 'rain_shake',
        headRoll: 0,
        earPerk: 0.3,
        tailBoost: 0.55,
        hopImpulse: 0.12,
        statusText: 'SUNNY BREAK!',
      };
    case 'weather_night':
      return {
        gazeTarget: 'window',
        microHabit: 'window_tilt',
        headRoll: 0.14,
        earPerk: 0.12,
        tailBoost: 0.12,
        hopImpulse: 0,
        statusText: 'NIGHT SKY WATCH',
      };
    case 'plant_rustle':
      return {
        gazeTarget: 'plant',
        microHabit: 'ear_perk_scan',
        headRoll: 0.24,
        earPerk: 0.34,
        tailBoost: 0.32,
        hopImpulse: 0.06,
        statusText: 'CURIOUS AT PLANT',
      };
  }
}
