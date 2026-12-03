import type { Stroke } from '../music/patterns';

/** How long (s) the ghost stays red after a move the wrong way. */
const WRONG_SEC = 0.45;
/** Hide the ghost once it is this many beats behind the music (the player stopped). */
const LOST_BEATS = 1;

export interface GhostState {
  /** Song time the player's hands are at in the rhythm. */
  t: number;
  /** The last move went the wrong way. */
  wrong: boolean;
}

/**
 * The ghost cursor: where the player's hands are in the rhythm, next to the
 * music's own playhead.
 *
 * Each move the player makes puts the ghost on the note it belongs to, and
 * from there it runs along with the music. So a move made early puts the
 * ghost ahead of the playhead, by just that much. If the player is late, the
 * ghost stops at the next note and waits there, behind the playhead, until
 * they move. A move the wrong way (a pull where a push was due) turns it red.
 */
export class Ghost {
  /** The note the hands are on (index into strokes), -1 = not started. */
  private note = -1;
  /** When the move onto that note began (song time). */
  private at = 0;
  private wrongAt = -Infinity;

  constructor(private strokes: Stroke[]) {}

  /** A move by the player (from Scorer.onMove). */
  move(dir: 1 | -1, t: number, note: number | null): void {
    if (note !== null) {
      // Credited to a note: the ghost is exactly there.
      if (note < this.note) return; // an old move reported late: ignore
      this.note = note;
      this.at = t;
      return;
    }
    // Not near any note: guess it is the player's next move in the pattern.
    const next = this.strokes[this.note + 1];
    if (next && next.dir === dir) {
      this.note++;
      this.at = t;
    } else {
      this.wrongAt = t;
    }
  }

  /** The tempo changed: every song time is now `f` times what it was. */
  retime(f: number): void {
    this.at *= f;
    this.wrongAt *= f;
  }

  /** The scorer found a move that went the wrong way for its note. */
  wrong(t: number): void {
    this.wrongAt = t;
  }

  /** Where to draw the ghost at song time `now`, or null to hide it. */
  state(now: number, beatSec: number): GhostState | null {
    const st = this.strokes[this.note];
    if (!st) return null;
    let t = st.t0 + (now - this.at);
    const next = this.strokes[this.note + 1];
    if (next) t = Math.min(t, next.t0);
    if (now - t > LOST_BEATS * beatSec) return null;
    return { t, wrong: now - this.wrongAt < WRONG_SEC };
  }
}
