import type { Sample } from '../input/types';

/** Strokes the record must travel to start a move: less is a resting hand's jitter. */
const MIN_MOVE = 0.05;

/**
 * Free play has no notes to score, so it counts the record moves instead:
 * each push and each pull is one move. Samples arrive one at a time.
 */
export class MoveCounter {
  count = 0;
  /** Which way the current move goes: 1 push, -1 pull, 0 none yet. */
  private dir: 1 | -1 | 0 = 0;
  /** Furthest record position of the current move (in strokes); null = no sample yet. */
  private edge: number | null = null;

  /** A new run. */
  reset(): void {
    this.count = 0;
    this.resync();
  }

  /** After a pause the hands may be anywhere: start reading moves afresh. */
  resync(): void {
    this.dir = 0;
    this.edge = null;
  }

  push(s: Sample): void {
    if (this.edge === null) {
      this.edge = s.pos;
      return;
    }
    const d = s.pos - this.edge;
    const way = d > 0 ? 1 : -1;
    // Going on the same way only carries the edge along; a new way has to travel far enough to count.
    if (way !== this.dir) {
      if (Math.abs(d) < MIN_MOVE) return;
      this.dir = way;
      this.count++;
    } else if (d === 0) return;
    this.edge = s.pos;
  }
}
