import type { Sample } from './types';

/** Time-ordered list of input samples for one run. */
export class Recorder {
  readonly samples: Sample[] = [];

  push(s: Sample): void {
    const last = this.samples[this.samples.length - 1];
    // Inputs can arrive slightly out of order (event time vs frame time).
    if (last && s.t < last.t) s = { ...s, t: last.t };
    this.samples.push(s);
  }

  clear(): void {
    this.samples.length = 0;
  }

  /** Index of the first sample with t >= time (binary search). */
  indexAt(time: number): number {
    let lo = 0;
    let hi = this.samples.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].t < time) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
}
