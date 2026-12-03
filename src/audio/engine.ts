import type { Clock } from '../music/clock';

/**
 * All sound: the metronome (kick + hat) and the scratch voice, a looping
 * "ahh" sample whose speed follows the record and volume follows the fader.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  private master: GainNode;
  private noise: AudioBuffer;
  private voice: { fwd: GainNode; rev: GainNode; srcs: AudioBufferSourceNode[] } | null = null;
  private sample: { fwd: AudioBuffer; rev: AudioBuffer } | null = null;
  private timer = 0;
  private nextBeat = 0;

  // record speed tracking
  private lastPos = 0;
  private lastT = 0;
  private vel = 0;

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

  private kick(t: number, accent: boolean) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(accent ? 160 : 140, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.25);
  }

  private hat(t: number) {
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = 'highpass';
    f.frequency.value = 7000;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + 0.06);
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

  /**
   * Look-ahead scheduler: every 25 ms, queue the beats of the next 120 ms.
   * Count-in beats (song time < 0) click; the run plays kick + hat.
   */
  startBeat(clock: Clock, bpm: number, fromBeat: number, untilBeat: number, drums: boolean): void {
    this.stopBeat();
    const beat = 60 / bpm;
    this.nextBeat = fromBeat;
    const tick = () => {
      while (this.nextBeat < untilBeat && this.nextBeat * beat < clock.now() + 0.12) {
        const b = this.nextBeat;
        const at = clock.toCtx(b * beat);
        if (b < 0) this.click(at, b % 4 === 0);
        else if (drums) {
          this.kick(at, b % 4 === 0);
          this.hat(clock.toCtx((b + 0.5) * beat));
        }
        this.nextBeat++;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  stopBeat(): void {
    clearInterval(this.timer);
  }
}

let shared: AudioEngine | null = null;
export const audio = () => (shared ??= new AudioEngine());
