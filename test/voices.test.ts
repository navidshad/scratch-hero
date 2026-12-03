import { describe, expect, it } from 'vitest';
import { CUE_SEC, slipNeedle, VOICES } from '../src/audio/voices';

describe('jog sounds', () => {
  // High enough that every filter in voices.ts is below Nyquist (Fresh has one at 5 kHz).
  const sr = 22050;
  for (const v of VOICES) {
    it(`${v.name}: silent at the cue, then a sound peaking at 1`, () => {
      const d = v.make(sr);
      const cue = Math.floor(sr * CUE_SEC);
      expect(d.slice(0, cue).every((x) => x === 0)).toBe(true);
      const peak = d.slice(cue).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
      expect(peak).toBeCloseTo(1);
      expect(d.every(Number.isFinite)).toBe(true);
    });
  }
});

describe('slipNeedle', () => {
  it('follows the record while on the sound', () => {
    expect(slipNeedle(0.3, 0, -0.1, 1)).toEqual({ at: 0.3, slip: 0 });
  });
  it('slips at the start, so the next push starts the sound at once', () => {
    let n = slipNeedle(-5, 0, -0.1, 1); // pulled far back
    expect(n.at).toBe(-0.1);
    n = slipNeedle(-5 + 0.2, n.slip, -0.1, 1); // then a small push
    expect(n.at).toBeCloseTo(0.1);
  });
  it('slips at the end too', () => {
    const n = slipNeedle(3, 0, -0.1, 1);
    expect(n.at).toBe(1);
    expect(slipNeedle(2.5, n.slip, -0.1, 1).at).toBeCloseTo(0.5);
  });
  it('drift over a long session never leaves the sound', () => {
    let slip = 0;
    let pos = 0;
    for (let k = 0; k < 2000; k++) {
      pos += k % 2 ? -0.27 : 0.25; // pulls a little longer than pushes
      const n = slipNeedle(pos, slip, -0.1, 1);
      slip = n.slip;
      expect(n.at).toBeGreaterThanOrEqual(-0.1);
      expect(n.at).toBeLessThanOrEqual(1);
    }
    expect(pos).toBeLessThan(-15); // the record itself drifted far
  });
});
