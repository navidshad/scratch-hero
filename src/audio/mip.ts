/**
 * Anti-aliasing for the scratch voice. A fast scratch plays the sample many
 * times faster than recorded, and everything above (Nyquist ÷ speed) folds
 * back down as harsh, metallic noise. So the voice keeps a few copies of the
 * sample, each with less treble (like mipmaps for textures), and reads the
 * one that fits the record's speed (see voice-worklet.ts).
 */

/** Copies: level k is clean up to 2^k times normal speed. */
export const MIP_LEVELS = 4;

/** One RBJ low-pass biquad, run forwards then backwards so it adds no delay. */
function lowpassZeroPhase(x: Float32Array, cutoff: number, sr: number): Float32Array {
  const w = (2 * Math.PI * cutoff) / sr;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const run = (src: Float32Array, out: Float32Array, rev: boolean) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = 0; k < src.length; k++) {
      const i = rev ? src.length - 1 - k : k;
      const y = b0 * src[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = src[i];
      y2 = y1;
      y1 = y;
      out[i] = y;
    }
  };
  const a = new Float32Array(x.length);
  const b = new Float32Array(x.length);
  run(x, a, false);
  run(a, b, true);
  return b;
}

/** The sample and its darker copies (level 0 is the sample itself). */
export function mipLevels(x: Float32Array, sr: number): Float32Array[] {
  const levels = [x];
  for (let k = 1; k < MIP_LEVELS; k++) {
    // Two passes of the filter: a steeper slope above the cutoff.
    const cutoff = (0.45 * sr) / 2 ** k;
    levels.push(lowpassZeroPhase(lowpassZeroPhase(levels[k - 1], cutoff, sr), cutoff, sr));
  }
  return levels;
}
