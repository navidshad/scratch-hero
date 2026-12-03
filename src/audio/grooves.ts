/**
 * Backing tracks. Two kinds:
 *  - Recorded loops (`loop`): real drum loops, all CC0 from Freesound (see
 *    loops/CREDITS.md). They play at their own tempo, sped up or slowed down
 *    to follow the practice BPM (see loopRate).
 *  - One synth groove made in the browser (Web Audio), plus the metronome.
 *
 * Synth patterns are 2 bars of 16th steps (32 chars). x = hit, o = soft hit (ghost note).
 * Bass and chords: one entry per bar, as semitones above A1 (55 Hz); null = no note.
 */
import breakbeat100 from './loops/breakbeat-100.mp3?url';
import pianoGroove85 from './loops/piano-groove-85.mp3?url';
import jazzyKeys100 from './loops/jazzy-keys-100.mp3?url';
import hiphop86 from './loops/hiphop-86.mp3?url';
import gritty89 from './loops/gritty-89.mp3?url';
import slowPiano70 from './loops/slow-piano-70.mp3?url';
import rap92 from './loops/rap-92.mp3?url';

/** A recorded loop: an audio file whose first `bars` bars (4/4) repeat. */
export interface LoopFile {
  url: string;
  /** The tempo it was recorded at. */
  bpm: number;
  /** Bars in one pass of the loop; it repeats from `start` after them. */
  bars: number;
  /**
   * Seconds of silence before the first beat (MP3 files begin with a little).
   * The loop starts and repeats from here, or every pass would stumble.
   */
  start: number;
}

export interface Groove {
  id: string;
  name: string;
  /** Set for a recorded loop; then the synth fields below are empty. */
  loop?: LoopFile;
  kick: string;
  snare: string;
  hat: string;
  /** Open hi-hat. */
  open?: string;
  /** 0 = straight, 0.33 ≈ triplet swing (how late the off 16ths are, in steps). */
  swing: number;
  /** Bass: 32 chars, x = play the bar's root, . = no note. */
  bass?: string;
  /** Root of each of the 2 bars (semitones above A1). */
  roots?: [number, number];
  /** Chord tones above the root, played as a soft pad at the start of each bar. */
  chord?: number[];
}

/** Seconds of one pass of a loop, at its own tempo. */
export const loopFileSec = (l: LoopFile) => (l.bars * 4 * 60) / l.bpm;

/**
 * Playback speed for a loop recorded at `loopBpm` when the practice runs at
 * `bpm`. 1 = as recorded. Speed changes pitch too (a simple speed-up, like a
 * turntable's pitch fader), so the further from 1, the stranger it sounds.
 *
 * So the loop may also run in half-time or double-time: a 100 BPM loop at its
 * own speed fits 50 BPM practice too (one of its bars = two beats there). Of
 * ×½, ×1 and ×2 the one whose speed is nearest 1 wins, measured in log terms
 * (how far the pitch moves, by ear): ×½ and ×2 are equally far, an octave.
 */
export function loopRate(bpm: number, loopBpm: number): number {
  let best = bpm / loopBpm;
  for (const k of [0.5, 2]) {
    const r = (bpm * k) / loopBpm;
    if (Math.abs(Math.log(r)) < Math.abs(Math.log(best))) best = r;
  }
  return best;
}

const recorded = (id: string, name: string, url: string, bpm: number, bars: number, start: number): Groove => ({
  id,
  name,
  loop: { url, bpm, bars, start },
  kick: '',
  snare: '',
  hat: '',
  swing: 0,
});

export const GROOVES: Groove[] = [
  { id: 'off', name: 'No music', kick: '', snare: '', hat: '', swing: 0 },
  { id: 'click', name: 'Metronome', kick: '', snare: '', hat: '', swing: 0 },
  {
    id: 'boombap',
    name: 'Boom bap (synth)',
    kick: 'x.....x...x.....x.....x..x......',
    snare: '....x.......x.......x.......x...',
    hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    swing: 0.18,
    bass: 'x.....x...x.....x.....x..x......',
    roots: [0, 5],
    chord: [12, 15, 19, 22],
  },
  // start: where the first beat is in the decoded file (measured)
  recorded('breakbeat', 'Breakbeat', breakbeat100, 100, 4, 0.011),
  // The whole file after its lead-in is exactly 2 bars: 2 × 240 / (5.393 − 0.0125)
  recorded('gritty', 'Gritty boom bap', gritty89, 89.21, 2, 0.0125),
  recorded('hiphop', 'Hip hop drums', hiphop86, 86, 8, 0),
  recorded('rap', 'Rap beat', rap92, 92, 28, 0.0154),
  recorded('piano', 'Piano groove', pianoGroove85, 85, 8, 0.045),
  recorded('jazzy', 'Jazzy keys', jazzyKeys100, 100, 12, 0.045),
  recorded('slow', 'Slow piano', slowPiano70, 70, 4, 0),
];

export const grooveById = (id: string) => GROOVES.find((g) => g.id === id) ?? GROOVES.find((g) => g.id === 'boombap')!;
