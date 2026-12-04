import type { Clock } from '../music/clock';
import { STROKE_TURNS } from '../input/types';
import { loopFileSec, loopRate, type Groove } from './grooves';
import { loadCustom } from './custom-voice';
import { mipLevels } from './mip';
import { CUE_SEC, slipNeedle, voiceById } from './voices';
import workletUrl from './voice-worklet.ts?worker&url';

/**
 * All sound: the metronome and backing music, and the scratch voice: an
 * "ahh" sample locked to the record (see voice-worklet.ts), heard through
 * the crossfader.
 */

/** Volume of the backing music bus. */
const MUSIC_LEVEL = 0.8;
/** Volume of the scratch voice with the fader open. */
const VOICE_LEVEL = 0.6;
/** Seconds of sound in one full turn of the record (33⅓ RPM). */
const TURN_SEC = 60 / (100 / 3);
/** Seconds of sound one stroke (a full push) plays. */
const STROKE_SEC = STROKE_TURNS * TURN_SEC;
/**
 * Scratch crossfaders are "cut-in": on a 45 mm fader, silence to full sound
 * takes only about 1 mm at the end (Hansen, Fabiani & Bresin 2009). This is
 * that point, as part of the fader's travel (a little wider than 1/45, so a
 * controller's fader that never quite reaches its end still opens fully).
 */
const CUT_IN = 0.03;

/** Fader position (0..1) to voice volume (0..1), with a cut-in curve. */
export const faderGain = (fader: number) => Math.min(1, Math.max(0, fader) / CUT_IN);

export class AudioEngine {
  readonly ctx: AudioContext;
  private master: GainNode;
  private noise: AudioBuffer;
  private voice: { node: AudioWorkletNode; pos: AudioParam; gain: AudioParam } | null = null;
  /** Which sound is on the record (see voices.ts), and the ones made so far. */
  private voiceId = 'ahh';
  /** Each sound made so far, as its anti-aliasing copies (see mip.ts). */
  private samples = new Map<string, Float32Array[]>();
  private voiceLoading: Promise<void> | null = null;
  private timer = 0;
  private nextStep = 0;
  private music: GainNode | null = null;
  /** Recorded loops, fetched and decoded once each (by url). */
  private loopBuffers = new Map<string, Promise<AudioBuffer>>();
  /** The recorded loop now playing, if any. */
  private loopSrc: AudioBufferSourceNode | null = null;
  /** Bumped by stopBeat(), so a loop still loading knows not to start. */
  private beatRun = 0;
  /** How far the record has slipped under the needle, in strokes (see slipNeedle). */
  private slip = 0;
  /** Where the needle is on the sound, as a sample index. */
  private needleAt: number;
  /** The next updateVoice() jumps straight to its position (see resetVoice). */
  private fresh = true;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.needleAt = CUE_SEC * this.ctx.sampleRate;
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
    await (this.voiceLoading ??= this.startVoice());
  }

  private async startVoice() {
    await this.ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(this.ctx, 'scratch-voice', { numberOfInputs: 0, outputChannelCount: [1] });
    node.port.postMessage(this.levelsOf(this.voiceId));
    // A record standing still reads one value over and over (a DC offset): the
    // high-pass removes it. Kept low, so the growl of a slow move is still heard.
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 25;
    node.connect(hp).connect(this.master);
    this.voice = { node, pos: node.parameters.get('pos')!, gain: node.parameters.get('gain')! };
    this.fresh = true;
  }

  /** A sound's copies for the worklet (copied: the worklet gets its own). */
  private levelsOf(id: string): Float32Array[] {
    return this.cachedLevels(id).map((l) => l.slice());
  }

  /** The same copies, not copied again: read only. */
  private cachedLevels(id: string): Float32Array[] {
    let lv = this.samples.get(id);
    if (!lv) this.samples.set(id, (lv = mipLevels(voiceById(id).make(this.ctx.sampleRate), this.ctx.sampleRate)));
    return lv;
  }

  /** The sound now on the record (cue included) and where the needle is on it, to draw it. */
  record(): { data: Float32Array; at: number } {
    return { data: this.cachedLevels(this.voiceId)[0], at: this.needleAt };
  }

  /**
   * Put another sound on the record: an id from voices.ts, or 'custom' for
   * the player's own recording (falls back to the first sound if there is none).
   */
  async setVoice(id: string): Promise<void> {
    if (id === 'custom' && !this.samples.has('custom')) {
      const d = await loadCustom(this.ctx.sampleRate);
      if (!d) id = voiceById(id).id;
      else this.samples.set('custom', mipLevels(d, this.ctx.sampleRate));
    }
    if (id === this.voiceId) return;
    this.voiceId = id;
    this.voice?.node.port.postMessage(this.levelsOf(id));
  }

  /** A new recording for 'custom' (and play it from now on). */
  setCustomVoice(d: Float32Array): void {
    this.samples.set('custom', mipLevels(d, this.ctx.sampleRate));
    this.voiceId = 'custom';
    this.voice?.node.port.postMessage(this.levelsOf('custom'));
  }

  /**
   * Call every frame with the record position (strokes) and the fader (0..1),
   * from whoever is playing: the player's controller or the virtual player.
   */
  updateVoice(pos: number, fader: number): void {
    if (!this.voice) return;
    const t = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;
    // The needle may go back over the whole cue (silence) and on to the sound's end.
    const soundSec = this.cachedLevels(this.voiceId)[0].length / sr - CUE_SEC;
    const needle = slipNeedle(pos, this.slip, -CUE_SEC / STROKE_SEC, soundSec / STROKE_SEC);
    this.slip = needle.slip;
    const at = (CUE_SEC + needle.at * STROKE_SEC) * sr;
    this.needleAt = at;
    if (this.fresh) {
      // Jump there in silence; the fader opens from the next frame on.
      this.fresh = false;
      this.voice.pos.cancelScheduledValues(t);
      this.voice.pos.setValueAtTime(at, t);
      return;
    }
    // Frames come ~60 times a second: glide between them so the pitch is smooth.
    this.voice.pos.setTargetAtTime(at, t, 0.008);
    this.voice.gain.setTargetAtTime(VOICE_LEVEL * faderGain(fader), t, 0.002);
  }

  /**
   * Silence the voice and forget the record speed. Call when a new source of
   * record positions takes over (the rhythm demo, then the player's controller),
   * so the jump between their positions is not heard as a fast move.
   */
  resetVoice(): void {
    this.fresh = true;
    this.slip = 0; // the new source starts with the record on the cue
    this.needleAt = CUE_SEC * this.ctx.sampleRate;
    this.voice?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.004);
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
    void this.playLoop(clock, bpm, groove, 0);
  }

  /** Fetch and decode a groove's loop file ahead of time (no-op for synth grooves). */
  preloadGroove(groove: Groove): Promise<AudioBuffer> | null {
    const l = groove.loop;
    if (!l) return null;
    let p = this.loopBuffers.get(l.url);
    if (!p) {
      p = fetch(l.url)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx.decodeAudioData(b));
      p.catch(() => this.loopBuffers.delete(l.url)); // let a later call try again
      this.loopBuffers.set(l.url, p);
    }
    return p;
  }

  /**
   * Start a recorded loop so that song time `at` lands on the matching point
   * of the loop, at the speed that fits `bpm`. If the file is still loading
   * when `at` comes, it joins late, at the right place.
   */
  private async playLoop(clock: Clock, bpm: number, groove: Groove, at: number) {
    const l = groove.loop;
    if (!l) return;
    const run = this.beatRun;
    let buf: AudioBuffer;
    try {
      buf = await this.preloadGroove(groove)!;
    } catch {
      return; // no music rather than no practice
    }
    if (run !== this.beatRun) return; // stopped or paused meanwhile
    const rate = loopRate(bpm, l.bpm);
    const len = Math.min(loopFileSec(l), buf.duration - l.start);
    const when = clock.toCtx(at);
    const startAt = Math.max(when, this.ctx.currentTime + 0.01);
    const songT = at + (startAt - when);
    const offset = l.start + ((((songT * rate) % len) + len) % len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = l.start;
    src.loopEnd = l.start + len;
    src.playbackRate.value = rate;
    src.connect(this.music ??= this.makeMusicBus());
    src.start(startAt, offset);
    this.loopSrc = src;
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
    await this.playLoop(clock, bpm, groove, at);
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
    if (gr.id === 'off' || gr.loop) return;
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
    this.beatRun++;
    this.loopSrc?.stop();
    this.loopSrc?.disconnect();
    this.loopSrc = null;
  }
}

let shared: AudioEngine | null = null;
export const audio = () => (shared ??= new AudioEngine());
