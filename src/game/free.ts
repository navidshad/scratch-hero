import type { Sample } from '../input/types';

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
    // TODO(human): update `count`, `dir` and `edge` from this sample.
    void [s, this.dir, this.edge]; // placeholder, so it type-checks until then: remove
  }
}
