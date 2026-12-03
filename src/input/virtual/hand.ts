import type { Stroke } from '../../music/patterns';

/**
 * The virtual player's hand: where it holds the record and the fader at any
 * moment of a rhythm. Numbers follow measurements of real DJs (Hansen,
 * "The basics of scratching", 2002; Hansen, Fabiani & Bresin 2009):
 *
 * - One move of a baby scratch takes about 0.2 s (a push and a pull ≈ 0.4 s,
 *   two 16ths at 75 BPM). A note that lasts longer is not one long slow
 *   move: the hand moves quickly on the beat, then holds the record still.
 * - The hand speeds up from rest and slows down to turn, which gives the
 *   scratch its glide in pitch. Here that is a minimum-jerk curve, the
 *   standard model of a smooth, quick human reach.
 * - A move away from the body (push) is a little faster than one towards it.
 * - A move spans about 90°, which is one stroke here (STROKE_TURNS).
 */

/** How the hand plays one kind of scratch. */
export interface HandStyle {
  /** Longest a push may take (s). Longer notes move this fast, then hold. */
  moveSec: number;
}

/**
 * A tear is two moves the same way with a short stop between (buildLoop
 * gives the first of them one step). The hand keeps at least this long (s)
 * for the stop, so the two parts are heard, and read, as two.
 */
const TEAR_STOP = 0.08;

/** A pull takes this much longer than a push (moving towards the body is slower). */
const PULL_SLOWER = 1.15;

const QUICK: HandStyle = { moveSec: 0.2 };

/** The hand for each scratch type (by its id in music/catalog.ts). */
export function handStyle(scratchId: string): HandStyle {
  switch (scratchId) {
    case 'drag':
      return { moveSec: Infinity }; // a drag *is* the slow move over the whole note
    case 'stab':
      return { moveSec: 0.08 }; // very fast and short
    default:
      return QUICK;
  }
}

/** Minimum-jerk reach: 0 → 1, starting and ending at rest, fastest in the middle. */
export function minJerk(u: number): number {
  const x = Math.min(1, Math.max(0, u));
  return x * x * x * (10 - 15 * x + 6 * x * x);
}

export interface Hand {
  /** Record position, in strokes (0 = the cue). */
  pos: number;
  /** Fader, 0 closed .. 1 open. */
  fader: number;
  /** On the record while moving it. */
  touch: boolean;
}

/** Where the hand is at song time `t`. */
export function handAt(strokes: Stroke[], t: number, style: HandStyle = QUICK): Hand {
  let s: Stroke | null = null;
  for (const st of strokes) {
    if (st.t0 > t) break;
    s = st;
  }
  if (!s) return { pos: 0, fader: 0, touch: false };
  const next = strokes[strokes.indexOf(s) + 1];
  let room = s.t1 - s.t0;
  if (next && next.dir === s.dir) room = Math.max(0.4 * room, room - TEAR_STOP);
  const dur = Math.min(room, style.moveSec * (s.dir < 0 ? PULL_SLOWER : 1));
  const u = (t - s.t0) / dur;
  return { pos: s.x0 + (s.x1 - s.x0) * minJerk(u), fader: s.sound ? 1 : 0, touch: u < 1 };
}
