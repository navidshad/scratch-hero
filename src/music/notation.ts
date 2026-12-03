import { cleanBar, isMove, stepsPerBeat } from './patterns';

/**
 * Turn a bar pattern into the symbols of a one-line rhythm staff:
 * notes and rests with a written length, ready to draw.
 */

export interface Sym {
  kind: 'note' | 'rest';
  /** First step of the symbol in the bar. */
  step: number;
  /** Length in steps. */
  len: number;
  /** Written value, in quarter notes: 1 = quarter, 0.5 = eighth, 0.25 = 16th, 2 = half … */
  value: number;
  dotted: boolean;
  /** Notes only: the move char (F B f b). */
  c?: string;
  /** Notes only: this note goes on into the next symbol (drawn with a tie). */
  tie?: boolean;
  /** Notes only: index of the move in the loop (0, 1, 2 …), null for the tied-on part. */
  move?: number | null;
  /** Triplet bars: true when the symbol sits in a triplet group. */
  triplet?: boolean;
}

/** Lengths (in steps) that can be one symbol, for a 16-step bar, by where they start. */
function straightPieces(start: number, len: number): number[] {
  // Long values only on strong beats: whole (bar start), dotted half / half (beat 1 or 3).
  if (start === 0 && len === 16) return [16];
  if (start === 0 && len >= 12) return [12, ...(len > 12 ? straightPieces(12, len - 12) : [])];
  if (start % 8 === 0 && len >= 8) return [8, ...(len > 8 ? straightPieces(start + 8, len - 8) : [])];
  // Otherwise never cross a beat line.
  const toBeat = 4 - (start % 4);
  const first = Math.min(len, toBeat);
  return [first, ...(len > first ? straightPieces(start + first, len - first) : [])];
}

function tripletPieces(start: number, len: number): number[] {
  const toBeat = 3 - (start % 3);
  const first = Math.min(len, toBeat);
  return [first, ...(len > first ? tripletPieces(start + first, len - first) : [])];
}

/** Written value of a piece: straight 16 grid (1 step = 16th) or triplet grid (1 step = triplet 8th). */
function valueOf(len: number, triplet: boolean): { value: number; dotted: boolean } {
  if (triplet) {
    // 3 steps = one full beat → plain quarter; 1 = triplet eighth; 2 = triplet quarter.
    if (len === 3) return { value: 1, dotted: false };
    return { value: len === 1 ? 0.5 : 1, dotted: false };
  }
  const q = len / 4;
  if ([0.25, 0.5, 1, 2, 4].includes(q)) return { value: q, dotted: false };
  if ([0.75, 1.5, 3].includes(q)) return { value: q / 1.5, dotted: true };
  return { value: q, dotted: false };
}

/**
 * Symbols for one bar. `firstMove` is the loop index of the bar's first move,
 * so notes can be matched with strokes (one move = one stroke).
 */
export function notateBar(raw: string, firstMove = 0): Sym[] {
  const bar = cleanBar(raw);
  const triplet = stepsPerBeat(bar) === 3;
  const out: Sym[] = [];
  let move = firstMove;

  for (let i = 0; i < bar.length; ) {
    const c = bar[i];
    const kind = isMove(c) ? 'note' : 'rest';
    let len = 1;
    while (i + len < bar.length && bar[i + len] === '.') len++;
    const pieces = (triplet ? tripletPieces(i, len) : straightPieces(i, len));
    let at = i;
    pieces.forEach((p, k) => {
      const v = valueOf(p, triplet);
      const sym: Sym = { kind, step: at, len: p, ...v, triplet: triplet && p < 3 };
      if (kind === 'note') {
        sym.c = c;
        sym.move = k === 0 ? move : null;
        sym.tie = k < pieces.length - 1;
      }
      out.push(sym);
      at += p;
    });
    if (kind === 'note') move++;
    i += len;
  }
  return out;
}

/** Count syllables under each step: "1 e & a" or "1 trip let". */
export function countLabel(step: number, spb: number): string {
  const beat = Math.floor(step / spb) + 1;
  const sub = step % spb;
  if (sub === 0) return String(beat);
  return spb === 3 ? ['', 'trip', 'let'][sub] : ['', 'e', '&', 'a'][sub];
}

/** Number of moves (= strokes) in a bar. */
export const movesInBar = (raw: string) => [...cleanBar(raw)].filter(isMove).length;
