import { faderValue, relDelta, type MidiMsg } from './midi';
import type { ControllerMap, JogEncoding } from './types';

const key = (ch: number, cc: number) => `${ch}:${cc}`;

interface CcTrack {
  ch: number;
  cc: number;
  values: number[];
  min: number;
  max: number;
  /** Sum of |change| between messages: small for a slider, large for a fine (LSB) value that wraps. */
  jumps: number;
}

function track(map: Map<string, CcTrack>, m: Extract<MidiMsg, { type: 'cc' }>): CcTrack {
  const k = key(m.ch, m.cc);
  const t = map.get(k) ?? { ch: m.ch, cc: m.cc, values: [], min: 127, max: 0, jumps: 0 };
  const prev = t.values[t.values.length - 1];
  if (prev !== undefined) t.jumps += Math.abs(m.value - prev);
  t.values.push(m.value);
  t.min = Math.min(t.min, m.value);
  t.max = Math.max(t.max, m.value);
  map.set(k, t);
  return t;
}

/**
 * Finds the crossfader: the CC that slides smoothly over most of 0..127.
 * Many controllers send a 14-bit fader as two CCs: the coarse value (MSB) on
 * cc and the fine value (LSB) on cc + 32. The fine one also covers 0..127
 * but jumps around, so it is skipped and paired with its coarse CC instead.
 */
export class FaderLearner {
  private seen = new Map<string, CcTrack>();

  feed(m: MidiMsg): void {
    if (m.type === 'cc') track(this.seen, m);
  }

  best(): { ch: number; cc: number; lsb: number | null; value: number; done: boolean } | null {
    let best: CcTrack | null = null;
    for (const t of this.seen.values()) {
      // CC n + 32 next to a CC n is the fine half of a 14-bit value: never the fader itself.
      if (t.cc >= 32 && this.seen.has(key(t.ch, t.cc - 32))) continue;
      const distinct = new Set(t.values).size;
      const meanJump = t.jumps / Math.max(1, t.values.length - 1);
      if (distinct < 4 || meanJump > 16) continue; // not a smooth slider
      if (!best || t.max - t.min > best.max - best.min) best = t;
    }
    if (!best) return null;
    const lsbTrack = best.cc < 32 ? this.seen.get(key(best.ch, best.cc + 32)) : undefined;
    const lsbLast = lsbTrack?.values[lsbTrack.values.length - 1] ?? 0;
    const msbLast = best.values[best.values.length - 1];
    return {
      ch: best.ch,
      cc: best.cc,
      lsb: lsbTrack ? lsbTrack.cc : null,
      value: lsbTrack ? faderValue(msbLast, lsbLast) : msbLast / 127,
      done: best.max - best.min >= 90 && new Set(best.values).size >= 8,
    };
  }
}

/** Two CCs whose steps arrive this close together are one signal sent twice. */
const SAME_MOMENT_MS = 3;
/** A real full turn is at least this many steps (Pioneer: 720). */
const MIN_TICKS_PER_TURN = 64;

/**
 * Finds the jog wheel.
 *
 * One wheel can report on several CCs: Pioneer sends the top of the platter
 * on one CC and the side ring on another, depending on whether the touch
 * sensor is pressed. Those take turns, so all their steps add up. A CC that
 * sends at the same moments as another is a copy and is left out.
 *
 * The user turns one full turn and back, and that is measured.
 * (Known controllers skip this: see presets.ts.)
 */
export class JogLearner {
  private seen = new Map<string, CcTrack & { times: number[] }>();
  private events: { k: string; v: number }[] = [];

  constructor(
    private exclude: number[] = [],
    private excludeCh = -1,
  ) {}

  feed(m: MidiMsg, t = performance.now()): void {
    if (m.type !== 'cc') return;
    if (m.ch === this.excludeCh && this.exclude.includes(m.cc)) return;
    const k = key(m.ch, m.cc);
    if (!this.seen.has(k)) this.seen.set(k, { ch: m.ch, cc: m.cc, values: [], min: 127, max: 0, jumps: 0, times: [] });
    const tr = this.seen.get(k)!;
    track(this.seen, m);
    tr.times.push(t);
    this.events.push({ k, v: m.value });
  }

  /** The relative CCs that together make up the wheel, and the turn measured over them. */
  private measure() {
    const rel = [...this.seen.values()]
      .map((t) => ({ t, enc: encodingOf(t.values) }))
      .filter((x): x is { t: CcTrack & { times: number[] }; enc: JogEncoding } => !!x.enc && x.t.values.length >= 3);
    if (!rel.length) return null;

    // The deck = the channel with the most steps.
    const perCh = new Map<number, number>();
    for (const x of rel) perCh.set(x.t.ch, (perCh.get(x.t.ch) ?? 0) + x.t.values.length);
    const ch = [...perCh.entries()].sort((a, b) => b[1] - a[1])[0][0];

    const kept: typeof rel = [];
    for (const x of rel.filter((x) => x.t.ch === ch).sort((a, b) => b.t.values.length - a.t.values.length)) {
      if (!kept.some((k) => isCopy(x.t.times, k.t.times))) kept.push(x);
    }
    const keys = new Set(kept.map((x) => key(x.t.ch, x.t.cc)));
    const enc = new Map(kept.map((x) => [key(x.t.ch, x.t.cc), x.enc]));

    let accum = 0;
    let maxAbs = 0;
        let pos = false;
    let neg = false;
    for (const e of this.events) {
      if (!keys.has(e.k)) continue;
      const d = relDelta(e.v, enc.get(e.k)!);
      accum += d;
      maxAbs = Math.max(maxAbs, Math.abs(accum));
      if (d > 0) pos = true;
      if (d < 0) neg = true;
    }
    return { ch, cc: kept.map((x) => x.t.cc).sort((a, b) => a - b), enc: kept[0].enc, accum, maxAbs, pos, neg };
  }

  /** For the meter, 0..1. */
  progress(): number {
    const p = this.measure();
    if (!p) return 0;
    return p.maxAbs ? Math.abs(p.accum) / p.maxAbs : 0;
  }

  result(): ControllerMap['jog'] {
    const p = this.measure();
    if (!p || !p.pos || !p.neg) return null;
    if (p.maxAbs < MIN_TICKS_PER_TURN) return null;
    // Back near where it started = the full turn out and back are both done.
    if (Math.abs(p.accum) > p.maxAbs * 0.2) return null;
    return { sources: [{ ch: p.ch, cc: p.cc }], encoding: p.enc, ticksPerTurn: p.maxAbs };
  }
}

/** True if most steps of `a` arrive at the same moment as a step of `b`. */
function isCopy(a: number[], b: number[]): boolean {
  let same = 0;
  let j = 0;
  for (const t of a) {
    while (j < b.length && b[j] < t - SAME_MOMENT_MS) j++;
    if (j < b.length && Math.abs(b[j] - t) <= SAME_MOMENT_MS) same++;
  }
  return same > a.length * 0.5;
}

/** Guess the relative encoding from the values a CC sent, or null if it looks absolute. */
export function encodingOf(values: number[]): JogEncoding | null {
  if (values.every((v) => v >= 40 && v <= 88)) return 'offset64';
  if (values.every((v) => v <= 30 || v >= 98)) return 'twos';
  return null;
}

/**
 * Play buttons: the first two different notes pressed (one per deck),
 * leaving out the touch sensor's notes. Releases (note off) don't count.
 */
export class PlayLearner {
  found: { ch: number; note: number }[] = [];
  constructor(private skip: { ch: number; note: number }[] = []) {}
  feed(m: MidiMsg): boolean {
    if (m.type !== 'note' || !m.on || this.found.length >= 2) return false;
    const same = (p: { ch: number; note: number }) => p.ch === m.ch && p.note === m.note;
    if (this.skip.some(same) || this.found.some(same)) return false;
    this.found.push({ ch: m.ch, note: m.note });
    return true;
  }
}

export class TouchLearner {
  found: { ch: number; note: number } | null = null;
  feed(m: MidiMsg): void {
    if (!this.found && m.type === 'note' && m.on) this.found = { ch: m.ch, note: m.note };
  }
}
