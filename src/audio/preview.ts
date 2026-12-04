import { Clock } from '../music/clock';
import { BEATS_PER_BAR } from '../music/patterns';
import { audio } from './engine';
import type { Groove } from './grooves';

/** How long a preview plays before it stops by itself. */
const BARS = 4;
/** Seconds before the first beat, so it is not clipped. */
const LEAD_SEC = 0.1;

/**
 * Hear a backing track on its own, at the practice tempo, to choose it before
 * a run. It borrows the run's music player, so stop() it before a run starts
 * or carries on.
 */
export class GroovePreview {
  /** The groove being previewed, or null. */
  playing: Groove | null = null;
  private timer = 0;

  constructor(
    private onChange: () => void,
    /** True while a run is paused: the audio goes back to frozen afterwards. */
    private isPaused: () => boolean,
  ) {}

  /** Must run from a click (browsers only start audio on a user gesture). */
  async play(groove: Groove, bpm: number): Promise<void> {
    clearTimeout(this.timer);
    const eng = audio();
    eng.stopBeat();
    this.playing = groove;
    this.onChange();
    // A new object per call, to tell whether this call is still the latest.
    const mine = (this.latest = {});
    await eng.resume();
    // A recorded loop still downloading would lose its first beats.
    await eng.preloadGroove(groove)?.catch(() => {});
    if (mine !== this.latest || !this.playing) return;
    const clock = new Clock(eng.ctx);
    clock.start(LEAD_SEC);
    eng.startBeat(clock, bpm, 0, groove);
    const sec = LEAD_SEC + (BARS * BEATS_PER_BAR * 60) / bpm;
    this.timer = window.setTimeout(() => this.stop(), sec * 1000);
  }

  private latest: object = {};

  stop(): void {
    if (!this.playing) return;
    this.playing = null;
    clearTimeout(this.timer);
    const eng = audio();
    eng.stopBeat();
    if (this.isPaused()) void eng.pauseBeat();
    this.onChange();
  }
}

/** The preview scratch, as [seconds, record position in strokes] points. */
const PATH: [number, number][] = [
  [0, 0],
  [1.1, 2.4], // the sound itself, at about normal speed
  [1.45, 0], // quickly back to the cue
  [1.75, 1], // then two baby scratches
  [2.05, 0],
  [2.35, 1],
  [2.65, 0],
];

/** The preview hand `t` seconds in; null once it is over. */
export function previewHand(t: number): { pos: number; fader: number } | null {
  const i = PATH.findIndex(([at]) => at > t);
  if (i < 0) return null;
  const [t0, x0] = PATH[Math.max(0, i - 1)];
  const [t1, x1] = PATH[i];
  const u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
  // The long first push is steady; the scratches ease in and out like a hand.
  const k = i === 1 ? u : (1 - Math.cos(Math.PI * u)) / 2;
  // The fader is closed on the quick way back, so only the intended sounds are heard.
  return { pos: x0 + (x1 - x0) * k, fader: i === 2 ? 0 : 1 };
}

/**
 * Hear a jog sound before choosing it: a short scratch with it. The screen
 * calls tick() every frame, in place of the player's hands while it runs.
 */
export class VoicePreview {
  /** The id of the sound being previewed, or null. */
  playing: string | null = null;
  /** performance.now() when the sound was ready; null while it loads. */
  private t0: number | null = null;
  private latest: object = {};

  constructor(
    private onChange: () => void,
    private isPaused: () => boolean,
    /** The sound the player has chosen, put back afterwards. */
    private chosen: () => string,
  ) {}

  /** Must run from a click (browsers only start audio on a user gesture). */
  async play(id: string): Promise<void> {
    this.playing = id;
    this.t0 = null;
    this.onChange();
    const mine = (this.latest = {});
    const eng = audio();
    await eng.resume();
    await eng.setVoice(id);
    if (mine !== this.latest || !this.playing) return;
    eng.resetVoice();
    this.t0 = performance.now();
  }

  /** True while the preview has the record (the player's hands are not heard). */
  tick(): boolean {
    if (!this.playing) return false;
    if (this.t0 === null) return true;
    const hand = previewHand((performance.now() - this.t0) / 1000);
    if (!hand) {
      this.stop();
      return false;
    }
    audio().updateVoice(hand.pos, hand.fader);
    return true;
  }

  stop(): void {
    if (!this.playing) return;
    this.playing = null;
    const eng = audio();
    eng.resetVoice();
    void eng.setVoice(this.chosen());
    if (this.isPaused()) void eng.pauseBeat();
    this.onChange();
  }
}
