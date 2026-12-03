import { cleanBar, stepsPerBeat } from '../music/patterns';
import { countLabel, notateBar, type Sym } from '../music/notation';
import type { Judgement } from './scoring';

/**
 * One-line rhythm staff drawn on a canvas: notes, rests, beams, ties and
 * triplet brackets, with the count ("1 e & a") and the move under each note.
 * Silent moves (fader closed) are ghost notes, in brackets.
 */

const C = {
  bg: '#0f121a',
  line: '#4a5266',
  note: '#c7cddb',
  ghost: '#6b7489',
  count: '#4a5266',
  countOn: '#a3abbd',
  blue: '#38bdf8',
  green: '#34d399',
  amber: '#fbbf24',
  red: '#f87171',
  white: '#e9ecf4',
};

/** Push blue and pull purple, the lane's column colours, at opacity `a`. */
const dirColor = (push: boolean, a: number) => (push ? `rgba(56,189,248,${a})` : `rgba(167,139,250,${a})`);

export interface StaffBar {
  pattern: string;
  /** Global index of the bar's first move (= its first stroke). */
  firstMove: number;
  /** Draw a repeat sign at the end (last bar of the loop). */
  repeatEnd?: boolean;
  /** Small number above the bar. */
  label?: string;
}

export interface StaffFrame {
  bars: StaffBar[];
  /** Playhead: which shown bar, and how far through it (0..1). null = no playhead. */
  play: { bar: number; frac: number } | null;
  /** Ghost cursor: where the player's hands are (see game/ghost.ts). null = hidden. */
  ghost?: { bar: number; frac: number; wrong: boolean } | null;
  /** Judgement of a move (by global index), once it has one. */
  judged?: (move: number) => Judgement | null | undefined;
}

const STAFF_Y = 62;
const HEAD_RX = 6.2;
const HEAD_RY = 4.6;
const STEM = 32;
/**
 * Space inside each bar before the first step and after the last one. The
 * last step's own slot already adds room at the end, so the start gets more
 * padding: the bar then reads with a breath on both sides of its notes.
 */
const PAD_L = 26;
const PAD_R = 8;
/** x of a point `frac` (0..1) of the way through a bar: notes and playhead share it. */
const barX = (x0: number, w: number, frac: number) => x0 + PAD_L + frac * (w - PAD_L - PAD_R);

export class Staff {
  private ctx: CanvasRenderingContext2D;

  constructor(
    private canvas: HTMLCanvasElement,
    readonly W: number,
    readonly H = 132,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const cssW = this.canvas.clientWidth || this.W;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round((cssW * this.H * dpr) / this.W);
    const k = this.canvas.width / this.W;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  draw(f: StaffFrame): void {
    const g = this.ctx;
    g.fillStyle = C.bg;
    g.fillRect(0, 0, this.W, this.H);

    const left = 18;
    const right = 14;
    const barW = (this.W - left - right) / f.bars.length;

    // staff line + opening bar line
    g.strokeStyle = C.line;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(left, STAFF_Y + 0.5);
    g.lineTo(this.W - right, STAFF_Y + 0.5);
    g.stroke();
    this.barLine(left, false);

    f.bars.forEach((b, i) => {
      const x0 = left + i * barW;
      const active = f.play?.bar === i ? f.play.frac : null;
      this.drawBar(b, x0, barW, active, f.judged);
      this.barLine(x0 + barW, !!b.repeatEnd);
      if (b.label) {
        g.font = '600 11px Inter, sans-serif';
        g.fillStyle = C.count;
        g.textAlign = 'left';
        g.fillText(b.label, x0 + 4, 12);
      }
    });

    // ghost cursor (under the playhead): a dashed line with a small diamond on top
    if (f.ghost) {
      const x = barX(left + f.ghost.bar * barW, barW, f.ghost.frac);
      const col = f.ghost.wrong ? C.red : C.white;
      g.strokeStyle = col;
      g.fillStyle = col;
      g.globalAlpha = f.ghost.wrong ? 0.9 : 0.55;
      g.lineWidth = 2;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(x, 24);
      g.lineTo(x, STAFF_Y + 22);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(x, 16);
      g.lineTo(x + 5, 21);
      g.lineTo(x, 26);
      g.lineTo(x - 5, 21);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    }

    // playhead
    if (f.play) {
      const x = barX(left + f.play.bar * barW, barW, f.play.frac);
      g.strokeStyle = C.blue;
      g.globalAlpha = 0.85;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, 18);
      g.lineTo(x, STAFF_Y + 22);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.textAlign = 'start';
  }

  private barLine(x: number, repeat: boolean) {
    const g = this.ctx;
    g.strokeStyle = C.line;
    g.fillStyle = C.line;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, STAFF_Y - 14);
    g.lineTo(x, STAFF_Y + 14);
    g.stroke();
    if (!repeat) return;
    g.fillRect(x - 1, STAFF_Y - 14, 4, 28);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x - 6, STAFF_Y - 14);
    g.lineTo(x - 6, STAFF_Y + 14);
    g.stroke();
    for (const dy of [-6, 6]) {
      g.beginPath();
      g.arc(x - 11, STAFF_Y + dy, 2, 0, Math.PI * 2);
      g.fill();
    }
  }

  private drawBar(b: StaffBar, x0: number, w: number, active: number | null, judged: StaffFrame['judged']) {
    const g = this.ctx;
    const bar = cleanBar(b.pattern);
    const n = bar.length;
    const spb = stepsPerBeat(bar);
    const xOf = (step: number) => barX(x0, w, step / n);
    const syms = notateBar(bar, b.firstMove);
    const activeStep = active === null ? -1 : active * n;

    const colorOf = (s: Sym): string => {
      const on = activeStep >= s.step && activeStep < s.step + s.len;
      if (s.kind === 'rest') return on ? C.white : C.note;
      // The tied-on part of a note takes the colour of its first part.
      let c = s.c;
      let m = s.move;
      for (let k = syms.indexOf(s) - 1; k >= 0 && !c; k--) ({ c, move: m } = syms[k]);
      // Played: yellow = hit, red = missed. Not yet: its direction, as in the
      // lane (push blue, pull purple).
      const j = m !== null && m !== undefined ? judged?.(m) : null;
      if (j) return j === 'miss' ? C.red : C.amber;
      const soft = c === 'f' || c === 'b';
      return dirColor(c === 'F' || c === 'f', on ? 1 : soft ? 0.4 : 0.7);
    };

    // counts under the staff
    g.font = '600 11px Inter, sans-serif';
    g.textAlign = 'center';
    const starts = new Set(syms.map((s) => s.step));
    for (let i = 0; i < n; i++) {
      const onBeat = i % spb === 0;
      if (!onBeat && !starts.has(i)) continue;
      const on = activeStep >= i && activeStep < i + 1;
      g.fillStyle = on ? C.blue : onBeat ? C.countOn : C.count;
      g.fillText(countLabel(i, spb), xOf(i), STAFF_Y + 52);
    }

    // notes and rests
    const stemTop = STAFF_Y - STEM;
    syms.forEach((s) => {
      const x = xOf(s.step);
      const col = colorOf(s);
      if (s.kind === 'rest') {
        this.rest(x, s, col);
        return;
      }
      const ghost = s.c === 'f' || s.c === 'b';
      this.head(x, s.value >= 2, col, ghost);
      if (s.dotted) this.dot(x + 12, STAFF_Y - 3, col);
      if (s.value < 4) {
        g.strokeStyle = col;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x + HEAD_RX - 0.8, STAFF_Y - 1);
        g.lineTo(x + HEAD_RX - 0.8, stemTop);
        g.stroke();
      }
      // move arrow under the note: → push, ← pull
      g.fillStyle = col;
      g.font = '700 13px Inter, sans-serif';
      if (s.move !== null) g.fillText(s.c === 'F' || s.c === 'f' ? '→' : '←', x, STAFF_Y + 32);
      if (s.tie) {
        const nx = xOf(s.step + s.len);
        g.strokeStyle = col;
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(x + 3, STAFF_Y + 8);
        g.quadraticCurveTo((x + nx) / 2, STAFF_Y + 18, nx - 3, STAFF_Y + 8);
        g.stroke();
      }
    });

    // beams: flagged notes in the same beat, side by side
    const beats = new Map<number, Sym[]>();
    syms.forEach((s) => {
      const k = Math.floor(s.step / spb);
      if (!beats.has(k)) beats.set(k, []);
      beats.get(k)!.push(s);
    });
    for (const [beat, list] of beats) {
      // runs of flagged notes with no rest in between
      let run: Sym[] = [];
      const flush = () => {
        if (run.length === 1) this.flag(xOf(run[0].step) + HEAD_RX - 0.8, stemTop, flags(run[0]), colorOf(run[0]));
        else if (run.length > 1) this.beam(run, xOf, stemTop, colorOf);
        run = [];
      };
      for (const s of list) {
        if (s.kind === 'note' && s.value < 1) run.push(s);
        else flush();
      }
      flush();
      // triplet bracket
      if (list.some((s) => s.triplet)) {
        const xa = xOf(beat * spb) - 2;
        const xb = xOf(beat * spb + spb - 1) + HEAD_RX + 2;
        const y = stemTop - 10;
        g.strokeStyle = C.count;
        g.fillStyle = C.countOn;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(xa, y + 4);
        g.lineTo(xa, y);
        g.lineTo((xa + xb) / 2 - 6, y);
        g.moveTo((xa + xb) / 2 + 6, y);
        g.lineTo(xb, y);
        g.lineTo(xb, y + 4);
        g.stroke();
        g.font = 'italic 700 11px Inter, sans-serif';
        g.textAlign = 'center';
        g.fillText('3', (xa + xb) / 2, y + 4);
      }
    }
    g.textAlign = 'start';
  }

  private head(x: number, hollow: boolean, col: string, ghost: boolean) {
    const g = this.ctx;
    g.save();
    g.translate(x, STAFF_Y);
    g.rotate(-0.35);
    g.beginPath();
    g.ellipse(0, 0, HEAD_RX, HEAD_RY, 0, 0, Math.PI * 2);
    g.restore();
    if (hollow) {
      g.strokeStyle = col;
      g.lineWidth = 1.8;
      g.stroke();
    } else {
      g.fillStyle = col;
      g.fill();
    }
    if (ghost) {
      // brackets around the head = fader closed
      g.strokeStyle = col;
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(x + 5, STAFF_Y, 9, Math.PI * 0.72, Math.PI * 1.28);
      g.stroke();
      g.beginPath();
      g.arc(x - 5, STAFF_Y, 9, -Math.PI * 0.28, Math.PI * 0.28);
      g.stroke();
    }
  }

  private dot(x: number, y: number, col: string) {
    const g = this.ctx;
    g.fillStyle = col;
    g.beginPath();
    g.arc(x, y, 1.8, 0, Math.PI * 2);
    g.fill();
  }

  private flag(x: number, top: number, n: number, col: string) {
    const g = this.ctx;
    g.strokeStyle = col;
    g.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const y = top + i * 7;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 9, y + 6, x + 7, y + 15);
      g.stroke();
    }
  }

  private beam(run: Sym[], xOf: (s: number) => number, top: number, colorOf: (s: Sym) => string) {
    const g = this.ctx;
    const xs = run.map((s) => xOf(s.step) + HEAD_RX - 0.8);
    g.fillStyle = colorOf(run[0]);
    g.fillRect(xs[0], top, xs[xs.length - 1] - xs[0] + 1.6, 4);
    // second beam for 16ths (stub when a 16th is alone)
    run.forEach((s, i) => {
      if (flags(s) < 2) return;
      g.fillStyle = colorOf(s);
      const nextIs16 = i + 1 < run.length && flags(run[i + 1]) >= 2;
      const prevIs16 = i > 0 && flags(run[i - 1]) >= 2;
      if (nextIs16) g.fillRect(xs[i], top + 7, xs[i + 1] - xs[i] + 1.6, 4);
      else if (!prevIs16) {
        const stub = i === run.length - 1 ? -8 : 8;
        g.fillRect(Math.min(xs[i], xs[i] + stub), top + 7, 8, 4);
      }
    });
  }

  private rest(x: number, s: Sym, col: string) {
    const g = this.ctx;
    g.strokeStyle = col;
    g.fillStyle = col;
    g.lineWidth = 2;
    const y = STAFF_Y;
    if (s.value >= 4) g.fillRect(x - 6, y, 12, 5);
    else if (s.value >= 2) g.fillRect(x - 6, y - 5, 12, 5);
    else if (s.value >= 1) {
      // quarter rest: a zig-zag
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(x - 2, y - 14);
      g.lineTo(x + 3, y - 7);
      g.lineTo(x - 3, y - 1);
      g.lineTo(x + 3, y + 6);
      g.quadraticCurveTo(x - 6, y + 4, x - 1, y + 13);
      g.stroke();
    } else {
      // eighth (one dot) or sixteenth (two dots) rest
      const n = s.value <= 0.25 && !s.triplet ? 2 : 1;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(x + 4, y - 8);
      g.lineTo(x - 1, y + 10);
      g.stroke();
      for (let i = 0; i < n; i++) {
        g.beginPath();
        g.arc(x - 1 - i * 2, y - 6 + i * 7, 2.4, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (s.dotted) this.dot(x + 9, y - 3, col);
  }
}

/** Number of flags/beams: 1 for eighths (and triplet eighths), 2 for 16ths. */
function flags(s: Sym): number {
  if (s.triplet) return 1;
  if (s.value <= 0.25) return 2;
  return s.value < 1 ? 1 : 0;
}
