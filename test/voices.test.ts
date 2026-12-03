import { describe, expect, it } from 'vitest';
import { CUE_SEC, VOICES } from '../src/audio/voices';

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
