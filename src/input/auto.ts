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

/** How often (s) the virtual player reports its hands, like a controller sending MIDI. */
const TICK = 0.005;
/** After a stall (a slow or hidden page), report at most this much of what was missed (s). */
const CATCH_UP = 2;

/**
 * The virtual player: a controller with no one at it, whose jog and fader
 * play the strokes of a rhythm by themselves. It is an input like the
 * keyboard or a MIDI controller, so everything that reads the player's
 * hands (scoring, the lane, the voice, the jog and fader views) reads it the
 * same way, and none of that code needs to know who is playing.
 *
 * Like a controller, it reports every change through onChange, on its own
 * timer: every TICK of song time is reported even when the page draws few
 * frames, so its moves are always seen in full.
 */
export class AutoInput implements InputSource {
  readonly kind = 'auto' as const;
  onChange: ((s: ControlState, perfMs: number) => void) | null = null;
  onPlay: (() => void) | null = null;

  private timer = 0;
  /** Song time of the last report. */
  private sent: number | null = null;

  /** `now` gives the song time the strokes are timed in. */
  constructor(
    private strokes: Stroke[],
    private now: () => number,
  ) {}

  state(): ControlState {
    return this.stateAt(this.now());
  }

  /** Where the hands are at song time `t`. */
  stateAt(t: number): ControlState {
    const h = handsAt(this.strokes, t);
    return { recordPos: clampPos(h.pos), fader: h.fader, touch: h.dir !== 0, jogTurns: h.pos * STROKE_TURNS };
  }

  /** Start reporting (once the song clock runs). */
  start(): void {
    clearInterval(this.timer);
    this.sent = null;
    this.timer = window.setInterval(() => this.report(), TICK * 1000);
  }

  private report() {
    const now = this.now();
    const perfNow = performance.now();
    let t = this.sent === null ? now - TICK : Math.max(this.sent, now - CATCH_UP);
    for (t += TICK; t <= now; t += TICK) {
      this.onChange?.(this.stateAt(t), perfNow - (now - t) * 1000);
      this.sent = t;
    }
  }

  /** It always starts at the cue (position 0). */
  recenter(): void {}

  dispose(): void {
    clearInterval(this.timer);
    this.onChange = null;
  }
}
