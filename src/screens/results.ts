import { go, session, topbar, type Screen } from '../app';
import type { Summary } from '../game/scoring';
import { exerciseById, nextExercise, scratchById } from '../music/catalog';

const STAR = (on: boolean) =>
  `<svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 7 7.5.6-5.7 4.9 1.8 7.4L12 18l-6.6 3.9 1.8-7.4L1.5 9.6 9 9z" ${on ? 'fill="#fbbf24"' : 'fill="none" stroke="#4a5266" stroke-width="1.5"'}/></svg>`;

export const resultsScreen: Screen = (root) => {
  const run = session.lastRun;
  if (!run) {
    go('#/practice');
    return;
  }
  const s = run.summary;
  const ex = exerciseById(run.exerciseId);
  const scratch = scratchById(ex.scratchId);
  const next = nextExercise(ex.id);
  const nextName = `${scratchById(next.scratchId).name}: ${next.title}`;
  const mins = `${Math.floor(run.seconds / 60)}:${String(Math.floor(run.seconds % 60)).padStart(2, '0')}`;
  const acc = Math.round(s.accuracy);
  const stars = acc >= 95 ? 3 : acc >= 85 ? 2 : acc >= 70 ? 1 : 0;
  const circ = 2 * Math.PI * 100;
  const avg = Math.round(s.avgDeltaMs);
  const avgText = !s.deltas.length ? 'No hits yet' : Math.abs(avg) <= 5 ? 'Right on the beat' : `Average ${avg > 0 ? '+' : '−'}${Math.abs(avg)} ms ${avg > 0 ? 'late' : 'early'}`;

  root.innerHTML = `
    ${topbar(`${scratch.name} · ${ex.title} · ${mins} at ${run.bpm} BPM`)}
    <main class="results">
      <section class="left">
        <div class="ring">
          <svg width="240" height="240" viewBox="0 0 240 240" fill="none" aria-hidden="true">
            <circle cx="120" cy="120" r="100" stroke="#232938" stroke-width="16"/>
            <circle cx="120" cy="120" r="100" stroke="#38bdf8" stroke-width="16" stroke-linecap="round"
              stroke-dasharray="${(circ * acc) / 100} ${circ}" transform="rotate(-90 120 120)"/>
          </svg>
          <div class="center"><span class="pct">${acc}%</span><span class="lbl">accuracy</span></div>
        </div>
        <div style="display:flex;gap:8px" role="img" aria-label="${stars} of 3 stars">${[0, 1, 2].map((i) => STAR(i < stars)).join('')}</div>
        <h1>${headline(acc, scratch.name)}</h1>
        <p class="lead">${lead(s)}</p>
        <div class="counts">
          ${count(s.perfect, 'Perfect', 'var(--green)')}
          ${count(s.good, 'Good', 'var(--amber)')}
          ${count(s.miss, 'Missed', 'var(--red)')}
        </div>
      </section>

      <section class="right">
        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px">
            <span class="label-caps">How early or late you were</span>
            <span style="font-size:13px;color:var(--amber);font-weight:600">${avgText}</span>
          </div>
          ${histogram(s.deltas)}
        </div>

        <div class="card" style="display:flex;flex-direction:column;gap:16px">
          <span class="label-caps">By control</span>
          ${bar('Record', s.recordPct, 'var(--blue)')}
          ${bar('Fader', s.faderPct, 'var(--amber)')}
        </div>

        <div class="card" style="display:flex;flex-direction:column;gap:12px">
          <span class="label-caps">What to fix</span>
          ${tips(s, run.bpm).map((t) => `<div class="tip">${t}</div>`).join('')}
        </div>

        <div class="cta">
          <a class="btn" href="#/lessons">All lessons</a>
          <a class="btn" href="#/practice/${ex.id}">Try again</a>
          <a class="btn primary" href="#/practice/${next.id}">Next: ${nextName}</a>
        </div>
      </section>
    </main>`;
};

const count = (n: number, label: string, color: string) =>
  `<div class="card" style="padding:12px"><div class="n" style="color:${color}">${n}</div><div class="l">${label}</div></div>`;

const bar = (name: string, pct: number, color: string) => {
  const v = Math.round(pct);
  return `<div class="bar-row"><span class="name">${name}</span><div class="bar"><div style="width:${v}%;background:${color}"></div></div><span class="val">${v}%</span></div>`;
};

function headline(acc: number, name: string) {
  if (acc >= 95) return `Great ${name.toLowerCase()}!`;
  if (acc >= 80) return `Nice ${name.toLowerCase()}!`;
  if (acc >= 60) return 'Getting there';
  return 'Keep going';
}

function lead(s: Summary) {
  if (!s.total) return 'No moves were scored. Press play and move with the falling line.';
  const diff = s.recordPct - s.faderPct;
  if (Math.abs(diff) < 8) return 'Your record and fader hands are even. Keep them together.';
  return diff > 0
    ? 'Your record timing is strong. The fader needs more work.'
    : 'Your fader is strong. Work on the timing of the record.';
}

/** Histogram of timing errors, −60…+60 ms in 10 ms bins (outliers go in the end bins). */
function histogram(deltas: number[]) {
  const bins = new Array(12).fill(0);
  for (const d of deltas) bins[Math.min(11, Math.max(0, Math.floor((d + 60) / 10)))]++;
  const max = Math.max(1, ...bins);
  const rects = bins
    .map((n, i) => {
      const h = n ? Math.max(6, (n / max) * 112) : 0;
      const near = i >= 4 && i <= 7; // within ±20 ms
      return h ? `<rect x="${4 + i * 43}" y="${120 - h}" width="36" height="${h}" rx="3" fill="${near ? '#38bdf8' : '#2f4a60'}"/>` : '';
    })
    .join('');
  return `<svg viewBox="0 0 520 150" width="100%" height="150" fill="none" role="img" aria-label="Histogram of hit timing from 60 ms early to 60 ms late">
    ${rects}
    <path d="M262 0v124" stroke="#e9ecf4" stroke-width="1.5" stroke-dasharray="4 4"/>
    <g font-family="Inter,sans-serif" font-size="12" fill="#8e97ab"><text x="4" y="144">−60 ms</text><text x="258" y="144">0</text><text x="468" y="144">+60 ms</text></g>
  </svg>`;
}

function tips(s: Summary, bpm: number): string[] {
  const out: string[] = [];
  if (s.wrongWay > 1) out.push(`${s.wrongWay} notes went the wrong way. Watch the arrows: → push, ← pull.`);
  if (s.total && s.miss / s.total > 0.3) out.push(`Many moves were missed. Try it slower, at ${Math.max(60, bpm - 10)} BPM.`);
  const avg = Math.round(s.avgDeltaMs);
  if (avg > 15) out.push(`You were about ${avg} ms late on average. Start each move a little earlier.`);
  else if (avg < -15) out.push(`You were about ${-avg} ms early on average. Wait for the line to touch the white bar.`);
  if (s.leakySilent > 2) out.push('Some silent strokes were heard. Close the fader a little earlier on the way back.');
  if (s.mutedSound > 2) out.push('Some sound strokes were cut. Open the fader as the move starts.');
  if (!out.length) out.push(`Clean run. Try +5 BPM, or move on to the next scratch.`);
  return out.slice(0, 2);
}
