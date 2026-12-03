/**
 * Scratch patterns from the README. One char = one 16th step.
 * F/B = forward/back with sound, f/b = same move with fader closed, . = rest.
 */
export interface Scratch {
  id: string;
  name: string;
  rhythm: string;
  beat: string;
  tip: string;
}

export const SCRATCHES: Scratch[] = [
  { id: 'baby', name: 'Baby', rhythm: '1/8', beat: 'F.B.', tip: 'Fader open the whole time. Push, then pull.' },
  { id: 'forward', name: 'Forward', rhythm: '1/4', beat: 'F.b.', tip: 'Sound on the push. Close the fader for the pull.' },
  { id: 'backward', name: 'Backward', rhythm: '1/4', beat: 'f.B.', tip: 'Push with the fader closed, open it for the pull.' },
  { id: 'chirp', name: 'Chirp', rhythm: '1/8', beat: 'FbFb', tip: 'Open on each push, close as you pull back.' },
  { id: 'tear', name: 'Tear', rhythm: '1/8', beat: 'F.Fb', tip: 'Push in two parts with a tiny stop in the middle.' },
  { id: 'scribble', name: 'Scribble', rhythm: '1/16', beat: 'FBFB', tip: 'Short, fast wobbles. Keep the arm loose.' },
];

export const STEPS_PER_BEAT = 4;
export const BEATS_PER_BAR = 4;
export const STEPS_PER_BAR = STEPS_PER_BEAT * BEATS_PER_BAR;

export interface Stroke {
  /** Song time (s) the stroke starts and ends. */
  t0: number;
  t1: number;
  /** Record position at start and end (0..1). */
  x0: number;
  x1: number;
  dir: 1 | -1;
  /** True = fader should be open (sound), false = closed. */
  sound: boolean;
}

export const stepSeconds = (bpm: number) => 60 / bpm / STEPS_PER_BEAT;

/**
 * Turn one beat pattern into strokes for `bars` bars.
 * A stroke lasts until the next non-rest step. Within a beat, every forward
 * stroke moves 1/nForward and every back stroke 1/nBack, so each beat starts
 * and ends at position 0 (a Tear is two half pushes and one full pull).
 */
export function buildStrokes(beat: string, bars: number, bpm: number): Stroke[] {
  if (beat.length !== STEPS_PER_BEAT) throw new Error(`beat must have ${STEPS_PER_BEAT} steps: "${beat}"`);
  const nF = [...beat].filter((c) => c === 'F' || c === 'f').length;
  const nB = [...beat].filter((c) => c === 'B' || c === 'b').length;
  const step = stepSeconds(bpm);
  const totalBeats = bars * BEATS_PER_BAR;
  const strokes: Stroke[] = [];

  for (let b = 0; b < totalBeats; b++) {
    let x = 0;
    for (let i = 0; i < STEPS_PER_BEAT; i++) {
      const c = beat[i];
      if (c === '.') continue;
      let len = 1;
      while (i + len < STEPS_PER_BEAT && beat[i + len] === '.') len++;
      const dir: 1 | -1 = c === 'F' || c === 'f' ? 1 : -1;
      const amount = dir === 1 ? 1 / nF : 1 / nB;
      const x1 = Math.min(1, Math.max(0, x + dir * amount));
      const start = (b * STEPS_PER_BEAT + i) * step;
      // Two moves the same way in a row (a Tear) need a stop between them,
      // so the first one moves for one step and then holds.
      const next = beat.slice(i + len).replace(/\./g, '')[0];
      const sameDirNext = next !== undefined && (next.toLowerCase() === 'f') === (dir === 1);
      const moveLen = sameDirNext ? 1 : len;
      strokes.push({ t0: start, t1: start + moveLen * step, x0: x, x1, dir, sound: c === 'F' || c === 'B' });
      x = x1;
    }
  }
  return strokes;
}

export function scratchById(id: string): Scratch {
  return SCRATCHES.find((s) => s.id === id) ?? SCRATCHES[0];
}
