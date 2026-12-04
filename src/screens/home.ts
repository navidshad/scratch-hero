import { LOGO, menuButton, type Screen } from '../app';
import { RhythmDemo } from '../audio/demo';
import { grooveById } from '../audio/grooves';
import { Lane } from '../game/lane';
import { Scorer } from '../game/scoring';
import { Staff, type StaffBar } from '../game/staff';
import { Recorder } from '../input/recorder';
import { travel } from '../input/types';
import type { Exercise } from '../music/catalog';
import { movesInBar } from '../music/notation';
import { BEATS_PER_BAR } from '../music/patterns';
import { isSetupDone } from '../storage';
import { versionLink } from '../version';

/**
 * The front page. At the top only the notes and the lane, with the virtual
 * player scratching a short showcase rhythm; scrolling down fades that out
 * into one short intro that ends on where to go next: setup, lessons or
 * free play. Until setup is done only setup is open.
 */

/**
 * The showcase: babies, forward chirps (the silent pulls in ( )) and rests,
 * so it shows the gaps as well as the moves, over the boom bap.
 */
const SHOWCASE: Exercise = {
  id: 'home-showcase',
  scratchId: 'chirp',
  title: 'Showcase',
  focus: '',
  bars: ['F.B. -.F. B.FB -...', 'F.b. F.b. -.FB F.B.'],
  bpm: 90,
};
/** How many times the showcase loop plays. */
const LOOPS = 2;
const GROOVE = 'boombap';
/** How far the hero has faded (0..1) when scrolling away stops the demo. */
const STOP_AT_FADE = 0.5;

const PLAY = `<svg width="22" height="22" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" fill="currentColor"/></svg>`;
const REPLAY = `<svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.5 8a5.5 5.5 0 1 0 1.7-4M2.5 2.5V5.5h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BOOK = `<svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 4.5h5a2 2 0 0 1 2 2V16a2 2 0 0 0-2-2H3zM17 4.5h-5a2 2 0 0 0-2 2V16a2 2 0 0 1 2-2h5z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
const LOCK = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" stroke-width="1.6"/></svg>`;

export const homeScreen: Screen = (root) => {
  const ready = isSetupDone();
  const locked = ready ? '' : ' disabled aria-disabled="true"';

  root.innerHTML = `
    <div class="home">
      <header class="home-bar">${menuButton()}<a class="brand" href="#/home">${LOGO}<span>SCRATCH HERO</span></a></header>

      <section class="home-hero" id="hero">
        <div class="hero-stage">
          <div class="staff-wrap"><canvas id="h-staff" aria-label="The showcase rhythm as music notes"></canvas></div>
          <div class="lane-wrap hero-lane"><canvas id="h-lane" aria-label="The virtual player scratching the showcase rhythm"></canvas>
            <button class="hero-play" id="h-play" aria-label="Play the demo">${PLAY}</button>
          </div>
        </div>
        <button class="hero-down" id="h-down" aria-label="Scroll down">
          <svg width="22" height="22" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M5 8l5 5 5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </section>

      <section class="home-sec reveal" id="home-about">
        <p class="label-caps">Scratch Hero</p>
        <h1>Learn to scratch like it's a rhythm game.</h1>
        <p>The notes fall toward the line. Push the record on the blue ones, pull it back on the purple ones, and hit the line on the beat. What you just heard is the computer playing it.</p>
        <div class="home-cta">
          <a class="btn${ready ? '' : ' primary'}" href="#/connect">${ready ? 'Change setup' : 'Set up'}</a>
          <a class="btn${ready ? ' primary' : ''}" href="#/lessons"${locked}>${ready ? '' : LOCK}Lessons</a>
          <a class="btn" href="#/free"${locked}>${ready ? '' : LOCK}Free play</a>
          <a class="btn" href="./guide/">${BOOK}Practice guide</a>
        </div>
        <p class="home-note${ready ? ' hidden' : ''}">Set up first: it takes a minute, then lessons and free play open up.</p>
      </section>
      <footer class="home-foot">${versionLink('home-version')}</footer>
    </div>`;

  const $ = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  // A locked button is a link that goes nowhere.
  root.querySelectorAll<HTMLAnchorElement>('.home-cta [disabled]').forEach((a) => {
    a.removeAttribute('href');
    a.tabIndex = -1;
  });

  const lane = new Lane($<HTMLCanvasElement>('h-lane'));
  const staff = new Staff($<HTMLCanvasElement>('h-staff'), 720);
  const recorder = new Recorder();
  const beatSec = 60 / SHOWCASE.bpm;
  const barSec = BEATS_PER_BAR * beatSec;
  const movesBefore: number[] = [];
  let movesPerLoop = 0;
  for (const b of SHOWCASE.bars) {
    movesBefore.push(movesPerLoop);
    movesPerLoop += movesInBar(b);
  }

  let demo = new RhythmDemo(SHOWCASE, SHOWCASE.bpm, grooveById(GROOVE), LOOPS);
  let scorer = new Scorer(demo.strokes, recorder.samples);
  /** Song time of the last picture (it stays there once the demo ends). */
  let shown = -beatSec;
  let fader = 1;

  function draw(now: number) {
    shown = now;
    lane.draw({
      now,
      bpm: SHOWCASE.bpm,
      strokes: demo.strokes,
      results: scorer.results,
      samples: recorder.samples,
      firstSample: Math.max(0, recorder.indexAt(now - lane.visibleRange(SHOWCASE.bpm).past) - 1),
      fader,
      countIn: now < 0 && demo.isPlaying ? Math.ceil(-now / beatSec) : null,
    });
    const loopN = Math.max(0, Math.min(LOOPS - 1, Math.floor(now / demo.loopSec)));
    const bars: StaffBar[] = SHOWCASE.bars.map((pattern, i) => ({
      pattern,
      firstMove: loopN * movesPerLoop + movesBefore[i],
      repeatEnd: i === SHOWCASE.bars.length - 1,
    }));
    const inLoop = now - loopN * demo.loopSec;
    const play = demo.isPlaying && now >= 0 ? { bar: Math.floor(inLoop / barSec), frac: (inLoop % barSec) / barSec } : null;
    staff.draw({ bars, play, judged: (m) => scorer.results[m]?.judgement });
  }

  function wire() {
    // Each hit pops its note with confetti, as in a real run.
    scorer.onJudge = (i, r) => lane.judged(i, demo.strokes[i], r.judgement!, shown);
    demo.input.onChange = (s, perfMs) => {
      const sample = { t: demo.songTime(perfMs), pos: travel(s), fader: s.fader };
      recorder.push(sample);
      scorer.feed(recorder.samples[recorder.samples.length - 1]);
    };
    demo.onFrame = (now) => {
      fader = demo.input.state().fader;
      scorer.update(now);
      draw(now);
    };
    demo.onEnd = () => {
      $('h-play').innerHTML = REPLAY;
      $('h-play').setAttribute('aria-label', 'Play the demo again');
      $('h-play').classList.remove('hidden');
      $('h-play').classList.add('again');
    };
  }

  async function play() {
    if (demo.isPlaying) return;
    // A fresh run each time: new strokes, samples and score.
    if (shown > -beatSec) {
      demo = new RhythmDemo(SHOWCASE, SHOWCASE.bpm, grooveById(GROOVE), LOOPS);
      recorder.clear();
      scorer = new Scorer(demo.strokes, recorder.samples);
      lane.reset();
    }
    wire();
    $('h-play').classList.add('hidden');
    await demo.start();
  }

  wire();
  draw(shown);
  $('h-play').addEventListener('click', play);
  // A button, not a #link: the router would take a new hash for a page change and rebuild the home page.
  $('h-down').addEventListener('click', () => {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('home-about').scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
  });

  // Arriving from inside the app (a click), the browser lets the sound start
  // by itself; on a fresh page load it waits for the play button.
  if (navigator.userActivation?.hasBeenActive) void play();

  // The hero fades out as the page scrolls past it.
  const hero = $('hero');
  const onScroll = () => {
    const k = Math.min(1, window.scrollY / (window.innerHeight * 0.7));
    hero.style.setProperty('--fade', String(1 - k));
    // Half faded: the player has moved on to the text, so the demo stops (the replay button stays).
    if (k >= STOP_AT_FADE && demo.isPlaying) demo.stop();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Text blocks fade in as they come into view.
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }),
    { threshold: 0.25 },
  );
  root.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  const onResize = () => {
    lane.resize();
    staff.resize();
    draw(shown);
  };
  window.addEventListener('resize', onResize);

  return () => {
    demo.stop();
    io.disconnect();
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
  };
};
