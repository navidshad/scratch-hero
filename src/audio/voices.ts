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

/**
 * Speech, made the way a voice is (source-filter, like Klatt's formant
 * synthesizer): a pulse train from the vocal cords, with breath noise, run
 * through five resonators that play the throat and mouth (the formants).
 * Small, slow wobbles in pitch and loudness (vibrato, jitter, shimmer) are
 * what keep it from sounding like a machine.
 */
interface Key {
  /** Time (s) of this point; values glide between points. */
  t: number;
  /** Formant frequencies F1..F5 (Hz). */
  f: [number, number, number, number, number];
  /** Voicing, 0 (only breath) .. 1. */
  voice: number;
}

const FORMANT_BW = [80, 90, 120, 150, 200];

/** Slowly wandering noise, about -1..1 (for jitter and shimmer). */
function wander(sr: number, hz: number) {
  let v = 0;
  let target = 0;
  let left = 0;
  return () => {
    if (--left <= 0) {
      target = Math.random() * 2 - 1;
      left = Math.floor(sr / hz);
    }
    v += (target - v) * (hz / sr) * 4;
    return v;
  };
}

function speak(
  sr: number,
  sec: number,
  keys: Key[],
  pitch: (t: number) => number,
  extra: (t: number) => number = () => 0,
): Float32Array {
  const ys = FORMANT_BW.map(() => [0, 0]);
  const jitter = wander(sr, 20);
  const shimmer = wander(sr, 15);
  let phase = 0;
  let k = 0;
  return cued(sr, sec, (t) => {
    while (k < keys.length - 2 && t > keys[k + 1].t) k++;
    const a = keys[k];
    const b = keys[k + 1];
    const u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t || 1)));
    // source: band-limited pulses with a natural treble roll-off
    const f0 = pitch(t) * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t) + 0.008 * jitter());
    phase += (2 * Math.PI * f0) / sr;
    let src = 0;
    for (let h = 1; h * f0 < 6000; h++) src += Math.sin(phase * h) / h ** 1.2;
    const voiced = a.voice + (b.voice - a.voice) * u;
    const breath = (Math.random() * 2 - 1) * (0.25 + 0.6 * (1 - voiced));
    let x = (src * voiced * (1 + 0.08 * shimmer()) + breath) * 0.2;
    // filter: five resonators in a row (Klatt's cascade)
    for (let i = 0; i < 5; i++) {
      const f = a.f[i] + (b.f[i] - a.f[i]) * u;
      const r = Math.exp((-Math.PI * FORMANT_BW[i]) / sr);
      const c = -r * r;
      const bb = 2 * r * Math.cos((2 * Math.PI * f) / sr);
      const y = (1 - bb - c) * x + bb * ys[i][0] + c * ys[i][1];
      ys[i][1] = ys[i][0];
      ys[i][0] = y;
      x = y;
    }
    return x + extra(t);
  });
}

// Vowel formants (adult male, Peterson & Barney 1952; F4/F5 typical).
const AH: Key['f'] = [730, 1090, 2440, 3400, 4200];
const AH_CLOSED: Key['f'] = [600, 1050, 2400, 3400, 4200];
const EH: Key['f'] = [530, 1840, 2480, 3500, 4200];
const R: Key['f'] = [420, 1150, 1600, 3200, 4100];
const Y: Key['f'] = [280, 2250, 2900, 3500, 4200];

/** Pitch that falls by `cents` over `sec` (scratch "ahh" samples fall ~330 cents). */
const falling = (from: number, cents: number, sec: number) => (t: number) =>
  from * 2 ** ((-cents / 1200) * Math.min(1, t / sec));

/** Fade-in / fade-out window between t0..t1 with `edge` seconds of ramp. */
const win = (t: number, t0: number, t1: number, edge: number) =>
  Math.max(0, Math.min(1, (t - t0) / edge, (t1 - t) / edge));

export const VOICES: Voice[] = [
  {
    id: 'ahh',
    name: 'Ahh',
    // The classic scratch vowel: a breathy onset, then "aah" opening up, the pitch falling.
    make: (sr) =>
      speak(
        sr,
        1.3,
        [
          { t: 0, f: AH_CLOSED, voice: 0.3 },
          { t: 0.02, f: AH_CLOSED, voice: 1 },
          { t: 0.35, f: AH, voice: 1 },
          { t: 1.1, f: AH, voice: 1 },
          { t: 1.3, f: AH, voice: 0.4 },
        ],
        falling(140, 330, 1.3),
      ),
  },
  {
    id: 'yeah',
    name: 'Yeah',
    // "Yeah": a glide from "ee" through "eh" to "ah".
    make: (sr) =>
      speak(
        sr,
        1.0,
        [
          { t: 0, f: Y, voice: 0.6 },
          { t: 0.03, f: Y, voice: 1 },
          { t: 0.12, f: EH, voice: 1 },
          { t: 0.3, f: AH, voice: 1 },
          { t: 0.85, f: AH, voice: 1 },
          { t: 1.0, f: AH, voice: 0.3 },
        ],
        falling(150, 400, 1.0),
      ),
  },
  {
    id: 'fresh',
    name: 'Fresh',
    // "Fresh": a hissy f, an r, the vowel "eh", then a long "sh".
    make: (sr) => {
      const f = bandNoise(sr, 6000, 0.7);
      const sh = bandNoise(sr, 3000, 1.4);
      return speak(
        sr,
        0.85,
        [
          { t: 0, f: R, voice: 0 },
          { t: 0.06, f: R, voice: 0 },
          { t: 0.08, f: R, voice: 1 },
          { t: 0.15, f: EH, voice: 1 },
          { t: 0.36, f: EH, voice: 1 },
          { t: 0.42, f: EH, voice: 0 },
          { t: 0.85, f: EH, voice: 0 },
        ],
        falling(145, 250, 0.4),
        (t) => 0.5 * f() * win(t, 0, 0.08, 0.01) + 0.9 * sh() * win(t, 0.36, 0.85, 0.06) * (1 - 0.6 * Math.min(1, (t - 0.36) / 0.5)),
      );
    },
  },
  {
    id: 'ahh-steady',
    name: 'Ahh (original)',
    // The first sound of this app: one steady vowel made of sine waves.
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
  { id: 'custom', name: 'Your sound', make: (sr) => VOICES[0].make(sr) },
];

export const voiceById = (id: string) => VOICES.find((v) => v.id === id) ?? VOICES[0];
