/** What every input source (MIDI or keyboard) reports. */
export interface ControlState {
  /**
   * Record position in "strokes": 0 = start of the sample, 1 = one full push.
   * Clamped to a little past [0, 1] so the line always stays in the lane.
   */
  recordPos: number;
  /** Crossfader, 0 = closed (no sound), 1 = open. */
  fader: number;
  /**
   * How far the jog wheel has physically turned, in full turns (not clamped).
   * Used to draw the jog dial 1:1 with the real wheel, and (divided by
   * STROKE_TURNS) as the record's travel for scoring and sound: unlike
   * recordPos it never gets stuck at an edge, so any size of move counts.
   */
  jogTurns: number;
  /** Hand on top of the platter (MIDI only). */
  touch: boolean;
}

/** One timestamped reading. `t` is song time in seconds. */
export interface Sample {
  t: number;
  pos: number;
  fader: number;
}

export interface InputSource {
  /** auto = the virtual player (input/auto.ts) that plays the Listen demo. */
  readonly kind: 'midi' | 'keyboard' | 'auto';
  state(): ControlState;
  /** Called on every change with performance.now() time of the event. */
  onChange: ((s: ControlState, perfMs: number) => void) | null;
  /** A Play button on the controller was pressed (MIDI only; any deck). */
  onPlay: (() => void) | null;
  /** Bring the record back to the start (before a run). */
  recenter(): void;
  dispose(): void;
}

export const POS_MIN = -0.1;
export const POS_MAX = 1.1;

export type JogEncoding = 'offset64' | 'twos';

/** Bump when the map shape changes, so old saved maps are learned again. */
export const MAP_VERSION = 4;

/** A learned controller map, saved per device name. */
export interface ControllerMap {
  v: number;
  /**
   * `cc` is the coarse value (MSB). Most controllers also send a fine value
   * (LSB) on cc + 32 for 14-bit precision; `lsb` is that CC, or null.
   */
  fader: { ch: number; cc: number; lsb: number | null; flip: boolean } | null;
  /**
   * Where the jog's turning arrives. Each source is one deck (MIDI channel)
   * with every CC that reports that wheel (top, side, ...). A controller
   * sends only one of them per step, so their steps add up. A learned map
   * has one source; a built-in preset lists both decks.
   */
  jog: { sources: JogSource[]; encoding: JogEncoding; ticksPerTurn: number } | null;
  /** Touch sensor notes (one per deck for a preset). Empty = no sensor. */
  touch: { ch: number; note: number }[];
  /**
   * Play buttons (one per deck), each starts, pauses or resumes a run.
   * Optional: maps saved before this existed have none (a preset fills it in).
   */
  play?: { ch: number; note: number }[];
  /** Set when the map came from a built-in preset: its name. */
  preset?: string;
}

export interface JogSource {
  ch: number;
  cc: number[];
}

export const emptyMap = (): ControllerMap => ({ v: MAP_VERSION, fader: null, jog: null, touch: [] });

/** One full push in the lane = this part of a jog turn. */
export const STROKE_TURNS = 0.25;

/**
 * How far the record has moved, in strokes, never clamped (so any size of
 * move counts). The voice and the scoring both hear the hands through this.
 */
export const travel = (s: ControlState) => s.jogTurns / STROKE_TURNS;

export const clampPos = (p: number) => Math.min(POS_MAX, Math.max(POS_MIN, p));
