import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../soundEngine';

it('keeps mute settings without browser audio', async () => {
  const engine = new SoundEngine();
  engine.setMuted(true, 'music');
  expect(engine.isMuted('music')).toBe(true);
  expect(await engine.start()).toBe(false);
  engine.setScene('coral_atoll');
  engine.play('catch');
  engine.stop();
  await engine.dispose();
});

describe('browser audio', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function audioFixture() {
    vi.useFakeTimers();
    const start = vi.fn();
    const tones: { type: string; hz: number; when: number }[] = [];
    const param = () => ({
      value: 0, cancelScheduledValues() {}, setTargetAtTime() {},
      setValueAtTime(value: number) { this.value = value; }, exponentialRampToValueAtTime() {},
    });
    const node = () => ({
      gain: param(), frequency: param(), Q: param(), type: '', stop() {},
      start(when = 0) { start(); tones.push({ type: this.type, hz: this.frequency.value, when }); },
      connect(target: unknown) { return target; },
    });
    class Context {
      state = 'suspended';
      currentTime = 0;
      sampleRate = 100;
      createGain = node;
      createOscillator = node;
      createDynamicsCompressor = node;
      createBufferSource = node;
      createBiquadFilter = node;
      createBuffer = () => ({ duration: 3.5, getChannelData: () => new Float32Array(350) });
      resume = vi.fn(async () => {});
      close = vi.fn(async () => { this.state = 'closed'; });
    }
    const context = new Context();
    vi.stubGlobal('window', { AudioContext: class { constructor() { return context; } } });
    return { engine: new SoundEngine(), context, start, tones };
  }

  const midi = (note: number) => 440 * 2 ** ((note - 69) / 12);

  it('plays catch as a rising triad over a splash', async () => {
    const { engine, context, tones } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    tones.length = 0;
    engine.play('catch');
    const triad = tones.filter((tone) => tone.type === 'triangle');
    expect(triad.map((tone) => tone.hz)).toEqual([midi(69), midi(73), midi(76)]);
    expect(triad[0].when).toBeLessThan(triad[2].when);
    expect(tones.filter((tone) => tone.type === '')).toHaveLength(2);
    await engine.dispose();
  });

  it('plays the tune of the water it is set to', async () => {
    const { engine, context, tones } = audioFixture();
    engine.setScene('tradewind_blue');
    expect(tones).toEqual([]);
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    await engine.start();
    // This one opens on a low A, the creek on a low D.
    expect(tones.map((tone) => tone.hz)).toContain(midi(33));
    tones.length = 0;
    engine.setScene('freshwater_creek');
    vi.advanceTimersByTime(26);
    expect(tones.map((tone) => tone.hz)).toContain(midi(38));
    await engine.dispose();
  });

  it('retries blocked unlocks, schedules each cue and releases the single scheduler and context', async () => {
    const { engine, context, start } = audioFixture();
    context.resume.mockRejectedValueOnce(new Error('blocked'));
    expect(await engine.start()).toBe(false);
    expect(await engine.start()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    expect(await engine.start()).toBe(true);
    expect(await engine.start()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
    for (const cue of ['cast', 'bite', 'catch', 'snag', 'snap', 'creak', 'plop', 'notice', 'nibble', 'yank', 'splash', 'slap', 'drag'] as const) {
      start.mockClear();
      engine.play(cue);
      expect(start, cue).toHaveBeenCalled();
    }
    await engine.dispose();
    await engine.dispose();
    expect(context.close).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not restart the scheduler if disposed during resume', async () => {
    const { engine, context } = audioFixture();
    context.resume.mockImplementationOnce(async () => { context.state = 'running'; });
    const pending = engine.start();
    await engine.dispose();
    expect(await pending).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
