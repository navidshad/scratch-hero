/**
 * The lesson catalog: scratch types and the rhythm exercises for each.
 *
 * Scratch descriptions follow the common public definitions (see Wikipedia,
 * "Scratching" and "Turntablism"). The levels follow the usual order of
 * open turntablism courses: record-only scratches first, then the ones the
 * fader shapes, then fader clicks. The rhythms are written for this app and
 * follow plain music teaching order: quarter notes, eighths, rests and
 * off-beats, sixteenths, then triplets.
 *
 * Bars use the step code in patterns.ts (F B f b . -).
 */

export interface Exercise {
  id: string;
  scratchId: string;
  title: string;
  /** What the exercise trains, one short line. */
  focus: string;
  /** One loop. It repeats until the player stops. */
  bars: string[];
  /** Suggested start tempo. */
  bpm: number;
}

export interface ScratchType {
  id: string;
  name: string;
  /** 1 = record only, 2 = fader shapes the sound, 3 = fader clicks. */
  level: 1 | 2 | 3;
  /** How to do it, short. */
  how: string;
  /** What the fader does. */
  fader: string;
  /** Short tip shown on the practice screen. */
  tip: string;
  /** False = can't be scored yet (needs fader-click detection). Listed so people know it exists. */
  playable: boolean;
}

export const SCRATCH_TYPES: ScratchType[] = [
  {
    id: 'baby',
    name: 'Baby',
    level: 1,
    how: 'Push the record forward, then pull it back. No gap between the two.',
    fader: 'Open the whole time.',
    tip: 'Fader open the whole time. Push, then pull.',
    playable: true,
  },
  {
    id: 'drag',
    name: 'Drag',
    level: 1,
    how: 'A slow baby. Move the record slowly so the sound is low and long.',
    fader: 'Open the whole time.',
    tip: 'Slow and even. Spread the move over the whole note.',
    playable: true,
  },
  {
    id: 'tear',
    name: 'Tear',
    level: 1,
    how: 'Split one move in two with a tiny stop in the middle, like a push, push, pull.',
    fader: 'Open the whole time.',
    tip: 'Stop the record for a moment between the two parts.',
    playable: true,
  },
  {
    id: 'scribble',
    name: 'Scribble',
    level: 1,
    how: 'Tense the arm so the hand makes very short, fast wobbles on the record.',
    fader: 'Open the whole time.',
    tip: 'Short, fast wobbles. Keep the moves small.',
    playable: true,
  },
  {
    id: 'forward',
    name: 'Forward',
    level: 2,
    how: 'A baby where you only hear the push.',
    fader: 'Open on the push, closed on the pull.',
    tip: 'Sound on the push. Close the fader for the pull.',
    playable: true,
  },
  {
    id: 'backward',
    name: 'Backward',
    level: 2,
    how: 'A baby where you only hear the pull.',
    fader: 'Closed on the push, open on the pull.',
    tip: 'Push with the fader closed, open it for the pull.',
    playable: true,
  },
  {
    id: 'stab',
    name: 'Stab',
    level: 2,
    how: 'A very fast, short push. Only a short slice of the sound is heard.',
    fader: 'Open for a moment at the start of the push, then closed.',
    tip: 'Hit it hard and short. The pull back is silent.',
    playable: true,
  },
  {
    id: 'chirp',
    name: 'Chirp',
    level: 2,
    how: 'A baby where the fader closes right at the turn from push to pull.',
    fader: 'Open as you push, close at the top of the move.',
    tip: 'Open on each push, close as you pull back.',
    playable: true,
  },
  {
    id: 'transformer',
    name: 'Transformer',
    level: 3,
    how: 'Move the record slowly while you tap the fader open and closed.',
    fader: 'Starts closed. Quick taps open, always back to closed.',
    tip: 'Taps on the fader, slow record.',
    playable: false,
  },
  {
    id: 'flare',
    name: 'Flare',
    level: 3,
    how: 'A baby with fader clicks in the middle of each move.',
    fader: 'Starts open. Click it closed and open again during the move.',
    tip: 'Fader open, quick clicks closed.',
    playable: false,
  },
  {
    id: 'orbit',
    name: 'Orbit',
    level: 3,
    how: 'Flares on both the push and the pull, one after the other.',
    fader: 'Same clicks as a flare, on every move.',
    tip: 'Keep the clicks even on both moves.',
    playable: false,
  },
  {
    id: 'crab',
    name: 'Crab',
    level: 3,
    how: 'Flick the fader with several fingers in a row against the thumb.',
    fader: '3 or 4 very fast taps per move.',
    tip: 'Let the thumb spring the fader back.',
    playable: false,
  },
];

const ex = (scratchId: string, n: number, title: string, focus: string, bars: string[], bpm = 85): Exercise => ({
  id: `${scratchId}-${n}`,
  scratchId,
  title,
  focus,
  bars,
  bpm,
});

export const EXERCISES: Exercise[] = [
  // ── Baby ──
  ex('baby', 1, 'Quarter notes', 'One move per beat. Count 1 2 3 4.', ['F... B... F... B...']),
  ex('baby', 2, 'Quarters with a rest', 'Hold the record still on beat 4.', ['F... B... F... -...', 'B... F... B... -...']),
  ex('baby', 3, 'Eighth notes', 'Two moves per beat. Count 1 & 2 &.', ['F.B. F.B. F.B. F.B.'], 90),
  ex('baby', 4, 'Quarters and eighths', 'Switch speed in the middle of the bar.', ['F... B... F.B. F.B.', 'F.B. F.B. F... B...']),
  ex('baby', 5, 'Eighth rests', 'Rest on the & of beat 4. Don’t rush back in.', ['F.B. F.B. F.B. F.-.', 'B.F. B.F. B.F. B.-.']),
  ex('baby', 6, 'Off-beats', 'Move only on the &. Feel the gap on the beat.', ['-.F. -.B. -.F. -.B.']),
  ex('baby', 7, 'Sixteenth notes', 'Four moves per beat. Count 1 e & a.', ['FBFB F... BFBF B...'], 80),
  ex('baby', 8, 'Mixed values', 'Quarter, eighths and sixteenths in one bar.', ['F... B.F. BFBF B...', 'F.B. -... F.BF B...'], 80),
  ex('baby', 9, 'Triplets', 'Three moves per beat. Count 1 trip let.', ['FBF BFB FBF BFB'], 75),
  ex('baby', 10, 'Swing', 'Long-short in each beat, on a triplet grid.', ['F.B F.B F.B F.B'], 85),

  // ── Drag ──
  ex('drag', 1, 'Half notes', 'One slow move every two beats.', ['F....... B.......'], 80),
  ex('drag', 2, 'Whole notes', 'One move fills the whole bar.', ['F...............', 'B...............'], 80),
  ex('drag', 3, 'Drag and baby', 'A slow push, then fast eighths.', ['F....... B.F.B...'], 80),

  // ── Tear ──
  ex('tear', 1, 'Push in two', 'Two half pushes, one full pull.', ['F.F. B... F.F. B...']),
  ex('tear', 2, 'Pull in two', 'One push, two half pulls.', ['F... B.B. F... B.B.']),
  ex('tear', 3, 'Both ways', 'Two parts on the push and on the pull.', ['F.F. B.B. F.F. B.B.']),
  ex('tear', 4, 'Triplet tear', 'One push, two pulls in each beat.', ['FBB FBB FBB FBB'], 75),
  ex('tear', 5, 'Sixteenth tear', 'Push, then a fast pull in two.', ['F.BB F.BB F.BB F.BB'], 80),

  // ── Scribble ──
  ex('scribble', 1, 'One beat of scribble', 'Fast moves on beat 1, rest after.', ['FBFB -... FBFB -...'], 80),
  ex('scribble', 2, 'Steady scribble', 'Sixteenths the whole bar. Stay loose.', ['FBFB FBFB FBFB FBFB'], 80),

  // ── Forward ──
  ex('forward', 1, 'Quarter notes', 'Sound on every beat, silent pull after.', ['F.b. F.b. F.b. F.b.']),
  ex('forward', 2, 'On the beat', 'A short push on the beat, a quick silent pull.', ['Fb.. Fb.. Fb.. Fb..']),
  ex('forward', 3, 'Off-beats', 'Push on the &.', ['-.Fb -.Fb -.Fb -.Fb']),
  ex('forward', 4, 'Eighth notes', 'Push on every 1 and &.', ['FbFb FbFb FbFb FbFb'], 80),
  ex('forward', 5, 'Three-three-two', 'Pushes on 1, the & of 2, and 4 (3 + 3 + 2 eighths).', ['F.b. ..F. b... F.b.']),

  // ── Backward ──
  ex('backward', 1, 'Quarter notes', 'Silent push, sound on the pull.', ['f.B. f.B. f.B. f.B.']),
  ex('backward', 2, 'Pull on the &', 'Pull with sound on every &.', ['f.B. f.B. f.B. f.B.', 'f.B. f.B. f... B...']),
  ex('backward', 3, 'Call and answer', 'Two beats of forwards, two of backwards.', ['F.b. F.b. f.B. f.B.']),

  // ── Stab ──
  ex('stab', 1, 'Stabs on 1 and 3', 'Short and hard. Silent pull.', ['F-b. -... F-b. -...']),
  ex('stab', 2, 'Stab every beat', 'One short stab on each beat.', ['F-b. F-b. F-b. F-b.']),
  ex('stab', 3, 'Off-beat stabs', 'Stab on the & of each beat.', ['-.Fb -.Fb -.Fb -.Fb'], 80),

  // ── Chirp ──
  ex('chirp', 1, 'Chirps on the beat', 'One chirp per beat.', ['Fb.. Fb.. Fb.. Fb..']),
  ex('chirp', 2, 'Eighth chirps', 'A chirp on every 1 and &.', ['FbFb FbFb FbFb FbFb'], 80),
  ex('chirp', 3, 'Chirp and baby', 'A chirp, then a baby, and again.', ['Fb.. F.B. Fb.. F.B.']),
];

export const exercisesFor = (scratchId: string) => EXERCISES.filter((e) => e.scratchId === scratchId);

export const scratchById = (id: string) => SCRATCH_TYPES.find((s) => s.id === id) ?? SCRATCH_TYPES[0];

export const exerciseById = (id: string | null | undefined) => EXERCISES.find((e) => e.id === id) ?? EXERCISES[0];

/** The exercise after this one in catalog order (wraps around). */
export function nextExercise(id: string): Exercise {
  const i = EXERCISES.findIndex((e) => e.id === id);
  return EXERCISES[(i + 1) % EXERCISES.length];
}
