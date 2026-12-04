import { describe, expect, it } from 'vitest';
import type { Sample } from '../src/input/types';
import { buildLoop, buildStrokes, loopSeconds, loopStrokes, type Stroke } from '../src/music/patterns';
import { judge, MATCH_WINDOW, PERFECT_MS, Scorer } from '../src/game/scoring';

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

/** A planned hand move: start time (s), direction, length (s), size (strokes). */
type Hand = { t: number; dir: 1 | -1; dur: number; amp: number };

/** Play the given hand moves against `bars` (one loop, repeated `loops` times) and score them. */
function perform(bars: string[], bpm: number, hands: Hand[], loops = 1) {
  const loop = buildLoop(bars, bpm);
  const L = loopSeconds(bars, bpm);
  const strokes: Stroke[] = [];
  const samples: Sample[] = [];
  const sc = new Scorer(strokes, samples);
  for (let n = 0; n < loops; n++) sc.add(loopStrokes(loop, L, n));
  const end = L * loops + 0.6;
  for (let t = -0.2; t <= end; t += 0.004) {
    let pos = 0;
    for (const h of hands) if (t > h.t) pos += h.dir * h.amp * Math.min(1, (t - h.t) / h.dur);
    const s = { t, pos, fader: 1 };
    samples.push(s);
    sc.feed(s);
    sc.update(t);
  }
  return { sc, strokes };
}

describe('judge', () => {
  const edge = MATCH_WINDOW * 1000;

  it('is perfect up to 35 ms, early or late', () => {
    expect(PERFECT_MS).toBe(35);
    for (const d of [0, 35, -35]) expect(judge(d), `${d} ms`).toBe('perfect');
  });

  it('is good from there to the edge of the match window', () => {
    for (const d of [36, -36, edge, -edge]) expect(judge(d), `${d} ms`).toBe('good');
  });

  it('is a miss beyond the match window', () => {
    for (const d of [edge + 1, -edge - 1]) expect(judge(d), `${d} ms`).toBe('miss');
  });
});

describe('Scorer', () => {
  it('gives perfect to a clean run and good to one 80 ms late', () => {
    const clean = play('F.B.', 90, 0, () => 1).summary();
    expect(clean.perfect).toBe(clean.total);
    expect(clean.accuracy).toBe(100);
    const late = play('F.B.', 90, 0.08, () => 1).summary();
    expect(late.good).toBe(late.total);
  });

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

  describe('direction', () => {
    // Tear 1 at 85 BPM: push, push, pull on 1, the & of 1, and 2 (eighths are 353 ms apart).
    const bars = ['F.F. B... F.F. B...'];
    const bpm = 85;
    const e8 = 30 / bpm;
    const notes = [0, 1, 2, 4, 5, 6].map((k) => k * e8);

    it('a push where a pull is due is wrong, even with the hand coming back between pushes', () => {
      // Push on every note; bring the record back halfway to the next note.
      const hands: Hand[] = notes.flatMap((t) => [
        { t, dir: 1 as const, dur: 0.06, amp: 0.25 },
        { t: t + e8 / 2, dir: -1 as const, dur: 0.06, amp: 0.25 },
      ]);
      const { sc, strokes } = perform(bars, bpm, hands);
      strokes.forEach((st, i) => {
        if (st.dir === -1) expect(sc.results[i].judgement, `pull note ${i}`).toBe('miss');
        else expect(sc.results[i].judgement, `push note ${i}`).not.toBe('miss');
      });
    });

    it('a push where a pull is due is wrong when the hand keeps pushing (no return)', () => {
      const hands: Hand[] = notes.map((t) => ({ t, dir: 1, dur: 0.06, amp: 0.25 }));
      const { sc, strokes } = perform(bars, bpm, hands);
      strokes.forEach((st, i) => {
        if (st.dir === -1) expect(sc.results[i].judgement, `pull note ${i}`).toBe('miss');
      });
    });

    it('the right moves still all count, also when a little early or late', () => {
      const offs = [0, -0.06, 0.05, 0.08, -0.1, 0.03];
      const hands: Hand[] = [0, 1, 2, 3, 4, 5].map((i) => ({
        t: notes[i] + offs[i],
        dir: [1, 1, -1, 1, 1, -1][i] as 1 | -1,
        dur: 0.1,
        amp: 0.2,
      }));
      const { sc } = perform(bars, bpm, hands);
      expect(sc.results.map((r) => r.judgement)).not.toContain('miss');
    });
  });

  it('after a pause, where the record ended up is not a move (resync)', () => {
    const strokes = buildStrokes('F.B.', 1, 60); // push at 0, pull at 0.5, ...
    const samples: Sample[] = [];
    const sc = new Scorer(strokes, samples);
    const feed = (t: number, pos: number) => {
      const s = { t, pos, fader: 1 };
      samples.push(s);
      sc.feed(s);
    };
    feed(-0.2, 0);
    // Paused; the hand turned the jog a lot meanwhile. The first sample after
    // resuming lands right on the push note's time.
    const s = { t: 0, pos: 2, fader: 1 };
    samples.push(s);
    sc.resync(s);
    for (let t = 0.004; t < 0.4; t += 0.004) feed(t, 2);
    sc.update(0.45);
    expect(sc.results[0].judgement).toBe('miss');
    expect(sc.results[0].deltaMs).toBeNull();
  });
});
