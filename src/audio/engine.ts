import type { Clock } from '../music/clock';
import type { Groove } from './grooves';

/**
 * All sound: the metronome (kick + hat) and the scratch voice, a looping
 * "ahh" sample whose speed follows the record and volume follows the fader.
 */

/** Volume of the backing music bus. */
const MUSIC_LEVEL = 0.8;
export class AudioEngine {
  readonly ctx: AudioContext;
  private master: GainNode;
  private noise: AudioBuffer;
  private voice: { fwd: GainNode; rev: GainNode; srcs: AudioBufferSourceNode[] } | null = null;
  private sample: { fwd: AudioBuffer; rev: AudioBuffer } | null = null;
  private timer = 0;
  private nextStep = 0;
  private music: GainNode | null = null;

  // record speed tracking
  private lastPos = 0;
  private lastT = 0;
  private vel = 0;
  /** The next updateVoice() only takes the position in (no jump from an old one). */
  private fresh = true;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);
    this.noise = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.1), this.ctx.sampleRate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  }

  /** Must run from a user gesture (click / key) or the browser keeps audio muted. */
  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
    if (!this.voice) this.startVoice();
  }

  /** Synth vocal "ahh": a few formants on a wobbling pitch, plus some noise. */
  private makeSample() {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.2);
    const fwd = this.ctx.createBuffer(1, len, sr);
    const d = fwd.getChannelData(0);
    let max = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const f0 = 110 + 18 * Math.sin(t * 7);
      let v = 0;
      for (let h = 1; h <= 36; h++) {
        const fr = f0 * h;
        const w =
          Math.exp(-(((fr - 800) / 250) ** 2)) +
          0.7 * Math.exp(-(((fr - 1300) / 300) ** 2)) +
          0.3 * Math.exp(-(((fr - 2600) / 500) ** 2));
        v += w * Math.sin(2 * Math.PI * fr * t);
      }
      v += (Math.random() - 0.5) * 0.6;
      d[i] = v;
      max = Math.max(max, Math.abs(v));
    }
    for (let i = 0; i < len; i++) d[i] /= max;
    const rev = this.ctx.createBuffer(1, len, sr);
    const r = rev.getChannelData(0);
    for (let i = 0; i < len; i++) r[i] = d[len - 1 - i];
    return { fwd, rev };
  }

  private startVoice() {
    this.sample ??= this.makeSample();
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 180;
    hp.connect(this.master);
    const mk = (buf: AudioBuffer) => {
      const g = this.ctx.createGain();
      g.gain.value = 0;
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.connect(g).connect(hp);
      s.start();
      return { g, s };
    };
    const f = mk(this.sample.fwd);
    const b = mk(this.sample.rev);
    this.voice = { fwd: f.g, rev: b.g, srcs: [f.s, b.s] };
  }

  /** Call every frame with the record position (strokes) and fader (0..1). */
  updateVoice(pos: number, fader: number): void {
    if (!this.voice) return;
    const t = this.ctx.currentTime;
    if (this.fresh) {
      this.fresh = false;
      this.lastPos = pos;
      this.lastT = t;
      return;
    }
    const dt = t - this.lastT;
    if (dt <= 0) return;
    const raw = (pos - this.lastPos) / dt;
    this.vel += (raw - this.vel) * Math.min(1, dt / 0.03);
    this.lastPos = pos;
    this.lastT = t;

    const speed = Math.abs(this.vel);
    const rate = Math.min(3, Math.max(0.05, speed / 2.5));
    const level = speed > 0.3 ? 0.55 * fader * Math.min(1, speed / 1.5) : 0;
    for (const s of this.voice.srcs) s.playbackRate.setTargetAtTime(rate, t, 0.01);
    this.voice.fwd.gain.setTargetAtTime(this.vel > 0 ? level : 0, t, 0.008);
    this.voice.rev.gain.setTargetAtTime(this.vel < 0 ? level : 0, t, 0.008);
  }

  /**
   * Silence the voice and forget the record speed. Call when a new source of
   * record positions takes over (the rhythm demo, then the player's controller),
   * so the jump between their positions is not heard as a fast move.
   */
  resetVoice(): void {
    this.vel = 0;
    this.fresh = true;
    if (!this.voice) return;
    const t = this.ctx.currentTime;
    this.voice.fwd.gain.setTargetAtTime(0, t, 0.008);
    this.voice.rev.gain.setTargetAtTime(0, t, 0.008);
  }

  private click(t: number, high: boolean) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = high ? 1500 : 1000;
    g.gain.setValueAtTime(0.15, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.06);
  }

  private snare(t: number, ghost: boolean) {
    const out = this.music!;
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.7;
    const v = ghost ? 0.08 : 0.38;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (ghost ? 0.06 : 0.16));
    s.connect(f).connect(g).connect(out);
    s.start(t);
    s.stop(t + 0.18);
    if (ghost) return;
    const o = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
    og.gain.setValueAtTime(0.25, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(og).connect(out);
    o.start(t);
    o.stop(t + 0.12);
  }

  private hihat(t: number, open: boolean, accent: boolean) {
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = 7500;
    const len = open ? 0.09 : 0.035;
    g.gain.setValueAtTime(accent ? 0.11 : 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f).connect(g).connect(this.music!);
    s.start(t);
    s.stop(t + len + 0.01);
  }

  private bassNote(t: number, semis: number, dur: number) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 55 * 2 ** (semis / 12);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.01);
    g.gain.setTargetAtTime(0, t + dur * 0.8, 0.04);
    o.connect(g).connect(this.music!);
    o.start(t);
    o.stop(t + dur + 0.3);
  }

  /** Soft electric-piano-like chord: sines with a slow fade. */
  private chord(t: number, root: number, tones: number[], dur: number) {
    for (const tone of tones) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = 55 * 2 ** ((root + tone) / 12);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.045, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.002, t + dur);
      o.connect(g).connect(this.music!);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  private kickTo(t: number, accent: boolean) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(accent ? 150 : 135, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.75, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.music!);
    o.start(t);
    o.stop(t + 0.32);
  }

  /** Music volume, 0..1. */
  setMusicLevel(v: number): void {
    this.music ??= this.makeMusicBus();
    this.music.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  private makeMusicBus() {
    const g = this.ctx.createGain();
    g.gain.value = MUSIC_LEVEL;
    g.connect(this.master);
    return g;
  }

  /**
   * Look-ahead scheduler: every 25 ms, queue the 16th steps of the next 120 ms.
   * Count-in (song time < 0) clicks on each beat; after that the groove plays
   * and loops with no end until stopBeat().
   */
  startBeat(clock: Clock, bpm: number, countInBeats: number, groove: Groove): void {
    this.stopBeat();
    this.music ??= this.makeMusicBus();
    this.music.gain.cancelScheduledValues(this.ctx.currentTime);
    this.music.gain.setValueAtTime(MUSIC_LEVEL, this.ctx.currentTime);
    this.nextStep = -countInBeats * 4;
    this.runBeat(clock, 60 / bpm / 4, groove);
  }

  /**
   * Pause: freeze all sound and time. Suspending the AudioContext stops its
   * clock, so the song clock (built on it) stops at the same instant too.
   */
  async pauseBeat(): Promise<void> {
    this.stopBeat();
    if (this.music) {
      // Steps already queued (up to 120 ms ahead) would sound on resume, out
      // of place: keep the music silent until the song carries on.
      this.music.gain.cancelScheduledValues(this.ctx.currentTime);
      this.music.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    await this.ctx.suspend();
  }

  /**
   * Resume after pauseBeat(): the song clock is set so that song time `at`
   * comes after `leadBeats` beats of count-in clicks, then the groove carries
   * on from there.
   */
  async resumeBeat(clock: Clock, bpm: number, groove: Groove, at: number, leadBeats: number): Promise<void> {
    await this.ctx.resume();
    const beat = 60 / bpm;
    const step = beat / 4;
    // Only now: currentTime moves again once the context runs.
    clock.resumeAt(at, leadBeats * beat);
    for (let k = 0; k < leadBeats; k++) this.click(clock.toCtx(at - (leadBeats - k) * beat), k === 0);
    this.music ??= this.makeMusicBus();
    this.music.gain.setValueAtTime(MUSIC_LEVEL, clock.toCtx(at) - 0.005);
    this.nextStep = Math.ceil(at / step - 1e-6);
    this.runBeat(clock, step, groove);
  }

  private runBeat(clock: Clock, step: number, groove: Groove) {
    clearInterval(this.timer);
    const tick = () => {
      while (this.nextStep * step < clock.now() + 0.12) {
        const n = this.nextStep++;
        if (n < 0) {
          if (n % 4 === 0) this.click(clock.toCtx(n * step), n % 16 === 0);
          continue;
        }
        this.playStep(clock, n, step, groove);
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  private playStep(clock: Clock, n: number, step: number, gr: Groove) {
    const i = n % 32;
    const beatStart = n % 4 === 0;
    if (gr.id === 'click') {
      if (beatStart) this.click(clock.toCtx(n * step), n % 16 === 0);
      return;
    }
    if (gr.id === 'off') return;
    // swing pushes the off 16ths (e and a) a little late
    const late = n % 2 === 1 ? gr.swing * step : 0;
    const t = clock.toCtx(n * step + late);
    if (gr.kick[i] === 'x') this.kickTo(t, i % 16 === 0);
    if (gr.snare[i] === 'x' || gr.snare[i] === 'o') this.snare(t, gr.snare[i] === 'o');
    if (gr.open?.[i] === 'x') this.hihat(t, true, false);
    else if (gr.hat[i] === 'x') this.hihat(t, false, n % 4 === 0);
    const bar = i < 16 ? 0 : 1;
    if (gr.roots && gr.bass?.[i] === 'x') {
      let len = 1;
      while (i + len < 32 && gr.bass[i + len] === '.' && len < 6) len++;
      this.bassNote(t, gr.roots[bar], len * step);
    }
    if (gr.roots && gr.chord && i % 16 === 0) this.chord(t, gr.roots[bar], gr.chord, 16 * step);
  }

  stopBeat(): void {
    clearInterval(this.timer);
  }
}

let shared: AudioEngine | null = null;
export const audio = () => (shared ??= new AudioEngine());
