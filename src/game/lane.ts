import type { Sample } from '../input/types';
import type { Stroke } from '../music/patterns';
import type { Judgement, StrokeResult } from './scoring';

// Logical lane size, from the design. The canvas is scaled to fit.
export const W = 720;
export const H = 440;
const HIT_Y = 350;
const X0 = 180; // x of record position 0
const XW = 440; // width of one full stroke
const MARK_X = 150;
export const PX_PER_BEAT = 120;

const C = {
  lane: '#0f121a',
  grid: '#232938',
  beatNum: '#4a5266',
  target: 'rgba(163,171,189,',
  blue: '#38bdf8',
  green: '#34d399',
  amber: '#fbbf24',
  red: '#f87171',
  white: '#e9ecf4',
};

export interface LaneFrame {
  now: number;
  bpm: number;
  strokes: Stroke[];
  results: StrokeResult[];
  samples: Sample[];
  /** First sample index to draw from (so we don't loop over the whole run). */
  firstSample: number;
  pos: number;
  fader: number;
  lastJudge: { judgement: Judgement; at: number } | null;
  countIn: number | null;
}

const xOf = (pos: number) => X0 + pos * XW;
const inkWidth = (fader: number) => 2 + 5 * fader;

export class Lane {
  private ctx: CanvasRenderingContext2D;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  /** Match the backing store to the CSS size × devicePixelRatio. */
  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const cssW = this.canvas.clientWidth || W;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round((cssW * H * dpr) / W);
    const k = this.canvas.width / W;
    this.ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  /** Seconds of song visible above (future) and below (past) the hit line. */
  static visibleRange(bpm: number) {
    const pps = (PX_PER_BEAT * bpm) / 60;
    return { future: HIT_Y / pps, past: (H - HIT_Y) / pps, pps };
  }

  draw(f: LaneFrame): void {
    const g = this.ctx;
    const { pps } = Lane.visibleRange(f.bpm);
    const yOf = (t: number) => HIT_Y - (t - f.now) * pps;
    const tTop = f.now + HIT_Y / pps;
    const tBottom = f.now - (H - HIT_Y) / pps;
    const beat = 60 / f.bpm;

    g.fillStyle = C.lane;
    g.fillRect(0, 0, W, H);

    // beat grid + numbers
    g.font = '700 14px "Space Grotesk", sans-serif';
    g.textBaseline = 'middle';
    for (let b = Math.floor(tBottom / beat); b * beat <= tTop + beat; b++) {
      const y = Math.round(yOf(b * beat)) + 0.5;
      g.strokeStyle = C.grid;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(48, y);
      g.lineTo(W, y);
      g.stroke();
      g.fillStyle = C.beatNum;
      g.fillText(String((((b % 4) + 4) % 4) + 1), 20, y);
    }

    // target line
    g.lineCap = 'round';
    f.strokes.forEach((st, i) => {
      const prev = f.strokes[i - 1];
      // A hold (the record stops between two moves) is a straight vertical piece.
      if (prev && prev.t1 < st.t0 && st.t0 > tBottom && prev.t1 < tTop) {
        g.strokeStyle = C.target + '.14)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(xOf(prev.x1), yOf(prev.t1));
        g.lineTo(xOf(st.x0), yOf(st.t0));
        g.stroke();
      }
      if (st.t1 < tBottom || st.t0 > tTop) return;
      g.strokeStyle = C.target + (st.sound ? '.45)' : '.14)');
      g.lineWidth = st.sound ? 7 : 2;
      g.beginPath();
      g.moveTo(xOf(st.x0), yOf(st.t0));
      g.lineTo(xOf(st.x1), yOf(st.t1));
      g.stroke();
    });

    // dim the past
    g.fillStyle = 'rgba(11,13,18,.6)';
    g.fillRect(0, HIT_Y + 2, W, H - HIT_Y);

    // user line: width and opacity follow the fader ("ink")
    const ss = f.samples;
    for (let i = Math.max(1, f.firstSample); i < ss.length; i++) {
      const a = ss[i - 1];
      const b = ss[i];
      if (b.t < tBottom) continue;
      if (a.t > f.now) break;
      g.strokeStyle = C.blue;
      g.globalAlpha = 0.25 + 0.75 * a.fader;
      g.lineWidth = inkWidth(a.fader);
      g.beginPath();
      g.moveTo(xOf(a.pos), yOf(a.t));
      g.lineTo(xOf(b.pos), yOf(b.t));
      g.stroke();
    }
    g.globalAlpha = 1;

    // ✕ marks on judged strokes
    f.strokes.forEach((st, i) => {
      const r = f.results[i];
      if (!r.judgement || st.t0 < tBottom || st.t0 > tTop) return;
      const y = yOf(st.t0);
      g.strokeStyle = r.judgement === 'perfect' ? C.green : r.judgement === 'good' ? C.amber : C.red;
      g.globalAlpha = r.judgement === 'miss' ? 0.6 : 1;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(MARK_X - 8, y - 8);
      g.lineTo(MARK_X + 8, y + 8);
      g.moveTo(MARK_X + 8, y - 8);
      g.lineTo(MARK_X - 8, y + 8);
      g.stroke();
      g.globalAlpha = 1;
    });

    // fade at the top
    const grad = g.createLinearGradient(0, 0, 0, 120);
    grad.addColorStop(0, C.lane);
    grad.addColorStop(1, 'rgba(15,18,26,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, 120);

    // hit line
    g.shadowColor = 'rgba(233,236,244,.5)';
    g.shadowBlur = 14;
    g.fillStyle = C.white;
    g.fillRect(0, HIT_Y - 1, W, 3);

    // record position dot
    g.shadowColor = C.blue;
    g.shadowBlur = 18;
    g.beginPath();
    g.arc(xOf(f.pos), HIT_Y, 10, 0, Math.PI * 2);
    g.fillStyle = C.blue;
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 4;
    g.strokeStyle = '#0b0d12';
    g.stroke();

    // judgement popup
    if (f.lastJudge) {
      const age = f.now - f.lastJudge.at;
      if (age >= 0 && age < 0.6) {
        const { judgement } = f.lastJudge;
        g.globalAlpha = 1 - age / 0.6;
        g.font = '700 22px "Space Grotesk", sans-serif';
        g.fillStyle = judgement === 'perfect' ? C.green : judgement === 'good' ? C.amber : C.red;
        g.fillText(judgement.toUpperCase(), 210, HIT_Y - 54 - age * 30);
        g.globalAlpha = 1;
      }
    }

    // count-in
    if (f.countIn !== null) {
      g.font = '700 96px "Space Grotesk", sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(233,236,244,.85)';
      g.fillText(String(f.countIn), W / 2, 220);
      g.textAlign = 'start';
    }
  }
}
