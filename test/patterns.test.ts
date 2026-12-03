import { describe, expect, it } from 'vitest';
import { buildStrokes, stepSeconds } from '../src/music/patterns';

describe('buildStrokes', () => {
  it('Baby: push and pull, each half a beat, both with sound', () => {
    const s = buildStrokes('F.B.', 1, 120);
    expect(s).toHaveLength(8); // 2 per beat × 4 beats
    const step = stepSeconds(120);
    expect(s[0]).toMatchObject({ t0: 0, x0: 0, x1: 1, dir: 1, sound: true });
    expect(s[0].t1).toBeCloseTo(2 * step);
    expect(s[1]).toMatchObject({ x0: 1, x1: 0, dir: -1, sound: true });
  });

  it('Forward: pull is silent', () => {
    const [push, pull] = buildStrokes('F.b.', 1, 90);
    expect(push.sound).toBe(true);
    expect(pull.sound).toBe(false);
  });

  it('Tear: two half pushes then one full pull, back to 0', () => {
    const [a, b, c] = buildStrokes('F.Fb', 1, 90);
    expect([a.x0, a.x1, b.x1, c.x1]).toEqual([0, 0.5, 1, 0]);
  });

  it('every beat starts at position 0', () => {
    for (const beat of ['F.B.', 'F.b.', 'f.B.', 'FbFb', 'F.Fb', 'FBFB']) {
      const s = buildStrokes(beat, 2, 100);
      expect(s[s.length - 1].x1).toBeCloseTo(0);
    }
  });

  it('rejects patterns of the wrong length', () => {
    expect(() => buildStrokes('F.B', 1, 90)).toThrow();
  });
});
