import { describe, expect, it } from 'vitest';
import type { Sample } from '../src/input/types';
import { buildStrokes } from '../src/music/patterns';
import { Scorer } from '../src/game/scoring';

/** Simulate a player following the target, shifted by `offset` seconds. */
function play(beat: string, bpm: number, offset: number, faderFor: (sound: boolean) => number) {
  const strokes = buildStrokes(beat, 1, bpm);
  const samples: Sample[] = [];
  const sc = new Scorer(strokes, samples);
  const end = strokes[strokes.length - 1].t1 + 0.3;
  let pos = 0;
  for (let t = -0.2; t <= end; t += 0.005) {
    const tt = t - offset;
    const st = strokes.find((s) => tt >= s.t0 && tt < s.t1);
    // Between moves the record holds where it is.
    if (st) pos = st.x0 + ((tt - st.t0) / (st.t1 - st.t0)) * (st.x1 - st.x0);
    const s = { t, pos, fader: st ? faderFor(st.sound) : 0 };
    samples.push(s);
    sc.feed(s);
    sc.update(t);
  }
  return sc;
}

describe('Scorer', () => {
  it('matches every stroke of a clean Baby run', () => {
    const sc = play('F.B.', 90, 0, () => 1);
    expect(sc.results.every((r) => r.deltaMs !== null)).toBe(true);
    expect(sc.results.every((r) => Math.abs(r.deltaMs!) <= 15)).toBe(true);
  });

  it('measures a constant late offset', () => {
    const sc = play('F.B.', 90, 0.04, () => 1);
    const ds = sc.results.map((r) => r.deltaMs!);
    expect(Math.min(...ds)).toBeGreaterThanOrEqual(25);
    expect(Math.max(...ds)).toBeLessThanOrEqual(55);
  });

  it('marks strokes as missed when the record never moves', () => {
    const strokes = buildStrokes('F.B.', 1, 90);
    const sc = new Scorer(strokes, []);
    sc.update(10);
    expect(sc.summary().miss).toBe(strokes.length);
    expect(sc.summary().accuracy).toBe(0);
  });

  it('scores the fader: open on sound, closed on silent', () => {
    const good = play('F.b.', 90, 0, (sound) => (sound ? 1 : 0)).summary();
    expect(good.faderPct).toBeGreaterThan(95);
    const leaky = play('F.b.', 90, 0, () => 1).summary();
    expect(leaky.leakySilent).toBe(4);
  });

  it('sees the pause in a Tear as two pushes', () => {
    const sc = play('F.Fb', 90, 0, (s) => (s ? 1 : 0));
    expect(sc.results.filter((r) => r.deltaMs !== null).length).toBe(sc.results.length);
  });
});
