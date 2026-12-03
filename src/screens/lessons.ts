import { topbar, type Screen } from '../app';
import { Staff } from '../game/staff';
import { EXERCISES, exercisesFor, SCRATCH_TYPES } from '../music/catalog';
import { movesInBar } from '../music/notation';
import { loadSettings } from '../storage';

const LEVELS: Record<number, string> = {
  1: 'Level 1 · The record hand',
  2: 'Level 2 · The fader shapes the sound',
  3: 'Level 3 · Fader clicks',
};

/** The catalog: every scratch type and its rhythm exercises, with notation. */
export const lessonsScreen: Screen = (root) => {
  const last = loadSettings().exerciseId;

  const sections = [1, 2, 3]
    .map((level) => {
      const types = SCRATCH_TYPES.filter((t) => t.level === level);
      return `
      <section class="lesson-level">
        <h2>${LEVELS[level]}</h2>
        ${types
          .map(
            (t) => `
          <article class="card scratch-card" id="type-${t.id}">
            <header>
              <h3>${t.name}</h3>
              <p>${t.how} <span class="fader-note">Fader: ${t.fader}</span></p>
            </header>
            ${
              t.playable
                ? `<ol class="ex-list">${exercisesFor(t.id)
                    .map(
                      (e, i) => `
              <li class="${e.bars.length > 1 ? 'wide' : ''}">
                <a class="ex-card${e.id === last ? ' last' : ''}" href="#/practice/${e.id}">
                  <span class="ex-n">${i + 1}</span>
                  <span class="ex-text"><b>${e.title}</b><span>${e.focus}</span></span>
                  <span class="ex-meta">${e.bars.length} bar${e.bars.length > 1 ? 's' : ''} · ${e.bpm} BPM</span>
                  <canvas class="ex-staff" data-ex="${e.id}" aria-label="${e.title} rhythm"></canvas>
                </a>
              </li>`,
                    )
                    .join('')}</ol>`
                : `<p class="soon">Coming soon. This scratch is made with fader clicks, and the app can only score the record moves for now.</p>`
            }
          </article>`,
          )
          .join('')}
      </section>`;
    })
    .join('');

  root.innerHTML = `
    ${topbar(`${EXERCISES.length} exercises`)}
    <main class="lessons">
      <div class="lessons-intro">
        <h1>Lessons</h1>
        <p>Pick a scratch, then a rhythm. Each exercise loops with music until you stop. The notes on top show the rhythm: <b>→</b> push, <b>←</b> pull, and notes in <b>( )</b> are moves with the fader closed. Count out loud with the numbers under the notes.</p>
      </div>
      ${sections}
    </main>`;

  // Draw each exercise's rhythm (one loop, up to 2 bars per row).
  const staffs: { staff: Staff; draw: () => void }[] = [];
  root.querySelectorAll<HTMLCanvasElement>('canvas.ex-staff').forEach((cv) => {
    const e = EXERCISES.find((x) => x.id === cv.dataset.ex)!;
    const bars = e.bars.slice(0, 2);
    const staff = new Staff(cv, 300 * bars.length);
    let move = 0;
    const drawn = bars.map((pattern, i) => {
      const b = { pattern, firstMove: move, repeatEnd: i === e.bars.length - 1 };
      move += movesInBar(pattern);
      return b;
    });
    const draw = () => staff.draw({ bars: drawn, play: null });
    draw();
    staffs.push({ staff, draw });
  });

  const onResize = () =>
    staffs.forEach((s) => {
      s.staff.resize();
      s.draw();
    });
  window.addEventListener('resize', onResize);
  root.querySelector(`[href="#/practice/${last}"]`)?.scrollIntoView({ block: 'center' });
  return () => window.removeEventListener('resize', onResize);
};
