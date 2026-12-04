/**
 * The sound on the record, drawn as a vertical strip beside the lane: the cue
 * (silence) at the bottom, the end of the sound at the top. A marker shows
 * where the needle is, so you can see why some of the jog's travel is silent.
 */

/** Loudest absolute value in each of `n` equal slices of `data`. */
export function peaks(data: Float32Array, n: number): number[] {
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * data.length) / n);
    const to = Math.max(from + 1, Math.floor(((i + 1) * data.length) / n));
    let max = 0;
    for (let k = from; k < to && k < data.length; k++) max = Math.max(max, Math.abs(data[k]));
    return max;
  });
}

/** Below this peak (the sounds are normalised to 1) a slice counts as silent. */
const SILENT = 0.04;
/** CSS px per drawn slice. */
const SLICE = 3;

export class WaveStrip {
  private ctx: CanvasRenderingContext2D;
  private data: Float32Array | null = null;
  private bins: number[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  /** `at` is the needle's place in `data`, as a sample index. */
  draw(data: Float32Array, at: number, fader: number): void {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    const n = Math.floor(h / SLICE);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (data !== this.data || n !== this.bins.length) {
      this.data = data;
      this.bins = peaks(data, n);
    }
    const g = this.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);

    const frac = Math.min(1, Math.max(0, at / data.length));
    const here = Math.min(n - 1, Math.floor(frac * n));
    const step = h / n;
    this.bins.forEach((p, i) => {
      const y = h - (i + 1) * step;
      if (p < SILENT) {
        // silent: a faint dot, so the gap reads as part of the record
        g.fillStyle = '#4a5266';
        g.fillRect(w / 2 - 1, y, 2, step - 1);
        return;
      }
      const len = Math.max(3, p * (w - 8));
      g.fillStyle = i <= here ? '#38bdf8' : '#6b7489';
      g.fillRect((w - len) / 2, y, len, step - 1);
    });

    // the needle: amber when you can hear it, grey when silent or the fader is closed
    const heard = fader > 0.02 && this.bins[here] >= SILENT;
    const y = Math.min(h - 1, Math.max(1, h - frac * h));
    g.fillStyle = heard ? '#fbbf24' : '#e9ecf4';
    g.fillRect(0, y - 1, w, 2);
  }
}
