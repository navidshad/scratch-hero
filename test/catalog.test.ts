import { describe, expect, it } from 'vitest';
import { EXERCISES, SCRATCH_TYPES } from '../src/music/catalog';
import { notateBar } from '../src/music/notation';
import { buildLoop, cleanBar, loopSeconds, loopStrokes } from '../src/music/patterns';

describe('catalog', () => {
  it('has unique ids and known scratch types', () => {
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length);
    for (const e of EXERCISES) expect(SCRATCH_TYPES.find((t) => t.id === e.scratchId)?.playable).toBe(true);
  });

  for (const e of EXERCISES) {
    it(`${e.id}: every move really moves and the loop ends back at 0`, () => {
      e.bars.forEach((b) => expect(() => cleanBar(b)).not.toThrow());
      const s = buildLoop(e.bars, e.bpm);
      expect(s.length).toBeGreaterThan(0);
      for (const st of s) {
        expect(Math.abs(st.x1 - st.x0)).toBeGreaterThan(0.2);
        expect(st.t1).toBeGreaterThan(st.t0);
      }
      expect(s[s.length - 1].x1).toBeCloseTo(0);
      expect(s[s.length - 1].t1).toBeLessThanOrEqual(loopSeconds(e.bars, e.bpm) + 1e-9);
    });

    it(`${e.id}: notation covers the whole bar`, () => {
      for (const b of e.bars) {
        const syms = notateBar(b);
        expect(syms.reduce((a, s) => a + s.len, 0)).toBe(cleanBar(b).length);
      }
    });
  }
});

describe('notateBar', () => {
  it('quarter notes and a quarter rest', () => {
    const s = notateBar('F... B... F... -...');
    expect(s.map((x) => [x.kind, x.value])).toEqual([
      ['note', 1],
      ['note', 1],
      ['note', 1],
      ['rest', 1],
    ]);
    expect(s.map((x) => x.move)).toEqual([0, 1, 2, undefined]);
  });

  it('a note across a beat line is tied', () => {
    const s = notateBar('F.B. ..F. b... F.b.');
    // B starts on & of 1 and lasts 4 steps → eighth tied to eighth
    expect(s[1]).toMatchObject({ kind: 'note', value: 0.5, tie: true, move: 1 });
    expect(s[2]).toMatchObject({ kind: 'note', value: 0.5, tie: false, move: null });
  });

  it('half and whole notes on strong beats', () => {
    expect(notateBar('F....... B.......').map((x) => x.value)).toEqual([2, 2]);
    expect(notateBar('F...............').map((x) => x.value)).toEqual([4]);
  });

  it('triplets', () => {
    const s = notateBar('FBF BFB FBF BFB');
    expect(s).toHaveLength(12);
    expect(s.every((x) => x.triplet && x.value === 0.5)).toBe(true);
  });
});

describe('loopStrokes', () => {
  it('shifts a loop by whole loops', () => {
    const l = buildLoop(['F.B. F.B. F.B. F.B.'], 120);
    const n2 = loopStrokes(l, 2, 2);
    expect(n2[0].t0).toBeCloseTo(4);
  });
});
