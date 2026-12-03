import {
  clampPos,
  deckSides,
  faderOpen,
  STROKE_TURNS,
  type DeckSide,
  type ControlState,
  type ControllerMap,
  type InputSource,
  type JogEncoding,
} from './types';

export type MidiMsg =
  | { type: 'cc'; ch: number; cc: number; value: number }
  | { type: 'note'; ch: number; note: number; on: boolean };

export function parseMidi(data: Uint8Array | null): MidiMsg | null {
  if (!data || data.length < 3) return null;
  const kind = data[0] & 0xf0;
  const ch = data[0] & 0x0f;
  if (kind === 0xb0) return { type: 'cc', ch, cc: data[1], value: data[2] };
  if (kind === 0x90) return { type: 'note', ch, note: data[1], on: data[2] > 0 };
  if (kind === 0x80) return { type: 'note', ch, note: data[1], on: false };
  return null;
}

/**
 * Jog wheels send relative steps, not a position.
 * offset64: 64 = no move, 65 = +1, 63 = -1.  twos: 1 = +1, 127 = -1.
 */
export function relDelta(value: number, enc: JogEncoding): number {
  // offset64 never really sends 0 (-64 steps at once): some controllers use it for "no move".
  if (enc === 'offset64') return value === 0 ? 0 : value - 64;
  return value < 64 ? value : value - 128;
}

/** 14-bit fader value (coarse MSB + fine LSB) as 0..1. */
export const faderValue = (msb: number, lsb: number) => Math.min(1, (msb * 128 + lsb) / (127 * 128));

export function midiSupported(): boolean {
  return typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator;
}

let access: MIDIAccess | null = null;

/** Ask the browser for MIDI. Resolves null if unsupported or blocked. */
export async function getMidiAccess(): Promise<MIDIAccess | null> {
  if (access) return access;
  if (!midiSupported()) return null;
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
    return access;
  } catch {
    return null;
  }
}

export function listInputs(a: MIDIAccess): MIDIInput[] {
  return [...a.inputs.values()].filter((i) => i.state === 'connected');
}

/**
 * Where MIDI messages come from: a real port (MIDIInput), or the virtual
 * player's controller (input/virtual/controller.ts), which sends the same bytes.
 */
export interface MidiPort {
  addEventListener(type: 'midimessage', listener: (e: MIDIMessageEvent) => void): void;
  removeEventListener(type: 'midimessage', listener: (e: MIDIMessageEvent) => void): void;
}

/** A MIDI controller as an InputSource, using a learned map. */
export class MidiInput implements InputSource {
  readonly kind = 'midi' as const;
  onChange: ((s: ControlState, perfMs: number) => void) | null = null;
  onPlay: (() => void) | null = null;
  /** The map knows a Play button (so the help can mention it). */
  get hasPlay(): boolean {
    return !!this.map.play?.length;
  }
  private s: ControlState = { recordPos: 0, fader: 0, touch: false, jogTurns: 0 };
  private msb = 0;
  private lsb = 0;
  /** The crossfader's physical position (flip applied), 0 = left; null until it first reports. */
  private pos: number | null = null;
  /** Side of each jog source (see deckSides), and the deck being played. */
  private sides: (DeckSide | null)[];
  private deck: DeckSide | null;

  constructor(
    private input: MidiPort,
    private map: ControllerMap,
  ) {
    this.sides = deckSides(map);
    this.deck = this.sides[0] ?? null;
    if (this.deck) this.s = { ...this.s, deck: this.deck };
    input.addEventListener('midimessage', this.onMsg);
  }

  /** Play this deck from now on: the fader opens at its end. */
  private useDeck(ch: number): ControlState | null {
    const i = this.map.jog?.sources.findIndex((j) => j.ch === ch) ?? -1;
    const side = this.sides[i];
    if (!side || side === this.deck) return null;
    this.deck = side;
    return { ...this.s, deck: side, fader: this.pos === null ? 0 : faderOpen(this.pos, side) };
  }

  state(): ControlState {
    return this.s;
  }

  recenter(): void {
    this.s = { ...this.s, recordPos: 0, jogTurns: 0 };
    this.onChange?.(this.s, performance.now());
  }

  dispose(): void {
    this.input.removeEventListener('midimessage', this.onMsg);
  }

  private onMsg = (e: MIDIMessageEvent) => {
    const m = parseMidi(e.data);
    if (!m) return;
    const { fader, jog, touch } = this.map;
    let next: ControlState | null = null;
    if (m.type === 'cc' && fader && m.ch === fader.ch && (m.cc === fader.cc || m.cc === fader.lsb)) {
      if (m.cc === fader.cc) {
        this.msb = m.value;
        // Controllers send the coarse value first; its fine part follows.
        this.lsb = 0;
      } else this.lsb = m.value;
      const v = fader.lsb === null ? this.msb / 127 : faderValue(this.msb, this.lsb);
      this.pos = fader.flip ? 1 - v : v;
      next = { ...this.s, faderPos: v, fader: faderOpen(this.pos, this.deck) };
    } else if (m.type === 'cc' && jog && jog.sources.some((j) => j.ch === m.ch && j.cc.includes(m.cc))) {
      const turns = relDelta(m.value, jog.encoding) / jog.ticksPerTurn;
      this.s = this.useDeck(m.ch) ?? this.s;
      next = {
        ...this.s,
        jogTurns: this.s.jogTurns + turns,
        recordPos: clampPos(this.s.recordPos + turns / STROKE_TURNS),
      };
    } else if (m.type === 'note' && touch.some((t) => t.ch === m.ch && t.note === m.note)) {
      if (m.on) this.s = this.useDeck(m.ch) ?? this.s;
      next = { ...this.s, touch: m.on };
    } else if (m.type === 'note' && m.on && this.map.play?.some((p) => p.ch === m.ch && p.note === m.note)) {
      this.onPlay?.();
    }
    if (next) {
      this.s = next;
      this.onChange?.(next, e.timeStamp);
    }
  };
}
