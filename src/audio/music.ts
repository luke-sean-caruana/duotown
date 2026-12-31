import type { MusicAPI, MusicMode } from '../systems/types';

const STORAGE_KEY = 'baitro_bgm_muted_v1';
const MASTER_VOLUME = 0.09;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.14;

type WaveKind = OscillatorType;

interface StepNote {
  midi: number;
  dur: number; // in steps
  gain?: number;
  wave?: WaveKind;
  detune?: number;
}

interface PatternSpec {
  bpm: number;
  stepsPerBeat: number;
  length: number;
  swing?: number; // 0..0.35 offset on odd steps
  lead: (StepNote | null)[];
  bass: (StepNote | null)[];
  chord?: (number[] | null)[]; // midi arrays for soft pad/arp stab
  perc?: ('kick' | 'hat' | 'snare' | null)[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// 1. Title: warm nostalgic harbor arpeggio (Cmaj7 -> Am7 -> Fmaj7 -> G6), 92 BPM, 32 eighth-note steps
const TITLE_PATTERN: PatternSpec = {
  bpm: 92,
  stepsPerBeat: 2,
  length: 32,
  lead: [
    // Cmaj7
    { midi: 72, dur: 1.4, wave: 'triangle', gain: 0.42 },
    { midi: 76, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 79, dur: 1.4, wave: 'triangle', gain: 0.4 },
    { midi: 83, dur: 1.8, wave: 'sine', gain: 0.34 },
    { midi: 79, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 76, dur: 1.4, wave: 'triangle', gain: 0.34 },
    { midi: 74, dur: 1.4, wave: 'triangle', gain: 0.34 },
    null,
    // Am7
    { midi: 69, dur: 1.4, wave: 'triangle', gain: 0.42 },
    { midi: 72, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 76, dur: 1.4, wave: 'triangle', gain: 0.4 },
    { midi: 79, dur: 1.8, wave: 'sine', gain: 0.34 },
    { midi: 76, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 72, dur: 1.4, wave: 'triangle', gain: 0.34 },
    { midi: 71, dur: 1.4, wave: 'triangle', gain: 0.32 },
    null,
    // Fmaj7
    { midi: 65, dur: 1.4, wave: 'triangle', gain: 0.42 },
    { midi: 69, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 72, dur: 1.4, wave: 'triangle', gain: 0.4 },
    { midi: 76, dur: 1.8, wave: 'sine', gain: 0.36 },
    { midi: 79, dur: 1.6, wave: 'triangle', gain: 0.38 },
    { midi: 76, dur: 1.4, wave: 'triangle', gain: 0.34 },
    { midi: 72, dur: 1.4, wave: 'triangle', gain: 0.34 },
    null,
    // G6 -> G7
    { midi: 67, dur: 1.4, wave: 'triangle', gain: 0.4 },
    { midi: 71, dur: 1.4, wave: 'triangle', gain: 0.36 },
    { midi: 74, dur: 1.4, wave: 'triangle', gain: 0.38 },
    { midi: 76, dur: 1.8, wave: 'sine', gain: 0.36 },
    { midi: 74, dur: 1.6, wave: 'triangle', gain: 0.36 },
    { midi: 71, dur: 1.4, wave: 'triangle', gain: 0.34 },
    { midi: 69, dur: 1.2, wave: 'triangle', gain: 0.32 },
    { midi: 71, dur: 1.0, wave: 'triangle', gain: 0.32 },
  ],
  bass: [
    { midi: 48, dur: 3.5, wave: 'sine', gain: 0.5 }, null, null, null,
    { midi: 55, dur: 3.0, wave: 'sine', gain: 0.38 }, null, null, null,
    { midi: 45, dur: 3.5, wave: 'sine', gain: 0.5 }, null, null, null,
    { midi: 52, dur: 3.0, wave: 'sine', gain: 0.38 }, null, null, null,
    { midi: 41, dur: 3.5, wave: 'sine', gain: 0.5 }, null, null, null,
    { midi: 48, dur: 3.0, wave: 'sine', gain: 0.38 }, null, null, null,
    { midi: 43, dur: 3.5, wave: 'sine', gain: 0.5 }, null, null, null,
    { midi: 50, dur: 3.0, wave: 'sine', gain: 0.38 }, null, null, null,
  ],
  chord: [
    [60, 64, 67, 71], null, null, null, null, null, null, null,
    [57, 60, 64, 67], null, null, null, null, null, null, null,
    [53, 57, 60, 64], null, null, null, null, null, null, null,
    [55, 59, 62, 64], null, null, null, null, null, null, null,
  ],
};

// 2. Fishing: relaxed rhythmic coastal groove (bass + pluck melody), 106 BPM, 32 eighth-note steps
const FISHING_PATTERN: PatternSpec = {
  bpm: 106,
  stepsPerBeat: 2,
  length: 32,
  swing: 0.14,
  lead: [
    // Dmaj7 coastal pluck
    { midi: 74, dur: 0.8, wave: 'square', gain: 0.2 }, null,
    { midi: 78, dur: 0.8, wave: 'square', gain: 0.2 },
    { midi: 81, dur: 1.4, wave: 'triangle', gain: 0.38 },
    null,
    { midi: 78, dur: 0.8, wave: 'square', gain: 0.18 },
    { midi: 76, dur: 1.2, wave: 'triangle', gain: 0.34 }, null,
    // Bm7
    { midi: 71, dur: 0.8, wave: 'square', gain: 0.2 }, null,
    { midi: 74, dur: 0.8, wave: 'square', gain: 0.2 },
    { midi: 78, dur: 1.4, wave: 'triangle', gain: 0.38 },
    null,
    { midi: 76, dur: 0.8, wave: 'square', gain: 0.18 },
    { midi: 74, dur: 1.2, wave: 'triangle', gain: 0.34 }, null,
    // Gmaj7
    { midi: 79, dur: 0.8, wave: 'square', gain: 0.22 }, null,
    { midi: 78, dur: 0.8, wave: 'square', gain: 0.2 },
    { midi: 74, dur: 1.4, wave: 'triangle', gain: 0.36 },
    null,
    { midi: 71, dur: 0.8, wave: 'square', gain: 0.18 },
    { midi: 74, dur: 1.2, wave: 'triangle', gain: 0.36 }, null,
    // A7sus4 -> A7
    { midi: 76, dur: 1.2, wave: 'triangle', gain: 0.36 }, null,
    { midi: 74, dur: 0.8, wave: 'square', gain: 0.2 },
    { midi: 73, dur: 1.4, wave: 'triangle', gain: 0.36 },
    null,
    { midi: 69, dur: 0.8, wave: 'square', gain: 0.18 },
    { midi: 73, dur: 1.0, wave: 'triangle', gain: 0.32 }, null,
  ],
  bass: [
    // Syncopated coastal groove bass
    { midi: 50, dur: 1.4, wave: 'triangle', gain: 0.56 }, null, null,
    { midi: 57, dur: 0.8, wave: 'triangle', gain: 0.44 },
    { midi: 50, dur: 1.2, wave: 'triangle', gain: 0.52 }, null,
    { midi: 54, dur: 0.9, wave: 'triangle', gain: 0.46 }, null,

    { midi: 47, dur: 1.4, wave: 'triangle', gain: 0.56 }, null, null,
    { midi: 54, dur: 0.8, wave: 'triangle', gain: 0.44 },
    { midi: 47, dur: 1.2, wave: 'triangle', gain: 0.52 }, null,
    { midi: 50, dur: 0.9, wave: 'triangle', gain: 0.46 }, null,

    { midi: 43, dur: 1.4, wave: 'triangle', gain: 0.56 }, null, null,
    { midi: 50, dur: 0.8, wave: 'triangle', gain: 0.44 },
    { midi: 43, dur: 1.2, wave: 'triangle', gain: 0.52 }, null,
    { midi: 47, dur: 0.9, wave: 'triangle', gain: 0.46 }, null,

    { midi: 45, dur: 1.4, wave: 'triangle', gain: 0.56 }, null, null,
    { midi: 52, dur: 0.8, wave: 'triangle', gain: 0.44 },
    { midi: 45, dur: 1.0, wave: 'triangle', gain: 0.5 }, null,
    { midi: 49, dur: 0.9, wave: 'triangle', gain: 0.46 }, null,
  ],
  perc: [
    'kick', 'hat', null, 'hat', 'kick', 'hat', null, 'hat',
    'kick', 'hat', null, 'hat', 'kick', 'hat', null, 'hat',
    'kick', 'hat', null, 'hat', 'kick', 'hat', null, 'hat',
    'kick', 'hat', null, 'hat', 'kick', 'hat', 'hat', null,
  ],
};

// 3. Boss: tense driving minor chiptune duel tempo (D minor), 146 BPM, 32 sixteenth-note-feel steps
const BOSS_PATTERN: PatternSpec = {
  bpm: 146,
  stepsPerBeat: 2,
  length: 32,
  lead: [
    { midi: 74, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 74, dur: 0.6, wave: 'square', gain: 0.22 },
    { midi: 77, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 81, dur: 1.4, wave: 'square', gain: 0.3 },
    null,
    { midi: 80, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 77, dur: 0.8, wave: 'square', gain: 0.26 },
    { midi: 76, dur: 0.8, wave: 'square', gain: 0.26 },

    { midi: 74, dur: 1.2, wave: 'square', gain: 0.28 },
    null,
    { midi: 70, dur: 0.8, wave: 'square', gain: 0.26 },
    { midi: 74, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 77, dur: 1.2, wave: 'square', gain: 0.28 },
    null,
    { midi: 76, dur: 0.8, wave: 'square', gain: 0.26 },
    { midi: 73, dur: 0.8, wave: 'square', gain: 0.28 },

    { midi: 74, dur: 0.8, wave: 'square', gain: 0.3 },
    { midi: 77, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 81, dur: 0.8, wave: 'square', gain: 0.3 },
    { midi: 86, dur: 1.5, wave: 'square', gain: 0.32 },
    null,
    { midi: 84, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 82, dur: 0.8, wave: 'square', gain: 0.28 },
    { midi: 81, dur: 0.8, wave: 'square', gain: 0.28 },

    { midi: 79, dur: 0.9, wave: 'square', gain: 0.28 },
    { midi: 77, dur: 0.9, wave: 'square', gain: 0.28 },
    { midi: 76, dur: 0.9, wave: 'square', gain: 0.28 },
    { midi: 74, dur: 0.9, wave: 'square', gain: 0.28 },
    { midi: 73, dur: 1.4, wave: 'sawtooth', gain: 0.22 },
    null,
    { midi: 69, dur: 0.8, wave: 'square', gain: 0.26 },
    { midi: 73, dur: 0.8, wave: 'square', gain: 0.26 },
  ],
  bass: [
    // Driving octave bass pulse
    { midi: 38, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 50, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 38, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 50, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 38, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 50, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 41, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 43, dur: 0.7, wave: 'sawtooth', gain: 0.34 },

    { midi: 46, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 58, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 46, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 58, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 45, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 57, dur: 0.7, wave: 'triangle', gain: 0.42 },
    { midi: 45, dur: 0.7, wave: 'sawtooth', gain: 0.34 },
    { midi: 52, dur: 0.7, wave: 'triangle', gain: 0.42 },

    { midi: 38, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 50, dur: 0.7, wave: 'triangle', gain: 0.44 },
    { midi: 38, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 50, dur: 0.7, wave: 'triangle', gain: 0.44 },
    { midi: 43, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 55, dur: 0.7, wave: 'triangle', gain: 0.44 },
    { midi: 43, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 55, dur: 0.7, wave: 'triangle', gain: 0.44 },

    { midi: 46, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 58, dur: 0.7, wave: 'triangle', gain: 0.44 },
    { midi: 45, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 57, dur: 0.7, wave: 'triangle', gain: 0.44 },
    { midi: 45, dur: 0.7, wave: 'sawtooth', gain: 0.38 },
    { midi: 49, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 52, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
    { midi: 55, dur: 0.7, wave: 'sawtooth', gain: 0.36 },
  ],
  perc: [
    'kick', 'hat', 'snare', 'hat', 'kick', 'kick', 'snare', 'hat',
    'kick', 'hat', 'snare', 'hat', 'kick', 'hat', 'snare', 'snare',
    'kick', 'hat', 'snare', 'hat', 'kick', 'kick', 'snare', 'hat',
    'kick', 'hat', 'snare', 'hat', 'kick', 'snare', 'kick', 'snare',
  ],
};

// 4. Shop: playful quirky Balatro-like waltz bounce (3/4 feel, 24 steps = 4 bars of 6 eighth-notes), 124 BPM
const SHOP_PATTERN: PatternSpec = {
  bpm: 124,
  stepsPerBeat: 2,
  length: 24,
  lead: [
    // Bar 1 (Eb major quirky bounce)
    { midi: 75, dur: 1.3, wave: 'triangle', gain: 0.42 }, null,
    { midi: 79, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 78, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 79, dur: 1.2, wave: 'triangle', gain: 0.4 }, null,
    // Bar 2 (Cm7 chromatic wink)
    { midi: 72, dur: 1.3, wave: 'triangle', gain: 0.42 }, null,
    { midi: 75, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 74, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 75, dur: 1.2, wave: 'triangle', gain: 0.4 }, null,
    // Bar 3 (Fm7 playful climb)
    { midi: 77, dur: 1.2, wave: 'triangle', gain: 0.42 }, null,
    { midi: 80, dur: 0.9, wave: 'square', gain: 0.22 },
    { midi: 79, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 77, dur: 1.0, wave: 'triangle', gain: 0.38 },
    { midi: 75, dur: 0.8, wave: 'square', gain: 0.2 },
    // Bar 4 (Bb7 turnaround)
    { midi: 74, dur: 1.4, wave: 'triangle', gain: 0.42 }, null,
    { midi: 70, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 74, dur: 0.9, wave: 'square', gain: 0.2 },
    { midi: 77, dur: 1.2, wave: 'triangle', gain: 0.38 }, null,
  ],
  bass: [
    // Classic 3/4 oom-pah-pah
    { midi: 51, dur: 1.5, wave: 'triangle', gain: 0.56 }, null,
    { midi: 58, dur: 0.8, wave: 'sine', gain: 0.36 }, null,
    { midi: 58, dur: 0.8, wave: 'sine', gain: 0.32 }, null,

    { midi: 48, dur: 1.5, wave: 'triangle', gain: 0.56 }, null,
    { midi: 55, dur: 0.8, wave: 'sine', gain: 0.36 }, null,
    { midi: 55, dur: 0.8, wave: 'sine', gain: 0.32 }, null,

    { midi: 41, dur: 1.5, wave: 'triangle', gain: 0.56 }, null,
    { midi: 53, dur: 0.8, wave: 'sine', gain: 0.36 }, null,
    { midi: 53, dur: 0.8, wave: 'sine', gain: 0.32 }, null,

    { midi: 46, dur: 1.5, wave: 'triangle', gain: 0.56 }, null,
    { midi: 53, dur: 0.8, wave: 'sine', gain: 0.36 }, null,
    { midi: 50, dur: 0.8, wave: 'sine', gain: 0.34 }, null,
  ],
  chord: [
    null, null, [63, 67, 70], null, [63, 67, 70], null,
    null, null, [60, 63, 67], null, [60, 63, 67], null,
    null, null, [60, 65, 68], null, [60, 65, 68], null,
    null, null, [62, 65, 68], null, [62, 65, 68], null,
  ],
  perc: [
    'kick', null, 'hat', null, 'hat', null,
    'kick', null, 'hat', null, 'hat', null,
    'kick', null, 'hat', null, 'hat', null,
    'kick', null, 'hat', null, 'snare', null,
  ],
};

const PATTERNS: Record<Exclude<MusicMode, 'off'>, PatternSpec> = {
  title: TITLE_PATTERN,
  fishing: FISHING_PATTERN,
  boss: BOSS_PATTERN,
  shop: SHOP_PATTERN,
};

function loadMutedPreference(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMutedPreference(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

class BaitoMusicEngine implements MusicAPI {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private mode: MusicMode = 'off';
  private muted: boolean = loadMutedPreference();
  private timerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted || this.mode === 'off' ? 0 : MASTER_VOLUME;
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      return ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.15);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private rampMaster(target: number, durationSec: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const param = this.masterGain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + durationSec);
  }

  private startScheduler(): void {
    if (this.timerId !== null || typeof window === 'undefined') return;
    const ctx = this.ctx;
    if (!ctx || this.mode === 'off' || this.muted) return;

    this.nextStepTime = ctx.currentTime + 0.04;
    this.timerId = window.setInterval(() => this.tick(), LOOKAHEAD_MS);
  }

  private stopScheduler(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private tick(): void {
    if (!this.ctx || !this.masterGain || this.mode === 'off' || this.muted) {
      this.stopScheduler();
      return;
    }
    if (this.ctx.state !== 'running') return;

    const pattern = PATTERNS[this.mode];
    const stepDur = 60 / pattern.bpm / pattern.stepsPerBeat;

    // Catch up cleanly if the tab was backgrounded
    if (this.nextStepTime < this.ctx.currentTime - 0.3) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    while (this.nextStepTime < this.ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      const idx = this.currentStep % pattern.length;
      const swingOffset =
        pattern.swing && idx % 2 === 1 ? stepDur * pattern.swing : 0;
      const when = this.nextStepTime + swingOffset;

      this.scheduleStep(pattern, idx, when, stepDur);

      this.nextStepTime += stepDur;
      this.currentStep = (this.currentStep + 1) % pattern.length;
    }
  }

  private scheduleStep(
    pattern: PatternSpec,
    stepIdx: number,
    when: number,
    stepDur: number,
  ): void {
    const leadNote = pattern.lead[stepIdx];
    if (leadNote) {
      this.playTone(
        leadNote.midi,
        when,
        leadNote.dur * stepDur,
        leadNote.wave ?? 'triangle',
        leadNote.gain ?? 0.3,
        leadNote.detune ?? 0,
      );
    }

    const bassNote = pattern.bass[stepIdx];
    if (bassNote) {
      this.playTone(
        bassNote.midi,
        when,
        bassNote.dur * stepDur,
        bassNote.wave ?? 'triangle',
        bassNote.gain ?? 0.45,
        bassNote.detune ?? 0,
      );
    }

    const chord = pattern.chord?.[stepIdx];
    if (chord) {
      const chordDur = this.mode === 'title' ? stepDur * 6.8 : stepDur * 1.15;
      const chordGain = this.mode === 'title' ? 0.1 : 0.08;
      for (const midi of chord) {
        this.playTone(midi, when, chordDur, 'sine', chordGain, 0);
      }
    }

    const perc = pattern.perc?.[stepIdx];
    if (perc) {
      this.playPerc(perc, when);
    }
  }

  private playTone(
    midi: number,
    startTime: number,
    duration: number,
    wave: WaveKind,
    peakGain: number,
    detune: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(midi), startTime);
    if (detune !== 0) {
      osc.detune.setValueAtTime(detune, startTime);
    }

    const attack = wave === 'sine' ? 0.025 : 0.008;
    const safeDur = Math.max(0.04, duration);
    const releaseStart = startTime + Math.max(attack + 0.01, safeDur * 0.72);
    const endTime = startTime + safeDur + 0.02;

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + attack);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.65, releaseStart);
    env.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(endTime + 0.01);
  }

  private playPerc(kind: 'kick' | 'hat' | 'snare', startTime: number): void {
    if (!this.ctx || !this.masterGain) return;

    if (kind === 'kick') {
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, startTime);
      osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.09);

      env.gain.setValueAtTime(0.45, startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.11);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + 0.12);
      return;
    }

    if (!this.noiseBuffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    if (kind === 'hat') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(6500, startTime);
      env.gain.setValueAtTime(0.11, startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.035);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      src.start(startTime);
      src.stop(startTime + 0.04);
    } else {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1900, startTime);
      filter.Q.setValueAtTime(1.1, startTime);
      env.gain.setValueAtTime(0.22, startTime);
      env.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.095);
      src.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);
      src.start(startTime);
      src.stop(startTime + 0.1);
    }
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (this.mode !== 'off' && !this.muted) {
            this.rampMaster(MASTER_VOLUME, 0.12);
            this.startScheduler();
          }
        })
        .catch(() => {});
    } else if (this.mode !== 'off' && !this.muted) {
      this.rampMaster(MASTER_VOLUME, 0.12);
      this.startScheduler();
    }
  }

  setMode(mode: MusicMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.currentStep = 0;

    if (mode === 'off') {
      this.rampMaster(0, 0.2);
      this.stopScheduler();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.muted) {
      this.rampMaster(0, 0.06);
      this.stopScheduler();
      return;
    }

    this.rampMaster(MASTER_VOLUME, 0.16);
    if (ctx.state === 'running') {
      this.nextStepTime = ctx.currentTime + 0.05;
      this.startScheduler();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    saveMutedPreference(muted);

    if (muted) {
      this.rampMaster(0, 0.1);
      this.stopScheduler();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || this.mode === 'off') return;

    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => {
          if (!this.muted && this.mode !== 'off') {
            this.rampMaster(MASTER_VOLUME, 0.12);
            this.startScheduler();
          }
        })
        .catch(() => {});
    } else {
      this.rampMaster(MASTER_VOLUME, 0.12);
      this.startScheduler();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }
}

export const music: MusicAPI = new BaitoMusicEngine();
