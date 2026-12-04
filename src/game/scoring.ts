import type { Sample } from '../input/types';
import type { Stroke } from '../music/patterns';

export type Judgement = 'perfect' | 'good' | 'miss';

/** How far (s) a move may be from its target and still be matched to it. */
export const MATCH_WINDOW = 0.18;

/** A hit this close (ms) to its target, early or late, is perfect. */
export const PERFECT_MS = 35;

/**
 * Decide how good one hit was. Anything inside the match window is at least
 * good: a move held into the note arrives here as exactly -MATCH_WINDOW.
 * @param deltaMs  user onset minus target onset, in ms. Negative = early, positive = late.
 */
export function judge(deltaMs: number): Judgement {
  const off = Math.abs(deltaMs);
  if (off <= PERFECT_MS) return 'perfect';
  return off <= MATCH_WINDOW * 1000 ? 'good' : 'miss';
}

/** Weight of each judgement in the accuracy %. */
const WEIGHT: Record<Judgement, number> = { perfect: 1, good: 0.6, miss: 0 };

export interface StrokeResult {
  judgement: Judgement | null;
  /** null when no move was matched (a plain miss). */
  deltaMs: number | null;
  /** Share of the stroke (0..1) where the fader was where it should be. null until the stroke is over. */
  faderScore: number | null;
  /** Missed because the move nearest the note went the other way. */
  wrongWay: boolean;
}

const emptyResult = (): StrokeResult => ({ judgement: null, deltaMs: null, faderScore: null, wrongWay: false });

export interface Summary {
  total: number;
  perfect: number;
  good: number;
  miss: number;
  accuracy: number;
  avgDeltaMs: number;
  deltas: number[];
  recordPct: number;
  faderPct: number;
  /** Silent strokes where the fader was open (heard when it should not be). */
  leakySilent: number;
  /** Sound strokes where the fader was closed. */
  mutedSound: number;
  /** Notes missed by moving the wrong way (a push where a pull was due, or back). */
  wrongWay: number;
  bestCombo: number;
}

/**
 * Minimum move (in strokes) that counts as a real push or pull: 0.05 of a
 * quarter turn is about 4.5° of jog. Small on purpose: how far to turn is
 * the player's choice, only timing and direction are scored.
 */
const MOVE = 0.05;
/**
 * A move is seen only once it has gone MOVE far, which for a small, slow move
 * can be well after it began (its onset time is still the real start). So a
 * stroke is called a miss this much later than the match window.
 */
const DETECT_GRACE = 0.25;
/**
 * How long (s) to wait after a candidate move before trusting that no move
 * nearer the note is still coming (a move is seen a little after it starts).
 */
const SETTLE = 0.06;
/** Smaller changes are treated as noise. */
const EPS = 0.01;
/** No movement for this long (s) = the hand stopped. */
const REST = 0.07;

/** One push or pull the player made: from its onset until it turned or stopped. */
interface Move {
  dir: 1 | -1;
  t0: number;
  /** Infinity while the move is still going. */
  t1: number;
  /** Already credited to a note (one move = one note). */
  used: boolean;
}

/** A move that could be the one meant for a note, and how far from it (s). */
interface Candidate {
  move: Move;
  dist: number;
  /** Began before the window and was still going when the note arrived. */
  held: boolean;
}

/**
 * Turns the stream of input samples into stroke onsets and matches them
 * against the target strokes as the song plays.
 */
export class Scorer {
  readonly results: StrokeResult[];
  combo = 0;
  bestCombo = 0;
  /** Called when a stroke gets its timing judgement (hit or miss). */
  onJudge: ((index: number, r: StrokeResult) => void) | null = null;
  /**
   * Called for every move the player makes (`t` = when it began) with note
   * null, then again with the note's index once it is credited to one.
   */
  onMove: ((dir: 1 | -1, t: number, note: number | null) => void) | null = null;

  // onset detector state
  private dir: 0 | 1 | -1 = 0;
  private ext = 0; // anchor (at rest) or furthest point in the current direction
  private extT = 0;
  private leaveT: number | null = null;
  private lastPos = 0;
  /** Where the record was when it last moved by more than EPS (rest detection). */
  private restRef = 0;
  private lastMoveT = -Infinity;
  private started = false;
  /** Strokes before this index are fully scored; the loops below start here. */
  private open = 0;
  /** Recent moves (older ones are dropped). */
  private moves: Move[] = [];

  constructor(
    private strokes: Stroke[],
    private samples: Sample[],
  ) {
    this.results = strokes.map(emptyResult);
  }

  /** Add more target strokes (the next loop of an endless run). Must come after the ones already there. */
  add(more: Stroke[]): void {
    for (const st of more) {
      this.strokes.push(st);
      this.results.push(emptyResult());
    }
  }

  /**
   * Start reading moves afresh from this sample (after a pause): where the
   * record is now becomes the resting point, so whatever the hand did while
   * paused is not taken as a move.
   */
  resync(s: Sample): void {
    this.endMove(s.t);
    this.dir = 0;
    this.ext = this.lastPos = this.restRef = s.pos;
    this.extT = this.lastMoveT = s.t;
    this.leaveT = null;
    this.started = true;
  }

  /**
   * The tempo changed (while paused): every song time is now `f` times what
   * it was. The strokes and samples are scaled by the caller (they are shared).
   */
  retime(f: number): void {
    this.extT *= f;
    this.lastMoveT *= f;
    if (this.leaveT !== null) this.leaveT *= f;
    for (const m of this.moves) {
      m.t0 *= f;
      m.t1 *= f;
    }
  }

  /** Feed every new sample, in time order. */
  feed(s: Sample): void {
    if (!this.started) {
      this.started = true;
      this.ext = this.lastPos = this.restRef = s.pos;
      this.extT = this.lastMoveT = s.t;
      return;
    }
    this.checkRest(s.t);

    if (this.dir === 0) {
      const d = s.pos - this.ext;
      if (Math.abs(d) <= EPS) this.leaveT = null;
      else if (this.leaveT === null) this.leaveT = s.t;
      if (Math.abs(d) >= MOVE) {
        const dir = d > 0 ? 1 : -1;
        this.onset(dir, this.leaveT ?? s.t);
        this.dir = dir;
        this.ext = s.pos;
        this.extT = s.t;
      }
    } else if ((s.pos - this.ext) * this.dir > 0) {
      this.ext = s.pos;
      this.extT = s.t;
    } else if ((this.ext - s.pos) * this.dir >= MOVE) {
      // Turned around: the new stroke started at the turning point.
      const dir = this.dir === 1 ? -1 : 1;
      this.onset(dir, this.extT);
      this.dir = dir;
      this.ext = s.pos;
      this.extT = s.t;
    }

    // Compare with a reference point, not the previous sample: a slow, small
    // move changes very little between two samples but is still moving.
    if (Math.abs(s.pos - this.restRef) > EPS) {
      this.lastMoveT = s.t;
      this.restRef = s.pos;
    }
    this.lastPos = s.pos;
  }

  /** Call every frame: closes strokes whose time has passed. */
  update(now: number): void {
    this.checkRest(now);
    this.decide(now);
    for (let i = this.open; i < this.strokes.length; i++) {
      const st = this.strokes[i];
      if (st.t0 + MATCH_WINDOW + DETECT_GRACE >= now) break;
      const r = this.results[i];
      if (r.judgement === null) {
        r.judgement = 'miss';
        this.combo = 0;
        this.onJudge?.(i, r);
      }
      if (r.faderScore === null && now > st.t1) r.faderScore = this.faderScore(st);
      if (r.faderScore !== null && i === this.open) this.open++;
    }
  }

  summary(): Summary {
    const done = this.results.filter((r) => r.judgement !== null);
    const count = (j: Judgement) => done.filter((r) => r.judgement === j).length;
    const deltas = done.filter((r) => r.deltaMs !== null && r.judgement !== 'miss').map((r) => r.deltaMs!);
    const faders = this.results.map((r) => r.faderScore).filter((f): f is number => f !== null);
    const total = done.length;
    const perfect = count('perfect');
    const good = count('good');
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

    let leakySilent = 0;
    let mutedSound = 0;
    this.results.forEach((r, i) => {
      if (r.faderScore !== null && r.faderScore < 0.7) {
        if (this.strokes[i].sound) mutedSound++;
        else leakySilent++;
      }
    });

    return {
      total,
      perfect,
      good,
      miss: count('miss'),
      accuracy: total ? (100 * done.reduce((a, r) => a + WEIGHT[r.judgement!], 0)) / total : 0,
      avgDeltaMs: avg(deltas),
      deltas,
      recordPct: total ? (100 * (perfect + good)) / total : 0,
      faderPct: 100 * avg(faders),
      leakySilent,
      mutedSound,
      wrongWay: this.results.filter((r) => r.wrongWay).length,
      bestCombo: this.bestCombo,
    };
  }

  private checkRest(t: number) {
    if (this.dir !== 0 && t - this.lastMoveT > REST) {
      this.endMove(this.lastMoveT);
      this.dir = 0;
      this.ext = this.lastPos;
      this.leaveT = null;
    }
  }

  private endMove(t: number) {
    const m = this.moves[this.moves.length - 1];
    if (m && m.t1 === Infinity) m.t1 = Math.max(m.t0, t);
  }

  /**
   * Judge each note by the move nearest to it, whichever way that move goes.
   *
   * If a move began before the window and was still going when the note
   * arrived ("held"), that is what the hand was doing at the note, and it
   * decides (players start a little early to get there in time; it counts as
   * the earliest allowed hit). Otherwise the move that began nearest the note,
   * within MATCH_WINDOW, decides. If it went the note's way, it is a hit; if
   * not, the note is missed the wrong way. So a push where a pull is due is
   * caught even when the hand pulled back just before it.
   *
   * A move that began early is only trusted once as much time has passed
   * after the note (plus SETTLE): until then a nearer move could still come.
   */
  private decide(now: number) {
    while (this.moves.length && this.moves[0].t1 < now - 2) this.moves.shift();
    for (let i = this.open; i < this.strokes.length; i++) {
      const st = this.strokes[i];
      if (st.t0 - MATCH_WINDOW > now) break;
      if (this.results[i].judgement !== null) continue;
      const c = this.nearest(st);
      if (!c) continue;
      const wait = c.held || c.move.t0 >= st.t0 ? 0 : c.dist;
      if (now < st.t0 + wait + SETTLE) continue;
      if (c.move.dir === st.dir) this.hit(i, c.move, c.held ? -MATCH_WINDOW : c.move.t0 - st.t0);
      else this.wrong(i, c.move.t0 - st.t0);
    }
  }

  private nearest(st: Stroke): Candidate | null {
    let best: Candidate | null = null;
    for (const m of this.moves) {
      if (m.used) continue;
      const d = m.t0 - st.t0;
      // Only one move can be going at the note's time; it decides.
      if (d < -MATCH_WINDOW && m.t1 > st.t0) return { move: m, dist: MATCH_WINDOW, held: true };
      if (Math.abs(d) > MATCH_WINDOW) continue;
      const c: Candidate = { move: m, dist: Math.abs(d), held: false };
      // Nearer wins; on a tie, the move going the note's way.
      if (!best || c.dist < best.dist || (c.dist === best.dist && m.dir === st.dir && best.move.dir !== st.dir)) best = c;
    }
    return best;
  }

  private hit(i: number, m: Move, delta: number) {
    m.used = true;
    const r = this.results[i];
    r.deltaMs = Math.round(delta * 1000);
    r.judgement = judge(r.deltaMs);
    if (r.judgement === 'miss') this.combo = 0;
    else this.bestCombo = Math.max(this.bestCombo, ++this.combo);
    this.onJudge?.(i, r);
    this.onMove?.(m.dir, m.t0, i);
  }

  /** The move nearest the note went the other way. It stays free for its own note. */
  private wrong(i: number, delta: number) {
    const r = this.results[i];
    r.deltaMs = Math.round(delta * 1000);
    r.judgement = 'miss';
    r.wrongWay = true;
    this.combo = 0;
    this.onJudge?.(i, r);
  }

  private onset(dir: 1 | -1, t: number) {
    this.endMove(t);
    this.moves.push({ dir, t0: t, t1: Infinity, used: false });
    this.onMove?.(dir, t, null);
  }

  /** Time-weighted share of the stroke where the fader matched (open for sound, closed for silent). */
  private faderScore(st: Stroke): number {
    const ss = this.samples;
    let i = 0;
    while (i < ss.length && ss[i].t <= st.t0) i++;
    let fader = i > 0 ? ss[i - 1].fader : ss[0]?.fader ?? 0;
    let t = st.t0;
    let good = 0;
    const add = (until: number) => {
      if ((fader > 0.5) === st.sound) good += until - t;
      t = until;
    };
    for (; i < ss.length && ss[i].t < st.t1; i++) {
      add(ss[i].t);
      fader = ss[i].fader;
    }
    add(st.t1);
    return good / (st.t1 - st.t0);
  }
}
