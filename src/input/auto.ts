import type { Stroke } from '../music/patterns';
import { clampPos, STROKE_TURNS, type ControlState, type InputSource } from './types';

/**
 * Where the record is within one stroke: `u` is how far through the stroke's
 * time we are (0 = start, 1 = end), the result how far through its travel the
 * record has got (0..1).
 */
export function strokeShape(u: number): number {
  // TODO(human): shape the hand's move through a stroke.
  return u;
}

/** Record position (in strokes) and fader (0..1) at song time `t`. */
export function handsAt(strokes: Stroke[], t: number): { pos: number; fader: number; dir: -1 | 0 | 1 } {
  let s: Stroke | null = null;
  for (const st of strokes) {
    if (st.t0 > t) break;
    s = st;
  }
  if (!s) return { pos: 0, fader: 0, dir: 0 };
  const u = Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0)));
  return { pos: s.x0 + (s.x1 - s.x0) * strokeShape(u), fader: s.sound ? 1 : 0, dir: u < 1 ? s.dir : 0 };
}

/**
 * The virtual player: a controller with no one at it, whose jog and fader
 * play the strokes of a rhythm by themselves. It is an input like the
 * keyboard or a MIDI controller, so everything that reads the player's
 * hands (the voice, the jog and fader views) reads it the same way.
 */
export class AutoInput implements InputSource {
  readonly kind = 'auto' as const;
  onChange: ((s: ControlState, perfMs: number) => void) | null = null;
  onPlay: (() => void) | null = null;

  /** `now` gives the song time the strokes are timed in. */
  constructor(
    private strokes: Stroke[],
    private now: () => number,
  ) {}

  state(): ControlState {
    const h = handsAt(this.strokes, this.now());
    return { recordPos: clampPos(h.pos), fader: h.fader, touch: h.dir !== 0, jogTurns: h.pos * STROKE_TURNS };
  }

  /** Which way the record is moving now: 1 push, -1 pull, 0 still. */
  motion(): -1 | 0 | 1 {
    return handsAt(this.strokes, this.now()).dir;
  }

  /** It always starts at the cue (position 0). */
  recenter(): void {}

  dispose(): void {}
}
