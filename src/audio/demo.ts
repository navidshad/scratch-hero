import { Clock } from '../music/clock';
import type { Exercise } from '../music/catalog';
import { buildLoop, loopSeconds, loopStrokes, type Stroke } from '../music/patterns';
import { audio } from './engine';
import type { Groove } from './grooves';

/**
 * Listen to a rhythm: the computer plays the exercise itself, with the same
 * scratch voice and backing track the player gets, so they can hear how it
 * should sound before they try it.
 *
 * It moves a "virtual record" along the exercise's strokes and feeds that to
 * the engine's voice, exactly as a controller would during practice.
 */

/** Beats of count-in clicks before the rhythm starts. */
const COUNT_IN_BEATS = 4;
/** How many times the loop plays before the demo stops by itself. */
const LOOPS = 2;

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
export function demoState(strokes: Stroke[], t: number): { pos: number; fader: number } {
  let s: Stroke | null = null;
  for (const st of strokes) {
    if (st.t0 > t) break;
    s = st;
  }
  if (!s) return { pos: 0, fader: 0 };
  const u = Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0)));
  return { pos: s.x0 + (s.x1 - s.x0) * strokeShape(u), fader: s.sound ? 1 : 0 };
}

/** The one demo playing now (starting another stops it). */
let current: RhythmDemo | null = null;
export const stopDemo = () => current?.stop();

export class RhythmDemo {
  /** Every frame while playing, with the song time (negative during the count-in). */
  onFrame: (now: number) => void = () => {};
  /** Once, when it stops (by itself or by stop()). */
  onEnd: () => void = () => {};

  readonly loopSec: number;
  private clock: Clock;
  private strokes: Stroke[] = [];
  private raf = 0;
  private playing = false;

  constructor(
    readonly exercise: Exercise,
    readonly bpm: number,
    private groove: Groove,
  ) {
    this.clock = new Clock(audio().ctx);
    this.loopSec = loopSeconds(exercise.bars, bpm);
    const loop = buildLoop(exercise.bars, bpm);
    for (let n = 0; n < LOOPS; n++) this.strokes.push(...loopStrokes(loop, this.loopSec, n));
  }

  /** Must run from a click (browsers only start audio on a user gesture). */
  async start(): Promise<void> {
    current?.stop();
    current = this;
    this.playing = true;
    const eng = audio();
    await eng.resume();
    if (!this.playing) return; // stopped while the audio was waking up
    eng.resetVoice();
    this.clock.start((COUNT_IN_BEATS * 60) / this.bpm);
    eng.startBeat(this.clock, this.bpm, COUNT_IN_BEATS, this.groove);
    const frame = () => {
      const now = this.clock.now();
      if (now >= LOOPS * this.loopSec) return this.stop();
      const st = demoState(this.strokes, now);
      eng.updateVoice(st.pos, st.fader);
      this.onFrame(now);
      this.raf = requestAnimationFrame(frame);
    };
    frame();
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    if (current === this) current = null;
    cancelAnimationFrame(this.raf);
    this.clock.stop();
    const eng = audio();
    eng.stopBeat();
    eng.resetVoice();
    this.onEnd();
  }

  get isPlaying(): boolean {
    return this.playing;
  }
}
