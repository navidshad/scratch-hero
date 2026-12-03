import type { Sample } from '../input/types';
import type { Stroke } from '../music/patterns';

export type Judgement = 'perfect' | 'good' | 'miss';

/** How far (s) a move may be from its target and still be matched to it. */
export const MATCH_WINDOW = 0.18;

/**
 * Decide how good one hit was.
 * @param deltaMs  user onset minus target onset, in ms. Negative = early, positive = late.
 */
export function judge(deltaMs: number): Judgement {
  // TODO(human): return 'perfect', 'good' or 'miss' from the timing error.
  void deltaMs;
  return 'good';
}

/** Weight of each judgement in the accuracy %. */
const WEIGHT: Record<Judgement, number> = { perfect: 1, good: 0.6, miss: 0 };

export interface StrokeResult {
  judgement: Judgement | null;
  /** null when no move was matched (a plain miss). */
  deltaMs: number | null;
  /** Share of the stroke (0..1) where the fader was where it should be. null until the stroke is over. */
  faderScore: number | null;
}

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
   * Called for every move the player makes (`t` = when it began), with the
   * note it was credited to, or null if none (yet). A move that started
   * early can be reported again later, once creditHeld() gives it a note.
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
    this.results = strokes.map(() => ({ judgement: null, deltaMs: null, faderScore: null }));
  }

  /** Add more target strokes (the next loop of an endless run). Must come after the ones already there. */
  add(more: Stroke[]): void {
    for (const st of more) {
      this.strokes.push(st);
      this.results.push({ judgement: null, deltaMs: null, faderScore: null });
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
    this.creditHeld(now);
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
   * A note that reaches the hit line while you are already moving its way
   * counts, even if the move began before the window: on screen, a hit looks
   * like "my trail is heading into the box when the note gets there", and
   * players start a little early to get there in time. It is credited as the
   * earliest allowed hit, so the timing stats still show it was early.
   */
  private creditHeld(now: number) {
    while (this.moves.length && this.moves[0].t1 < now - 2) this.moves.shift();
    for (let i = this.open; i < this.strokes.length; i++) {
      const st = this.strokes[i];
      if (st.t0 > now) break;
      if (this.results[i].judgement !== null) continue;
      const early = st.t0 - MATCH_WINDOW;
      const m = this.moves.find((m) => !m.used && m.dir === st.dir && m.t0 < early && m.t1 >= early);
      if (m) {
        this.hit(i, m, -MATCH_WINDOW);
        this.onMove?.(m.dir, m.t0, i);
      }
    }
  }

  private hit(i: number, m: Move, delta: number) {
    m.used = true;
    const r = this.results[i];
    r.deltaMs = Math.round(delta * 1000);
    r.judgement = judge(r.deltaMs);
    if (r.judgement === 'miss') this.combo = 0;
    else this.bestCombo = Math.max(this.bestCombo, ++this.combo);
    this.onJudge?.(i, r);
  }

  private onset(dir: 1 | -1, t: number) {
    this.endMove(t);
    const move: Move = { dir, t0: t, t1: Infinity, used: false };
    this.moves.push(move);
    let best = -1;
    let bestDist = Infinity;
    for (let i = this.open; i < this.strokes.length; i++) {
      const st = this.strokes[i];
      if (st.t0 > t + MATCH_WINDOW) break;
      if (st.dir !== dir || this.results[i].judgement !== null) continue;
      const dist = Math.abs(t - st.t0);
      if (dist <= MATCH_WINDOW && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }
    // No note near it yet: kept, it may still be credited by creditHeld().
    if (best >= 0) this.hit(best, move, t - this.strokes[best].t0);
    this.onMove?.(dir, t, best >= 0 ? best : null);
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
