import { describe, expect, it } from 'vitest';
import { prepare } from '../src/audio/custom-voice';
import { mipLevels } from '../src/audio/mip';
import { CUE_SEC, VOICES } from '../src/audio/voices';

const sr = 48000;
const sine = (hz: number, sec = 0.5) => Float32Array.from({ length: sr * sec }, (_, i) => Math.sin((2 * Math.PI * hz * i) / sr));
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);

describe('anti-aliasing copies', () => {
  const lv = (hz: number) => mipLevels(sine(hz), sr).map((l) => rms(l.subarray(2000, -2000)));

  it('keep low sounds in every copy', () => {
    for (const r of lv(200)) expect(r).toBeGreaterThan(0.68);
  });

  it('take treble out of the darker copies', () => {
    const r = lv(9000); // above level 2's cutoff (0.45 × 48k / 4 = 5.4 kHz)
    expect(r[0]).toBeGreaterThan(0.68);
    expect(r[2]).toBeLessThan(0.1);
    expect(r[3]).toBeLessThan(0.01);
  });
});

describe('your own sound', () => {
  /** Enough of an AudioBuffer for prepare(). */
  const buffer = (chans: Float32Array[]) =>
    ({ sampleRate: sr, length: chans[0].length, numberOfChannels: chans.length, getChannelData: (c: number) => chans[c] }) as AudioBuffer;

  it('is cued: silence, then the sound right where it starts, at full level', () => {
    const x = new Float32Array(sr); // 0.5 s of quiet, then a tone at 0.3
    x.set(sine(300).map((v) => v * 0.3), sr / 2);
    const d = prepare(buffer([x, x]));
    const cue = Math.floor(sr * CUE_SEC);
    expect(d.slice(0, cue).every((v) => v === 0)).toBe(true);
    // the tone starts within a few ms of the cue (not 0.5 s later)
    const first = d.findIndex((v, i) => i >= cue && Math.abs(v) > 0.1);
    expect((first - cue) / sr).toBeLessThan(0.01);
    expect(Math.max(...d.subarray(cue, cue + sr / 10))).toBeCloseTo(1, 1);
  });

  it('refuses silence', () => {
    expect(() => prepare(buffer([new Float32Array(1000)]))).toThrow();
  });
});

describe('making the sounds', () => {
  it('is quick enough to do on the spot', () => {
    for (const v of VOICES) {
      const t0 = performance.now();
      v.make(sr);
      expect(performance.now() - t0, v.name).toBeLessThan(800);
    }
  });
});
