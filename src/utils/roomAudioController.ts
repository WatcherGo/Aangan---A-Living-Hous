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

export interface MelodyStep {
  note: string | null; // e.g. 'C5', or null for rest
  dur: number; // duration in beats
}

export interface ChordBar {
  beats: number;
  bass: string;
  chord: readonly string[];
}

export interface DemoRadioStation {
  id: string;
  label: string;
  bpm: number;
  leadType: 'plucked' | 'flute' | 'epiano';
  melody: readonly MelodyStep[];
  chords: readonly ChordBar[];
}

const NOTE_OFFSETS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

function noteToHz(note: string): number {
  const match = /^([A-G][#b]?)(-?\d)$/.exec(note);
  if (!match) return 440;
  const semitone = NOTE_OFFSETS[match[1]] ?? 0;
  const octave = Number(match[2]);
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Three original multi-voice melodies with chords, bass, varied rhythm, and rests
export const DEMO_RADIO_STATIONS: readonly DemoRadioStation[] = [
  {
    id: 'morning-chai',
    label: 'MORNING CHAI',
    bpm: 96,
    leadType: 'plucked',
    // 8 bars of 4 beats = 32 beats (bright sunlit C major folk melody)
    chords: [
      { beats: 4, bass: 'C3', chord: ['E3', 'G3', 'B3', 'D4'] },
      { beats: 4, bass: 'A2', chord: ['E3', 'A3', 'C4', 'G4'] },
      { beats: 4, bass: 'F2', chord: ['F3', 'A3', 'C4', 'E4'] },
      { beats: 4, bass: 'G2', chord: ['F3', 'G3', 'B3', 'D4'] },
      { beats: 4, bass: 'C3', chord: ['E3', 'G3', 'C4', 'D4'] },
      { beats: 4, bass: 'A2', chord: ['E3', 'G3', 'C4', 'E4'] },
      { beats: 4, bass: 'D3', chord: ['F3', 'A3', 'C4', 'F4'] },
      { beats: 4, bass: 'G2', chord: ['F3', 'G3', 'B3', 'D4'] },
    ],
    melody: [
      // Bar 1
      { note: 'E4', dur: 0.5 }, { note: 'G4', dur: 0.5 }, { note: 'A4', dur: 1 },
      { note: 'G4', dur: 0.5 }, { note: 'E4', dur: 0.5 }, { note: 'D4', dur: 1 },
      // Bar 2
      { note: 'C4', dur: 1 }, { note: 'E4', dur: 0.5 }, { note: 'G4', dur: 0.5 },
      { note: 'A4', dur: 1.5 }, { note: null, dur: 0.5 },
      // Bar 3
      { note: 'C5', dur: 1 }, { note: 'B4', dur: 0.5 }, { note: 'A4', dur: 0.5 },
      { note: 'G4', dur: 0.5 }, { note: 'A4', dur: 0.5 }, { note: 'C5', dur: 1 },
      // Bar 4
      { note: 'D5', dur: 1 }, { note: 'B4', dur: 1 }, { note: 'G4', dur: 1.5 }, { note: null, dur: 0.5 },
      // Bar 5
      { note: 'E5', dur: 0.75 }, { note: 'D5', dur: 0.25 }, { note: 'C5', dur: 1 },
      { note: 'A4', dur: 0.5 }, { note: 'G4', dur: 0.5 }, { note: 'E4', dur: 1 },
      // Bar 6
      { note: 'G4', dur: 0.5 }, { note: 'A4', dur: 0.5 }, { note: 'C5', dur: 1 },
      { note: 'E5', dur: 1 }, { note: 'C5', dur: 0.5 }, { note: 'A4', dur: 0.5 },
      // Bar 7
      { note: 'F4', dur: 0.5 }, { note: 'A4', dur: 0.5 }, { note: 'C5', dur: 1 },
      { note: 'B4', dur: 0.5 }, { note: 'A4', dur: 0.5 }, { note: 'G4', dur: 1 },
      // Bar 8
      { note: 'A4', dur: 0.75 }, { note: 'G4', dur: 0.25 }, { note: 'D4', dur: 1 },
      { note: 'C4', dur: 1.5 }, { note: null, dur: 0.5 },
    ],
  },
  {
    id: 'evening-aangan',
    label: 'EVENING AANGAN',
    bpm: 84,
    leadType: 'flute',
    // 8 bars of 3 beats = 24 beats (gentle nostalgic F major waltz)
    chords: [
      { beats: 3, bass: 'F2', chord: ['A3', 'C4', 'E4'] },
      { beats: 3, bass: 'D2', chord: ['F3', 'A3', 'C4'] },
      { beats: 3, bass: 'Bb2', chord: ['D3', 'F3', 'A3'] },
      { beats: 3, bass: 'C3', chord: ['E3', 'G3', 'Bb3'] },
      { beats: 3, bass: 'F2', chord: ['A3', 'C4', 'E4'] },
      { beats: 3, bass: 'A2', chord: ['G3', 'C4', 'E4'] },
      { beats: 3, bass: 'Bb2', chord: ['D3', 'F3', 'A3'] },
      { beats: 3, bass: 'C3', chord: ['E3', 'G3', 'Bb3'] },
    ],
    melody: [
      // Bar 1
      { note: 'C5', dur: 1.5 }, { note: 'A4', dur: 0.5 }, { note: 'F4', dur: 1 },
      // Bar 2
      { note: 'A4', dur: 1 }, { note: 'G4', dur: 1 }, { note: 'F4', dur: 1 },
      // Bar 3
      { note: 'D5', dur: 1.5 }, { note: 'C5', dur: 0.5 }, { note: 'Bb4', dur: 1 },
      // Bar 4
      { note: 'A4', dur: 1 }, { note: 'G4', dur: 1.5 }, { note: null, dur: 0.5 },
      // Bar 5
      { note: 'A4', dur: 0.5 }, { note: 'C5', dur: 0.5 }, { note: 'F5', dur: 1 },
      { note: 'E5', dur: 0.5 }, { note: 'D5', dur: 0.5 },
      // Bar 6
      { note: 'C5', dur: 1.5 }, { note: 'A4', dur: 0.5 }, { note: 'G4', dur: 1 },
      // Bar 7
      { note: 'Bb4', dur: 1 }, { note: 'A4', dur: 0.5 }, { note: 'G4', dur: 0.5 },
      { note: 'F4', dur: 1 },
      // Bar 8
      { note: 'G4', dur: 1 }, { note: 'F4', dur: 1.5 }, { note: null, dur: 0.5 },
    ],
  },
  {
    id: 'monsoon-breeze',
    label: 'MONSOON BREEZE',
    bpm: 76,
    leadType: 'epiano',
    // 8 bars of 4 beats = 32 beats (calm twilight G major ballad)
    chords: [
      { beats: 4, bass: 'G2', chord: ['B3', 'D4', 'F#4'] },
      { beats: 4, bass: 'E2', chord: ['G3', 'B3', 'D4'] },
      { beats: 4, bass: 'C3', chord: ['E3', 'G3', 'B3'] },
      { beats: 4, bass: 'D3', chord: ['G3', 'A3', 'D4'] },
      { beats: 4, bass: 'G2', chord: ['B3', 'D4', 'F#4'] },
      { beats: 4, bass: 'B2', chord: ['D3', 'F#3', 'A3'] },
      { beats: 4, bass: 'C3', chord: ['E3', 'G3', 'B3'] },
      { beats: 4, bass: 'D3', chord: ['F#3', 'A3', 'C4'] },
    ],
    melody: [
      // Bar 1
      { note: 'B4', dur: 1 }, { note: 'D5', dur: 0.5 }, { note: 'F#5', dur: 1.5 },
      { note: 'E5', dur: 1 },
      // Bar 2
      { note: 'D5', dur: 1.5 }, { note: 'B4', dur: 0.5 }, { note: 'G4', dur: 1.5 },
      { note: null, dur: 0.5 },
      // Bar 3
      { note: 'E4', dur: 0.5 }, { note: 'G4', dur: 0.5 }, { note: 'B4', dur: 1 },
      { note: 'A4', dur: 1 }, { note: 'G4', dur: 1 },
      // Bar 4
      { note: 'A4', dur: 2.5 }, { note: 'B4', dur: 0.5 }, { note: 'A4', dur: 1 },
      // Bar 5
      { note: 'D5', dur: 1 }, { note: 'E5', dur: 0.5 }, { note: 'F#5', dur: 1 },
      { note: 'G5', dur: 1.5 },
      // Bar 6
      { note: 'F#5', dur: 1 }, { note: 'D5', dur: 1 }, { note: 'B4', dur: 1.5 },
      { note: null, dur: 0.5 },
      // Bar 7
      { note: 'C5', dur: 0.75 }, { note: 'B4', dur: 0.25 }, { note: 'A4', dur: 1 },
      { note: 'G4', dur: 1 }, { note: 'E4', dur: 1 },
      // Bar 8
      { note: 'F#4', dur: 1 }, { note: 'A4', dur: 1 }, { note: 'G4', dur: 1.5 },
      { note: null, dur: 0.5 },
    ],
  },
];

/**
 * Plays a full looping multi-voice melody with chords, bass, gentle vibrato,
 * warm low-pass filtering, and soft echo delay via Web Audio API.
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
    DEMO_RADIO_STATIONS[
      ((stationIndex % DEMO_RADIO_STATIONS.length) + DEMO_RADIO_STATIONS.length) %
        DEMO_RADIO_STATIONS.length
    ];
  const beatSec = 60 / station.bpm;
  const totalBeats = station.chords.reduce((sum, bar) => sum + bar.beats, 0);
  const loopDurSec = totalBeats * beatSec;

  let stopped = false;
  let timerId: number | null = null;
  let ctx: AudioContext | null = null;
  let masterFilter: BiquadFilterNode | null = null;
  let nextLoopTime = 0;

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
    masterFilter = null;
  };

  const scheduleLeadNote = (
    audioCtx: AudioContext,
    dest: AudioNode,
    freq: number,
    startTime: number,
    durSec: number,
  ) => {
    const outGain = audioCtx.createGain();
    const peak = station.leadType === 'flute' ? 0.34 : 0.38;
    const attack = station.leadType === 'flute' ? 0.08 : 0.025;
    const release = Math.max(0.18, durSec * 1.15);

    outGain.gain.setValueAtTime(0.0001, startTime);
    outGain.gain.linearRampToValueAtTime(peak, startTime + attack);
    outGain.gain.exponentialRampToValueAtTime(peak * 0.55, startTime + Math.min(durSec * 0.65, attack + 0.3));
    outGain.gain.exponentialRampToValueAtTime(0.0001, startTime + release);

    const oscA = audioCtx.createOscillator();
    oscA.type = station.leadType === 'flute' ? 'sine' : 'triangle';
    oscA.frequency.setValueAtTime(freq, startTime);

    const oscB = audioCtx.createOscillator();
    const subGain = audioCtx.createGain();
    oscB.type = 'sine';
    oscB.frequency.setValueAtTime(
      station.leadType === 'epiano' ? freq * 2 : freq * 1.002,
      startTime,
    );
    subGain.gain.setValueAtTime(station.leadType === 'epiano' ? 0.16 : 0.35, startTime);

    // Subtle singing vibrato on longer held notes
    let vibrato: OscillatorNode | null = null;
    if (durSec >= beatSec * 0.9) {
      vibrato = audioCtx.createOscillator();
      const vibGain = audioCtx.createGain();
      vibrato.frequency.setValueAtTime(station.leadType === 'flute' ? 5.2 : 4.4, startTime);
      vibGain.gain.setValueAtTime(station.leadType === 'flute' ? freq * 0.006 : freq * 0.0025, startTime);
      vibrato.connect(vibGain);
      vibGain.connect(oscA.frequency);
      vibrato.start(startTime + 0.08);
      vibrato.stop(startTime + release + 0.05);
    }

    oscA.connect(outGain);
    oscB.connect(subGain);
    subGain.connect(outGain);
    outGain.connect(dest);

    oscA.start(startTime);
    oscB.start(startTime);
    oscA.stop(startTime + release + 0.06);
    oscB.stop(startTime + release + 0.06);
  };

  const scheduleChordBar = (
    audioCtx: AudioContext,
    dest: AudioNode,
    bar: ChordBar,
    startTime: number,
  ) => {
    const barDur = bar.beats * beatSec;

    // Warm strummed chord pad
    bar.chord.forEach((n, idx) => {
      const freq = noteToHz(n);
      const t0 = startTime + idx * 0.045;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.095, t0 + 0.14);
      g.gain.exponentialRampToValueAtTime(0.055, t0 + barDur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + barDur * 1.05);

      const osc = audioCtx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      osc.connect(g);
      g.connect(dest);
      osc.start(t0);
      osc.stop(t0 + barDur * 1.08);
    });

    // Resonant warm bass on beat 1 (and gentle fifth/re-strike halfway through 4-beat bars)
    const bassFreq = noteToHz(bar.bass);
    const playBassHit = (t0: number, amp: number, dur: number) => {
      const bg = audioCtx.createGain();
      bg.gain.setValueAtTime(0.0001, t0);
      bg.gain.linearRampToValueAtTime(amp, t0 + 0.05);
      bg.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      const bOsc = audioCtx.createOscillator();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bassFreq, t0);
      bOsc.connect(bg);
      bg.connect(dest);
      bOsc.start(t0);
      bOsc.stop(t0 + dur + 0.05);
    };

    playBassHit(startTime, 0.28, barDur * 0.9);
    if (bar.beats >= 4) {
      playBassHit(startTime + 2 * beatSec, 0.16, beatSec * 1.7);
    }
  };

  const scheduleLoop = () => {
    if (stopped || !ctx || !masterFilter) return;

    // Schedule chords & bass across the full phrase
    let chordBeatCursor = 0;
    for (const bar of station.chords) {
      scheduleChordBar(ctx, masterFilter, bar, nextLoopTime + chordBeatCursor * beatSec);
      chordBeatCursor += bar.beats;
    }

    // Schedule expressive lead melody across the full phrase
    let melBeatCursor = 0;
    for (const step of station.melody) {
      if (step.note) {
        scheduleLeadNote(
          ctx,
          masterFilter,
          noteToHz(step.note),
          nextLoopTime + melBeatCursor * beatSec,
          step.dur * beatSec,
        );
      }
      melBeatCursor += step.dur;
    }

    nextLoopTime += loopDurSec;
    const waitMs = Math.max(200, (nextLoopTime - ctx.currentTime - 0.35) * 1000);
    timerId = window.setTimeout(scheduleLoop, waitMs);
  };

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    masterFilter = ctx.createBiquadFilter();
    masterFilter.type = 'lowpass';
    masterFilter.frequency.setValueAtTime(1850, ctx.currentTime);
    masterFilter.Q.setValueAtTime(0.7, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.16, ctx.currentTime);

    // Soft room echo delay for warm tabletop-radio depth
    const delay = ctx.createDelay(0.6);
    delay.delayTime.setValueAtTime(0.24, ctx.currentTime);
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.setValueAtTime(0.24, ctx.currentTime);
    const delayWet = ctx.createGain();
    delayWet.gain.setValueAtTime(0.22, ctx.currentTime);

    masterFilter.connect(masterGain);
    masterFilter.connect(delay);
    delay.connect(delayFeedback);
    delayFeedback.connect(delay);
    delay.connect(delayWet);
    delayWet.connect(masterGain);
    masterGain.connect(ctx.destination);

    nextLoopTime = ctx.currentTime + 0.08;
    scheduleLoop();
  } catch {
    stop();
  }

  return stop;
}

