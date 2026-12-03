/**
 * The scratch voice, on the audio thread: the sample is locked to the record.
 *
 * Like a real record, each place on it is one moment of the sound. The `pos`
 * param says where the needle is (in samples of the buffer), and every output
 * sample reads the buffer right there. So a push plays a stretch of the
 * sound, the pull plays the very same stretch backwards, a fast move is high
 * and a slow one low, and a record that stands still is silent. Speed, pitch
 * and direction all come from the position alone.
 *
 * Reading quality:
 * - Cubic (Catmull-Rom) interpolation between samples: smooth at slow speeds,
 *   where straight lines between samples sound grainy.
 * - Anti-aliasing: the buffer comes as several copies with less and less
 *   treble (audio/mip.ts); the faster the record, the darker the copy read.
 */

// Audio-worklet globals (not in the DOM lib types).
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: unknown): void;

/** How quickly the speed estimate follows the record (per sample, ~3 ms at 48 kHz). */
const SPEED_SMOOTH = 0.007;

class VoiceProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pos', defaultValue: 0, automationRate: 'a-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
    ];
  }

  private levels: Float32Array[] | null = null;
  private lastPos = 0;
  private speed = 0;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<Float32Array[]>) => (this.levels = e.data);
  }

  /** Read buffer `b` at fractional index `x` (Catmull-Rom). */
  private read(b: Float32Array, x: number): number {
    const n = b.length;
    const i = Math.floor(x);
    const f = x - i;
    const p0 = b[Math.max(0, i - 1)];
    const p1 = b[i];
    const p2 = b[Math.min(n - 1, i + 1)];
    const p3 = b[Math.min(n - 1, i + 2)];
    return p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>): boolean {
    const out = outputs[0][0];
    const levels = this.levels;
    if (!out || !levels) return true;
    const { pos, gain } = params;
    const n = levels[0].length;
    const top = levels.length - 1;
    for (let i = 0; i < out.length; i++) {
      const p = pos.length > 1 ? pos[i] : pos[0];
      this.speed += (Math.abs(p - this.lastPos) - this.speed) * SPEED_SMOOTH;
      this.lastPos = p;
      // Past either end, the needle reads back the way it came (no jump, no click).
      let x = p % (2 * n);
      if (x < 0) x += 2 * n;
      if (x >= n) x = 2 * n - x - 1e-3;
      // Which copy: level k is clean up to 2^k × normal speed. Blend the two nearest.
      const lv = Math.min(top, Math.max(0, Math.log2(Math.max(1, this.speed))));
      const a = Math.floor(lv);
      const b = Math.min(top, a + 1);
      const fa = this.read(levels[a], x);
      const v = a === b ? fa : fa + (this.read(levels[b], x) - fa) * (lv - a);
      out[i] = v * (gain.length > 1 ? gain[i] : gain[0]);
    }
    return true;
  }
}

registerProcessor('scratch-voice', VoiceProcessor);
