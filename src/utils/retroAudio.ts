// Zero-dependency procedural Web Audio API synthesizer for PixelPet.
// Includes per-sound cooldown throttling and a strict single-voice vocal guard.

export type DogSoundType = 'bark' | 'yip' | 'grumble' | 'pant' | 'whine' | 'snore';

interface ActiveVoiceHandle {
  gainNode: GainNode;
  sources: Array<{ stop: (when?: number) => void; disconnect: () => void }>;
  cleanupTimer: number;
}

const SOUND_COOLDOWNS_MS: Record<string, number> = {
  bark: 420,
  yip: 420,
  grumble: 480,
  whine: 520,
  pant: 1100,
  snore: 1600,
  step: 200,
  bounce: 350,
  crunch: 360,
  lamp: 350,
  lullaby: 550,
  rustle: 380,
  window: 380,
  tap: 350,
  bubble: 350,
  shake: 550,
  walk: 450,
};

class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = true;
  private voiceSize = 0.45; // 0 = SMALL PUPPY (higher pitch), 1 = BIG DOG (deeper pitch)
  private lastPlayedAt: Record<string, number> = {};
  private activeVocal: ActiveVoiceHandle | null = null;
  private activeVocalType: DogSoundType | null = null;
  private activeVocalEndsAt = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (nextMuted) {
      this.stopActiveVocal();
    } else {
      this.unlock();
    }
  }

  getVoiceSize(): number {
    return this.voiceSize;
  }

  setVoiceSize(nextSize: number): void {
    if (!Number.isFinite(nextSize)) return;
    this.voiceSize = Math.max(0, Math.min(1, nextSize));
  }

  getPitchScale(): number {
    // 0 -> 1.42x (Small Puppy), 0.45 -> ~1.07x (Medium), 1 -> 0.65x (Big Dog)
    return 1.42 - this.voiceSize * 0.77;
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    const ctx = this.createOrResumeContext();
    if (!ctx) return;

    // Play a silent 1-sample buffer to reliably unlock AudioContext on iOS Safari
    try {
      const silent = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silent;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if context is not ready yet
    }
  }

  private createOrResumeContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.noiseBuffer = null;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.noiseBuffer && this.ctx) {
      const length = Math.floor(this.ctx.sampleRate * 1.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private ensureContext(force = false): AudioContext | null {
    if (!force && this.muted) return null;
    return this.createOrResumeContext();
  }

  private checkCooldown(key: string, minMs?: number): boolean {
    const now = performance.now();
    const cooldown = minMs ?? SOUND_COOLDOWNS_MS[key] ?? 380;
    const prev = this.lastPlayedAt[key] ?? 0;
    if (now - prev < cooldown) {
      return false;
    }
    this.lastPlayedAt[key] = now;
    return true;
  }

  stopActiveVocal(): void {
    const active = this.activeVocal;
    if (!active) return;

    this.activeVocal = null;
    this.activeVocalType = null;
    this.activeVocalEndsAt = 0;
    window.clearTimeout(active.cleanupTimer);

    const ctx = this.ctx;
    if (ctx) {
      const now = ctx.currentTime;
      try {
        active.gainNode.gain.cancelScheduledValues(now);
        active.gainNode.gain.setValueAtTime(
          Math.max(0.0001, active.gainNode.gain.value),
          now,
        );
        active.gainNode.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
      } catch {
        // Ignore gain cancellation errors
      }
      const stopAt = now + 0.022;
      for (const src of active.sources) {
        try {
          src.stop(stopAt);
        } catch {
          // Ignore already stopped sources
        }
      }
      window.setTimeout(() => {
        for (const src of active.sources) {
          try {
            src.disconnect();
          } catch {
            // Ignore
          }
        }
        try {
          active.gainNode.disconnect();
        } catch {
          // Ignore
        }
      }, 35);
    }
  }

  private beginVocalVoice(
    type: DogSoundType,
    durationSec: number,
    interruptCurrent: boolean,
  ): { ctx: AudioContext; bus: GainNode; register: (node: { stop: (when?: number) => void; disconnect: () => void }) => void } | null {
    const nowMs = performance.now();

    // Respect per-sound cooldown even in Sound Test so rapid double-taps cannot stack
    const minSameCooldown =
      type === 'pant' ? 650 : type === 'snore' ? 750 : interruptCurrent ? 360 : SOUND_COOLDOWNS_MS[type];
    const prevSame = this.lastPlayedAt[type] ?? 0;
    if (nowMs - prevSame < minSameCooldown) {
      return null;
    }

    const ctx = this.ensureContext(interruptCurrent);
    if (!ctx || ctx.state === 'closed') return null;

    // Single-voice guard: either cleanly fade out previous voice (Sound Test) or ignore while busy
    if (this.activeVocal && nowMs < this.activeVocalEndsAt) {
      if (interruptCurrent || this.activeVocalType !== type) {
        this.stopActiveVocal();
      } else {
        return null;
      }
    } else if (this.activeVocal) {
      this.stopActiveVocal();
    }

    this.lastPlayedAt[type] = nowMs;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, ctx.currentTime);
    bus.connect(ctx.destination);

    const sources: Array<{ stop: (when?: number) => void; disconnect: () => void }> = [];
    const handle: ActiveVoiceHandle = {
      gainNode: bus,
      sources,
      cleanupTimer: window.setTimeout(() => {
        if (this.activeVocal === handle) {
          this.activeVocal = null;
          this.activeVocalType = null;
          this.activeVocalEndsAt = 0;
        }
        for (const src of sources) {
          try {
            src.disconnect();
          } catch {
            // Ignore
          }
        }
        try {
          bus.disconnect();
        } catch {
          // Ignore
        }
      }, Math.ceil((durationSec + 0.08) * 1000)),
    };

    this.activeVocal = handle;
    this.activeVocalType = type;
    this.activeVocalEndsAt = nowMs + durationSec * 1000;

    return {
      ctx,
      bus,
      register: (node) => {
        sources.push(node);
      },
    };
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext(false);
    if (!ctx) return;

    const startTime = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freqEnd),
        startTime + durationSec,
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.015);
  }

  // --- Synthesized Realistic-Feeling Retro Dog Vocalizations (Single-Voice Guarded) ---

  // 1. BARK: Punchy short pitch-dropping formant burst + quick body thump
  playBark(fromTestPanel = false): boolean {
    const voice = this.beginVocalVoice('bark', 0.18, fromTestPanel);
    if (!voice) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();
    const t0 = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const subGain = ctx.createGain();
    const bandpass = ctx.createBiquadFilter();
    const lowpass = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(Math.max(60, 325 * p), t0);
    osc1.frequency.linearRampToValueAtTime(Math.max(70, 415 * p), t0 + 0.018);
    osc1.frequency.exponentialRampToValueAtTime(Math.max(55, 130 * p), t0 + 0.145);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(Math.max(50, 175 * p), t0);
    osc2.frequency.exponentialRampToValueAtTime(Math.max(45, 90 * p), t0 + 0.14);
    subGain.gain.setValueAtTime(0.55, t0);

    bandpass.type = 'bandpass';
    bandpass.Q.setValueAtTime(2.3, t0);
    bandpass.frequency.setValueAtTime(Math.min(4200, 980 * p), t0);
    bandpass.frequency.exponentialRampToValueAtTime(Math.max(180, 350 * p), t0 + 0.145);

    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(Math.min(4800, 2100 * p), t0);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(0.11, t0 + 0.011);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

    osc1.connect(bandpass);
    osc2.connect(subGain);
    subGain.connect(bandpass);
    bandpass.connect(lowpass);
    lowpass.connect(amp);
    amp.connect(bus);

    register(osc1);
    register(osc2);
    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + 0.175);
    osc2.stop(t0 + 0.175);

    const thumpOsc = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thumpOsc.type = 'sine';
    thumpOsc.frequency.setValueAtTime(Math.max(45, 145 * p), t0);
    thumpOsc.frequency.exponentialRampToValueAtTime(Math.max(35, 52 * p), t0 + 0.075);
    thumpGain.gain.setValueAtTime(0.0001, t0);
    thumpGain.gain.linearRampToValueAtTime(0.09, t0 + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.085);
    thumpOsc.connect(thumpGain);
    thumpGain.connect(bus);

    register(thumpOsc);
    thumpOsc.start(t0);
    thumpOsc.stop(t0 + 0.095);
    return true;
  }

  // 2. HAPPY YIP: Quick upward-downward chirp/yap (double tap on excitement)
  playHappyYip(doubleTap = true, fromTestPanel = false): boolean {
    const dur = doubleTap ? 0.28 : 0.14;
    const voice = this.beginVocalVoice('yip', dur, fromTestPanel);
    if (!voice) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();

    const triggerYip = (delaySec: number, boost: number) => {
      const t0 = ctx.currentTime + delaySec;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const hGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const amp = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(Math.max(90, 420 * p * boost), t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(120, 770 * p * boost), t0 + 0.036);
      osc.frequency.exponentialRampToValueAtTime(Math.max(90, 460 * p * boost), t0 + 0.115);

      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(Math.max(160, 840 * p * boost), t0);
      harmonic.frequency.exponentialRampToValueAtTime(Math.max(220, 1460 * p * boost), t0 + 0.036);
      harmonic.frequency.exponentialRampToValueAtTime(Math.max(160, 900 * p * boost), t0 + 0.115);
      hGain.gain.setValueAtTime(0.28, t0);

      filter.type = 'bandpass';
      filter.Q.setValueAtTime(1.7, t0);
      filter.frequency.setValueAtTime(Math.min(5000, 1250 * p * boost), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, 820 * p * boost), t0 + 0.115);

      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(0.085, t0 + 0.01);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.125);

      osc.connect(filter);
      harmonic.connect(hGain);
      hGain.connect(filter);
      filter.connect(amp);
      amp.connect(bus);

      register(osc);
      register(harmonic);
      osc.start(t0);
      harmonic.start(t0);
      osc.stop(t0 + 0.135);
      harmonic.stop(t0 + 0.135);
    };

    triggerYip(0, 1.0);
    if (doubleTap) {
      triggerYip(0.135, 1.11);
    }
    return true;
  }

  // 3. PLAY GRUMBLE: Low fluttering soft playful growl/ruffle using subtle AM
  playGrumble(fromTestPanel = false): boolean {
    const dur = 0.38;
    const voice = this.beginVocalVoice('grumble', dur + 0.02, fromTestPanel);
    if (!voice) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();
    const t0 = ctx.currentTime;

    const carrier = ctx.createOscillator();
    const warmTri = ctx.createOscillator();
    const triGain = ctx.createGain();
    const lowpass = ctx.createBiquadFilter();
    const modLfo = ctx.createOscillator();
    const modDepth = ctx.createGain();
    const env = ctx.createGain();
    const masterAmp = ctx.createGain();

    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(Math.max(45, 114 * p), t0);
    carrier.frequency.linearRampToValueAtTime(Math.max(42, 92 * p), t0 + 0.18);
    carrier.frequency.linearRampToValueAtTime(Math.max(45, 108 * p), t0 + dur);

    warmTri.type = 'triangle';
    warmTri.frequency.setValueAtTime(Math.max(60, 168 * p), t0);
    warmTri.frequency.linearRampToValueAtTime(Math.max(55, 142 * p), t0 + dur);
    triGain.gain.setValueAtTime(0.45, t0);

    lowpass.type = 'lowpass';
    lowpass.Q.setValueAtTime(2.0, t0);
    lowpass.frequency.setValueAtTime(Math.min(2400, 480 * p), t0);

    modLfo.type = 'sine';
    modLfo.frequency.setValueAtTime(22 + (p - 1) * 4, t0);
    modDepth.gain.setValueAtTime(0.32, t0);

    env.gain.setValueAtTime(0.68, t0);
    modLfo.connect(modDepth);
    modDepth.connect(env.gain);

    masterAmp.gain.setValueAtTime(0.0001, t0);
    masterAmp.gain.linearRampToValueAtTime(0.072, t0 + 0.045);
    masterAmp.gain.setValueAtTime(0.072, t0 + 0.24);
    masterAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    carrier.connect(lowpass);
    warmTri.connect(triGain);
    triGain.connect(lowpass);
    lowpass.connect(env);
    env.connect(masterAmp);
    masterAmp.connect(bus);

    register(carrier);
    register(warmTri);
    register(modLfo);
    carrier.start(t0);
    warmTri.start(t0);
    modLfo.start(t0);
    carrier.stop(t0 + dur + 0.02);
    warmTri.stop(t0 + dur + 0.02);
    modLfo.stop(t0 + dur + 0.02);
    return true;
  }

  // 4. PANT: Soft rhythmic filtered white-noise puffs ("heh-heh-heh")
  playPant(puffs = 3, fromTestPanel = false): boolean {
    const count = Math.max(1, Math.min(4, puffs));
    const totalDur = count * 0.165 + 0.12;
    const voice = this.beginVocalVoice('pant', totalDur, fromTestPanel);
    if (!voice || !this.noiseBuffer) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();

    for (let i = 0; i < count; i++) {
      const t0 = ctx.currentTime + i * 0.165;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.setValueAtTime(340, t0);

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.Q.setValueAtTime(2.5, t0);
      const puffCenter = (i % 2 === 0 ? 1320 : 1060) * p;
      bandpass.frequency.setValueAtTime(Math.min(4600, puffCenter), t0);
      bandpass.frequency.exponentialRampToValueAtTime(
        Math.max(320, puffCenter * 0.72),
        t0 + 0.095,
      );

      const amp = ctx.createGain();
      const peak = i % 2 === 0 ? 0.046 : 0.036;
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(peak, t0 + 0.018);
      amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.105);

      src.connect(highpass);
      highpass.connect(bandpass);
      bandpass.connect(amp);
      amp.connect(bus);

      register(src);
      src.start(t0, Math.random() * 0.4, 0.12);
    }
    return true;
  }

  // 5. WHINE: Gentle descending sine/triangle pitch slide with soft vibrato
  playWhine(fromTestPanel = false): boolean {
    const dur = 0.44;
    const voice = this.beginVocalVoice('whine', dur + 0.02, fromTestPanel);
    if (!voice) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();
    const t0 = ctx.currentTime;

    const sineOsc = ctx.createOscillator();
    const triOsc = ctx.createOscillator();
    const triGain = ctx.createGain();
    const vibrato = ctx.createOscillator();
    const vibDepth = ctx.createGain();
    const lowpass = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    sineOsc.type = 'sine';
    sineOsc.frequency.setValueAtTime(Math.max(120, 540 * p), t0);
    sineOsc.frequency.linearRampToValueAtTime(Math.max(140, 625 * p), t0 + 0.05);
    sineOsc.frequency.exponentialRampToValueAtTime(Math.max(95, 365 * p), t0 + dur);

    triOsc.type = 'triangle';
    triOsc.frequency.setValueAtTime(Math.max(120, 540 * p), t0);
    triOsc.frequency.linearRampToValueAtTime(Math.max(140, 625 * p), t0 + 0.05);
    triOsc.frequency.exponentialRampToValueAtTime(Math.max(95, 365 * p), t0 + dur);
    triGain.gain.setValueAtTime(0.32, t0);

    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(6.5, t0);
    vibDepth.gain.setValueAtTime(16 * p, t0);
    vibrato.connect(vibDepth);
    vibDepth.connect(sineOsc.frequency);
    vibDepth.connect(triOsc.frequency);

    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(Math.min(3600, 1500 * p), t0);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(0.062, t0 + 0.05);
    amp.gain.setValueAtTime(0.055, t0 + 0.24);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    sineOsc.connect(lowpass);
    triOsc.connect(triGain);
    triGain.connect(lowpass);
    lowpass.connect(amp);
    amp.connect(bus);

    register(sineOsc);
    register(triOsc);
    register(vibrato);
    sineOsc.start(t0);
    triOsc.start(t0);
    vibrato.start(t0);
    sineOsc.stop(t0 + dur + 0.02);
    triOsc.stop(t0 + dur + 0.02);
    vibrato.stop(t0 + dur + 0.02);
    return true;
  }

  // 6. SLEEP SNORE: Soft, slow filtered low puff/inhale-exhale synced to breathing
  playSnore(fromTestPanel = false): boolean {
    const voice = this.beginVocalVoice('snore', 1.02, fromTestPanel);
    if (!voice || !this.noiseBuffer) return false;

    const { ctx, bus, register } = voice;
    const p = this.getPitchScale();
    const t0 = ctx.currentTime;

    const inNoise = ctx.createBufferSource();
    inNoise.buffer = this.noiseBuffer;
    const inFilter = ctx.createBiquadFilter();
    inFilter.type = 'bandpass';
    inFilter.Q.setValueAtTime(1.6, t0);
    inFilter.frequency.setValueAtTime(Math.max(120, 235 * p), t0);
    const inGain = ctx.createGain();
    inGain.gain.setValueAtTime(0.0001, t0);
    inGain.gain.linearRampToValueAtTime(0.026, t0 + 0.22);
    inGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.48);

    const purrOsc = ctx.createOscillator();
    const purrFilter = ctx.createBiquadFilter();
    const purrGain = ctx.createGain();
    purrOsc.type = 'triangle';
    purrOsc.frequency.setValueAtTime(Math.max(45, 86 * p), t0);
    purrOsc.frequency.linearRampToValueAtTime(Math.max(40, 72 * p), t0 + 0.46);
    purrFilter.type = 'lowpass';
    purrFilter.frequency.setValueAtTime(Math.max(120, 210 * p), t0);
    purrGain.gain.setValueAtTime(0.0001, t0);
    purrGain.gain.linearRampToValueAtTime(0.022, t0 + 0.2);
    purrGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.46);

    inNoise.connect(inFilter);
    inFilter.connect(inGain);
    inGain.connect(bus);
    purrOsc.connect(purrFilter);
    purrFilter.connect(purrGain);
    purrGain.connect(bus);

    register(inNoise);
    register(purrOsc);
    inNoise.start(t0, Math.random() * 0.4, 0.5);
    purrOsc.start(t0);
    purrOsc.stop(t0 + 0.48);

    const tOut = t0 + 0.56;
    const outNoise = ctx.createBufferSource();
    outNoise.buffer = this.noiseBuffer;
    const outFilter = ctx.createBiquadFilter();
    outFilter.type = 'bandpass';
    outFilter.Q.setValueAtTime(1.3, tOut);
    outFilter.frequency.setValueAtTime(Math.max(140, 320 * p), tOut);
    outFilter.frequency.exponentialRampToValueAtTime(Math.max(110, 195 * p), tOut + 0.42);
    const outGain = ctx.createGain();
    outGain.gain.setValueAtTime(0.0001, tOut);
    outGain.gain.linearRampToValueAtTime(0.022, tOut + 0.14);
    outGain.gain.exponentialRampToValueAtTime(0.0001, tOut + 0.44);

    outNoise.connect(outFilter);
    outFilter.connect(outGain);
    outGain.connect(bus);

    register(outNoise);
    outNoise.start(tOut, Math.random() * 0.4, 0.46);
    return true;
  }

  playDogVocal(type: DogSoundType, fromTestPanel = false): boolean {
    switch (type) {
      case 'bark':
        return this.playBark(fromTestPanel);
      case 'yip':
        return this.playHappyYip(true, fromTestPanel);
      case 'grumble':
        return this.playGrumble(fromTestPanel);
      case 'pant':
        return this.playPant(3, fromTestPanel);
      case 'whine':
        return this.playWhine(fromTestPanel);
      case 'snore':
        return this.playSnore(fromTestPanel);
    }
  }

  // --- Existing Room & Interaction SFX (All Cooldown-Guarded) ---

  playStep(): void {
    if (this.muted || !this.checkCooldown('step')) return;
    this.playTone(190 + Math.random() * 35, 115, 0.038, 'triangle', 0.022);
  }

  playBounce(): void {
    if (this.muted || !this.checkCooldown('bounce')) return;
    this.playTone(260, 440, 0.085, 'square', 0.032);
  }

  playCrunch(): void {
    if (this.muted || !this.checkCooldown('crunch')) return;
    this.playTone(340, 150, 0.055, 'square', 0.032, 0);
    this.playTone(280, 130, 0.055, 'square', 0.028, 0.07);
  }

  playLampClick(turningOn: boolean): void {
    if (this.muted || !this.checkCooldown('lamp')) return;
    if (turningOn) {
      this.playTone(420, 640, 0.045, 'square', 0.036);
    } else {
      this.playTone(480, 260, 0.045, 'square', 0.034);
    }
  }

  playLullaby(): void {
    if (this.muted || !this.checkCooldown('lullaby')) return;
    this.stopActiveVocal();
    this.playTone(783.99, 783.99, 0.18, 'triangle', 0.048, 0);
    this.playTone(659.25, 659.25, 0.18, 'triangle', 0.044, 0.14);
    this.playTone(523.25, 523.25, 0.28, 'triangle', 0.048, 0.28);
  }

  playRustle(): void {
    if (this.muted || !this.checkCooldown('rustle')) return;
    this.playTone(290, 380, 0.045, 'triangle', 0.028, 0);
    this.playTone(360, 250, 0.05, 'triangle', 0.024, 0.045);
  }

  playWindowToggle(): void {
    if (this.muted || !this.checkCooldown('window')) return;
    this.playTone(440, 587.33, 0.07, 'triangle', 0.035, 0);
  }

  playTapFloor(): void {
    if (this.muted || !this.checkCooldown('tap')) return;
    this.playTone(330, 440, 0.05, 'triangle', 0.028);
  }

  playBubblePop(): void {
    if (this.muted || !this.checkCooldown('bubble')) return;
    this.playTone(360 + Math.random() * 110, 720, 0.055, 'sine', 0.036);
  }

  playShakeSplash(): void {
    if (this.muted || !this.checkCooldown('shake')) return;
    this.playTone(480, 260, 0.045, 'triangle', 0.036, 0);
    this.playTone(540, 310, 0.045, 'triangle', 0.034, 0.07);
    this.playTone(420, 240, 0.055, 'triangle', 0.032, 0.14);
  }

  playWalkCue(): void {
    if (this.muted || !this.checkCooldown('walk')) return;
    this.playTone(440, 440, 0.06, 'square', 0.032, 0);
    this.playTone(587.33, 587.33, 0.08, 'square', 0.032, 0.065);
  }
}

export const retroAudio = new RetroSoundEngine();
