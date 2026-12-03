import type { MidiPort } from '../midi';
import { MAP_VERSION, type ControllerMap } from '../types';
import type { Hand } from './hand';

/**
 * The virtual player's controller: it turns the hand's moves into the same
 * MIDI bytes a real DJ controller sends (relative jog ticks, a 14-bit fader,
 * a touch note). They go into an ordinary MidiInput, so from there on the
 * app reads the virtual player exactly as it reads a real controller.
 */

/** The virtual controller's layout, as a learned map. */
export const VIRTUAL_MAP: ControllerMap = {
  v: MAP_VERSION,
  fader: { ch: 0, cc: 0x08, lsb: 0x28, flip: false },
  // A high-resolution wheel, like the Pioneer and Numark jogs in input/presets.ts.
  jog: { sources: [{ ch: 0, cc: [0x10] }], encoding: 'twos', ticksPerTurn: 2048 },
  touch: [{ ch: 0, note: 0x10 }],
  play: [],
};

/** A MIDI port nobody plugged in: the virtual controller sends on it. */
export class VirtualMidiPort implements MidiPort {
  private target = new EventTarget();

  addEventListener(type: 'midimessage', listener: (e: MIDIMessageEvent) => void): void {
    this.target.addEventListener(type, listener as EventListener);
  }

  removeEventListener(type: 'midimessage', listener: (e: MIDIMessageEvent) => void): void {
    this.target.removeEventListener(type, listener as EventListener);
  }

  /** Deliver one MIDI message, stamped with when it was "played" (performance.now() ms). */
  send(bytes: number[], perfMs: number): void {
    const e = new Event('midimessage');
    Object.defineProperty(e, 'data', { value: new Uint8Array(bytes) });
    Object.defineProperty(e, 'timeStamp', { value: perfMs });
    this.target.dispatchEvent(e);
  }
}

/** Most a two's-complement jog message can say at once (+63 / -64). */
const MAX_TICKS = 63;

export class VirtualController {
  /** Jog ticks sent so far (the wheel's position, as the app has heard it). */
  private ticks = 0;
  private fader = 0;
  private touch = false;

  constructor(
    private port: VirtualMidiPort,
    private map: ControllerMap = VIRTUAL_MAP,
  ) {}

  /** Move the controls to where the hand is (`turns` = jog position in turns). */
  play(hand: Hand, turns: number, perfMs: number): void {
    const { jog, fader, touch } = this.map;
    if (touch[0] && hand.touch !== this.touch) {
      this.touch = hand.touch;
      this.port.send([(hand.touch ? 0x90 : 0x80) | touch[0].ch, touch[0].note, hand.touch ? 127 : 0], perfMs);
    }
    if (jog) {
      const target = Math.round(turns * jog.ticksPerTurn);
      const { ch, cc } = jog.sources[0];
      // A fast move is several messages in a row, as a real wheel sends it.
      while (target !== this.ticks) {
        const d = Math.max(-MAX_TICKS, Math.min(MAX_TICKS, target - this.ticks));
        this.port.send([0xb0 | ch, cc[0], d >= 0 ? d : 128 + d], perfMs);
        this.ticks += d;
      }
    }
    if (fader && hand.fader !== this.fader) {
      this.fader = hand.fader;
      const v = Math.round(hand.fader * (127 * 128));
      this.port.send([0xb0 | fader.ch, fader.cc, v >> 7], perfMs);
      if (fader.lsb !== null) this.port.send([0xb0 | fader.ch, fader.lsb, v & 0x7f], perfMs);
    }
  }
}
