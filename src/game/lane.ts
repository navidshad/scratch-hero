import type { Sample } from '../input/types';
import type { Stroke } from '../music/patterns';
import type { Judgement, StrokeResult } from './scoring';

// Logical lane size, from the design. The canvas is scaled to fit.
export const W = 720;
export const H = 440;
const HIT_Y = 350;
export const PX_PER_BEAT = 120;

/**
 * Notes fall one after another in a single column: blue = push (→),
 * purple = pull (←). The column rides on the jog: it follows the head of
 * your trail, so the note always lands on your hand. How far you turn is up
 * to you; a note is hit when you move its way as it reaches the line.
 */
const CENTER_X = 360;
/** How fast the column catches up with the jog (share of the gap per frame). */
const COL_FOLLOW = 0.3;
const GEM_W = 76;
const GEM_H = 24;

/**
 * The jog trail swings toward the push or pull column as you move, then
 * drifts back to the middle when the record stops. It follows the change in
 * position (a high-pass filter), so small and big moves both read clearly
 * and the trail never runs off the side.
 */
const TRAIL_TAU = 0.3; // s, how fast the trail drifts back to the middle
const TRAIL_GAIN = 4; // per stroke; tanh(4 × 0.25) ≈ 0.76 of the swing for a quarter push
const TRAIL_SWING = 150; // px, the most the trail can swing

const POP_SEC = 0.28;
const PARTICLE_SEC = 0.8;
const GRAVITY = 900;

const C = {
  lane: '#0f121a',
  grid: '#232938',
  beatNum: '#4a5266',
  push: '#38bdf8',
  pull: '#a78bfa',
  green: '#34d399',
  amber: '#fbbf24',
  red: '#f87171',
  white: '#e9ecf4',
  ink: '#06202e',
};
const CONFETTI = ['#34d399', '#38bdf8', '#a78bfa', '#fbbf24', '#f472b6', '#e9ecf4'];
const judgeColor = (j: Judgement) => (j === 'perfect' ? C.green : j === 'good' ? C.amber : C.red);

export interface LaneFrame {
  now: number;
  bpm: number;
  strokes: Stroke[];
  results: StrokeResult[];
  samples: Sample[];
  /** First sample index to draw from (so we don't loop over the whole run). */
  firstSample: number;
  fader: number;
  countIn: number | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  size: number;
  color: string;
  at: number;
}

interface Hit {
  judgement: Judgement;
  at: number;
  /** Where the column was when it was hit (the pop stays there). */
  x: number;
}

const inkWidth = (fader: number) => 2 + 5 * fader;

export class Lane {
  private ctx: CanvasRenderingContext2D;
  /** Trail x for each sample (same index as the samples). */
  private trailX: number[] = [];
  private center = 0;
  /** Which way the record is moving now: 1 push, -1 pull, 0 still. */
  motion: 0 | 1 | -1 = 0;
  private hits = new Map<number, Hit>();
  private particles: Particle[] = [];
  private popup: { text: string; color: string; at: number } | null = null;
  /** x of the note column; it follows the jog. */
  private colX = CENTER_X;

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

  /** Forget the last run's trail and effects. */
  reset(): void {
    this.trailX = [];
    this.hits.clear();
    this.particles = [];
    this.popup = null;
    this.motion = 0;
    this.colX = CENTER_X;
  }

  /** Seconds of song visible above (future) and below (past) the hit line. */
  static visibleRange(bpm: number) {
    const pps = (PX_PER_BEAT * bpm) / 60;
    return { future: HIT_Y / pps, past: (H - HIT_Y) / pps, pps };
  }

  /** A stroke was judged at song time `at`: pop the note and throw confetti. */
  judged(index: number, stroke: Stroke, judgement: Judgement, at: number): void {
    const x = this.colX;
    this.hits.set(index, { judgement, at, x });
    this.popup = { text: judgement.toUpperCase(), color: judgeColor(judgement), at };
    if (judgement === 'miss') return;
    const n = judgement === 'perfect' ? 22 : 10;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const v = 220 + Math.random() * 260;
      this.particles.push({
        x,
        y: HIT_Y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        spin: (Math.random() - 0.5) * 20,
        size: 4 + Math.random() * 4,
        color: judgement === 'perfect' ? CONFETTI[i % CONFETTI.length] : stroke.dir === 1 ? C.push : C.pull,
        at,
      });
    }
  }

  /** Extend the trail to cover new samples. */
  private syncTrail(ss: Sample[]) {
    if (ss.length < this.trailX.length) this.trailX = [];
    for (let i = this.trailX.length; i < ss.length; i++) {
      const s = ss[i];
      if (i === 0) this.center = s.pos;
      else this.center += (s.pos - this.center) * (1 - Math.exp(-(s.t - ss[i - 1].t) / TRAIL_TAU));
      this.trailX.push(CENTER_X + TRAIL_SWING * Math.tanh((s.pos - this.center) * TRAIL_GAIN));
    }
    // Direction of travel over the last ~60 ms.
    const last = ss[ss.length - 1];
    let j = ss.length - 1;
    while (j > 0 && last.t - ss[j - 1].t < 0.06) j--;
    const d = last && j < ss.length - 1 ? last.pos - ss[j].pos : 0;
    this.motion = Math.abs(d) < 0.01 ? 0 : d > 0 ? 1 : -1;
  }

  draw(f: LaneFrame): void {
    const g = this.ctx;
    const { pps } = Lane.visibleRange(f.bpm);
    const yOf = (t: number) => HIT_Y - (t - f.now) * pps;
    const tTop = f.now + HIT_Y / pps;
    const tBottom = f.now - (H - HIT_Y) / pps;
    const beat = 60 / f.bpm;
    this.syncTrail(f.samples);
    const headX = this.trailX.length ? this.trailX[this.trailX.length - 1] : CENTER_X;
    this.colX += (headX - this.colX) * COL_FOLLOW;
    const cx = this.colX;

    g.fillStyle = C.lane;
    g.fillRect(0, 0, W, H);

    // the note column, riding on the jog
    g.fillStyle = 'rgba(233,236,244,.035)';
    g.fillRect(cx - GEM_W / 2 - 6, 0, GEM_W + 12, H);

    // beat grid + numbers
    g.font = '700 14px "Space Grotesk", sans-serif';
    g.textBaseline = 'middle';
    for (let b = Math.floor(tBottom / beat); b * beat <= tTop + beat; b++) {
      const y = Math.round(yOf(b * beat)) + 0.5;
      g.strokeStyle = C.grid;
      g.lineWidth = b % 4 === 0 ? 2.5 : 1.5;
      g.beginPath();
      g.moveTo(48, y);
      g.lineTo(W, y);
      g.stroke();
      g.fillStyle = C.beatNum;
      g.fillText(String((((b % 4) + 4) % 4) + 1), 20, y);
    }

    // legend at the bottom
    g.font = '700 13px "Space Grotesk", sans-serif';
    g.textAlign = 'right';
    g.fillStyle = C.pull;
    g.fillText('← PULL', W - 110, H - 16);
    g.fillStyle = C.push;
    g.fillText('PUSH →', W - 20, H - 16);
    g.textAlign = 'start';

    // the target box on the hit line: lit in the colour of the way you're moving
    {
      const col = this.motion === 1 ? C.push : this.motion === -1 ? C.pull : C.white;
      g.lineWidth = 2;
      g.strokeStyle = col;
      g.globalAlpha = this.motion ? 0.95 : 0.35;
      if (this.motion) {
        g.shadowColor = col;
        g.shadowBlur = 16;
      }
      roundRect(g, cx - GEM_W / 2, HIT_Y - GEM_H / 2, GEM_W, GEM_H, 8);
      g.stroke();
      g.shadowBlur = 0;
      g.globalAlpha = 1;
    }

    // notes: a tail for how long the move lasts, a gem where it starts
    f.strokes.forEach((st, i) => {
      if (st.t1 < tBottom || st.t0 > tTop) return;
      const hit = this.hits.get(i);
      const j = f.results[i]?.judgement ?? null;
      const x = cx;
      const col = st.dir === 1 ? C.push : C.pull;
      const y0 = yOf(st.t0);

      if (j && j !== 'miss') {
        // Hit: the note pops on the hit line, then is gone.
        const age = hit ? f.now - hit.at : POP_SEC;
        if (age < 0 || age >= POP_SEC) return;
        const k = age / POP_SEC;
        g.globalAlpha = 1 - k;
        g.save();
        const px = hit?.x ?? x;
        g.translate(px, HIT_Y);
        g.scale(1 + k * 0.8, 1 + k * 0.8);
        g.fillStyle = j === 'perfect' ? C.green : col;
        roundRect(g, -GEM_W / 2, -GEM_H / 2, GEM_W, GEM_H, 8);
        g.fill();
        g.restore();
        // ring
        g.strokeStyle = j === 'perfect' ? C.green : col;
        g.lineWidth = 3 * (1 - k);
        g.beginPath();
        g.ellipse(px, HIT_Y, GEM_W / 2 + k * 40, GEM_H / 2 + k * 40, 0, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = 1;
        return;
      }

      const missed = j === 'miss';
      g.globalAlpha = missed ? 0.35 : 1;
      // tail
      g.fillStyle = missed ? C.red : col;
      g.globalAlpha *= st.sound ? 0.22 : 0.1;
      g.fillRect(x - 4, yOf(st.t1), 8, y0 - yOf(st.t1));
      g.globalAlpha = missed ? 0.35 : 1;
      // gem
      if (st.sound) {
        g.fillStyle = missed ? C.red : col;
        roundRect(g, x - GEM_W / 2, y0 - GEM_H / 2, GEM_W, GEM_H, 8);
        g.fill();
      } else {
        // fader closed: hollow, dashed
        g.setLineDash([5, 4]);
        g.strokeStyle = missed ? C.red : col;
        g.lineWidth = 2;
        roundRect(g, x - GEM_W / 2 + 1, y0 - GEM_H / 2 + 1, GEM_W - 2, GEM_H - 2, 8);
        g.stroke();
        g.setLineDash([]);
      }
      g.fillStyle = st.sound && !missed ? C.ink : missed ? C.red : col;
      g.font = '700 16px "Space Grotesk", sans-serif';
      g.textAlign = 'center';
      g.fillText(st.dir === 1 ? '→' : '←', x, y0 + 1);
      g.textAlign = 'start';
      g.globalAlpha = 1;
    });

    // dim the past
    g.fillStyle = 'rgba(11,13,18,.55)';
    g.fillRect(0, HIT_Y + 2, W, H - HIT_Y);

    // jog trail: width and opacity follow the fader ("ink")
    const ss = f.samples;
    const tx = this.trailX;
    g.lineCap = 'round';
    for (let i = Math.max(1, f.firstSample); i < ss.length; i++) {
      const a = ss[i - 1];
      const b = ss[i];
      if (b.t < tBottom) continue;
      if (a.t > f.now) break;
      g.strokeStyle = C.white;
      g.globalAlpha = 0.25 + 0.6 * a.fader;
      g.lineWidth = inkWidth(a.fader);
      g.beginPath();
      g.moveTo(tx[i - 1], yOf(a.t));
      g.lineTo(tx[i], yOf(b.t));
      g.stroke();
    }
    g.globalAlpha = 1;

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
    g.fillRect(48, HIT_Y - 1, W - 48, 2);

    // jog dot (head of the trail)
    const headCol = this.motion === 1 ? C.push : this.motion === -1 ? C.pull : C.white;
    g.shadowColor = headCol;
    g.shadowBlur = 18;
    g.beginPath();
    g.arc(headX, HIT_Y, 9, 0, Math.PI * 2);
    g.fillStyle = headCol;
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 3;
    g.strokeStyle = '#0b0d12';
    g.stroke();

    // confetti
    this.particles = this.particles.filter((p) => f.now - p.at < PARTICLE_SEC && f.now >= p.at);
    for (const p of this.particles) {
      const age = f.now - p.at;
      g.save();
      g.globalAlpha = 1 - age / PARTICLE_SEC;
      g.translate(p.x + p.vx * age, p.y + p.vy * age + 0.5 * GRAVITY * age * age);
      g.rotate(p.spin * age);
      g.fillStyle = p.color;
      g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      g.restore();
    }

    // judgement text over the column
    if (this.popup) {
      const age = f.now - this.popup.at;
      if (age >= 0 && age < 0.6) {
        g.globalAlpha = 1 - age / 0.6;
        g.font = '700 20px "Space Grotesk", sans-serif';
        g.textAlign = 'center';
        g.fillStyle = this.popup.color;
        g.fillText(this.popup.text, cx, HIT_Y - 40 - age * 30);
        g.textAlign = 'start';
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

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
