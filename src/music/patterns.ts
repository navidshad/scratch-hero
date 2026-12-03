/**
 * Rhythm patterns. One bar is a string with one char per step:
 *   16 chars = straight 16th notes (4 steps per beat)
 *   12 chars = triplets (3 steps per beat)
 *
 *   F / B  push / pull with sound (fader open)
 *   f / b  push / pull with the fader closed (silent)
 *   .      hold: the note (or rest) before it goes on
 *   -      rest: the record stops and waits
 *
 * Spaces are ignored, so bars can be written one beat at a time: "F.B. F.B. ...".
 */

export const BEATS_PER_BAR = 4;

export interface Stroke {
  /** Song time (s) the stroke starts and ends. */
  t0: number;
  t1: number;
  /** Record position at start and end (0..1). */
  x0: number;
  x1: number;
  dir: 1 | -1;
  /** True = fader should be open (sound), false = closed. */
  sound: boolean;
}

const MOVES = 'FBfb';
export const isMove = (c: string) => MOVES.includes(c);
const isForward = (c: string) => c === 'F' || c === 'f';

/** Remove spaces and check the bar has a supported length. */
export function cleanBar(bar: string): string {
  const s = bar.replace(/\s+/g, '');
  if (s.length !== 16 && s.length !== 12) throw new Error(`a bar needs 16 or 12 steps: "${bar}"`);
  if (/[^FBfb.\-]/.test(s)) throw new Error(`unknown step in "${bar}"`);
  return s;
}

export const stepsPerBeat = (bar: string) => bar.length / BEATS_PER_BAR;

/** Seconds of one loop of `bars`. Every bar is 4 beats, whatever its grid. */
export const loopSeconds = (bars: string[], bpm: number) => (bars.length * BEATS_PER_BAR * 60) / bpm;

/** One move in a pattern, before it is placed in time. */
interface Move {
  bar: number;
  step: number;
  /** Steps until the next move or rest. */
  len: number;
  c: string;
}

function movesOf(bars: string[]): Move[] {
  const out: Move[] = [];
  bars.forEach((bar, bi) => {
    for (let i = 0; i < bar.length; i++) {
      if (!isMove(bar[i])) continue;
      let len = 1;
      while (i + len < bar.length && bar[i + len] === '.') len++;
      out.push({ bar: bi, step: i, len, c: bar[i] });
    }
  });
  return out;
}

/**
 * Turn one loop of bars into strokes. Song time 0 = start of the first bar.
 *
 * Moves are grouped in runs of the same direction (rests do not break a run).
 * A run of k pushes moves 1/k each, a run of k pulls moves back 1/k each, so
 * a Tear (two pushes, one pull) is two half pushes and one full pull, and a
 * pattern that alternates push and pull always goes 0 → 1 → 0.
 */
export function buildLoop(rawBars: string[], bpm: number): Stroke[] {
  const bars = rawBars.map(cleanBar);
  const moves = movesOf(bars);
  const beat = 60 / bpm;
  const barSec = BEATS_PER_BAR * beat;

  // run sizes
  const runSize: number[] = new Array(moves.length);
  for (let i = 0; i < moves.length; ) {
    let j = i;
    while (j < moves.length && isForward(moves[j].c) === isForward(moves[i].c)) j++;
    for (let k = i; k < j; k++) runSize[k] = j - i;
    i = j;
  }

  const strokes: Stroke[] = [];
  let x = 0;
  moves.forEach((m, i) => {
    const step = beat / stepsPerBeat(bars[m.bar]);
    const dir: 1 | -1 = isForward(m.c) ? 1 : -1;
    const x1 = Math.min(1, Math.max(0, x + dir / runSize[i]));
    const t0 = m.bar * barSec + m.step * step;
    // Two moves the same way in a row (a Tear) need a stop between them,
    // so the first one moves for one step and then holds.
    const next = moves[i + 1];
    const sameDirNext = next !== undefined && isForward(next.c) === (dir === 1);
    const moveLen = sameDirNext ? 1 : m.len;
    strokes.push({ t0, t1: t0 + moveLen * step, x0: x, x1, dir, sound: m.c === 'F' || m.c === 'B' });
    x = x1;
  });
  return strokes;
}

/** Strokes of loop number `n` (0, 1, 2 …): loop 0 shifted by n loops. */
export function loopStrokes(loop: Stroke[], loopSec: number, n: number): Stroke[] {
  const dt = n * loopSec;
  return loop.map((s) => ({ ...s, t0: s.t0 + dt, t1: s.t1 + dt }));
}

/** Old helper: one beat ("F.B.") repeated for `bars` bars. */
export function buildStrokes(beat: string, bars: number, bpm: number): Stroke[] {
  if (beat.length !== 4) throw new Error(`beat must have 4 steps: "${beat}"`);
  return buildLoop(new Array(bars).fill(beat.repeat(BEATS_PER_BAR)), bpm);
}

export const stepSeconds = (bpm: number) => 60 / bpm / 4;
