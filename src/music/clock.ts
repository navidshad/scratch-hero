/**
 * Song clock on top of the AudioContext, so the picture and the metronome
 * read the same time and never drift apart.
 * Song time 0 = first beat of the first scored bar. Count-in is negative.
 */
export class Clock {
  private t0 = 0;
  running = false;

  constructor(private ctx: AudioContext) {}

  /** Start so that song time 0 happens `leadIn` seconds from now. */
  start(leadIn: number): void {
    this.t0 = this.ctx.currentTime + leadIn;
    this.running = true;
  }

  stop(): void {
    this.running = false;
  }

  /** After a pause: carry on so that song time `at` comes `leadIn` seconds from now. */
  resumeAt(at: number, leadIn: number): void {
    this.t0 = this.ctx.currentTime + leadIn - at;
    this.running = true;
  }

  /** Audio-context time of a song time (for scheduling sounds). */
  toCtx(songT: number): number {
    return this.t0 + songT;
  }

  now(): number {
    return this.ctx.currentTime - this.t0;
  }

  /** Song time of an event stamped with performance.now(). */
  fromPerf(perfMs: number): number {
    return this.now() + (perfMs - performance.now()) / 1000;
  }
}
