/**
 * Backing tracks. All sound is made in the browser (Web Audio synths), so
 * there are no audio files and nothing to license: every track is free to
 * use and loops for as long as you play. The tempo follows the practice BPM.
 *
 * Patterns are 2 bars of 16th steps (32 chars). x = hit, o = soft hit (ghost note).
 * Bass and chords: one entry per bar, as semitones above A1 (55 Hz); null = no note.
 */

export interface Groove {
  id: string;
  name: string;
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

export const GROOVES: Groove[] = [
  { id: 'off', name: 'No music', kick: '', snare: '', hat: '', swing: 0 },
  { id: 'click', name: 'Metronome', kick: '', snare: '', hat: '', swing: 0 },
  {
    id: 'boombap',
    name: 'Boom bap',
    kick: 'x.....x...x.....x.....x..x......',
    snare: '....x.......x.......x.......x...',
    hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    swing: 0.18,
    bass: 'x.....x...x.....x.....x..x......',
    roots: [0, 5],
    chord: [12, 15, 19, 22],
  },
  {
    id: 'breaks',
    name: 'Funky breaks',
    kick: 'x.x.......x..x..x.x.......x.....',
    snare: '....x..o.o..x..o....x..o.o..x.o.',
    hat: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    open: '..............x...............x.',
    swing: 0.08,
    bass: 'x.x.......x..x..x.x.......x.....',
    roots: [0, 3],
  },
  {
    id: 'lofi',
    name: 'Lo-fi',
    kick: 'x......x..x.....x......x..x.....',
    snare: '....x.......x.......x.......x...',
    hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.',
    swing: 0.3,
    bass: 'x.........x.....x.........x.....',
    roots: [5, 3],
    chord: [12, 16, 19, 23],
  },
  {
    id: 'halftime',
    name: 'Half-time',
    kick: 'x.........x.....x.....x.........',
    snare: '........x...............x.......',
    hat: 'x...x...x...x...x...x...x...x...',
    open: '......x...............x.........',
    swing: 0,
    bass: 'x...............x.....x.........',
    roots: [0, 7],
  },
];

export const grooveById = (id: string) => GROOVES.find((g) => g.id === id) ?? GROOVES[2];
