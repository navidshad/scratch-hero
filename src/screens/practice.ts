import { go, session, type Screen } from '../app';
import { audio } from '../audio/engine';
import { GROOVES, grooveById } from '../audio/grooves';
import { Lane } from '../game/lane';
import { Ghost } from '../game/ghost';
import { Scorer } from '../game/scoring';
import { Staff, type StaffBar, type StaffFrame } from '../game/staff';
import { KeyboardInput } from '../input/keyboard';
import { getMidiAccess, listInputs, MidiInput } from '../input/midi';
import { Recorder } from '../input/recorder';
import { STROKE_TURNS, type ControlState, type InputSource } from '../input/types';
import { EXERCISES, exerciseById, exercisesFor, SCRATCH_TYPES, scratchById, type Exercise } from '../music/catalog';
import { Clock } from '../music/clock';
import { movesInBar } from '../music/notation';
import { BEATS_PER_BAR, buildLoop, loopSeconds, loopStrokes, type Stroke } from '../music/patterns';
import { loadMap, loadSettings, saveSettings } from '../storage';

const COUNT_IN_BEATS = BEATS_PER_BAR;
const BPM_MIN = 50;
const BPM_MAX = 140;
/** Bars shown at once on the staff. */
const STAFF_BARS = 2;

const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" fill="#06202e"/></svg>`;
const STOP_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="4" width="12" height="12" rx="2" fill="#06202e"/></svg>`;

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const practiceScreen: Screen = (root, param) => {
  let settings = loadSettings();
  if (param && EXERCISES.some((e) => e.id === param)) settings = saveSettings({ exerciseId: param });
  let exercise: Exercise = exerciseById(settings.exerciseId);

  const options = SCRATCH_TYPES.filter((t) => t.playable)
    .map(
      (t) =>
        `<optgroup label="${t.name}">${exercisesFor(t.id)
          .map((e, i) => `<option value="${e.id}">${t.name} ${i + 1} · ${e.title}</option>`)
          .join('')}</optgroup>`,
    )
    .join('');

  root.innerHTML = `
    <main class="practice">
      <div class="head">
        <div class="l">
          <a class="icon-btn" href="#/connect" aria-label="Back to setup"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M12 4l-6 6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
          <select class="scratch-select" id="exercise" aria-label="Exercise">${options}</select>
          <button class="icon-btn" id="details-btn" aria-label="Exercise details" aria-expanded="false" aria-controls="details"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.8"/><path d="M10 9v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1.2" fill="currentColor"/></svg></button>
          <a class="btn small" href="#/lessons">All lessons</a>
        </div>
        <div class="score"><span id="acc">–</span><span class="combo" id="combo"></span></div>
        <div class="details hidden" id="details" role="dialog" aria-label="Exercise details"></div>
      </div>

      <div class="staff-wrap">
        <canvas id="staff" aria-label="Rhythm of the exercise as music notes"></canvas>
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
            <g id="jog-needle"><path d="M70 46V20" stroke="#e9ecf4" stroke-width="6" stroke-linecap="round"/></g>
          </svg>
          <div class="step-col"><span class="k">Jog · way</span><span class="v" style="color:var(--blue)" id="jog-v">still</span></div>
        </div>
        <div class="ctl">
          <div class="fader-view"><div class="track"></div><div class="cap" id="fader-cap"></div></div>
          <div class="step-col"><span class="k">Fader · ink</span><span class="v" style="color:var(--amber)" id="fader-v">closed</span></div>
        </div>
      </div>

      <div class="transport">
        <button class="play-btn" id="play" aria-label="Play">${PLAY_ICON}</button>
        <span class="clock" id="time">0:00</span>
        <span class="loops" id="loops"></span>
        <span class="spacer"></span>
        <label class="music">Music
          <select id="groove" aria-label="Backing music">${GROOVES.map((g) => `<option value="${g.id}">${g.name}</option>`).join('')}</select>
        </label>
        <div class="bpm">
          <button id="slower" aria-label="Slower">−</button>
          <span><b id="bpm"></b> BPM</span>
          <button id="faster" aria-label="Faster">+</button>
        </div>
      </div>
      <p class="kbd-help hidden" id="kbd-help">Drag in the lane or hold <kbd>←</kbd> <kbd>→</kbd> to move the record · hold <kbd>Space</kbd> to open the fader · <kbd>Enter</kbd> play / stop</p>
    </main>`;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const canvas = $<HTMLCanvasElement>('lane');
  const lane = new Lane(canvas);
  const staff = new Staff($<HTMLCanvasElement>('staff'), 720);
  const recorder = new Recorder();
  const eng = audio();
  const clock = new Clock(eng.ctx);

  let input: InputSource | null = null;
  let loop: Stroke[] = [];
  let strokes: Stroke[] = [];
  let loopsBuilt = 0;
  let scorer: Scorer | null = null;
  let ghost: Ghost | null = null;
  let running = false;
  let audioOn = false;
  let raf = 0;

  const beatSec = () => 60 / settings.bpm;
  const barSec = () => BEATS_PER_BAR * beatSec();
  const loopSec = () => loopSeconds(exercise.bars, settings.bpm);
  /** Moves before each bar of the loop, and per loop (to match notes with strokes). */
  let movesBefore: number[] = [];
  let movesPerLoop = 0;

  function rebuild() {
    loop = buildLoop(exercise.bars, settings.bpm);
    movesBefore = [];
    movesPerLoop = 0;
    for (const b of exercise.bars) {
      movesBefore.push(movesPerLoop);
      movesPerLoop += movesInBar(b);
    }
    strokes = [];
    loopsBuilt = 0;
    scorer = new Scorer(strokes, recorder.samples);
    addLoops(0);
  }

  /** Endless run: keep at least one loop ready beyond what the lane can show. */
  function addLoops(now: number) {
    const ahead = now + lane.visibleRange(settings.bpm).future + loopSec();
    while (loopsBuilt * loopSec() < ahead) {
      scorer!.add(loopStrokes(loop, loopSec(), loopsBuilt++));
    }
  }

  function staffBars(now: number): StaffFrame {
    const L = exercise.bars.length;
    const songBar = now < 0 ? 0 : Math.floor(now / barSec());
    const first = Math.floor(songBar / STAFF_BARS) * STAFF_BARS;
    const bars: StaffBar[] = [];
    for (let k = first; k < first + STAFF_BARS; k++) {
      const li = k % L;
      const n = Math.floor(k / L);
      bars.push({
        pattern: exercise.bars[li],
        firstMove: n * movesPerLoop + movesBefore[li],
        repeatEnd: li === L - 1,
        label: running ? (li === 0 ? `Loop ${n + 1}` : undefined) : undefined,
      });
    }
    const play = running && now >= 0 ? { bar: songBar - first, frac: (now % barSec()) / barSec() } : null;
    // The ghost is drawn only while it is on the bars shown.
    const gs = running ? ghost?.state(now, beatSec()) : null;
    let ghostAt: { bar: number; frac: number; wrong: boolean } | null = null;
    if (gs && gs.t >= 0) {
      const gb = Math.floor(gs.t / barSec()) - first;
      if (gb >= 0 && gb < STAFF_BARS) ghostAt = { bar: gb, frac: (gs.t % barSec()) / barSec(), wrong: gs.wrong };
    }
    return { bars, play, ghost: ghostAt };
  }

  function renderStatic() {
    const t = scratchById(exercise.scratchId);
    $<HTMLSelectElement>('exercise').value = exercise.id;
    $('details').innerHTML = `
      <p>${exercise.focus}</p>
      <dl>
        <dt>${t.name}</dt><dd>${t.how}</dd>
        <dt>Fader</dt><dd class="fader-note">${t.fader}</dd>
        <dt>Tempo</dt><dd>Start around ${exercise.bpm} BPM.</dd>
      </dl>`;
    $('bpm').textContent = String(settings.bpm);
    $<HTMLSelectElement>('groove').value = settings.groove;
    $<HTMLButtonElement>('slower').disabled = running || settings.bpm <= BPM_MIN;
    $<HTMLButtonElement>('faster').disabled = running || settings.bpm >= BPM_MAX;
    $<HTMLSelectElement>('exercise').disabled = running;
    $<HTMLSelectElement>('groove').disabled = running;
    $('play').innerHTML = running ? STOP_ICON : PLAY_ICON;
    $('play').setAttribute('aria-label', running ? 'Stop and see score' : 'Play');
    $('lane-msg').classList.toggle('hidden', running);
    if (!running) {
      $('msg-small').textContent = `${t.tip} It loops until you press stop.`;
      $('time').textContent = '0:00';
      $('loops').textContent = '';
    }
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
      record(clock.fromPerf(perfMs), travel(s), s.fader);
    };
  }

  /** How far the record has moved, in strokes, never clamped (so any size of move counts). */
  const travel = (s: ControlState) => s.jogTurns / STROKE_TURNS;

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
    lane.reset();
    ghost = new Ghost(strokes);
    scorer!.onMove = (dir, t, note) => ghost!.move(dir, t, note);
    scorer!.onJudge = (i, r) => lane.judged(i, strokes[i], r.judgement!, clock.now());
    clock.start(COUNT_IN_BEATS * beatSec());
    eng.startBeat(clock, settings.bpm, COUNT_IN_BEATS, grooveById(settings.groove));
    running = true;
    renderStatic();
  }

  /** Stop the music. With `score`, show the results of what was played. */
  function stop(score: boolean) {
    const now = clock.now();
    const summary = scorer!.summary();
    running = false;
    clock.stop();
    eng.stopBeat();
    rebuild();
    $('acc').textContent = '–';
    $('combo').textContent = '';
    renderStatic();
    if (score && summary.total > 0) {
      session.lastRun = { exerciseId: exercise.id, bpm: settings.bpm, seconds: Math.max(0, now), summary };
      go('#/results');
    }
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const st: ControlState = input?.state() ?? { recordPos: 0, fader: 0, touch: false, jogTurns: 0 };
    let now = -beatSec();
    let countIn: number | null = null;

    if (running) {
      now = clock.now();
      addLoops(now);
      record(now, travel(st), st.fader);
      scorer!.update(now);
      if (now < 0) countIn = Math.ceil(-now / beatSec());
      const sum = scorer!.summary();
      $('acc').textContent = sum.total ? `${Math.round(sum.accuracy)}%` : '–';
      $('combo').textContent = scorer!.combo > 1 ? `×${scorer!.combo}` : '';
      $('time').textContent = fmtTime(Math.max(0, now));
      $('loops').textContent = now >= 0 ? `Loop ${Math.floor(now / loopSec()) + 1}` : 'Get ready';
    }

    if (audioOn) eng.updateVoice(travel(st), st.fader);
    const past = lane.visibleRange(settings.bpm).past;
    lane.draw({
      now,
      bpm: settings.bpm,
      strokes,
      results: scorer!.results,
      samples: recorder.samples,
      firstSample: Math.max(0, recorder.indexAt(now - past) - 1),
      fader: st.fader,
      countIn,
    });

    const sb = staffBars(now);
    staff.draw({ ...sb, judged: (m) => (running ? scorer!.results[m]?.judgement : null) });

    // jog + fader mini views. The needle turns 1:1 with the real wheel.
    $('jog-needle').setAttribute('transform', `rotate(${(st.jogTurns * 360) % 360} 70 70)`);
    $('jog-v').textContent = lane.motion === 1 ? '→ push' : lane.motion === -1 ? '← pull' : 'still';
    $('fader-cap').style.left = `${13 + st.fader * 194}px`;
    $('fader-v').textContent = st.fader < 0.02 ? 'closed' : `${Math.round(st.fader * 100)}% open`;
  }

  // ── events ──
  const showDetails = (open: boolean) => {
    $('details').classList.toggle('hidden', !open);
    $('details-btn').setAttribute('aria-expanded', String(open));
  };
  $('details-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    showDetails($('details').classList.contains('hidden'));
  });
  const onDocClick = (e: MouseEvent) => {
    if (!$('details').contains(e.target as Node)) showDetails(false);
  };
  document.addEventListener('click', onDocClick);
  $('play').addEventListener('click', () => (running ? stop(true) : start()));
  $<HTMLSelectElement>('exercise').addEventListener('change', (e) => {
    exercise = exerciseById((e.target as HTMLSelectElement).value);
    settings = saveSettings({ exerciseId: exercise.id });
    history.replaceState(null, '', '#/practice/' + exercise.id);
    rebuild();
    renderStatic();
  });
  $<HTMLSelectElement>('groove').addEventListener('change', (e) => {
    settings = saveSettings({ groove: (e.target as HTMLSelectElement).value });
  });
  const bump = (d: number) => {
    settings = saveSettings({ bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, settings.bpm + d)) });
    rebuild();
    renderStatic();
  };
  $('slower').addEventListener('click', () => bump(-5));
  $('faster').addEventListener('click', () => bump(5));
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'SELECT') return;
    if (e.code === 'Enter' && !e.repeat) running ? stop(true) : start();
    if (e.code === 'Escape') {
      if (!$('details').classList.contains('hidden')) showDetails(false);
      else if (running) stop(false);
    }
  };
  window.addEventListener('keydown', onKey);
  const onResize = () => {
    lane.resize();
    staff.resize();
  };
  window.addEventListener('resize', onResize);

  rebuild();
  renderStatic();
  setupInput();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    if (running) stop(false);
    input?.dispose();
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('click', onDocClick);
    window.removeEventListener('resize', onResize);
  };
};
