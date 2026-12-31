import type { SynthAPI } from '../types/components';
import type { Rarity } from '../types/game';

const MUTE_STORAGE_KEY = 'baitro_muted_v1';

// Pentatonic ratios for Balatro-style ascending score chimes
const PENTATONIC_RATIOS = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];

function readSavedMute(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSavedMute(muted: boolean): void {
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

class BaitoSynth implements SynthAPI {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = readSavedMute();

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private tone(
    freq: number,
    type: OscillatorType,
    startOffset: number,
    duration: number,
    peakGain: number,
    endFreq?: number,
    detuneCents = 0,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration,
      );
    }
    if (detuneCents !== 0) {
      osc.detune.setValueAtTime(detuneCents, now);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.008, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  private noise(
    startOffset: number,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    q: number,
    peakGain: number,
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, startFreq), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, endFreq),
      now + duration,
    );

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + duration + 0.02);
  }

  unlock(): void {
    this.ensureContext();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeSavedMute(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.42,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  playClick(): void {
    this.tone(760, 'triangle', 0, 0.032, 0.22, 340);
    this.tone(1480, 'square', 0, 0.016, 0.08, 920);
  }

  playCast(power: number): void {
    const p = Math.max(0, Math.min(1, power));
    const dur = 0.18 + p * 0.14;
    this.noise(0, dur, 'bandpass', 320, 1200 + p * 1500, 2.2, 0.24);
    this.tone(240, 'sine', 0, dur * 0.85, 0.14, 520 + p * 340);
  }

  playSplash(): void {
    this.noise(0, 0.22, 'lowpass', 1200, 260, 1.4, 0.28);
    this.tone(190, 'sine', 0.01, 0.11, 0.22, 360);
    this.tone(280, 'sine', 0.075, 0.09, 0.16, 520);
  }

  playBite(): void {
    // Urgent dual arcade chime + ripple trill
    this.tone(880, 'square', 0, 0.07, 0.18);
    this.tone(1174.66, 'square', 0.065, 0.09, 0.2);
    this.tone(660, 'sine', 0.02, 0.16, 0.14, 1046.5);
    this.tone(1318.51, 'triangle', 0.13, 0.08, 0.16);
  }

  playReelTick(inSweet: boolean, progress: number): void {
    const p = Math.max(0, Math.min(1, progress));
    const baseFreq = 380 + p * 460;
    // Crisp tactile ratchet click
    this.tone(baseFreq, 'triangle', 0, 0.036, 0.16, baseFreq * 0.72);
    if (inSweet) {
      // Shimmering musical harmonic when locked in sweet zone
      this.tone(baseFreq * 1.5, 'sine', 0.005, 0.065, 0.13);
      this.tone(baseFreq * 2, 'triangle', 0.008, 0.045, 0.06);
    } else {
      // Subtle low drag tick outside sweet zone
      this.tone(180, 'square', 0, 0.025, 0.07, 130);
    }
  }

  playPump(valid: boolean, progress: number): void {
    const p = Math.max(0, Math.min(1, progress));
    if (valid) {
      // Crisp rising tactile winch-click + bright splash pop whose pitch rises with progress
      const clickFreq = 460 + p * 540;
      this.tone(clickFreq, 'triangle', 0, 0.042, 0.22, clickFreq * 1.38);
      this.tone(clickFreq * 1.5, 'sine', 0.008, 0.065, 0.16, clickFreq * 1.9);
      this.noise(
        0.004,
        0.06,
        'bandpass',
        1100 + p * 900,
        2200 + p * 1200,
        2.0,
        0.14,
      );
    } else {
      // Dull low muffled clunk signaling wrong direction or snagged
      this.tone(140, 'triangle', 0, 0.085, 0.24, 95);
      this.noise(0, 0.055, 'lowpass', 420, 180, 1.2, 0.14);
    }
  }

  playCatchHook(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, 'square', idx * 0.038, 0.12, 0.14);
      this.tone(n * 0.5, 'triangle', idx * 0.038, 0.14, 0.12);
    });
  }

  playSnap(): void {
    // Twang down + dull water thud
    this.tone(310, 'sawtooth', 0, 0.22, 0.18, 92);
    this.tone(135, 'triangle', 0.04, 0.26, 0.24, 48);
    this.noise(0, 0.09, 'bandpass', 900, 320, 2.0, 0.16);
  }

  playScoreStep(stepIndex: number, isMultX = false): void {
    const clamped = Math.max(0, Math.min(stepIndex, 16));
    const octave = Math.floor(clamped / PENTATONIC_RATIOS.length);
    const degree = clamped % PENTATONIC_RATIOS.length;
    const freq = 329.63 * PENTATONIC_RATIOS[degree] * Math.pow(2, Math.min(octave, 2));

    if (isMultX) {
      // Huge dramatic Balatro xMult harmonic chord burst!
      this.tone(freq, 'square', 0, 0.26, 0.18);
      this.tone(freq * 1.5, 'triangle', 0.012, 0.28, 0.2);
      this.tone(freq * 2, 'sine', 0.024, 0.3, 0.16);
      this.tone(freq * 0.5, 'sawtooth', 0, 0.2, 0.12);
      this.noise(0, 0.06, 'highpass', 2400, 4800, 1.0, 0.09);
    } else {
      // Crisp ascending metallic ping
      this.tone(freq, 'triangle', 0, 0.13, 0.22);
      this.tone(freq * 2, 'sine', 0, 0.09, 0.1);
    }
  }

  playCoin(): void {
    this.tone(987.77, 'square', 0, 0.065, 0.14);
    this.tone(1318.51, 'square', 0.06, 0.16, 0.16);
    this.tone(1318.51, 'sine', 0.06, 0.18, 0.12);
  }

  playGachaPull(): void {
    // Mechanical crank ticks
    this.tone(440, 'square', 0, 0.03, 0.14, 300);
    this.tone(520, 'square', 0.065, 0.03, 0.14, 360);
    this.tone(620, 'square', 0.13, 0.035, 0.16, 420);
    // Capsule pop!
    this.tone(200, 'sine', 0.21, 0.13, 0.26, 620);
    this.noise(0.21, 0.08, 'bandpass', 1400, 2600, 1.8, 0.16);
  }

  playRarityReveal(rarity: Rarity): void {
    switch (rarity) {
      case 'common': {
        this.tone(392, 'triangle', 0, 0.1, 0.18);
        this.tone(523.25, 'triangle', 0.06, 0.14, 0.18);
        break;
      }
      case 'uncommon': {
        const notes = [523.25, 659.25, 783.99];
        notes.forEach((n, i) => this.tone(n, 'triangle', i * 0.055, 0.15, 0.2));
        break;
      }
      case 'rare': {
        const notes = [587.33, 739.99, 880, 1174.66];
        notes.forEach((n, i) => {
          this.tone(n, 'square', i * 0.055, 0.16, 0.12);
          this.tone(n, 'triangle', i * 0.055, 0.2, 0.16);
        });
        break;
      }
      case 'epic': {
        const notes = [659.25, 830.61, 987.77, 1318.51, 1661.22];
        notes.forEach((n, i) => {
          this.tone(n, 'square', i * 0.05, 0.2, 0.12);
          this.tone(n * 0.5, 'triangle', i * 0.05, 0.22, 0.14);
        });
        break;
      }
      case 'legendary': {
        const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
        notes.forEach((n, i) => {
          this.tone(n, 'square', i * 0.05, 0.24, 0.13);
          this.tone(n * 0.5, 'triangle', i * 0.05, 0.26, 0.15);
        });
        break;
      }
      case 'mythic': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
        this.tone(130.81, 'sawtooth', 0, 0.45, 0.16);
        notes.forEach((n, i) => {
          this.tone(n, 'square', i * 0.048, 0.28, 0.13);
          this.tone(n * 1.5, 'sine', i * 0.048 + 0.02, 0.26, 0.09);
        });
        break;
      }
    }
  }

  playBlindClear(): void {
    const lead = [523.25, 659.25, 783.99, 1046.5];
    lead.forEach((n, i) => {
      this.tone(n, 'square', i * 0.075, 0.14, 0.14);
      this.tone(n * 0.5, 'triangle', i * 0.075, 0.16, 0.14);
    });
    // Final victory triad
    [783.99, 1046.5, 1318.51, 1567.98].forEach((n) => {
      this.tone(n, 'triangle', 0.34, 0.38, 0.15);
      this.tone(n, 'square', 0.34, 0.28, 0.08);
    });
  }

  playGameOver(): void {
    const cadence = [329.63, 311.13, 293.66, 261.63];
    cadence.forEach((n, i) => {
      const dur = i === cadence.length - 1 ? 0.45 : 0.17;
      this.tone(n, 'sawtooth', i * 0.18, dur, 0.12, i === 3 ? n * 0.96 : n);
      this.tone(n * 0.5, 'triangle', i * 0.18, dur, 0.16);
    });
  }

  playChum(): void {
    this.tone(240, 'sine', 0, 0.08, 0.2, 420);
    this.tone(290, 'sine', 0.085, 0.08, 0.18, 520);
    this.tone(340, 'sine', 0.165, 0.09, 0.16, 610);
    this.noise(0.02, 0.2, 'lowpass', 950, 280, 1.2, 0.18);
  }
}

export const synth: SynthAPI = new BaitoSynth();
export default synth;
