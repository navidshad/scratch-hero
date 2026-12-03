import { go, session, type Screen } from '../app';
import { audio } from '../audio/engine';
import { Lane } from '../game/lane';
import { Scorer, type Judgement } from '../game/scoring';
import { KeyboardInput } from '../input/keyboard';
import { getMidiAccess, listInputs, MidiInput } from '../input/midi';
import { Recorder } from '../input/recorder';
import { STROKE_TURNS, type ControlState, type InputSource } from '../input/types';
import { Clock } from '../music/clock';
import { BEATS_PER_BAR, buildStrokes, SCRATCHES, scratchById, type Stroke } from '../music/patterns';
import { loadMap, loadSettings, saveSettings } from '../storage';

const BARS = 8;
const JOG_CIRC = 2 * Math.PI * 62; // the dial's ring, r = 62
const COUNT_IN_BEATS = BEATS_PER_BAR;
const BPM_MIN = 60;
const BPM_MAX = 140;

const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" fill="#06202e"/></svg>`;
const STOP_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="2" fill="#06202e"/></svg>`;

export const practiceScreen: Screen = (root, param) => {
  let settings = loadSettings();
  if (param && SCRATCHES.some((s) => s.id === param)) settings = saveSettings({ scratchId: param });

  root.innerHTML = `
    <main class="practice">
      <div class="head">
        <div class="l">
          <a class="icon-btn" href="#/connect" aria-label="Back to setup"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12 4l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
          <select class="scratch-select" id="scratch" aria-label="Scratch">
            ${SCRATCHES.map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}
          </select>
        </div>
        <div class="score"><span id="acc">–</span><span class="combo" id="combo"></span></div>
      </div>

      <div class="lane-wrap" id="lane-wrap">
        <canvas id="lane" aria-label="Practice lane"></canvas>
        <div class="lane-msg" id="lane-msg">
          <span class="big" id="msg-big">Press play</span>
          <span class="small" id="msg-small"></span>
        </div>
      </div>

      <div class="controls-view">
        <div class="ctl">
          <svg width="72" height="72" viewBox="0 0 140 140" fill="none" role="img" aria-label="Jog wheel">
            <circle cx="70" cy="70" r="62" fill="#0f121a" stroke="#2a3142" stroke-width="8"/>
            <circle id="jog-arc" cx="70" cy="70" r="62" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" stroke-dasharray="0 400" transform="rotate(-90 70 70)"/>
            <g id="jog-needle"><path d="M70 46V20" stroke="#e9ecf4" stroke-width="6" stroke-linecap="round"/></g>
          </svg>
          <div class="step-col"><span class="k">Jog · size</span><span class="v" style="color:var(--blue)" id="jog-v">0%</span></div>
        </div>
        <div class="ctl">
          <div class="fader-view"><div class="track"></div><div class="cap" id="fader-cap"></div></div>
          <div class="step-col"><span class="k">Fader · ink</span><span class="v" style="color:var(--amber)" id="fader-v">closed</span></div>
        </div>
      </div>

      <div class="transport">
        <button class="play-btn" id="play" aria-label="Play">${PLAY_ICON}</button>
        <div class="progress"><div id="progress"></div></div>
        <label class="toggle"><input type="checkbox" id="metro"> Beat</label>
        <div class="bpm">
          <button id="slower" aria-label="Slower">−</button>
          <span><b id="bpm"></b> BPM</span>
          <button id="faster" aria-label="Faster">+</button>
        </div>
      </div>
      <p class="kbd-help hidden" id="kbd-help">Drag in the lane or hold <kbd>←</kbd> <kbd>→</kbd> to move the record · hold <kbd>Space</kbd> to open the fader</p>
    </main>`;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const canvas = $<HTMLCanvasElement>('lane');
  const lane = new Lane(canvas);
  const recorder = new Recorder();
  const eng = audio();
  const clock = new Clock(eng.ctx);

  let input: InputSource | null = null;
  let strokes: Stroke[] = [];
  let scorer: Scorer | null = null;
  let running = false;
  let audioOn = false;
  let lastJudge: { judgement: Judgement; at: number } | null = null;
  let raf = 0;

  const beatSec = () => 60 / settings.bpm;
  const endTime = () => BARS * BEATS_PER_BAR * beatSec();

  function rebuild() {
    strokes = buildStrokes(scratchById(settings.scratchId).beat, BARS, settings.bpm);
    scorer = new Scorer(strokes, recorder.samples);
  }

  function renderStatic() {
    $<HTMLSelectElement>('scratch').value = settings.scratchId;
    $('bpm').textContent = String(settings.bpm);
    $<HTMLInputElement>('metro').checked = settings.metronome;
    $<HTMLButtonElement>('slower').disabled = running || settings.bpm <= BPM_MIN;
    $<HTMLButtonElement>('faster').disabled = running || settings.bpm >= BPM_MAX;
    $<HTMLSelectElement>('scratch').disabled = running;
    $('play').innerHTML = running ? STOP_ICON : PLAY_ICON;
    $('play').setAttribute('aria-label', running ? 'Stop' : 'Play');
    $('lane-msg').classList.toggle('hidden', running);
    if (!running) $('msg-small').textContent = scratchById(settings.scratchId).tip;
  }

  async function setupInput() {
    if (settings.inputMode === 'midi' && settings.deviceName) {
      const access = await getMidiAccess();
      const dev = access && listInputs(access).find((i) => i.name === settings.deviceName);
      const map = dev && loadMap(settings.deviceName);
      if (dev && map?.fader && map.jog) {
        input = new MidiInput(dev, map);
      } else {
        $('msg-big').textContent = 'Controller not found';
        $('msg-small').textContent = 'Using keyboard for now. Go back to set up your controller.';
      }
    }
    input ??= new KeyboardInput($('lane-wrap'));
    $('kbd-help').classList.toggle('hidden', input.kind !== 'keyboard');
    input.onChange = (s, perfMs) => {
      if (!running) return;
      record(clock.fromPerf(perfMs), s.recordPos, s.fader);
    };
  }

  function record(t: number, pos: number, fader: number) {
    const sample = { t: t - settings.latencyMs / 1000, pos, fader };
    recorder.push(sample);
    scorer!.feed(recorder.samples[recorder.samples.length - 1]);
  }

  async function start() {
    await eng.resume();
    audioOn = true;
    input?.recenter();
    recorder.clear();
    rebuild();
    scorer!.onJudge = (_i, r) => {
      lastJudge = { judgement: r.judgement!, at: clock.now() };
    };
    lastJudge = null;
    clock.start(COUNT_IN_BEATS * beatSec());
    eng.startBeat(clock, settings.bpm, -COUNT_IN_BEATS, BARS * BEATS_PER_BAR, settings.metronome);
    running = true;
    renderStatic();
  }

  function stop() {
    running = false;
    clock.stop();
    eng.stopBeat();
    rebuild();
    $('progress').style.width = '0%';
    $('acc').textContent = '–';
    $('combo').textContent = '';
    renderStatic();
  }

  function finish() {
    const summary = scorer!.summary();
    stop();
    session.lastRun = { scratchId: settings.scratchId, bpm: settings.bpm, bars: BARS, summary };
    go('#/results');
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const st: ControlState = input?.state() ?? { recordPos: 0, fader: 0, touch: false, jogTurns: 0 };
    let now = -beatSec();
    let countIn: number | null = null;

    if (running) {
      now = clock.now();
      record(now, st.recordPos, st.fader);
      scorer!.update(now);
      if (now < 0) countIn = Math.ceil(-now / beatSec());
      const sum = scorer!.summary();
      $('acc').textContent = sum.total ? `${Math.round(sum.accuracy)}%` : '–';
      $('combo').textContent = scorer!.combo > 1 ? `×${scorer!.combo}` : '';
      $('progress').style.width = `${Math.max(0, Math.min(100, (now / endTime()) * 100))}%`;
      if (now > endTime() + 0.4) {
        finish();
        return;
      }
    }

    if (audioOn) eng.updateVoice(st.recordPos, st.fader);
    const past = Lane.visibleRange(settings.bpm).past;
    lane.draw({
      now,
      bpm: settings.bpm,
      strokes,
      results: scorer!.results,
      samples: recorder.samples,
      firstSample: Math.max(0, recorder.indexAt(now - past) - 1),
      pos: st.recordPos,
      fader: st.fader,
      lastJudge,
      countIn,
    });

    // jog + fader mini views. The needle turns 1:1 with the real wheel;
    // the blue arc is one full push (STROKE_TURNS of a turn) when filled.
    const p = Math.max(0, Math.min(1, st.recordPos));
    $('jog-needle').setAttribute('transform', `rotate(${(st.jogTurns * 360) % 360} 70 70)`);
    $('jog-arc').setAttribute('stroke-dasharray', `${p * STROKE_TURNS * JOG_CIRC} ${JOG_CIRC}`);
    $('jog-v').textContent = `Push ${Math.round(p * 100)}%`;
    $('fader-cap').style.left = `${13 + st.fader * 194}px`;
    $('fader-v').textContent = st.fader < 0.02 ? 'closed' : `${Math.round(st.fader * 100)}% open`;
  }

  // ── events ──
  $('play').addEventListener('click', () => (running ? stop() : start()));
  $<HTMLSelectElement>('scratch').addEventListener('change', (e) => {
    settings = saveSettings({ scratchId: (e.target as HTMLSelectElement).value });
    history.replaceState(null, '', '#/practice/' + settings.scratchId);
    rebuild();
    renderStatic();
  });
  const bump = (d: number) => {
    settings = saveSettings({ bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, settings.bpm + d)) });
    rebuild();
    renderStatic();
  };
  $('slower').addEventListener('click', () => bump(-5));
  $('faster').addEventListener('click', () => bump(5));
  $<HTMLInputElement>('metro').addEventListener('change', (e) => {
    settings = saveSettings({ metronome: (e.target as HTMLInputElement).checked });
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Enter' && !e.repeat) running ? stop() : start();
    if (e.code === 'Escape' && running) stop();
  };
  window.addEventListener('keydown', onKey);
  const onResize = () => lane.resize();
  window.addEventListener('resize', onResize);

  rebuild();
  renderStatic();
  setupInput();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    if (running) stop();
    input?.dispose();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
  };
};
