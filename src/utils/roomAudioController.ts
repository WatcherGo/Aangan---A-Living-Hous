import { getScopedName } from '../services/storageScope';
import { subscribeGlobalAudioRecording } from './demoVoicePreference';

const HEARD_NOTES_KEY_BASE = 'aangan_heard_voice_notes_v1';

interface AudioChannelClaim {
  sourceId: string;
  stop: () => void;
}

let activeClaim: AudioChannelClaim | null = null;
let recordingSubscriptionInit = false;

function ensureRecordingSubscription(): void {
  if (recordingSubscriptionInit) return;
  recordingSubscriptionInit = true;
  subscribeGlobalAudioRecording((recording) => {
    if (recording) {
      stopAllRoomAudio();
    }
  });
}

export function claimAudioChannel(sourceId: string, stop: () => void): void {
  ensureRecordingSubscription();
  if (activeClaim && activeClaim.sourceId !== sourceId) {
    const prev = activeClaim;
    activeClaim = null;
    try {
      prev.stop();
    } catch {
      // Ignore cleanup errors from previous audio owner
    }
  }
  activeClaim = { sourceId, stop };
}

export function releaseAudioChannel(sourceId: string): void {
  if (activeClaim && activeClaim.sourceId === sourceId) {
    activeClaim = null;
  }
}

export function stopAllRoomAudio(): void {
  if (!activeClaim) return;
  const current = activeClaim;
  activeClaim = null;
  try {
    current.stop();
  } catch {
    // Ignore cleanup errors
  }
}

export function loadHeardVoiceNoteIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(getScopedName(HEARD_NOTES_KEY_BASE));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set();
  }
}

export function markVoiceNoteHeard(noteId: string): Set<string> {
  const next = loadHeardVoiceNoteIds();
  if (!next.has(noteId)) {
    next.add(noteId);
    try {
      const trimmed = Array.from(next).slice(-120);
      window.localStorage.setItem(
        getScopedName(HEARD_NOTES_KEY_BASE),
        JSON.stringify(trimmed),
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return next;
}

/**
 * Plays a gentle rotary-telephone ring burst 2 times via Web Audio API.
 * Claims the 'phone-ring' audio channel so it never overlaps voice playback.
 */
export function playTelephoneRing(onDone?: () => void): () => void {
  const AudioCtx =
    typeof window !== 'undefined'
      ? (window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;

  if (!AudioCtx) {
    onDone?.();
    return () => {};
  }

  let stopped = false;
  let ctx: AudioContext | null = null;
  const timers: number[] = [];

  const cleanup = (notifyDone: boolean) => {
    if (stopped) return;
    stopped = true;
    for (const id of timers) {
      window.clearTimeout(id);
    }
    timers.length = 0;
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // Ignore close errors
      }
      ctx = null;
    }
    releaseAudioChannel('phone-ring');
    if (notifyDone) {
      onDone?.();
    }
  };

  claimAudioChannel('phone-ring', () => cleanup(false));

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        cleanup(true);
      });
    }

    const triggerBurst = () => {
      if (stopped || !ctx) return;
      const now = ctx.currentTime;
      const dur = 0.36;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.03);
      gain.gain.setValueAtTime(0.04, now + dur - 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      const oscA = ctx.createOscillator();
      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(860, now);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(1090, now);

      // Gentle mechanical bell warble
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(20, now);
      lfoGain.gain.setValueAtTime(0.018, now);
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);

      oscA.connect(gain);
      oscB.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(now);
      oscB.start(now);
      lfo.start(now);
      oscA.stop(now + dur + 0.02);
      oscB.stop(now + dur + 0.02);
      lfo.stop(now + dur + 0.02);
    };

    // Two gentle rings only: 0ms, 820ms
    const delays = [0, 820];
    for (const ms of delays) {
      if (ms === 0) {
        triggerBurst();
      } else {
        timers.push(window.setTimeout(triggerBurst, ms));
      }
    }
    timers.push(window.setTimeout(() => cleanup(true), 1380));
  } catch {
    cleanup(true);
  }

  return () => cleanup(false);
}

export interface DemoRadioStation {
  id: string;
  label: string;
  tempoMs: number;
  notes: readonly number[];
  bass: readonly number[];
}

// Gentle warm melodies reminiscent of an old tabletop home radio (Hz)
export const DEMO_RADIO_STATIONS: readonly DemoRadioStation[] = [
  {
    id: 'morning-tune',
    label: 'MORNING TUNE',
    tempoMs: 560,
    notes: [261.63, 293.66, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 523.25, 440.0, 392.0, 329.63, 293.66, 261.63],
    bass: [130.81, 130.81, 164.81, 164.81, 174.61, 174.61, 196.0, 196.0],
  },
  {
    id: 'chai-evening',
    label: 'CHAI EVENING',
    tempoMs: 640,
    notes: [293.66, 329.63, 392.0, 440.0, 392.0, 349.23, 329.63, 293.66, 261.63, 293.66, 349.23, 392.0, 440.0, 392.0, 329.63, 293.66],
    bass: [146.83, 146.83, 174.61, 174.61, 130.81, 130.81, 146.83, 146.83],
  },
  {
    id: 'courtyard-breeze',
    label: 'COURTYARD BREEZE',
    tempoMs: 700,
    notes: [329.63, 392.0, 440.0, 493.88, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 493.88, 523.25, 493.88, 440.0, 392.0, 329.63],
    bass: [164.81, 164.81, 196.0, 196.0, 130.81, 130.81, 164.81, 164.81],
  },
];

/**
 * Loops a soft, low-pass filtered tabletop radio tune via Web Audio API.
 * Uses the 'radio' channel externally (caller manages claimAudioChannel).
 */
export function playDemoRadioStation(stationIndex: number): () => void {
  const AudioCtx =
    typeof window !== 'undefined'
      ? (window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
      : undefined;

  if (!AudioCtx) {
    return () => {};
  }

  const station =
    DEMO_RADIO_STATIONS[((stationIndex % DEMO_RADIO_STATIONS.length) + DEMO_RADIO_STATIONS.length) % DEMO_RADIO_STATIONS.length];

  let stopped = false;
  let timerId: number | null = null;
  let ctx: AudioContext | null = null;
  let filter: BiquadFilterNode | null = null;
  let master: GainNode | null = null;
  let step = 0;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    if (ctx) {
      try {
        void ctx.close();
      } catch {
        // Ignore close errors
      }
      ctx = null;
    }
    filter = null;
    master = null;
  };

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, ctx.currentTime);
    filter.Q.setValueAtTime(0.9, ctx.currentTime);

    master = ctx.createGain();
    master.gain.setValueAtTime(0.06, ctx.currentTime);

    filter.connect(master);
    master.connect(ctx.destination);

    const scheduleStep = () => {
      if (stopped || !ctx || !filter) return;
      const now = ctx.currentTime;
      const durSec = station.tempoMs / 1000;

      // Soft warm plucked melody note
      const melFreq = station.notes[step % station.notes.length];
      const melOsc = ctx.createOscillator();
      const melGain = ctx.createGain();
      melOsc.type = 'triangle';
      melOsc.frequency.setValueAtTime(melFreq, now);
      melGain.gain.setValueAtTime(0.0001, now);
      melGain.gain.linearRampToValueAtTime(0.55, now + 0.045);
      melGain.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 1.35);
      melOsc.connect(melGain);
      melGain.connect(filter);
      melOsc.start(now);
      melOsc.stop(now + durSec * 1.4);

      // Warm bass drone every 2 beats
      if (step % 2 === 0) {
        const bassIdx = Math.floor(step / 2) % station.bass.length;
        const bassFreq = station.bass[bassIdx];
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(bassFreq, now);
        bassGain.gain.setValueAtTime(0.0001, now);
        bassGain.gain.linearRampToValueAtTime(0.45, now + 0.09);
        bassGain.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 2.1);
        bassOsc.connect(bassGain);
        bassGain.connect(filter);
        bassOsc.start(now);
        bassOsc.stop(now + durSec * 2.15);
      }

      step += 1;
      timerId = window.setTimeout(scheduleStep, station.tempoMs);
    };

    scheduleStep();
  } catch {
    stop();
  }

  return stop;
}

