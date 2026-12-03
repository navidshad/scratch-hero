import { describe, expect, it } from 'vitest';
import type { Sample } from '../src/input/types';
import { buildStrokes } from '../src/music/patterns';
import { Scorer } from '../src/game/scoring';

/** Simulate a player following the target, shifted by `offset` seconds. */
/** `size` scales every move (the player picks how far to turn); `drift` adds strokes per second of creep. */
function play(beat: string, bpm: number, offset: number, faderFor: (sound: boolean) => number, size = 1, drift = 0) {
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
    const s = { t, pos: pos * size + drift * Math.max(0, t), fader: st ? faderFor(st.sound) : 0 };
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

  it('scores small moves the same as full ones: only timing and direction count', () => {
    const sc = play('F.B.', 90, 0, () => 1, 0.15);
    // A very slow first push from rest is seen a little late (it has to pass EPS first).
    expect(sc.results.every((r) => r.deltaMs !== null && Math.abs(r.deltaMs) <= 30)).toBe(true);
  });

  it('keeps scoring when pushes are bigger than pulls (the record creeps forward)', () => {
    // Unclamped travel: after a few seconds the record is far past one stroke, and still scores.
    const sc = play('FBFB', 90, 0, () => 1, 0.3, 0.6);
    expect(sc.results.every((r) => r.deltaMs !== null)).toBe(true);
  });

  it('counts a note when you are already moving its way as it arrives (started early)', () => {
    // At 85 BPM each eighth move lasts 350 ms, so starting 250 ms early means still moving at each note.
    const sc = play('F.B.', 85, -0.25, () => 1, 0.3);
    expect(sc.results.every((r) => r.judgement !== 'miss')).toBe(true);
  });
});
