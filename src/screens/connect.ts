import { go, topbar, type Screen } from '../app';
import { FaderLearner, JogLearner, PlayLearner, TouchLearner } from '../input/learn';
import { getMidiAccess, listInputs, MidiInput, midiSupported, parseMidi } from '../input/midi';
import { emptyMap, type ControllerMap } from '../input/types';
import { deleteMap, loadMap, loadSettings, saveMap, saveSettings } from '../storage';
import { HOWTO_FADER, HOWTO_JOG, HOWTO_PLAY, HOWTO_TOUCH } from './howto';
import { mapFromPreset, presetFor, PRESETS, withPresetPlay } from '../input/presets';

const CHECK = `<svg width="18" height="18" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 16.5l5 5 11-11" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CONTROLLER = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect x="2" y="10" width="60" height="44" rx="8" fill="#1b2030" stroke="#2a3142" stroke-width="2"/><circle cx="19" cy="30" r="11" stroke="#38bdf8" stroke-width="2.5"/><circle cx="45" cy="30" r="11" stroke="#2a3142" stroke-width="2.5"/><rect x="24" y="46" width="16" height="4" rx="2" fill="#fbbf24"/></svg>`;

type Step = 'fader' | 'jog' | 'touch' | 'play' | 'done';

export const connectScreen: Screen = (root) => {
  const supported = midiSupported();
  root.innerHTML = `
    ${topbar('Setup')}
    <main class="connect">
      <section class="left">
        <div>
          <h1>Connect your controller</h1>
          <p>Plug in a DJ controller. We read the jog wheel and the crossfader, then score how well you hit the beat.</p>
        </div>
        <div class="card device">
          ${CONTROLLER}
          <div class="step-col" style="gap:4px">
            <span class="name" id="dev-name">No controller yet</span>
            <select id="dev-select" class="hidden" aria-label="Choose MIDI input"></select>
            <span class="sub" id="dev-sub">${supported ? 'Click “Allow MIDI access” to look for it.' : 'This browser has no MIDI.'}</span>
            <span class="status off" id="dev-status">Not connected</span>
          </div>
        </div>
        <p class="note">Works in Chrome and Edge on a computer. Safari and phones do not support MIDI yet, so use keyboard mode there.</p>
      </section>

      <section class="right">
        <div class="card step">
          <div class="num active" id="s1-num">1</div>
          <div class="step-col"><span class="title">Plug in and power on</span><span class="desc">USB cable connected, controller is on.</span></div>
        </div>
        <div class="card step">
          <div class="num todo" id="s2-num">2</div>
          <div class="step-col"><span class="title">Allow MIDI access</span><span class="desc">Click Allow when the browser asks.</span></div>
          <button class="btn small" id="allow" ${supported ? '' : 'disabled'}>Allow MIDI access</button>
        </div>

        <div class="card learn locked" id="learn">
          <div style="display:flex;gap:16px;align-items:center">
            <div class="num todo" style="width:32px;height:32px;border-radius:16px;display:flex;align-items:center;justify-content:center;font-weight:700" id="s3-num">3</div>
            <div class="step-col"><span class="title" style="font-size:17px" id="learn-title">Teach the app your controls</span><span class="desc" id="learn-desc">Do each move once. We save it for next time.</span></div>
            <button class="btn small hidden" id="relearn" title="Forget the saved controls for this controller and learn them again">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 2.5V5.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
              Reset
            </button>
          </div>

          <div class="learn-row" id="row-fader">
            <div class="howto">${HOWTO_FADER}</div>
            <div class="what">
              <span class="t">Crossfader</span>
              <span class="hint">Slide the crossfader (the slider in the middle, at the bottom) all the way to the left, then all the way to the right.</span>
              <div class="meter"><div id="fader-meter" style="width:0%"></div></div>
            </div>
            <span class="pill idle" id="fader-pill">Waiting</span>
          </div>

          <div class="learn-row" id="row-jog">
            <div class="howto">${HOWTO_JOG}</div>
            <div class="what">
              <span class="t">Jog wheel</span>
              <span class="hint">Pick a spot on the edge of the big round wheel and remember it. Turn the wheel <b>one full turn</b> to the right, until that spot is back where it started, then one full turn back. Top or side, both count.</span>
              <div class="meter blue"><div id="jog-meter" style="width:0%"></div></div>
              <div class="hidden" id="deck-pick" role="radiogroup" aria-label="Which deck's jog">
                <span class="hint">Which deck's jog did you turn? The crossfader opens toward it.</span>
                <label class="toggle"><input type="radio" name="deck-side" value="left"> Left</label>
                <label class="toggle"><input type="radio" name="deck-side" value="right"> Right</label>
              </div>
            </div>
            <span class="pill idle" id="jog-pill">Waiting</span>
          </div>

          <div class="learn-row" id="row-touch">
            <div class="howto">${HOWTO_TOUCH}</div>
            <div class="what">
              <span class="t">Touch sensor <span style="color:var(--text-3);font-weight:400">(optional)</span></span>
              <span class="hint">Rest your hand flat on top of the jog wheel without turning it. Not every controller senses this. If nothing happens, press Skip.</span>
            </div>
            <div class="actions">
              <button class="btn small hidden" id="skip-touch">Skip</button>
              <span class="pill idle" id="touch-pill">Waiting</span>
            </div>
          </div>

          <div class="learn-row" id="row-play">
            <div class="howto">${HOWTO_PLAY}</div>
            <div class="what">
              <span class="t">Play buttons <span style="color:var(--text-3);font-weight:400">(optional)</span></span>
              <span class="hint">Press <b>Play</b> on the left deck, then on the right deck. Either one then starts, pauses and resumes a lesson.</span>
            </div>
            <div class="actions">
              <button class="btn small hidden" id="set-play">Set up</button>
              <button class="btn small hidden" id="skip-play">Skip</button>
              <span class="pill idle" id="play-pill">Waiting</span>
            </div>
          </div>
          <p class="check-note hidden" id="check-note">Check it: move the fader and turn the jog. The pictures above should move exactly like your controller. If they don't, press Reset.</p>
        </div>

        <div class="cta">
          <button class="btn" id="kbd">Use keyboard instead</button>
          <button class="btn primary" id="start" disabled>Choose a lesson</button>
        </div>
      </section>
    </main>`;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const setPill = (id: string, cls: 'ok' | 'wait' | 'idle', text: string) => {
    const p = $(id);
    p.className = 'pill ' + cls;
    p.textContent = text;
  };
  const setNum = (id: string, state: 'done' | 'active' | 'todo', label: string) => {
    const n = $(id);
    n.className = 'num ' + state;
    n.innerHTML = state === 'done' ? CHECK : label;
  };

  let access: MIDIAccess | null = null;
  let input: MIDIInput | null = null;
  let step: Step = 'fader';
  let map: ControllerMap = emptyMap();
  let fader = new FaderLearner();
  let jog = new JogLearner();
  /** Devices whose built-in preset the user turned down with Reset (this visit). */
  const manual = new Set<string>();
  let touch = new TouchLearner();
  let play = new PlayLearner();
  /** Reads the controller with the map learned so far, to move the pictures live. */
  let preview: MidiInput | null = null;

  const faderCap = root.querySelector<SVGGElement>('#row-fader .hz-fader-cap')!;
  const jogTurn = root.querySelector<SVGGElement>('#row-jog .hz-jog-turn')!;
  /** Fader picture and meter follow the physical slider (0 = left end). */
  const showFader = (pos: number) => {
    faderCap.style.transform = `translateX(${(pos - 0.5) * 48}px)`;
    $('fader-meter').style.width = `${pos * 100}%`;
  };

  function updatePreview() {
    preview?.dispose();
    preview = null;
    faderCap.style.transform = '';
    jogTurn.style.transform = '';
    if (!input || !(map.fader || map.jog)) return;
    preview = new MidiInput(input, map);
    // Pressing a learned Play button flashes its row, to check it.
    preview.onPlay = () => {
      const row = $('row-play');
      row.classList.remove('pressed');
      void row.offsetWidth;
      row.classList.add('pressed');
    };
    preview.onChange = (s) => {
      if (map.fader) showFader(s.faderPos ?? s.fader);
      if (map.jog) jogTurn.style.transform = `rotate(${s.jogTurns * 360}deg)`;
    };
  }

  function render() {
    const has = !!input;
    setNum('s1-num', has ? 'done' : 'active', '1');
    setNum('s2-num', access ? 'done' : has ? 'active' : 'todo', '2');
    $('allow').classList.toggle('hidden', !!access);
    setNum('s3-num', step === 'done' ? 'done' : has ? 'active' : 'todo', '3');
    $('learn').classList.toggle('locked', !has);
    $('relearn').classList.toggle('hidden', !has);
    const found = { fader: !!map.fader, jog: !!map.jog, touch: map.touch.length > 0, play: !!map.play?.length };
    (['fader', 'jog', 'touch', 'play'] as const).forEach((s) => {
      $('row-' + s).classList.toggle('current', has && step === s);
      $('row-' + s).classList.toggle('done', found[s]);
    });
    // Built-in settings come from a preset; the rest were learned just now.
    const how = map.preset ? 'Built in' : 'Detected';

    if (input) {
      $('dev-sub').textContent = map.preset
        ? `Recognised: ${map.preset} · settings built in`
        : manual.has(input.name ?? '')
          ? 'Set up by hand (built-in settings turned off by Reset)'
          : 'USB MIDI · not one we know, so teach it below';
    }
    const ready = !!map.preset && step === 'done';
    $('learn-title').textContent = ready ? 'Your controls are ready' : 'Teach the app your controls';
    $('learn-desc').textContent = ready
      ? 'We know this controller, so nothing to teach. Move them once to check.'
      : 'Do each move once. We save it for next time.';
    // Some presets leave the fader to be learned by hand.
    const faderHow = PRESETS.find((p) => p.name === map.preset)?.fader ? 'Built in' : 'Detected';
    if (map.fader) setPill('fader-pill', 'ok', `${faderHow} · CC ${map.fader.cc}${map.fader.lsb !== null ? ' + ' + map.fader.lsb : ''}`);
    else setPill('fader-pill', has && step === 'fader' ? 'wait' : 'idle', has && step === 'fader' ? 'Move the fader…' : 'Waiting');
    // A learned jog is one deck: the player says which (a preset knows both).
    const one = map.jog?.sources.length === 1 ? map.jog.sources[0] : null;
    $('deck-pick').classList.toggle('hidden', !one);
    root.querySelectorAll<HTMLInputElement>('input[name="deck-side"]').forEach((r) => {
      r.checked = r.value === (one?.side ?? 'right');
    });

    if (map.jog) setPill('jog-pill', 'ok', `${how} · ${map.jog.ticksPerTurn} steps/turn`);
    else setPill('jog-pill', step === 'jog' ? 'wait' : 'idle', step === 'jog' ? 'Turn one full turn…' : 'Waiting');
    if (map.jog && !map.preset) $('jog-meter').style.width = '100%';

    if (found.touch) setPill('touch-pill', 'ok', `${how} · Note ${map.touch[0].note}`);
    else if (step === 'done') setPill('touch-pill', 'idle', map.preset ? 'None on this controller' : 'Skipped');
    else setPill('touch-pill', step === 'touch' ? 'wait' : 'idle', step === 'touch' ? 'Waiting for touch…' : 'Waiting');
    $('skip-touch').classList.toggle('hidden', step !== 'touch');

    const playHow = PRESETS.find((p) => p.name === map.preset)?.play ? 'Built in' : 'Detected';
    const notes = [...new Set((map.play ?? []).map((p) => p.note))].join(', ');
    if (step === 'play') setPill('play-pill', 'wait', play.found.length ? 'Now the other deck…' : 'Press Play…');
    else if (found.play) setPill('play-pill', 'ok', `${playHow} · Note ${notes}`);
    else setPill('play-pill', 'idle', step === 'done' ? 'Not set' : 'Waiting');
    $('skip-play').classList.toggle('hidden', step !== 'play');
    // A map saved before Play buttons existed: offer to add them.
    $('set-play').classList.toggle('hidden', !(has && step === 'done' && map.jog && !found.play));

    $<HTMLButtonElement>('start').disabled = !(map.fader && map.jog);
    $('check-note').classList.toggle('hidden', !(has && map.fader && map.jog));
  }

  function renderDevices() {
    const inputs = access ? listInputs(access) : [];
    const sel = $<HTMLSelectElement>('dev-select');
    if (!access) return;
    if (!inputs.length) {
      $('dev-name').textContent = 'No controller found';
      $('dev-sub').textContent = 'Plug it in. It shows up here on its own.';
      $('dev-status').className = 'status off';
      $('dev-status').textContent = 'Not connected';
      sel.classList.add('hidden');
      selectInput(null);
      return;
    }
    const keep = input && inputs.find((i) => i.id === input!.id);
    const wanted = keep ?? inputs.find((i) => i.name === loadSettings().deviceName) ?? inputs[0];
    sel.innerHTML = inputs.map((i) => `<option value="${i.id}">${escape(i.name ?? 'MIDI device')}</option>`).join('');
    sel.value = wanted.id;
    sel.classList.toggle('hidden', inputs.length < 2);
    $('dev-name').classList.toggle('hidden', inputs.length >= 2);
    $('dev-name').textContent = wanted.name ?? 'MIDI device';
    $('dev-status').className = 'status on';
    $('dev-status').textContent = 'Connected';
    if (!keep) selectInput(wanted);
    else render();
  }

  function selectInput(next: MIDIInput | null) {
    input?.removeEventListener('midimessage', onMsg);
    input = next;
    input?.addEventListener('midimessage', onMsg);
    const name = input?.name ?? '';
    const saved = input ? loadMap(name) : null;
    // A known controller (by its port name) is set up straight away.
    const preset = input && !manual.has(name) ? presetFor(input.name, input.manufacturer) : null;
    if (saved) {
      map = withPresetPlay(saved);
      step = 'done';
    } else if (preset) {
      resetLearn();
      map = mapFromPreset(preset);
      // Only a fader the mapping doesn't pin down is still learned by hand.
      if (map.fader) finish();
      else step = 'fader';
    } else resetLearn();
    updatePreview();
    render();
  }

  function resetLearn() {
    map = emptyMap();
    step = 'fader';
    fader = new FaderLearner();
    jog = new JogLearner();
    touch = new TouchLearner();
    play = new PlayLearner();
    $('fader-meter').style.width = '0%';
    $('jog-meter').style.width = '0%';
  }

  function onMsg(e: MIDIMessageEvent) {
    const m = parseMidi(e.data);
    if (!m) return;
    if (step === 'fader') {
      fader.feed(m);
      const b = fader.best();
      if (b) $('fader-meter').style.width = `${b.value * 100}%`;
      if (b?.done) {
        map.fader = { ch: b.ch, cc: b.cc, lsb: b.lsb };
        updatePreview();
        // A preset already has the jog: then the fader was the only thing to learn.
        if (map.jog) return finish();
        jog = new JogLearner(b.lsb === null ? [b.cc] : [b.cc, b.lsb], b.ch);
        step = 'jog';
        render();
      }
    } else if (step === 'jog') {
      jog.feed(m, e.timeStamp);
      $('jog-meter').style.width = `${jog.progress() * 100}%`;
      const r = jog.result();
      if (r) {
        map.jog = r;
        updatePreview();
        step = 'touch';
        render();
      }
    } else if (step === 'touch') {
      touch.feed(m);
      if (touch.found) {
        map.touch = [touch.found];
        afterTouch();
      }
    } else if (step === 'play') {
      if (!play.feed(m)) return;
      // One press per deck; two found = both decks done.
      map.play = [...play.found];
      if (play.found.length >= 2) finish();
      else render();
    }
  }

  /** Touch done or skipped: the Play buttons are next, unless a preset already has them. */
  function afterTouch() {
    if (map.play?.length) return finish();
    startPlay();
  }

  function startPlay() {
    play = new PlayLearner(map.touch);
    step = 'play';
    render();
  }

  function finish() {
    step = 'done';
    if (input) saveMap(input.name ?? '', map);
    render();
  }

  async function allow() {
    access = await getMidiAccess();
    if (!access) {
      $('dev-sub').textContent = 'MIDI was blocked. Allow it in the site settings, or use the keyboard.';
      return;
    }
    access.onstatechange = () => renderDevices();
    renderDevices();
    render();
  }

  $('allow').addEventListener('click', allow);
  $('relearn').addEventListener('click', () => {
    // Forget the saved map too, so a wrong mapping can't come back on reload.
    // A recognised controller is then learned by hand, in case the preset is wrong for it.
    if (input) {
      deleteMap(input.name ?? '');
      manual.add(input.name ?? '');
    }
    resetLearn();
    updatePreview();
    render();
  });
  $('skip-touch').addEventListener('click', afterTouch);
  // Skip after one deck keeps that one.
  $('skip-play').addEventListener('click', finish);
  $('set-play').addEventListener('click', startPlay);
  root.querySelectorAll<HTMLInputElement>('input[name="deck-side"]').forEach((r) =>
    r.addEventListener('change', () => {
      const one = map.jog?.sources.length === 1 ? map.jog.sources[0] : null;
      if (!one) return;
      one.side = r.value === 'left' ? 'left' : 'right';
      if (input) saveMap(input.name ?? '', map);
      updatePreview();
    }),
  );
  $<HTMLSelectElement>('dev-select').addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    selectInput(access?.inputs.get(id) ?? null);
    $('dev-name').textContent = input?.name ?? '';
  });
  $('kbd').addEventListener('click', () => {
    saveSettings({ inputMode: 'keyboard', setupDone: true });
    go('#/lessons');
  });
  $('start').addEventListener('click', () => {
    if (!input) return;
    saveMap(input.name ?? '', map);
    saveSettings({ inputMode: 'midi', deviceName: input.name ?? null, setupDone: true });
    go('#/lessons');
  });

  render();
  // Chrome remembers the permission: if it was granted before, connect straight away.
  if (supported && navigator.permissions) {
    navigator.permissions
      .query({ name: 'midi' as PermissionName })
      .then((p) => {
        if (p.state === 'granted') allow();
      })
      .catch(() => {});
  }

  return () => {
    preview?.dispose();
    input?.removeEventListener('midimessage', onMsg);
    if (access) access.onstatechange = null;
  };
};

function escape(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
