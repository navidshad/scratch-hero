import { EXERCISES, SCRATCH_TYPES, exercisesFor } from './music/catalog';
import { PRESETS } from './input/presets';
import { LOGO } from './app';

/**
 * What search engines and AI assistants read about the app.
 *
 * The app itself is drawn by JavaScript on one address (#/… routes), so a
 * crawler that does not run scripts sees an empty page. Everything here is
 * plain text and HTML built from the lesson catalog at build time (see the
 * plugin in vite.config.ts), so it never goes out of date:
 *
 * - a short summary put inside <div id="app"> (the app replaces it on load),
 * - structured data (JSON-LD) for the home page,
 * - /guide/: a static page with the whole scratch guide and FAQ,
 * - /llms.txt and /llms-full.txt for AI assistants,
 * - /robots.txt and /sitemap.xml.
 */

export const SITE_URL = 'https://navidshad.github.io/scratch-hero/';
export const GUIDE_URL = SITE_URL + 'guide/';
export const REPO_URL = 'https://github.com/navidshad/scratch-hero';

const NAME = 'Scratch Hero';
const TAGLINE = 'Practice DJ scratching like a rhythm game';
const SUMMARY =
  `Scratch Hero is a free, open-source DJ scratch trainer that runs in the browser. Plug in a DJ controller (or use the keyboard), and scratch along to notes that fall toward a hit line, like a rhythm game. It scores your timing and direction, shows your hand’s movement next to the notes, and teaches ${SCRATCH_TYPES.length} scratches over 3 levels.`;

const LEVELS: Record<1 | 2 | 3, string> = {
  1: 'Level 1 · The record hand',
  2: 'Level 2 · The fader shapes the sound',
  3: 'Level 3 · Fader clicks',
};

const FEATURES = [
  'Works with a real DJ controller over Web MIDI: jog wheel, crossfader and Play buttons. A one-time “learn” step works with any controller.',
  'Keyboard and mouse mode for people without a controller.',
  `${SCRATCH_TYPES.length} scratches in 3 levels, with ${EXERCISES.length} short rhythm exercises from quarter notes to triplets.`,
  'Two views in sync: a one-line rhythm staff you can count out loud, and a falling lane with your jog trail.',
  'Fair scoring: timing and direction count, not how far you turn the record.',
  'Listen first: a virtual player plays any exercise so you hear and see how it should go.',
  'Free play: no notes and no score, just you, the beat and your jog trail.',
  'Backing music that follows your tempo: drum loops, a synth groove or a metronome.',
  'No account and no server. Your settings stay in your browser.',
];

const STEPS = [
  'Open the app in Chrome or Edge on a computer (Web MIDI does not work in Safari or on phones).',
  'Plug in your DJ controller and allow MIDI access, or choose “Use keyboard instead”.',
  'Teach the app your controls: move the crossfader, turn the jog wheel, touch the platter, press Play.',
  'Pick a lesson and press Play, or press Listen to hear it first.',
];

/** Questions people ask a search engine or an assistant. Answers stand on their own. */
export const FAQ: { q: string; a: string }[] = [
  {
    q: 'What is Scratch Hero?',
    a: SUMMARY,
  },
  {
    q: 'Can I learn to scratch online for free?',
    a: `Yes. Scratch Hero is free and open source, needs no account, and runs in the browser. It has lessons for ${SCRATCH_TYPES.length} scratches, from the baby scratch to the chirp, each with rhythm exercises you play along to.`,
  },
  {
    q: 'Do I need a DJ controller to practice scratching?',
    a: 'No. A controller with a jog wheel and a crossfader feels the most real, but Scratch Hero also has a keyboard and mouse mode: hold the arrow keys (or drag) to move the record and hold Space to open the fader.',
  },
  {
    q: 'Which DJ controllers work with Scratch Hero?',
    a: `Any MIDI DJ controller with a jog wheel and a crossfader can be set up with a one-time learn step. These are set up for you: ${PRESETS.map((p) => p.name).join(', ')}.`,
  },
  {
    q: 'Which browsers does it work in?',
    a: 'Chrome or Edge on a computer, because they support Web MIDI. Safari and phones do not support Web MIDI, so a controller will not connect there.',
  },
  {
    q: 'What is the easiest scratch to learn first?',
    a: 'The baby scratch: push the record forward, then pull it back, with the fader open the whole time. Scratch Hero starts with it, then moves on to the drag, tear and scribble before the scratches that use the fader.',
  },
  {
    q: 'How does Scratch Hero score a scratch?',
    a: 'Each note is judged by when your move starts and which way it goes, not by how far you turn the record. A move in the right direction within ±180 ms of the note is a hit; within 35 ms it is PERFECT. A move the other way is a miss marked WRONG WAY.',
  },
  {
    q: 'How do I practice scratching in time with the beat?',
    a: 'Start slow with quarter notes and count 1 2 3 4 out loud. Scratch Hero shows the rhythm as music notes and as a falling lane, plays a backing beat at your tempo, and shows a ghost cursor that runs ahead when you rush and behind when you drag.',
  },
];

// ── Helpers ────────────────────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const byLevel = (level: 1 | 2 | 3) => SCRATCH_TYPES.filter((t) => t.level === level);

// ── Structured data ────────────────────────────────────────────────────────

/** JSON-LD for the home page: the app itself. */
export function homeJsonLd(version: string): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: NAME,
    alternateName: 'Scratch Hero DJ scratch trainer',
    url: SITE_URL,
    description: SUMMARY,
    applicationCategory: 'MusicApplication',
    applicationSubCategory: 'DJ scratch trainer',
    operatingSystem: 'Any (Chrome or Edge on a computer)',
    browserRequirements: 'Requires JavaScript and Web Audio. Web MIDI (Chrome or Edge) for a DJ controller.',
    softwareVersion: version,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    license: 'https://opensource.org/licenses/MIT',
    image: SITE_URL + 'og-image.png',
    screenshot: SITE_URL + 'og-image.png',
    codeRepository: REPO_URL,
    sameAs: [REPO_URL],
    featureList: FEATURES,
    inLanguage: 'en',
  });
}

/** JSON-LD for the guide page: the course outline, the how-to and the FAQ. */
function guideJsonLd(): string {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Course',
        name: 'Learn to scratch: a DJ scratching course',
        description: `${SCRATCH_TYPES.length} DJ scratches in 3 levels, practiced as rhythm exercises in the browser.`,
        url: GUIDE_URL,
        isAccessibleForFree: true,
        inLanguage: 'en',
        provider: { '@type': 'Organization', name: NAME, url: SITE_URL },
        hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'online', courseWorkload: 'PT10M' },
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', category: 'Free' },
        syllabusSections: SCRATCH_TYPES.map((t) => ({
          '@type': 'Syllabus',
          name: `${t.name} scratch`,
          description: `${t.how} Fader: ${t.fader}`,
        })),
      },
      {
        '@type': 'HowTo',
        name: 'How to start practicing DJ scratching with Scratch Hero',
        step: STEPS.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: FAQ.map(({ q, a }) => ({
          '@type': 'Question',
          name: q,
          acceptedAnswer: { '@type': 'Answer', text: a },
        })),
      },
    ],
  });
}

// ── HTML ───────────────────────────────────────────────────────────────────

/** Tags added to the home page <head>. */
export function homeHeadTags(version: string): string {
  return `
  <link rel="canonical" href="${SITE_URL}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="alternate" type="text/plain" href="./llms.txt" title="LLM-friendly summary">
  <script type="application/ld+json">${homeJsonLd(version)}</script>
  <script>document.documentElement.classList.add('js')</script>
  <style>.js .seo-static{display:none}</style>`;
}

/**
 * The summary inside <div id="app">: what a crawler without JavaScript reads.
 * Hidden as soon as scripts run, and replaced by the app.
 */
export function staticSummary(): string {
  const levels = ([1, 2, 3] as const)
    .map((l) => `<li><b>${LEVELS[l]}:</b> ${byLevel(l).map((t) => t.name).join(', ')}</li>`)
    .join('');
  return `<main class="seo-static">
    <h1>${NAME}: ${TAGLINE.toLowerCase()}</h1>
    <p>${esc(SUMMARY)}</p>
    <h2>Features</h2>
    <ul>${FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    <h2>Lessons</h2>
    <ul>${levels}</ul>
    <p><a href="./guide/">Read the full scratch guide and FAQ</a> · <a href="${REPO_URL}">Source code on GitHub</a></p>
    <noscript><p>Scratch Hero needs JavaScript. Open it in Chrome or Edge on a computer.</p></noscript>
  </main>`;
}

const GUIDE_CSS = `
:root{color-scheme:dark;--bg:#0b0d12;--card:#131722;--line:#232938;--text:#e9ecf4;--text-2:#a3abbd;--text-3:#8e97ab;--blue:#38bdf8;--blue-ink:#06202e}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 Inter,system-ui,sans-serif}
a{color:var(--blue)}
.wrap{max-width:760px;margin:0 auto;padding:24px 20px 64px}
.top{display:flex;align-items:center;justify-content:space-between;gap:16px;padding-bottom:16px;border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:10px;color:var(--text);text-decoration:none;font:700 18px 'Space Grotesk',system-ui,sans-serif;letter-spacing:.04em}
.btn{display:inline-block;padding:10px 18px;border-radius:10px;background:var(--blue);color:var(--blue-ink);font-weight:600;text-decoration:none}
h1,h2,h3{font-family:'Space Grotesk',system-ui,sans-serif;line-height:1.25}
h1{font-size:34px;margin:32px 0 12px}
h2{font-size:24px;margin:40px 0 12px}
h3{font-size:18px;margin:24px 0 4px}
p,li{color:var(--text-2)}
.lead{font-size:18px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:4px 18px 14px;margin:12px 0}
.meta{font-size:14px;color:var(--text-3)}
.back{margin-top:16px;font-size:14px}
.back a{text-decoration:none}
.back a:hover{text-decoration:underline}
dt{font-weight:600;color:var(--text);margin-top:12px}
dd{margin:2px 0 0;color:var(--text-2)}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--line);font-size:14px;color:var(--text-3)}
`;

function scratchCard(t: (typeof SCRATCH_TYPES)[number]): string {
  const exs = exercisesFor(t.id);
  const list = exs.length
    ? `<p class="meta">Exercises: ${exs.map((e) => esc(e.title)).join(' · ')}</p>`
    : '<p class="meta">Listed so you know it exists; not scored yet (it needs fader-click detection).</p>';
  return `<section class="card" id="${t.id}">
      <h3>${t.name} scratch</h3>
      <p>${esc(t.how)}</p>
      <p><b>Fader:</b> ${esc(t.fader)} <b>Tip:</b> ${esc(t.tip)}</p>
      ${list}
    </section>`;
}

/** The static guide page at /guide/. */
export function guidePage(version: string): string {
  const title = 'Learn to scratch: free DJ scratch guide and trainer · Scratch Hero';
  const desc = `How to do the ${SCRATCH_TYPES.slice(0, 8)
    .map((t) => t.name.toLowerCase())
    .join(', ')} and more DJ scratches, with free rhythm exercises you can play along to in your browser.`;
  const levels = ([1, 2, 3] as const)
    .map(
      (l) => `<h2 id="level-${l}">${LEVELS[l]}</h2>
    ${byLevel(l).map(scratchCard).join('\n    ')}`,
    )
    .join('\n    ');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="theme-color" content="#0b0d12">
  <link rel="canonical" href="${GUIDE_URL}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="icon" href="../favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="../apple-touch-icon.png">
  <link rel="alternate" type="text/plain" href="../llms-full.txt" title="LLM-friendly guide">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="${NAME}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${GUIDE_URL}">
  <meta property="og:image" content="${SITE_URL}og-image.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE_URL}og-image.png">
  <script type="application/ld+json">${guideJsonLd()}</script>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap">
  <style>${GUIDE_CSS}</style>
</head>
<body>
  <div class="wrap">
    <header class="top">
      <a class="brand" href="../">${LOGO}<span>SCRATCH HERO</span></a>
      <a class="btn" href="../">Open the app</a>
    </header>
    <nav class="back"><a href="../">← Back to the Scratch Hero home page</a></nav>
    <main>
      <h1>Practice guide: learn to scratch, one rhythm at a time</h1>
      <p class="lead">${esc(SUMMARY)}</p>

      <h2 id="start">Getting started</h2>
      <ol>${STEPS.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>

      <h2 id="idea">When and which way, not how far</h2>
      <p>How far you turn the jog wheel is up to you: a short note needs only a small move. What counts is <b>when</b> each move starts and <b>which way</b> it goes. Notes fall in two columns, pull and push. A solid note means the fader is open (you hear it); a dashed note means it is closed (a silent move). Your hand’s trail is drawn under the notes, so you see right away if you are on time and going the right way.</p>

      <h2 id="controls">Controls</h2>
      <dl>
        <dt>Move the record</dt><dd>Jog wheel, or hold ← / → on the keyboard, or drag in the lane.</dd>
        <dt>Open the fader</dt><dd>Crossfader, or hold Space.</dd>
        <dt>Play, pause, resume</dt><dd>Play on either deck, or Enter (Esc also pauses).</dd>
      </dl>

      <h2 id="features">Features</h2>
      <ul>${FEATURES.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>

      ${levels}

      <h2 id="faq">Questions</h2>
      <dl>${FAQ.map(({ q, a }) => `<dt>${esc(q)}</dt><dd>${esc(a)}</dd>`).join('')}</dl>

      <p style="margin-top:32px"><a class="btn" href="../">Start practicing</a> &nbsp; <a href="../">← Back to the home page</a></p>
    </main>
    <footer>${NAME} v${esc(version)} · free and open source (MIT) · <a href="${REPO_URL}">GitHub</a> · Scratch definitions follow Wikipedia (<a href="https://en.wikipedia.org/wiki/Scratching">Scratching</a>, <a href="https://en.wikipedia.org/wiki/Turntablism">Turntablism</a>).</footer>
  </div>
</body>
</html>
`;
}

// ── Plain text for AI assistants (llms.txt) ───────────────────────────────

/** /llms.txt: the short version, in the llmstxt.org format. */
export function llmsTxt(): string {
  return `# ${NAME}

> ${SUMMARY}

${NAME} runs at ${SITE_URL} in Chrome or Edge on a computer. It is free, needs no account, and is open source under the MIT license.

## Docs

- [Scratch guide and FAQ](${GUIDE_URL}): every scratch, how to do it, its exercises, the controls and the scoring rules
- [Full text for LLMs](${SITE_URL}llms-full.txt): the same guide as plain Markdown
- [README](${REPO_URL}#readme): features, getting started and screenshots

## App

- [Open the app](${SITE_URL}): the trainer itself (JavaScript app)
- [Source code](${REPO_URL})
- [Releases](${REPO_URL}/releases)
`;
}

/** /llms-full.txt: everything an assistant needs to answer questions about the app. */
export function llmsFullTxt(version: string): string {
  const levels = ([1, 2, 3] as const)
    .map(
      (l) =>
        `### ${LEVELS[l]}\n\n` +
        byLevel(l)
          .map((t) => {
            const exs = exercisesFor(t.id);
            const ex = exs.length
              ? `- Exercises: ${exs.map((e) => `${e.title} (${e.focus.replace(/\.$/, '')}, ${e.bpm} BPM)`).join('; ')}`
              : '- Not scored yet (needs fader-click detection); listed so people know it exists.';
            return `#### ${t.name} scratch\n\n- How: ${t.how}\n- Fader: ${t.fader}\n- Tip: ${t.tip}\n${ex}`;
          })
          .join('\n\n'),
    )
    .join('\n\n');
  return `# ${NAME}: ${TAGLINE.toLowerCase()} (v${version})

> ${SUMMARY}

- App: ${SITE_URL}
- Guide: ${GUIDE_URL}
- Source: ${REPO_URL} (MIT license)
- Runs in: Chrome or Edge on a computer. No account, no server; settings stay in the browser.

## Features

${FEATURES.map((f) => `- ${f}`).join('\n')}

## Getting started

${STEPS.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## How it plays

Notes fall in two columns, PULL (left) and PUSH (right), toward a hit line. A solid note means the fader is open (you hear it); a dashed note means it is closed (a silent move). A thin tail shows how long the move lasts. The player's jog trail is drawn under the notes.

What counts is when each move starts and which way it goes, not how far the record turns. A turn-around, or moving again after a stop, starts a new note. A note is judged by the move nearest to it within ±180 ms: the right way is a hit, the other way is a miss marked WRONG WAY. A hit within 35 ms is PERFECT; any other hit is GOOD.

A one-line rhythm staff above the lane shows notes and rests, → push / ← pull under each note, notes in ( ) for a closed fader, and the count (1 e & a). A dashed ghost cursor shows where the player's hands are in the rhythm: ahead when rushing, behind when dragging.

## Controls

| Action | DJ controller | Keyboard / mouse |
|---|---|---|
| Move the record | Jog wheel | Hold ← / →, or drag in the lane |
| Open the fader | Crossfader | Hold Space |
| Play / pause / resume | Play on either deck | Enter (Esc also pauses) |

## Supported controllers

Any MIDI DJ controller with a jog wheel and crossfader works after a one-time learn step. Set up automatically: ${PRESETS.map((p) => p.name).join(', ')}.

## Lessons

${SCRATCH_TYPES.length} scratches, ${EXERCISES.length} exercises. Each exercise is a loop of 1–2 bars that repeats over backing music. Rhythms follow music-teaching order: quarters, eighths, rests and off-beats, sixteenths, triplets.

${levels}

## FAQ

${FAQ.map(({ q, a }) => `### ${q}\n\n${a}`).join('\n\n')}
`;
}

// ── Crawling ───────────────────────────────────────────────────────────────

/** /robots.txt: everyone welcome, AI crawlers included. */
export function robotsTxt(): string {
  return `User-agent: *
Allow: /

Sitemap: ${SITE_URL}sitemap.xml
`;
}

/** /sitemap.xml: the two pages that exist outside the app's #/ routes. */
export function sitemapXml(lastmod: string): string {
  const url = (loc: string, priority: string) =>
    `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${url(SITE_URL, '1.0')}
${url(GUIDE_URL, '0.8')}
</urlset>
`;
}

/** Every generated file, by its path from the site root. */
export function seoFiles(version: string, lastmod: string): Record<string, string> {
  return {
    'guide/index.html': guidePage(version),
    'llms.txt': llmsTxt(),
    'llms-full.txt': llmsFullTxt(version),
    'robots.txt': robotsTxt(),
    'sitemap.xml': sitemapXml(lastmod),
  };
}
