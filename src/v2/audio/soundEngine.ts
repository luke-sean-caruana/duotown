import type { ActId, DreadTier } from '../types/ids';

export type SoundBus = 'music' | 'ambience' | 'sfx';
export type SoundCue = 'cast' | 'bite' | 'catch' | 'parry' | 'shock' | 'ink' | 'snag' | 'snap' | 'tension' | 'win' | 'lose' | 'creak' | 'stinger'
  | 'plop' | 'notice' | 'nibble' | 'yank' | 'hunter' | 'chomp'
  | 'whoosh' | 'splash' | 'slap' | 'drag'
  | 'bell0' | 'bell1' | 'bell2' | 'bell3';
type MusicBar = readonly [root: number, third: 3 | 4, melody: readonly (number | null)[]];

interface ActScore {
  bpm: number;
  beats: 3 | 4 | 6;
  bars: readonly MusicBar[];
  lead: OscillatorType;
}

// Original motifs. Roots are MIDI pitches, melodies are semitones above
// that root plus two octaves. Each melody entry lasts one subdivision.
const scores = {
  1: { bpm: 104, beats: 6, lead: 'triangle', bars: [
    [50, 4, [0, 4, 7, 9, null, 7]], [47, 3, [3, 7, 10, 7, null, 5]],
    [43, 4, [7, 4, 0, 2, null, 4]], [45, 4, [9, 7, 4, 2, 4, null]],
  ] },
  2: { bpm: 116, beats: 4, lead: 'sine', bars: [
    [53, 4, [4, null, 9, 7]], [48, 4, [7, 4, null, 11]],
    [50, 3, [12, 10, 7, null]], [46, 4, [7, null, 4, 9]],
  ] },
  3: { bpm: 110, beats: 6, lead: 'triangle', bars: [
    [45, 3, [0, 7, 3, null, 7, 10]], [41, 4, [4, 7, 12, null, 11, 7]],
    [48, 4, [7, null, 4, 2, 7, 4]], [40, 4, [7, 8, 7, 4, null, 1]],
  ] },
  4: { bpm: 86, beats: 3, lead: 'sine', bars: [
    [47, 3, [7, null, 11]], [43, 4, [6, 7, null]],
    [40, 3, [10, null, 3]], [42, 4, [8, 7, null]],
  ] },
  5: { bpm: 69, beats: 4, lead: 'triangle', bars: [
    [38, 3, [1, null, 6, null]], [39, 3, [7, null, 1, 3]],
    [35, 3, [6, null, 10, null]], [33, 3, [7, 1, null, null]],
  ] },
} as const satisfies Record<ActId, ActScore>;

const baseGain: Record<SoundBus, number> = { music: 0.38, ambience: 0.29, sfx: 0.58 };
const muteKeys: Record<SoundBus | 'master', string> = {
  master: 'baitro_master_muted_v2',
  music: 'baitro_bgm_muted_v1',
  sfx: 'baitro_muted_v1',
  ambience: 'baitro_ambience_muted_v2',
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const minimum = 0.0001;

function readMute(bus: SoundBus | 'master'): boolean {
  try {
    return window.localStorage.getItem(muteKeys[bus]) === '1';
  } catch {
    return false;
  }
}

interface AudioGraph {
  context: AudioContext;
  master: GainNode;
  buses: Record<SoundBus, GainNode>;
  duck: GainNode;
  sea: GainNode;
  drone: GainNode;
  wind: BiquadFilterNode;
  noise: AudioBuffer;
}

function gainTo(param: AudioParam, time: number, value: number, speed = 0.08) {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, speed);
}

export class V2SoundEngine {
  private graph: AudioGraph | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private active = false;
  private generation = 0;
  private muted = { master: readMute('master'), music: readMute('music'), ambience: readMute('ambience'), sfx: readMute('sfx') };
  private act: ActId = 1;
  private dread: DreadTier = 0;
  private step = 0;
  private nextStep = 0;
  private tension = 0;
  private nextCreak = 0;
  private nextHeartbeat = 0;
  private musicVoices = new Set<OscillatorNode>();

  private ensureGraph(): AudioGraph | null {
    if (this.graph || typeof window === 'undefined') return this.graph;
    const AudioCtx = window.AudioContext
      ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    let context: AudioContext;
    try {
      context = new AudioCtx();
    } catch {
      return null;
    }

    const master = context.createGain();
    const duck = context.createGain();
    const compressor = context.createDynamicsCompressor();
    master.gain.value = this.muted.master ? 0 : 0.65;
    master.connect(compressor).connect(context.destination);
    duck.connect(master);
    const buses = {
      music: context.createGain(), ambience: context.createGain(), sfx: context.createGain(),
    };
    for (const bus of ['music', 'ambience', 'sfx'] as const) {
      buses[bus].gain.value = this.muted[bus] ? 0 : baseGain[bus];
      buses[bus].connect(bus === 'sfx' ? master : duck);
    }

    const noise = context.createBuffer(1, Math.floor(context.sampleRate * 3.5), context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const surf = context.createBufferSource();
    const wind = context.createBiquadFilter();
    const sea = context.createGain();
    wind.type = 'lowpass';
    wind.frequency.value = 580;
    sea.gain.value = 0;
    surf.buffer = noise;
    surf.loop = true;
    surf.connect(wind).connect(sea).connect(buses.ambience);
    surf.start();

    const swell = context.createOscillator();
    const swellDepth = context.createGain();
    swell.frequency.value = 0.39;
    swellDepth.gain.value = 170;
    swell.connect(swellDepth).connect(wind.frequency);
    swell.start();

    const drone = context.createGain();
    drone.gain.value = 0;
    drone.connect(buses.ambience);
    for (const [hz, weight, type] of [[43, 0.56, 'sine'], [46, 0.23, 'triangle'], [65, 0.13, 'sine']] as const) {
      const osc = context.createOscillator();
      const trim = context.createGain();
      osc.type = type;
      osc.frequency.value = hz;
      trim.gain.value = weight;
      osc.connect(trim).connect(drone);
      osc.start();
    }
    this.graph = { context, master, buses, duck, sea, drone, wind, noise };
    return this.graph;
  }

  /** Call from an input gesture. The context is shared by all three buses. */
  async start(): Promise<boolean> {
    const graph = this.ensureGraph();
    if (!graph) return false;
    const generation = this.generation;
    if (graph.context.state !== 'running') {
      try {
        await graph.context.resume();
      } catch {
        return false;
      }
    }
    if (generation !== this.generation || graph.context.state !== 'running') return false;
    this.active = true;
    if (this.timer === null) {
      this.nextStep = graph.context.currentTime + 0.025;
      this.nextCreak = graph.context.currentTime;
      this.nextHeartbeat = graph.context.currentTime;
      this.timer = setInterval(() => this.schedule(), 26);
    }
    this.updateAmbience();
    this.schedule();
    return true;
  }

  stop(): void {
    this.generation++;
    this.active = false;
    this.step = 0;
    this.tension = 0;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.stopMusic();
    this.updateAmbience();
  }

  async dispose(): Promise<void> {
    this.stop();
    const graph = this.graph;
    this.graph = null;
    if (graph && graph.context.state !== 'closed') await graph.context.close();
  }

  setScene(act: ActId, dread: DreadTier): void {
    if (this.act !== act) {
      this.stopMusic();
      this.nextStep = this.graph ? this.graph.context.currentTime + 0.035 : 0;
      this.step = 0;
      // Only a change heard mid-session is announced; loading before audio starts is silent.
      if (this.active && this.graph?.context.state === 'running') this.nextStep += this.actStinger(act, this.nextStep);
    }
    this.act = act;
    this.dread = dread;
    this.updateAmbience();
  }

  /** Plays the act's first bar alone on its lead voice and returns its length in seconds. */
  private actStinger(act: ActId, when: number): number {
    const score = scores[act];
    const subdivision = 60 / score.bpm / (score.beats === 6 ? 2 : 1);
    const [root, , melody] = score.bars[0];
    // Act V remembers the motif wrong: backwards and a third of a semitone flat.
    const notes = act === 5 ? [...melody].reverse() : melody;
    const detune = act === 5 ? 2 ** (-35 / 1200) : 1;
    notes.forEach((note, i) => {
      if (note === null) return;
      this.tone('music', score.lead, frequency(root + note + 24) * detune, when + i * subdivision, subdivision * 1.3, 0.18);
    });
    return score.beats * subdivision;
  }

  setTension(tension: number): void {
    this.tension = clamp(tension);
  }

  setMuted(muted: boolean, bus: SoundBus | 'master' = 'master'): void {
    this.muted[bus] = muted;
    try {
      window.localStorage.setItem(muteKeys[bus], muted ? '1' : '0');
    } catch {
      // Storage is optional when the game runs in a restricted iframe.
    }
    if (!this.graph) return;
    const { context, master, buses } = this.graph;
    const gain = bus === 'master' ? master.gain : buses[bus].gain;
    gainTo(gain, context.currentTime, muted ? 0 : bus === 'master' ? 0.65 : baseGain[bus], 0.048);
  }

  isMuted(bus: SoundBus | 'master' = 'master'): boolean {
    return this.muted[bus];
  }

  private updateAmbience(): void {
    if (!this.graph) return;
    const { context, sea, drone, wind } = this.graph;
    const now = context.currentTime;
    const dread = this.dread / 3;
    gainTo(sea.gain, now, this.active ? (0.42 + this.act * 0.018) * (1 - dread * 0.8) : 0, 0.45);
    gainTo(drone.gain, now, this.active ? 0.14 * dread : 0, 0.45);
    gainTo(wind.frequency, now, (670 - dread * 325) + (this.act === 3 ? 250 : 0), 0.5);
  }

  private stopMusic(): void {
    for (const voice of this.musicVoices) voice.stop();
    this.musicVoices.clear();
  }

  private tone(bus: SoundBus, type: OscillatorType, hz: number, when: number, duration: number, level: number, endHz = hz) {
    if (!this.graph) return;
    const { context, buses } = this.graph;
    const voice = context.createOscillator();
    const envelope = context.createGain();
    voice.type = type;
    voice.frequency.setValueAtTime(hz, when);
    if (endHz !== hz) voice.frequency.exponentialRampToValueAtTime(endHz, when + duration);
    envelope.gain.setValueAtTime(minimum, when);
    envelope.gain.exponentialRampToValueAtTime(level, when + Math.min(0.026, duration * 0.19));
    envelope.gain.exponentialRampToValueAtTime(minimum, when + duration);
    voice.connect(envelope).connect(buses[bus]);
    if (bus === 'music') this.musicVoices.add(voice);
    voice.onended = () => {
      this.musicVoices.delete(voice);
      voice.disconnect();
      envelope.disconnect();
    };
    voice.start(when);
    voice.stop(when + duration + 0.01);
  }

  private noise(freq: number, when: number, duration: number, level: number, q = 0.8) {
    if (!this.graph) return;
    const { context, noise, buses } = this.graph;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    envelope.gain.setValueAtTime(minimum, when);
    envelope.gain.exponentialRampToValueAtTime(level, when + Math.min(0.019, duration * 0.25));
    envelope.gain.exponentialRampToValueAtTime(minimum, when + duration);
    source.connect(filter).connect(envelope).connect(buses.sfx);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(when, Math.random() * (noise.duration - duration), duration);
  }

  private schedule(): void {
    const graph = this.graph;
    if (!this.active || !graph || graph.context.state !== 'running') return;
    const now = graph.context.currentTime;
    const score = scores[this.act];
    const subdivision = 60 / score.bpm / (score.beats === 6 ? 2 : 1);
    if (this.nextStep < now) this.nextStep = now + 0.015;
    while (this.nextStep < now + 0.13) {
      const position = this.step % score.beats;
      const [root, third, melody] = score.bars[Math.floor(this.step / score.beats) % score.bars.length];
      if (position === 0 || position === 3) {
        const bass = root - 12 + (position === 3 ? 7 : 0);
        this.tone('music', 'triangle', frequency(bass), this.nextStep, subdivision * 1.65, 0.2);
      }
      if (position === 0 || (score.beats === 6 && position === 3)) {
        for (const interval of [0, third, 7]) {
          this.tone('music', 'sine', frequency(root + interval + 12), this.nextStep, subdivision * (this.act < 4 ? 0.8 : 2.8), 0.056);
        }
      }
      const note = melody[position];
      if (note !== null && note !== undefined) {
        this.tone('music', score.lead, frequency(root + note + 24), this.nextStep + (position % 2 && this.act < 4 ? 0.036 : 0), subdivision * 0.81, 0.11);
      }
      this.step = (this.step + 1) % (score.beats * score.bars.length);
      this.nextStep += subdivision;
    }
    if (this.dread === 3) this.heartbeat(now);
    if (this.tension > 0.42 && now >= this.nextCreak) {
      this.play('creak', this.tension);
      this.nextCreak = now + 1.85 - 1.32 * this.tension;
    }
  }

  /** A soft low double thump, on the ambience bus so its mute applies. */
  private heartbeat(now: number): void {
    if (this.nextHeartbeat < now) this.nextHeartbeat = now + 0.015;
    if (this.nextHeartbeat >= now + 0.13) return;
    this.tone('ambience', 'sine', 74, this.nextHeartbeat, 0.19, 0.34, 43);
    this.tone('ambience', 'sine', 64, this.nextHeartbeat + 0.27, 0.17, 0.22, 39);
    this.nextHeartbeat += 1.25;
  }

  private duck(amount: number, hold: number): void {
    if (!this.graph) return;
    const { context, duck } = this.graph;
    const now = context.currentTime;
    const gain = duck.gain;
    if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(now);
    else gain.cancelScheduledValues(now);
    gain.setTargetAtTime(1 - amount, now, 0.016);
    gain.setTargetAtTime(1, now + hold, 0.18);
  }

  play(cue: SoundCue, strength = 1): void {
    const graph = this.graph;
    if (!graph || graph.context.state !== 'running' || this.muted.master || this.muted.sfx || strength <= 0) return;
    const now = graph.context.currentTime + 0.005;
    const amp = Math.max(0.01, clamp(strength));
    const tone = (type: OscillatorType, hz: number, duration: number, level: number, endHz = hz, offset = 0) =>
      this.tone('sfx', type, hz, now + offset, duration, amp * level, endHz);
    switch (cue) {
      case 'cast':
        this.noise(1250, now, 0.23, amp * 0.22);
        tone('sine', 410, 0.24, 0.14, 120); break;
      case 'plop':
        this.noise(900, now, 0.16, amp * 0.24, 1.2);
        tone('sine', 300, 0.16, 0.16, 90); break;
      case 'whoosh':
        this.noise(1900, now, 0.3, amp * 0.3, 0.8); break;
      case 'splash':
        this.noise(900, now, 0.2 + amp * 0.25, amp * 0.34, 0.8);
        if (amp > 0.5) tone('sine', 110, 0.28, 0.24, 38); break;
      case 'slap':
        this.noise(1500, now, 0.09, amp * 0.16); break;
      case 'drag':
        tone('square', 1950 + Math.random() * 250, 0.022, 0.02, 1700); break;
      case 'notice':
        tone('triangle', 520, 0.08, 0.1, 700); break;
      case 'nibble':
        tone('square', 360, 0.05, 0.06, 300); break;
      case 'yank':
        this.noise(1500, now, 0.13, amp * 0.18); break;
      case 'hunter':
        tone('sawtooth', 88, 0.5, 0.12, 62); break;
      case 'chomp':
        this.noise(460, now, 0.2, amp * 0.34, 1.4);
        tone('sawtooth', 130, 0.18, 0.14, 52); break;
      case 'bite':
        tone('triangle', 360, 0.13, 0.18, 620);
        tone('sine', 800, 0.12, 0.14, 1160, 0.045); break;
      case 'catch':
        this.duck(0.24, 0.16);
        // Splash: a body slap, then bright spray.
        this.noise(720, now, 0.17, amp * 0.22, 1.1);
        this.noise(2400, now + 0.035, 0.13, amp * 0.09, 0.7);
        for (const [i, note] of [69, 73, 76].entries()) {
          tone('triangle', frequency(note), 0.24, 0.15, frequency(note), i * 0.065);
        }
        break;
      case 'parry':
        this.duck(0.42, 0.12);
        tone('triangle', 720, 0.18, 0.2, 1310);
        tone('sine', 1397, 0.26, 0.19, 1397, 0.04);
        this.noise(2600, now, 0.13, amp * 0.14); break;
      case 'shock':
        this.duck(0.55, 0.23);
        for (let i = 0; i < 3; i++) {
          this.noise(1950 + i * 800, now + i * 0.043, 0.059, amp * 0.31, 1.6);
          tone('sawtooth', 140 + i * 24, 0.075, 0.1, 64, i * 0.043);
        }
        break;
      case 'ink':
        this.duck(0.3, 0.19);
        this.noise(290, now, 0.3, amp * 0.29, 1.7);
        tone('sine', 130, 0.37, 0.21, 42); break;
      case 'snag':
        this.noise(620, now, 0.15, amp * 0.23, 2.8);
        tone('triangle', 190, 0.15, 0.15, 79); break;
      case 'snap':
        this.duck(0.42, 0.15);
        this.noise(2900, now, 0.1, amp * 0.44);
        tone('triangle', 420, 0.12, 0.2, 54); break;
      case 'tension':
      case 'creak':
        this.noise(430 + amp * 360, now, 0.22, amp * 0.1, 4.8);
        tone('triangle', 92 + amp * 40, 0.23, 0.065, 69); break;
      case 'lose':
        this.duck(0.55, 0.35);
        tone('triangle', 275, 0.46, 0.22, 82);
        this.noise(240, now, 0.35, amp * 0.15); break;
      case 'bell0':
      case 'bell1':
      case 'bell2':
      case 'bell3': {
        // One pitch per choir bell, so a verse can be learned by ear.
        const hz = frequency([57, 60, 64, 67][Number(cue.slice(4))]);
        this.duck(0.35, 0.3);
        tone('triangle', hz, 0.42, 0.24, hz);
        tone('sine', hz * 2, 0.3, 0.1, hz * 2); break;
      }
      case 'win':
      case 'stinger':
        this.duck(0.7, 0.48);
        for (const [i, note] of [45, 52, 58, 57].entries()) {
          tone('triangle', frequency(note), 0.48, 0.2, frequency(note), i * 0.095);
        }
        this.noise(150, now, 0.43, amp * 0.24, 1.1); break;
    }
  }
}

export const soundEngine = new V2SoundEngine();
