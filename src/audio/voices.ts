/**
 * The sounds on the virtual record (what the jog scratches). All are made in
 * the browser, so there are no audio files and nothing to license.
 *
 * Every sound is "cued": CUE_SEC of silence, then the sound starts sharply.
 * The record sits at the cue (position 0) like a DJ's marked sample, so a
 * push starts the sound and a pull back past the start goes quiet.
 * (Scratch DJs mostly play the first part of a sample; Hansen, Fabiani &
 * Bresin 2009 measured 88% of tones from its first half.)
 */

/** Silence before the sound starts: where the record sits at position 0. */
export const CUE_SEC = 0.15;

export interface Voice {
  id: string;
  name: string;
  /** Builds the sound, cue included, normalised to a peak of 1. */
  make: (sr: number) => Float32Array;
}

/** A buffer with the cue in front and `sec` of sound made by `at(t)` after it. */
function cued(sr: number, sec: number, at: (t: number, i: number) => number): Float32Array {
  const cue = Math.floor(sr * CUE_SEC);
  const d = new Float32Array(cue + Math.floor(sr * sec));
  let max = 0;
  for (let i = cue; i < d.length; i++) {
    d[i] = at((i - cue) / sr, i - cue);
    max = Math.max(max, Math.abs(d[i]));
  }
  for (let i = cue; i < d.length; i++) d[i] /= max || 1;
  return d;
}

/** Quick start, then a slow fade to `end` of the level over `sec`. */
const env = (t: number, sec: number, end = 0.65, attack = 0.006) =>
  Math.min(1, t / attack) * (1 - (1 - end) * Math.min(1, t / sec));

/** A sung vowel: harmonics of f0 shaped by formants [freq, width, gain]. */
function vowel(t: number, f0: number, formants: [number, number, number][]): number {
  let v = 0;
  for (let h = 1; h * f0 < 5000; h++) {
    const fr = f0 * h;
    let w = 0;
    for (const [f, bw, g] of formants) w += g * Math.exp(-(((fr - f) / bw) ** 2));
    v += w * Math.sin(2 * Math.PI * fr * t);
  }
  return v;
}

/** White noise through a band-pass (RBJ biquad), as a stateful per-sample filter. */
function bandNoise(sr: number, freq: number, q: number) {
  const w = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return () => {
    const x = Math.random() * 2 - 1;
    const y = b0 * x - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

export const VOICES: Voice[] = [
  {
    id: 'ahh',
    name: 'Ahh',
    // The classic scratch vowel, opening a little ("ah" → "aah") with a pitch
    // that falls a bit, so a push and a pull sound different.
    make: (sr) => {
      const breath = bandNoise(sr, 1200, 0.8);
      return cued(sr, 1.4, (t) => {
        const f0 = 125 * 2 ** (-0.25 * Math.min(1, t / 1.4)) + 10 * Math.sin(t * 7);
        const f1 = 700 + 150 * Math.min(1, t / 0.6);
        const v = vowel(t, f0, [
          [f1, 250, 1],
          [1300, 300, 0.7],
          [2600, 500, 0.3],
        ]);
        return (v + 2.5 * breath()) * env(t, 1.4);
      });
    },
  },
  {
    id: 'ahh-steady',
    name: 'Ahh (steady)',
    // The first sound of this app: one steady vowel, no fade.
    make: (sr) =>
      cued(sr, 1.2, (t) => {
        const f0 = 110 + 18 * Math.sin(t * 7);
        const v = vowel(t, f0, [
          [800, 250, 1],
          [1300, 300, 0.7],
          [2600, 500, 0.3],
        ]);
        return (v + (Math.random() - 0.5) * 0.6) * Math.min(1, t / 0.006);
      }),
  },
  {
    id: 'fresh',
    name: 'Fresh',
    // A spoken "fresh": a hissy f, the vowel "eh", then a long "sh".
    make: (sr) => {
      const f = bandNoise(sr, 5000, 0.7);
      const sh = bandNoise(sr, 3200, 1.2);
      return cued(sr, 0.9, (t) => {
        const fPart = t < 0.07 ? 0.6 * f() * Math.min(1, t / 0.01) : 0;
        const vowelOn = Math.max(0, Math.min(1, (t - 0.05) / 0.02, (0.42 - t) / 0.06));
        const eh = vowelOn
          ? vowelOn *
            vowel(t, 150 - 30 * Math.min(1, t / 0.4), [
              [550, 200, 1],
              [1850, 300, 0.6],
              [2600, 400, 0.25],
            ])
          : 0;
        const shOn = Math.max(0, Math.min(1, (t - 0.36) / 0.05)) * (1 - Math.min(1, Math.max(0, (t - 0.6) / 0.3)));
        return fPart * 8 + eh + shOn * sh() * 9;
      });
    },
  },
  {
    id: 'tone',
    name: 'Tone',
    // A plain tone: the pitch tells you the record's speed very clearly.
    make: (sr) => {
      let ph = 0;
      return cued(sr, 1.2, (t) => {
        ph += (2 * Math.PI * (440 - 60 * Math.min(1, t / 1.2))) / sr;
        return (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.1 * Math.sin(3 * ph)) * env(t, 1.2, 0.8);
      });
    },
  },
  {
    id: 'noise',
    name: 'Noise',
    // A burst of bright noise, the classic sound for transformer and flare practice.
    make: (sr) => {
      const n = bandNoise(sr, 2500, 0.5);
      return cued(sr, 1.0, (t) => n() * env(t, 1.0, 0.5, 0.003));
    },
  },
];

export const voiceById = (id: string) => VOICES.find((v) => v.id === id) ?? VOICES[0];
