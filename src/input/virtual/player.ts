import type { Stroke } from '../../music/patterns';
import { MidiInput } from '../midi';
import { STROKE_TURNS, type ControlState, type InputSource } from '../types';
import { VIRTUAL_MAP, VirtualController, VirtualMidiPort } from './controller';
import { handAt, type HandStyle } from './hand';

/** How often (s) the virtual hand moves the controls (a real controller reports about this often). */
const TICK = 0.004;
/** After a stall (a slow or hidden page), play at most this much of what was missed (s). */
const CATCH_UP = 2;

/**
 * The virtual player: a hand (hand.ts) on a controller (controller.ts) that
 * plays a rhythm by itself. Its controller sends real MIDI messages into an
 * ordinary MidiInput, so the app hears it through the very same code as a
 * player's own controller: scoring, the lane, the voice, the jog and fader
 * views. None of that code needs to know who is playing.
 */
export class AutoInput implements InputSource {
  readonly kind = 'auto' as const;
  onChange: ((s: ControlState, perfMs: number) => void) | null = null;
  onPlay: (() => void) | null = null;

  private port = new VirtualMidiPort();
  private controller = new VirtualController(this.port);
  private midi = new MidiInput(this.port, VIRTUAL_MAP);
  private timer = 0;
  /** Song time the hand was last played up to. */
  private sent: number | null = null;

  /** `now` gives the song time the strokes are timed in. */
  constructor(
    private strokes: Stroke[],
    private now: () => number,
    private style?: HandStyle,
  ) {
    this.midi.onChange = (s, perfMs) => this.onChange?.(s, perfMs);
  }

  /** What the app has heard from the controller (like any MidiInput). */
  state(): ControlState {
    return this.midi.state();
  }

  /** Start playing (once the song clock runs). */
  start(): void {
    clearInterval(this.timer);
    this.sent = null;
    this.timer = window.setInterval(() => this.play(), TICK * 1000);
  }

  /** Move the controls through every TICK of song time up to now, each stamped with its own time. */
  private play() {
    const now = this.now();
    const perfNow = performance.now();
    let t = this.sent === null ? now - TICK : Math.max(this.sent, now - CATCH_UP);
    for (t += TICK; t <= now; t += TICK) {
      const hand = handAt(this.strokes, t, this.style);
      this.controller.play(hand, hand.pos * STROKE_TURNS, perfNow - (now - t) * 1000);
      this.sent = t;
    }
  }

  /** It always starts at the cue (position 0). */
  recenter(): void {}

  dispose(): void {
    clearInterval(this.timer);
    this.midi.dispose();
    this.onChange = null;
  }
}
