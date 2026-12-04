import { Clock } from '../music/clock';
import type { Exercise } from '../music/catalog';
import { handStyle } from '../input/virtual/hand';
import { AutoInput } from '../input/virtual/player';
import { travel } from '../input/types';
import { buildLoop, loopSeconds, loopStrokes, type Stroke } from '../music/patterns';
import { audio } from './engine';
import type { Groove } from './grooves';
import { loadSettings } from '../storage';

/**
 * Listen to a rhythm: the computer plays the exercise itself, with the same
 * scratch voice and backing track the player gets, so they can hear how it
 * should sound before they try it.
 *
 * The playing is done by the virtual player (input/virtual/): a hand on a
 * controller that sends real MIDI, heard through the same MidiInput and
 * voice as the player's own controller.
 */

/** Beats of count-in clicks before the rhythm starts. */
const COUNT_IN_BEATS = 4;
/** How many times the loop plays before the demo stops by itself. */
const LOOPS = 2;

/** The one demo playing now (starting another stops it). */
let current: RhythmDemo | null = null;
export const stopDemo = () => current?.stop();

export class RhythmDemo {
  /** Every frame while playing, with the song time (negative during the count-in). */
  onFrame: (now: number) => void = () => {};
  /** Once, when it stops (by itself or by stop()). */
  onEnd: () => void = () => {};

  readonly loopSec: number;
  /** The virtual player's hands. */
  readonly input: AutoInput;
  private clock: Clock;
  /** Every stroke the demo plays (all loops), in song time. */
  readonly strokes: Stroke[] = [];
  private raf = 0;
  private playing = false;

  constructor(
    readonly exercise: Exercise,
    readonly bpm: number,
    private groove: Groove,
    readonly loops = LOOPS,
  ) {
    this.clock = new Clock(audio().ctx);
    this.loopSec = loopSeconds(exercise.bars, bpm);
    const loop = buildLoop(exercise.bars, bpm);
    for (let n = 0; n < loops; n++) this.strokes.push(...loopStrokes(loop, this.loopSec, n));
    this.input = new AutoInput(this.strokes, () => this.clock.now(), handStyle(exercise.scratchId));
  }

  /** Must run from a click (browsers only start audio on a user gesture). */
  async start(): Promise<void> {
    current?.stop();
    current = this;
    this.playing = true;
    const eng = audio();
    await eng.resume();
    if (!this.playing) return; // stopped while the audio was waking up
    await eng.setVoice(loadSettings().voice);
    if (!this.playing) return;
    eng.resetVoice();
    this.clock.start((COUNT_IN_BEATS * 60) / this.bpm);
    this.input.start();
    eng.startBeat(this.clock, this.bpm, COUNT_IN_BEATS, this.groove);
    const frame = () => {
      const now = this.clock.now();
      if (now >= this.loops * this.loopSec) return this.stop();
      // The same line the practice screen runs for the player's controller.
      const st = this.input.state();
      eng.updateVoice(travel(st), st.fader);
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
    this.input.dispose();
    this.clock.stop();
    const eng = audio();
    eng.stopBeat();
    eng.resetVoice();
    this.onEnd();
  }

  /** Song time of an event stamped with performance.now(). */
  songTime(perfMs: number): number {
    return this.clock.fromPerf(perfMs);
  }

  get isPlaying(): boolean {
    return this.playing;
  }
}
