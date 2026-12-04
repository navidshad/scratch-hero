import { go, LISTEN_ICON, menuButton, session, STOP_ICON, type Screen } from '../app';
import { audio } from '../audio/engine';
import { GROOVES, grooveById } from '../audio/grooves';
import { GroovePreview, VoicePreview } from '../audio/preview';
import { fromFile, fromMic, loadCustom, RECORD_SEC, saveCustom } from '../audio/custom-voice';
import { VOICES, voiceById } from '../audio/voices';
import { Lane } from '../game/lane';
import { MoveCounter } from '../game/free';
import { Ghost } from '../game/ghost';
import { Scorer } from '../game/scoring';
import { Staff, type StaffBar, type StaffFrame } from '../game/staff';
import { WaveStrip } from '../game/wave';
import { handStyle } from '../input/virtual/hand';
import { AutoInput } from '../input/virtual/player';
import { KeyboardInput } from '../input/keyboard';
import { getMidiAccess, listInputs, MidiInput } from '../input/midi';
import { Recorder } from '../input/recorder';
import { travel, type ControlState, type InputSource, type Sample } from '../input/types';
import { EXERCISES, exerciseById, exercisesFor, scratchById, type Exercise } from '../music/catalog';
import { Clock } from '../music/clock';
import { movesInBar } from '../music/notation';
import { BEATS_PER_BAR, buildLoop, loopSeconds, loopStrokes, type Stroke } from '../music/patterns';
import { loadMap, loadSettings, saveSettings } from '../storage';
import { withPresetPlay } from '../input/presets';

const COUNT_IN_BEATS = BEATS_PER_BAR;
/** Listen: how many loops the virtual player plays. */
const LISTEN_LOOPS = 2;
const BPM_MIN = 50;
const BPM_MAX = 140;
/** Bars shown at once on the staff. */
const STAFF_BARS = 2;

const PLAY_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" fill="#06202e"/></svg>`;
const PAUSE_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3" width="4" height="14" rx="1.5" fill="#06202e"/><rect x="12" y="3" width="4" height="14" rx="1.5" fill="#06202e"/></svg>`;

const SLIDERS_ICON = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 6h8M15 6h2M3 14h2M9 14h8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="13" cy="6" r="2" stroke="currentColor" stroke-width="1.8"/><circle cx="7" cy="14" r="2" stroke="currentColor" stroke-width="1.8"/></svg>`;
const CLOSE_ICON = `<svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 5l10 10M15 5 5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const LATENCY_MAX = 200;
/** Run lengths offered in the session card, in seconds (0 = endless). */
const LENGTHS: [number, string][] = [
  [0, 'Endless'],
  [60, '1 min'],
  [120, '2 min'],
  [300, '5 min'],
];
/** Free play: no written rhythm, so no notes and no score. Not part of the lesson catalog. */
const FREE: Omit<Exercise, 'bpm'> = { id: 'free', scratchId: 'baby', title: 'Free play', focus: 'Practice anything over the music.', bars: [] };

/** Circumference of the HUD's time ring (r = 17). */
const RING = 2 * Math.PI * 17;

/**
 * How to play, the same on every exercise: the second half of the ⓘ panel.
 * Rows are [what, how]; which list depends on the input in use.
 */
function controlsHelp(input: InputSource | null): string {
  const rows: [string, string][] =
    input?.kind === 'midi'
      ? [
          ['Move the record', 'Turn the jog wheel'],
          ['Open the fader', 'Slide the crossfader toward the deck you scratch on'],
          ['Play / pause', `${(input as MidiInput).hasPlay ? 'Play on either deck, ' : ''}<kbd>Enter</kbd> or ▶`],
          ['Pause menu', '<kbd>Esc</kbd>'],
        ]
      : [
          ['Move the record', 'Drag in the lane, or hold <kbd>←</kbd> <kbd>→</kbd>'],
          ['Open the fader', 'Hold <kbd>Space</kbd>'],
          ['Play / pause', '<kbd>Enter</kbd> or ▶'],
          ['Pause menu', '<kbd>Esc</kbd>'],
        ];
  return `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export const practiceScreen: Screen = (root, param) => {
  let settings = loadSettings();
  if (param && EXERCISES.some((e) => e.id === param)) settings = saveSettings({ exerciseId: param });
  const free = param === FREE.id;
  const exercise: Exercise = free ? { ...FREE, bpm: settings.bpm } : exerciseById(settings.exerciseId);

  // The ≡ menu picks the exercise; the header just names it, e.g. "Baby 1 · Quarter notes".
  const type = scratchById(exercise.scratchId);
  const title = free ? exercise.title : `${type.name} ${exercisesFor(type.id).indexOf(exercise) + 1} · ${exercise.title}`;

  root.innerHTML = `
    <main class="practice${free ? ' free' : ''}">
      <div class="head">
        <div class="l">
          ${menuButton()}
          <h1 class="ex-title" title="${title}">${title}</h1>
          <button class="icon-btn" id="details-btn" aria-label="Exercise details and controls" aria-expanded="false" aria-controls="details"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="8" stroke="currentColor" stroke-width="1.8"/><path d="M10 9v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="10" cy="6.2" r="1.2" fill="currentColor"/></svg></button>
        </div>
        <div class="r">
          <button class="icon-btn panel-btn" id="panel-btn" aria-label="Session settings" aria-expanded="false" aria-controls="session">${SLIDERS_ICON}</button>
        </div>
        <div class="details hidden" id="details" role="dialog" aria-label="Exercise details and controls"></div>
      </div>

      <div class="staff-wrap">
        <canvas id="staff" aria-label="Rhythm of the exercise as music notes"></canvas>
      </div>

      <div class="lane-area">
        <canvas id="wave" class="wave-strip" role="img" aria-label="The sound on the record and where the needle is"></canvas>
      <div class="lane-wrap" id="lane-wrap">
        <canvas id="lane" aria-label="Practice lane"></canvas>
        <!-- During a run: accuracy and combo, and in a timed run the time left on a ring. -->
        <div class="lane-hud hidden" id="hud">
          <div class="hud-ring hidden" id="hud-ring" role="timer" aria-label="Time left">
            <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r="17" fill="none" stroke="var(--line)" stroke-width="4"/>
              <circle id="hud-arc" cx="22" cy="22" r="17" fill="none" stroke="var(--blue)" stroke-width="4" stroke-linecap="round" transform="rotate(-90 22 22)" stroke-dasharray="${RING}" stroke-dashoffset="0"/>
            </svg>
            <span id="hud-left"></span>
          </div>
          <div class="hud-score">
            <span class="k">${free ? 'Moves' : 'Accuracy'}</span>
            <span class="v"><b id="acc">–</b><span class="combo" id="combo"></span></span>
          </div>
        </div>
        <!-- Before a run: the same dimmed overlay as the pause menu, so the text never mixes with the notes. -->
        <div class="lane-overlay lane-msg" id="lane-msg">
          <span class="big" id="msg-big"></span>
          <span class="small" id="msg-small"></span>
          <span class="notice hidden" id="msg-notice"></span>
          <div class="pause-actions">
            <button class="btn primary" id="msg-play">${PLAY_ICON}<span>Play</span></button>
            <button class="btn" id="msg-listen">${LISTEN_ICON}<span>Listen</span></button>
          </div>
          <span class="keys" id="msg-keys"></span>
        </div>
        <div class="lane-overlay pause-menu hidden" id="pause-menu" role="dialog" aria-labelledby="pause-title">
          <span class="big" id="pause-title">Paused</span>
          <span class="small" id="pause-info"></span>
          <div class="pause-actions">
            <button class="btn primary" id="resume">Resume</button>
            <button class="btn" id="pause-listen">${LISTEN_ICON}<span>Listen</span></button>
            <button class="btn" id="restart">Restart</button>
            <button class="btn" id="finish">${free ? 'Finish' : 'Finish &amp; see score'}</button>
          </div>
        </div>
      </div>
      </div>

      <!-- One bar under the lane: play and time, what the jog and fader are doing, session settings. -->
      <div class="deck-bar">
        <button class="play-btn" id="play" aria-label="Play">${PLAY_ICON}</button>
        <div class="time-col">
          <span class="clock" id="time">0:00</span>
          <span class="loops" id="loops"></span>
        </div>
        <span class="sep" aria-hidden="true"></span>
        <div class="ctl jog-ctl">
          <svg width="44" height="44" viewBox="0 0 140 140" fill="none" role="img" aria-label="Jog wheel">
            <circle cx="70" cy="70" r="62" fill="#0f121a" stroke="#2a3142" stroke-width="10"/>
            <g id="jog-needle"><path d="M70 50V18" stroke="#e9ecf4" stroke-width="10" stroke-linecap="round"/></g>
          </svg>
          <div class="step-col"><span class="k">Jog</span><span class="v" style="color:var(--blue)" id="jog-v">still</span></div>
        </div>
        <div class="ctl fader-ctl">
          <div class="fader-view"><div class="track"></div><div class="cap" id="fader-cap"></div></div>
          <div class="step-col"><span class="k">Fader</span><span class="v" style="color:var(--amber)" id="fader-v">closed</span></div>
        </div>
        <button class="session-chip" id="session-chip" aria-controls="session" aria-label="Session settings">${SLIDERS_ICON}<span><b id="chip-bpm"></b> BPM<span class="chip-groove" id="chip-groove"></span></span></button>
      </div>

      <div class="panel-scrim" id="panel-scrim"></div>
      <div class="session-layer">
      <aside class="session" id="session" aria-label="Session settings">
        <div class="session-head">
          <h2>Session</h2>
          <button class="icon-btn panel-close" id="panel-close" aria-label="Close settings">${CLOSE_ICON}</button>
        </div>
        <section>
          <h3>Tempo</h3>
          <div class="tempo">
            <button id="slower" aria-label="Slower">−</button>
            <span class="tempo-val"><b id="bpm"></b> BPM</span>
            <button id="faster" aria-label="Faster">+</button>
          </div>
          <input type="range" id="bpm-range" min="${BPM_MIN}" max="${BPM_MAX}" step="5" aria-label="Tempo in BPM">
          <button class="link-btn" id="bpm-lesson"></button>
        </section>
        <section>
          <h3>Length</h3>
          <div class="grooves four" role="radiogroup" aria-label="Run length">
            ${LENGTHS.map(([sec, name]) => `<label class="groove"><input type="radio" name="length" value="${sec}"><span>${name}</span></label>`).join('')}
          </div>
        </section>
        <section>
          <h3>Music</h3>
          <div class="grooves" role="radiogroup" aria-label="Backing music">
            ${GROOVES.map(
              (g) =>
                `<div class="groove-item"><label class="groove"><input type="radio" name="groove" value="${g.id}"><span>${g.name}</span></label>${
                  g.id === 'off' ? '' : `<button class="groove-play" data-groove="${g.id}"></button>`
                }</div>`,
            ).join('')}
          </div>
          <p class="hint">The speaker plays a few bars at your tempo.</p>
        </section>
        <section>
          <h3>Jog sound</h3>
          <div class="grooves" role="radiogroup" aria-label="Sound on the record">
            ${VOICES.map(
              (v) =>
                `<div class="groove-item"><label class="groove"><input type="radio" name="voice" value="${v.id}"><span>${v.name}</span></label><button class="groove-play" data-voice="${v.id}"></button></div>`,
            ).join('')}
          </div>
          <p class="hint">A real voice sounds best. Load a short sound (an “ahh”, a word) or record one: it starts where the sound starts, and stays in this browser.</p>
          <div class="voice-own">
            <button class="btn small" id="voice-file-btn">Load a file…</button>
            <button class="btn small" id="voice-rec">Record ${RECORD_SEC} s</button>
            <input type="file" id="voice-file" accept="audio/*" hidden>
          </div>
          <span class="hint" id="voice-msg" role="status"></span>
        </section>
        <section>
          <h3>Timing offset <span id="latency-v"></span></h3>
          <input type="range" id="latency" min="0" max="${LATENCY_MAX}" step="5" aria-label="Timing offset in milliseconds">
          <p class="hint">On the beat but scored late? Raise this until hits line up.</p>
        </section>
        <p class="session-lock" id="session-lock">Pause to change the tempo or music.</p>
      </aside>
      </div>
    </main>`;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const canvas = $<HTMLCanvasElement>('lane');
  const lane = new Lane(canvas);
  const staff = new Staff($<HTMLCanvasElement>('staff'), 720);
  const recorder = new Recorder();
  /** Free play: counts what the hands do, in place of a score. */
  const moves = new MoveCounter();
  /** Free play: what the last run was, shown on the start overlay. */
  let lastFree = '';
  const eng = audio();
  const wave = new WaveStrip($<HTMLCanvasElement>('wave'));
  // The chosen sound goes on the record now, so the strip shows it before the first run.
  void eng.setVoice(settings.voice);
  // Fetch the chosen loop now, so it is ready when the music starts.
  void eng.preloadGroove(grooveById(settings.groove))?.catch(() => {});
  const clock = new Clock(eng.ctx);
  const preview = new GroovePreview(
    () => renderPreview(),
    () => paused,
  );
  const voicePreview = new VoicePreview(
    () => renderPreview(),
    () => paused,
    () => settings.voice,
  );
  /** One preview at a time, and none once a run plays. */
  const stopPreviews = () => {
    preview.stop();
    voicePreview.stop();
  };

  let input: InputSource | null = null;
  let loop: Stroke[] = [];
  let strokes: Stroke[] = [];
  let loopsBuilt = 0;
  let scorer: Scorer | null = null;
  let ghost: Ghost | null = null;
  /** A run is on (playing or paused). */
  let running = false;
  let paused = false;
  /** Song time where the run was paused. */
  let pausedAt = 0;
  /** After a resume: the song carries on from here, after a count-in. Until then the lane holds still and input is ignored. */
  let holdUntil = -Infinity;
  /** The first sample after a resume restarts move reading (see Scorer.resync). */
  let needResync = false;
  let audioOn = false;
  /** A problem to show on the start overlay (e.g. the controller is missing). */
  let notice = '';
  let raf = 0;
  /**
   * Listen: a run played by the virtual player instead of the player. It is
   * a real run (same lane, scoring, voice, jog and fader views), only its
   * hands are AutoInput, and it ends after LISTEN_LOOPS with no score.
   */
  let auto: AutoInput | null = null;
  /**
   * The player's own run, paused and kept aside while they Listen from the
   * pause menu. When the listening ends it comes back, still paused, as it was.
   */
  let aside: {
    strokes: Stroke[];
    loopsBuilt: number;
    scorer: Scorer;
    ghost: Ghost;
    samples: Sample[];
    pausedAt: number;
  } | null = null;
  /** Whose hands the run reads: the virtual player's while listening, else the player's. */
  const hands = () => auto ?? input;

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

  /**
   * The tempo changed while paused: stretch the run so it carries on from the
   * same place in the music. Every song time (notes, the player's moves, the
   * pause point) is scaled by `f` = old BPM / new BPM; the score so far stays.
   */
  function retime(f: number) {
    for (const st of strokes) {
      st.t0 *= f;
      st.t1 *= f;
    }
    for (const smp of recorder.samples) smp.t *= f;
    scorer!.retime(f);
    ghost?.retime(f);
    lane.retime(f);
    pausedAt *= f;
    loop = buildLoop(exercise.bars, settings.bpm); // later loops at the new tempo
  }

  /** Endless run: keep at least one loop ready beyond what the lane can show. */
  function addLoops(now: number) {
    if (free) return; // nothing is written: the loop has no length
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
    const about = free
      ? `<section>
        <h4>Free play</h4>
        <p>No notes and no score. Try any scratch over the music; the lane draws what your hands do against the beat.</p>
      </section>`
      : `<section>
        <h4>This exercise</h4>
        <p>${exercise.focus}</p>
        <dl>
          <dt>${t.name}</dt><dd>${t.how}</dd>
          <dt>Fader</dt><dd class="fader-note">${t.fader}</dd>
          <dt>Tempo</dt><dd>Start around ${exercise.bpm} BPM.</dd>
        </dl>
      </section>`;
    $('details').innerHTML = `
      ${about}
      <section>
        <h4>Controls</h4>
        ${controlsHelp(input)}
      </section>`;
    renderSession();
    const playing = running && !paused;
    $('play').innerHTML = auto ? STOP_ICON : playing ? PAUSE_ICON : PLAY_ICON;
    $('play').setAttribute('aria-label', auto ? 'Stop listening' : playing ? 'Pause' : paused ? 'Resume' : 'Play');
    $('lane-msg').classList.toggle('hidden', running);
    $('hud').classList.toggle('hidden', !running);
    $('hud-ring').classList.toggle('hidden', !settings.lengthSec || !!auto);
    $('pause-menu').classList.toggle('hidden', !paused);
    if (paused) {
      const soFar = free ? `${moves.count} moves` : $('acc').textContent;
      $('pause-info').textContent = `${fmtTime(Math.max(0, pausedAt))} played · ${soFar} so far. Resume counts you in again.`;
    }
    if (!running) {
      $('msg-big').textContent = exercise.title;
      const len = LENGTHS.find(([sec]) => sec === settings.lengthSec)?.[1];
      const tip = free ? 'Scratch anything over the music.' : t.tip;
      $('msg-small').textContent = free
        ? `${lastFree || tip} ${settings.lengthSec ? `A run lasts ${len}.` : 'It runs until you pause and finish.'}`
        : settings.lengthSec
          ? `${tip} It loops for ${len}, then shows your score.`
          : `${tip} It loops until you pause and finish.`;
      $('msg-notice').textContent = notice;
      $('msg-notice').classList.toggle('hidden', !notice);
      $('msg-keys').innerHTML =
        input instanceof MidiInput && input.hasPlay
          ? 'or press <kbd>Enter</kbd>, or Play on your controller'
          : 'or press <kbd>Enter</kbd>';
      $('time').textContent = '0:00';
      $('loops').textContent = '';
    }
  }

  async function setupInput() {
    if (settings.inputMode === 'midi' && settings.deviceName) {
      const access = await getMidiAccess();
      const dev = access && listInputs(access).find((i) => i.name === settings.deviceName);
      const saved = dev && loadMap(settings.deviceName);
      const map = saved && withPresetPlay(saved);
      if (dev && map?.fader && map.jog) {
        input = new MidiInput(dev, map);
      } else {
        notice = 'Controller not found: using the keyboard for now. Set it up again from Setup in the menu.';
      }
    }
    input ??= new KeyboardInput($('lane-wrap'));
    renderStatic(); // the ⓘ panel's controls list follows the input
    // Either deck's Play button does what Enter does: start, pause, resume.
    input.onPlay = () => toggle();
    // While listening, the virtual player's hands count, not the player's.
    input.onChange = (s, perfMs) => !auto && onHands(s, perfMs);
  }


  /** Every change any input reports (the player's controller or the virtual player). */
  function onHands(s: ControlState, perfMs: number) {
    if (running) record(clock.fromPerf(perfMs), travel(s), s.fader);
  }

  function record(t: number, pos: number, fader: number) {
    if (paused || t < holdUntil) return;
    // The virtual player has no latency to make up for.
    const sample = { t: auto ? t : t - settings.latencyMs / 1000, pos, fader };
    recorder.push(sample);
    const last = recorder.samples[recorder.samples.length - 1];
    if (needResync) {
      scorer!.resync(last);
      moves.resync();
      needResync = false;
    } else scorer!.feed(last);
    if (free && last.t >= 0) moves.push(last); // the count-in does not count
  }

  /** Start a run. With `listen`, the virtual player plays it (see `auto`). */
  async function start(listen = false) {
    stopPreviews();
    showPanel(false); // the drawer would cover the lane
    await eng.resume();
    await eng.setVoice(settings.voice);
    audioOn = true;
    eng.resetVoice(); // new hands: don't hear the jump to where they are
    input?.recenter();
    recorder.clear();
    moves.reset();
    rebuild();
    // The same strokes the scorer judges (the array grows as loops are added).
    auto = listen ? new AutoInput(strokes, () => clock.now(), handStyle(exercise.scratchId)) : null;
    if (auto) auto.onChange = onHands;
    lane.reset();
    ghost = new Ghost(strokes);
    scorer!.onMove = (dir, t, note) => ghost!.move(dir, t, note);
    scorer!.onJudge = (i, r) => {
      const now = clock.now();
      lane.judged(i, strokes[i], r.judgement!, now, r.wrongWay ? 'WRONG WAY' : undefined);
      if (r.wrongWay) ghost!.wrong(now);
    };
    clock.start(COUNT_IN_BEATS * beatSec());
    auto?.start();
    eng.startBeat(clock, settings.bpm, COUNT_IN_BEATS, grooveById(settings.groove));
    running = true;
    renderStatic();
  }

  /** Pause: time, music and scoring all freeze. The pause menu offers resume, restart or finish. */
  async function pause() {
    if (!running || paused) return;
    if (auto) return stop(false); // listening has no pause: it just stops
    paused = true;
    pausedAt = clock.now();
    await eng.pauseBeat();
    renderStatic();
    $('resume').focus();
  }

  /** Carry on from where it paused, after a count-in (the lane holds still meanwhile). */
  async function resume() {
    if (!paused) return;
    paused = false;
    stopPreviews(); // after `paused`, so the audio is not frozen again
    const at = Math.max(0, pausedAt); // paused during the first count-in: start from the top
    holdUntil = at;
    needResync = true;
    renderStatic();
    await eng.resumeBeat(clock, settings.bpm, grooveById(settings.groove), at, COUNT_IN_BEATS);
  }

  /** Listen from the pause menu: keep the paused run aside, let the virtual player play. */
  async function listenFromPause() {
    if (!paused || auto) return;
    aside = { strokes, loopsBuilt, scorer: scorer!, ghost: ghost!, samples: [...recorder.samples], pausedAt };
    running = false;
    paused = false;
    await start(true);
  }

  /** The listening is over: bring the player's run back, paused where it was. */
  function backToPause() {
    const a = aside!;
    aside = null;
    eng.stopBeat();
    strokes = a.strokes;
    loopsBuilt = a.loopsBuilt;
    scorer = a.scorer;
    ghost = a.ghost;
    pausedAt = a.pausedAt;
    // The scorer reads this very array: put the run's samples back into it.
    recorder.clear();
    for (const smp of a.samples) recorder.samples.push(smp);
    lane.reset();
    running = true;
    paused = true;
    holdUntil = -Infinity;
    const sum = scorer.summary();
    $('acc').textContent = sum.total ? `${Math.round(sum.accuracy)}%` : '–';
    $('combo').textContent = '';
    void eng.pauseBeat(); // frozen, as a pause is: Resume counts in and carries on
    renderStatic();
    $('resume').focus();
  }

  /** Stop the music. With `score`, show the results of what was played. */
  function stop(score: boolean) {
    const now = paused ? pausedAt : clock.now();
    const summary = scorer!.summary();
    if (auto) {
      // The virtual player's run is not the player's: no score.
      auto.dispose();
      auto = null;
      score = false;
      eng.resetVoice(); // the player's hands take the voice back
      if (aside) return backToPause();
    }
    if (free && now > 0) lastFree = `Last run: ${fmtTime(now)}, ${moves.count} moves.`;
    running = false;
    paused = false;
    holdUntil = -Infinity;
    clock.stop();
    eng.stopBeat();
    void eng.resume(); // in case it stopped while paused (the context is suspended)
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
    const st: ControlState = hands()?.state() ?? { recordPos: 0, fader: 0, touch: false, jogTurns: 0 };
    let now = -beatSec();
    let countIn: number | null = null;

    if (running) {
      const real = clock.now();
      if (paused) now = pausedAt;
      else if (real < holdUntil) {
        // Resuming: hold the picture still and count in.
        now = holdUntil;
        countIn = Math.ceil((holdUntil - real) / beatSec());
      } else {
        now = real;
        addLoops(now);
        // A frame's reading too, for inputs that only report changes. The
        // virtual player reports every few ms by itself, in order.
        if (!auto) record(now, travel(st), st.fader);
        scorer!.update(now);
        if (now < 0) countIn = Math.ceil(-now / beatSec());
      }
      const sum = scorer!.summary();
      $('acc').textContent = free ? String(moves.count) : sum.total ? `${Math.round(sum.accuracy)}%` : '–';
      $('combo').textContent = scorer!.combo > 1 ? `×${scorer!.combo}` : '';
      $('time').textContent = fmtTime(Math.max(0, now));
      if (settings.lengthSec && !auto) {
        const t = Math.max(0, now);
        $('hud-arc').setAttribute('stroke-dashoffset', String(RING * Math.min(1, t / settings.lengthSec)));
        $('hud-left').textContent = fmtTime(Math.max(0, Math.ceil(settings.lengthSec - t)));
        // Time's up: end the run and show the score.
        if (now >= settings.lengthSec && !paused) return stop(true);
      }
      // Free play has no loop: count bars instead.
      const loopN = Math.floor(now / (free ? barSec() : loopSec())) + 1;
      $('loops').textContent = (auto ? 'Listening · ' : '') + (now >= 0 ? `${free ? 'Bar' : 'Loop'} ${loopN}` : 'Get ready');
      // Listening ends by itself, with no score.
      if (auto && loopN > LISTEN_LOOPS) return stop(false);
    }

    // A jog sound preview has the record while it plays.
    const previewing = voicePreview.tick();
    if (audioOn && !previewing) eng.updateVoice(travel(st), st.fader);
    const rec = eng.record();
    wave.draw(rec.data, rec.at, previewing ? 1 : st.fader);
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

    if (!free) {
      const sb = staffBars(now);
      staff.draw({ ...sb, judged: (m) => (running ? scorer!.results[m]?.judgement : null) });
    }

    // jog + fader mini views. The needle turns 1:1 with the real wheel.
    $('jog-needle').setAttribute('transform', `rotate(${(st.jogTurns * 360) % 360} 70 70)`);
    $('jog-v').textContent = lane.motion === 1 ? '→ push' : lane.motion === -1 ? '← pull' : 'still';
    // CSS places the cap from this (0 = left end, 1 = right end), at any cap size.
    // The cap where the slider really is (the label says how open it is for the deck).
    $('fader-cap').style.setProperty('--f', String(st.faderPos ?? st.fader));
    const deck = st.deck ? ` · ${st.deck} deck` : '';
    $('fader-v').textContent = (st.fader < 0.02 ? 'closed' : `${Math.round(st.fader * 100)}% open`) + deck;
  }

  // ── events ──
  /**
   * The session card. On wide screens it is always there, top right; on
   * smaller ones it slides in from the right (CSS decides, at 1100px).
   */
  const panelOpen = () => root.querySelector('.practice')!.classList.contains('panel-open');
  let panelWasOpen = false;
  const showPanel = (open: boolean) => {
    root.querySelector('.practice')!.classList.toggle('panel-open', open);
    $('panel-btn').setAttribute('aria-expanded', String(open));
    if (!open && panelWasOpen) stopPreviews(); // the drawer closed: its buttons are gone
    panelWasOpen = open;
    if (open) $('panel-close').focus();
  };

  function renderSession() {
    /** Tempo and music can change before a run or while it is paused. */
    const locked = running && !paused;
    $('bpm').textContent = String(settings.bpm);
    $<HTMLInputElement>('bpm-range').value = String(settings.bpm);
    $<HTMLInputElement>('bpm-range').disabled = locked;
    $<HTMLButtonElement>('slower').disabled = locked || settings.bpm <= BPM_MIN;
    $<HTMLButtonElement>('faster').disabled = locked || settings.bpm >= BPM_MAX;
    const atLesson = settings.bpm === exercise.bpm;
    $('bpm-lesson').textContent = atLesson ? `Lesson tempo (${exercise.bpm})` : `Back to lesson tempo · ${exercise.bpm}`;
    $<HTMLButtonElement>('bpm-lesson').disabled = locked || atLesson;
    root.querySelectorAll<HTMLInputElement>('input[name="groove"]').forEach((r) => {
      r.checked = r.value === settings.groove;
      r.disabled = locked;
    });
    root.querySelectorAll<HTMLInputElement>('input[name="voice"]').forEach((r) => {
      r.checked = r.value === voiceById(settings.voice).id;
    });
    root.querySelectorAll<HTMLInputElement>('input[name="length"]').forEach((r) => {
      r.checked = +r.value === settings.lengthSec;
      r.disabled = running;
    });
    $<HTMLInputElement>('latency').value = String(settings.latencyMs);
    $('latency-v').textContent = `${settings.latencyMs} ms`;
    $('session-lock').classList.toggle('hidden', !locked);
    $('chip-bpm').textContent = String(settings.bpm);
    $('chip-groove').textContent = ` · ${grooveById(settings.groove).name}`;
    renderPreview();
  }

  /** The speaker buttons beside the music and jog sound choices. Off while a run is playing. */
  function renderPreview() {
    root.querySelectorAll<HTMLButtonElement>('.groove-play').forEach((b) => {
      const { groove, voice } = b.dataset;
      const name = voice ? voiceById(voice).name : grooveById(groove!).name;
      const on = voice ? voicePreview.playing === voice : preview.playing?.id === groove;
      // Redraw only on a change: replacing the icon under the pointer can swallow a click.
      if (b.dataset.on !== String(on)) {
        b.dataset.on = String(on);
        b.innerHTML = on ? STOP_ICON : LISTEN_ICON;
        b.classList.toggle('playing', on);
        b.title = on ? 'Stop' : 'Preview';
        b.setAttribute('aria-label', `${on ? 'Stop' : 'Preview'} ${name}`);
      }
      b.disabled = running && !paused;
    });
  }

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
  /** The main button and Enter: play, pause, or resume. */
  const toggle = () => (!running ? start() : paused ? resume() : pause());
  $('play').addEventListener('click', toggle);
  $('msg-play').addEventListener('click', toggle);
  /** Hear and see the rhythm first: the virtual player plays a short run. */
  $('msg-listen').addEventListener('click', () => start(true));
  $('resume').addEventListener('click', resume);
  $('pause-listen').addEventListener('click', listenFromPause);
  $('restart').addEventListener('click', () => {
    stop(false);
    start();
  });
  $('finish').addEventListener('click', () => stop(true));
  root.querySelectorAll<HTMLInputElement>('input[name="length"]').forEach((r) =>
    r.addEventListener('change', () => {
      settings = saveSettings({ lengthSec: +r.value });
      renderStatic();
    }),
  );
  // The sound can change any time, even mid-run: try them while you scratch.
  root.querySelectorAll<HTMLInputElement>('input[name="voice"]').forEach((r) =>
    r.addEventListener('change', async () => {
      voicePreview.stop();
      settings = saveSettings({ voice: r.value });
      await eng.setVoice(settings.voice);
      $('voice-msg').textContent = '';
      if (r.value === 'custom' && !(await hasCustom())) $('voice-msg').textContent = 'No sound yet: load a file or record one.';
    }),
  );
  const hasCustom = async () => (await loadCustom(eng.ctx.sampleRate)) !== null;
  /** A new sound of the player's own: keep it, put it on the record, pick it. */
  async function useOwnSound(make: () => Promise<Float32Array>, busy: string) {
    $('voice-msg').textContent = busy;
    try {
      const d = await make();
      await saveCustom(d, eng.ctx.sampleRate);
      eng.setCustomVoice(d);
      settings = saveSettings({ voice: 'custom' });
      renderSession();
      $('voice-msg').textContent = 'Your sound is on the record. Scratch it!';
    } catch (e) {
      $('voice-msg').textContent = `Could not use that sound: ${e instanceof Error ? e.message : e}`;
    }
  }
  $('voice-file-btn').addEventListener('click', () => $<HTMLInputElement>('voice-file').click());
  $<HTMLInputElement>('voice-file').addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) void useOwnSound(() => fromFile(file, eng.ctx), 'Loading…');
  });
  $('voice-rec').addEventListener('click', () =>
    useOwnSound(() => fromMic(eng.ctx), `Recording ${RECORD_SEC} s… say “ahh” now.`),
  );
  root.querySelectorAll<HTMLInputElement>('input[name="groove"]').forEach((r) =>
    r.addEventListener('change', () => {
      settings = saveSettings({ groove: r.value });
      void eng.preloadGroove(grooveById(settings.groove))?.catch(() => {});
      renderSession();
    }),
  );
  root.querySelectorAll<HTMLButtonElement>('.groove-play').forEach((b) =>
    b.addEventListener('click', async () => {
      const { groove, voice } = b.dataset;
      const wasOn = b.classList.contains('playing');
      stopPreviews();
      if (wasOn) return;
      if (!voice) return void preview.play(grooveById(groove!), settings.bpm);
      $('voice-msg').textContent = '';
      if (voice === 'custom' && !(await hasCustom())) $('voice-msg').textContent = 'No sound yet: load a file or record one.';
      else void voicePreview.play(voice);
    }),
  );
  const setBpm = (bpm: number) => {
    const old = settings.bpm;
    settings = saveSettings({ bpm: Math.min(BPM_MAX, Math.max(BPM_MIN, bpm)) });
    if (settings.bpm === old) return;
    if (paused) retime(old / settings.bpm);
    else rebuild();
    renderStatic();
    if (preview.playing) void preview.play(preview.playing, settings.bpm);
  };
  $('slower').addEventListener('click', () => setBpm(settings.bpm - 5));
  $('faster').addEventListener('click', () => setBpm(settings.bpm + 5));
  $<HTMLInputElement>('bpm-range').addEventListener('input', (e) => setBpm(+(e.target as HTMLInputElement).value));
  $('bpm-lesson').addEventListener('click', () => setBpm(exercise.bpm));
  // Safe to change mid-run: every sample reads it as it comes in.
  $<HTMLInputElement>('latency').addEventListener('input', (e) => {
    settings = saveSettings({ latencyMs: +(e.target as HTMLInputElement).value });
    renderSession();
  });
  $('panel-btn').addEventListener('click', () => showPanel(!panelOpen()));
  $('session-chip').addEventListener('click', () => showPanel(true));
  $('panel-close').addEventListener('click', () => showPanel(false));
  $('panel-scrim').addEventListener('click', () => showPanel(false));
  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).tagName === 'SELECT') return;
    if (e.code === 'Escape' && panelOpen()) return showPanel(false);
    // A focused button handles its own Enter.
    if (e.code === 'Enter' && !e.repeat && (e.target as HTMLElement).tagName !== 'BUTTON') toggle();
    if (e.code === 'Escape') {
      if (!$('details').classList.contains('hidden')) showDetails(false);
      else if (paused) resume();
      else if (running) pause();
    }
  };
  window.addEventListener('keydown', onKey);
  const onResize = () => {
    lane.resize();
    staff.resize();
  };
  window.addEventListener('resize', onResize);

  // No rhythm to listen to, and no lesson tempo to go back to.
  if (free) for (const id of ['msg-listen', 'pause-listen', 'bpm-lesson']) $(id).classList.add('hidden');

  rebuild();
  renderStatic();
  setupInput();
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    aside = null; // leaving the page ends the paused run too
    stopPreviews();
    if (running) stop(false);
    input?.dispose();
    window.removeEventListener('keydown', onKey);
    document.removeEventListener('click', onDocClick);
    window.removeEventListener('resize', onResize);
  };
};
