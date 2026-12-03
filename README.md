# Scratch Trainer

Practice DJ scratching like Guitar Hero, in your browser.

Connect a DJ controller. Notes fall down the screen in two columns, pull and push. You scratch along with the jog wheel and the crossfader, and your jog's trail is drawn under them so you can see if you are right.

> Open source. Planned to run on GitHub Pages so anyone can use it.

## Design

UI design (Claude Design canvas, 3 screens: Connect, Practice, Results):
**https://claude.ai/artifact/6XfaWDdTDEgZQYZ3spxKgH**

Simple rhythm reference page (each scratch on a 16-step grid, with sound):
**https://claude.ai/artifact/BDBN4YQy14ZHBABwCUH9Lk**

Claude Code: read these links for the layout, colors and screen flow before building the UI.

### The core idea: when and which way, not how far

How far you turn the jog is **your choice**: a short note needs only a small move. What counts is **when** each move starts and **which way** it goes (a turn-around or a stop-and-go is a new note).

- **Notes** fall in two columns: `← PULL` on the left, `PUSH →` on the right. A solid note = fader open, a dashed outline = fader closed. The thin tail shows how long the move lasts.
- **Your trail** (the jog's footprint) swings toward the column you move to, then drifts back to the middle when the record stops. Its **ink** follows the fader: open = bold, closed = faint.
- A note is judged by **what your hand does nearest to it**: the move you are in the middle of when it reaches the **white hit line** (starting a bit early is fine), or else the move that starts nearest it, within ±180 ms. If that move goes the note's way, it's a hit and pops with confetti. If it goes the other way (a push where a pull is due), the note is missed: **WRONG WAY**. Other misses turn red and fall through.

Example, **Chirp**: a solid push note (fader open), then a dashed pull note (fader closed).

### Screens

1. **Connect**: find the controller, then "learn" the controls (move the fader, spin the jog, touch the platter, press Play on each deck). Keyboard mode for people without a controller.
2. **Practice**: the lane in the middle and one bar under it: play, time, the jog and fader as they move, and the session button. Tempo, run length, backing music and timing offset sit in a **Session** card: pinned top right on wide screens, a drawer from the right on smaller ones (the sliders button, or the `85 BPM · Boom bap` chip).
3. **Results**: accuracy, timing (early / late), and one or two tips.

Style: dark background `#0b0d12`, lane `#0f121a`, record line blue `#38bdf8`, fader amber `#fbbf24`, good green `#34d399`. Fonts: Space Grotesk (titles, numbers), Inter (text).

## Lessons, scratches and rhythms

The **Lessons** screen lists every scratch type with its rhythm exercises (`src/music/catalog.ts`). Each exercise is a short loop of 1–2 bars that repeats with music **until you stop it**, or for a set time (1, 2 or 5 min) after which the score comes up. During a run, a small panel in the lane's top-right corner shows your accuracy and combo, and the time left on a ring in a timed run. Pause (the play button, `Enter`, `Esc`, or **Play on either deck** of the controller) freezes the music and opens a menu: **Resume** (from the same spot, after a count-in), **Restart**, or **Finish & see score**.

On the practice screen the rhythm is shown twice, in sync:

- **Top: one-line rhythm staff.** Notes and rests (quarters, eighths, sixteenths, triplets), `→` push / `←` pull under each note, notes in `( )` = fader closed, and the count (`1 e & a`) to say out loud. A playhead moves along it, the current note turns blue, then green / amber / red once judged. A dashed **ghost cursor** shows where your hands are in the rhythm: ahead of the playhead when you rush, waiting behind it when you're late, red after a move the wrong way.
- **Below: the lane.** The same notes fall in the pull / push columns, with your jog trail.

Scratch levels follow the usual order of public turntablism courses: record-only scratches (Baby, Drag, Tear, Scribble), then scratches the fader shapes (Forward, Backward, Stab, Chirp), then fader clicks (Transformer, Flare, Orbit, Crab: listed, but not scored yet). Scratch definitions follow Wikipedia ([Scratching](https://en.wikipedia.org/wiki/Scratching), [Turntablism](https://en.wikipedia.org/wiki/Turntablism)). Rhythms go in plain music-teaching order: quarters, eighths, rests and off-beats, sixteenths, triplets.

### Step code

One char = one step. A bar has 16 steps (16th notes) or 12 steps (triplets). Spaces are ignored.

| Char | Meaning |
|---|---|
| `F` / `B` | push / pull with sound (fader open) |
| `f` / `b` | push / pull with the fader closed |
| `.` | hold: the note or rest before goes on |
| `-` | rest: the record stops |

Example, Baby in eighths: `F.B. F.B. F.B. F.B.` · Forward on the beat: `Fb.. Fb.. Fb.. Fb..` · Triplet tear: `FBB FBB FBB FBB`.

### Music

The backing tracks (Boom bap, Funky breaks, Lo-fi, Half-time, or a plain metronome) are synthesized live with Web Audio (`src/audio/grooves.ts`). There are no audio files, so there is nothing to license, and they follow the practice BPM.

## How it works (plan)

- **Input**: [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API). Read jog wheel (direction, speed, touch) and crossfader position.
- **Mapping**: every controller sends different MIDI messages, so the app has a "learn" step and saves the map in `localStorage`.
- **Sound**: Web Audio. Play a sample forward/backward at the jog speed, volume from the fader.
- **Scoring**: find where each move starts (a turn-around, or moving again after a stop) and compare it with the note in time (ms early/late) and direction (the move under way when the note arrives, or else the nearest one, decides; the wrong way is a miss); then check the fader (ink) during the move. The size of the move does not count.
- **No backend.** Static site, deploy to GitHub Pages.

### Browser support

Web MIDI works in **Chrome and Edge on desktop**. Not in Safari or on iPhone. Keyboard mode should work everywhere.

## MVP

1. Connect + learn controls (and keyboard mode).
2. Practice lane with 3 scratches: Baby, Forward, Chirp.
3. Score by timing.
4. Deploy to GitHub Pages.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (patterns, MIDI decoding, scoring)
npm run build    # static site in dist/
```

The ⓘ button next to the exercise name shows the exercise's notes and the controls for your input. Keyboard mode: drag in the lane or hold `←` `→` to move the record, hold `Space` to open the fader, `Enter` to play / pause / resume, `Esc` to pause or resume. Finish a run from the pause menu to see the score.

Deploy: push to `main`. The workflow in `.github/workflows/pages.yml` builds and publishes to GitHub Pages (set **Settings → Pages → Source** to *GitHub Actions* once).

### Code map

| Path | What it does |
|---|---|
| `src/music/catalog.ts` | Scratch types and exercises |
| `src/music/patterns.ts` | Step code → target strokes, endless loops |
| `src/music/notation.ts` | Step code → notes and rests for the staff |
| `src/game/staff.ts` | Canvas drawing of the one-line rhythm staff |
| `src/audio/grooves.ts` | Backing track patterns |
| `src/input/` | MIDI + keyboard sources, controller "learn", sample recorder |
| `src/game/scoring.ts` | Finds your push/pull onsets, matches them to targets, judges timing and fader |
| `src/nav.ts` | App menu: slide-out drawer (Home, All lessons, Practice, every exercise). The ≡ button on every screen opens it; only the ≡ button or a click on the dimmed page closes it |
| `src/game/ghost.ts` | Ghost cursor: where the player's hands are in the rhythm |
| `src/game/lane.ts` | Canvas drawing of the falling lane: push / pull note columns, jog trail, hit effects |
| `src/audio/engine.ts` | Metronome and scratch sound (Web Audio) |
| `src/screens/` | Connect, Practice, Results |

## Contributing

Issues and pull requests are welcome. Controller MIDI maps are a great first contribution: add yours so others can plug in and play.

## License

MIT
