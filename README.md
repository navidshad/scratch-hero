# Scratch Trainer

**Practice DJ scratching like a rhythm game, in your browser.**

Plug in a DJ controller (or use the keyboard). Notes fall in two columns, pull and push. You scratch along with the jog wheel and the crossfader, and your hand's trail is drawn under the notes, so you see right away if you are on time and going the right way.

**[▶ Open the app](https://navidshad.github.io/scratch-hero/)** · Chrome or Edge on a computer · free and open source

![Practice screen: a Chirp-and-baby exercise mid-run, with the rhythm staff on top, push and pull notes falling in the lane, the jog trail under the hit line, and the Session panel on the right](docs/screenshots/practice.png)

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [How to play](#how-to-play)
- [Lessons](#lessons)
- [How it works](#how-it-works)
- [Development](#development)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Real controller input** over Web MIDI: jog wheel (direction, speed, touch), crossfader and Play buttons. A one-time "learn" step works with any controller; known models are set up for you.
- **Keyboard and mouse mode** for people without a controller.
- **12 scratches in 3 levels**, each with short rhythm exercises from quarter notes to triplets.
- **Two views in sync**: a one-line rhythm staff you can count out loud, and a falling lane with your jog trail.
- **Fair scoring**: timing and direction count, not how far you turn the record.
- **Listen first**: a virtual player plays any exercise so you hear and see how it should go.
- **Backing music** that follows your tempo: recorded drum loops, a synth groove, or a metronome.
- **No backend, no account.** A static site; your settings stay in your browser.

## Getting started

1. Open the app in **Chrome or Edge** on a computer (Web MIDI does not work in Safari or on phones).
2. Plug in your controller and click **Allow MIDI access**.
3. Teach the app your controls: move the crossfader, turn the jog wheel, touch the platter, press Play on each deck. The map is saved for next time.
4. Pick a lesson and press **Play**, or **Listen** to hear it first.

No controller? Choose **Use keyboard instead** on the first screen.

## How to play

### The idea: when and which way, not how far

How far you turn the jog is up to you: a short note needs only a small move. What counts is **when** each move starts and **which way** it goes. A turn-around, or moving again after a stop, starts a new note.

| On screen | Meaning |
|---|---|
| `← PULL` / `PUSH →` columns | Which way to move the record |
| Solid note | Fader open (you hear it) |
| Dashed note | Fader closed (silent move) |
| Thin tail | How long the move lasts |
| White hit line | Where the note is judged |
| Your trail | Swings toward the column you move to; bold when the fader is open, faint when closed |

A note is judged by **what your hand does nearest to it**: the move you are in when it reaches the hit line (starting a bit early is fine), or else the move that starts nearest to it, within ±180 ms. The right way is a hit; the other way is a miss marked **WRONG WAY**.

### Controls

| Action | Controller | Keyboard / mouse |
|---|---|---|
| Move the record | Jog wheel | Hold `←` / `→`, or drag in the lane |
| Open the fader | Crossfader | Hold `Space` |
| Play / pause / resume | Play on either deck | `Enter` (also `Esc` to pause or resume) |

Pausing opens a menu: **Resume** (after a count-in), **Restart**, **Listen**, or **Finish & see score**. The ⓘ button next to the exercise name shows its notes and your controls.

### Session settings

The **Session** card (top right on wide screens, a drawer on smaller ones) sets the tempo, run length (endless, or 1, 2 or 5 min), backing music, jog sound (or your own recorded voice), and a timing offset for your setup's latency.

## Lessons

![Lessons screen: the Baby scratch with its rhythm exercises, each shown as a one-line staff with push and pull arrows and the count](docs/screenshots/lessons.png)

Each exercise is a loop of 1–2 bars that repeats with music until you stop, or for a set time after which your score comes up. During a run, a small panel in the lane shows your accuracy and combo.

| Level | Scratches |
|---|---|
| 1 · The record hand | Baby, Drag, Tear, Scribble |
| 2 · The fader shapes the sound | Forward, Backward, Stab, Chirp |
| 3 · Fader clicks | Transformer, Flare, Orbit, Crab (listed, not scored yet) |

Rhythms follow plain music-teaching order: quarters, eighths, rests and off-beats, sixteenths, triplets. Scratch definitions follow Wikipedia ([Scratching](https://en.wikipedia.org/wiki/Scratching), [Turntablism](https://en.wikipedia.org/wiki/Turntablism)).

**The rhythm staff** shows notes and rests, `→` push / `←` pull under each note, notes in `( )` for a closed fader, and the count (`1 e & a`). A playhead moves along it. A dashed **ghost cursor** shows where your hands are in the rhythm: ahead when you rush, behind when you drag, red after a wrong-way move.

## How it works

| Part | How |
|---|---|
| **Input** | [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API) reads the jog wheel and crossfader. Each controller sends different messages, so a "learn" step builds a map, saved in `localStorage`. |
| **Sound** | Web Audio. The jog plays a voice sample forward or backward at the jog's speed; the fader sets the volume. |
| **Music** | Recorded drum loops (CC0, from Freesound; see [`src/audio/loops/CREDITS.md`](src/audio/loops/CREDITS.md)), sped up or slowed down to your tempo, plus a synth groove and a metronome. |
| **Scoring** | Finds where each move starts, matches it to the nearest note, and judges timing (ms early or late) and direction, then checks the fader during the move. The size of the move does not count. |

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests
npm run build    # static site in dist/
```

**Deploy:** push to `main`. [`.github/workflows/pages.yml`](.github/workflows/pages.yml) tests, builds and publishes to GitHub Pages (set **Settings → Pages → Source** to *GitHub Actions* once).

### Code map

| Path | What it does |
|---|---|
| `src/screens/` | Connect, Lessons, Practice, Results, How-to |
| `src/nav.ts` | App menu (slide-out drawer) |
| `src/music/catalog.ts` | Scratch types and exercises |
| `src/music/patterns.ts` | Step code → target strokes, endless loops |
| `src/music/notation.ts` | Step code → notes and rests for the staff |
| `src/game/lane.ts` | Falling lane: note columns, jog trail, hit effects |
| `src/game/staff.ts` | One-line rhythm staff |
| `src/game/ghost.ts` | Ghost cursor: where your hands are in the rhythm |
| `src/game/scoring.ts` | Finds push/pull onsets, matches them to notes, judges timing and fader |
| `src/input/` | MIDI and keyboard input, controller "learn", presets, sample recorder |
| `src/input/virtual/` | Virtual player used by Listen |
| `src/audio/` | Scratch sound, voices, backing tracks |

### Step code

Exercises are written as step code in `src/music/catalog.ts`. One character is one step; a bar has 16 steps (16th notes) or 12 (triplets). Spaces are ignored.

| Char | Meaning |
|---|---|
| `F` / `B` | Push / pull with sound (fader open) |
| `f` / `b` | Push / pull with the fader closed |
| `.` | Hold: the note or rest before goes on |
| `-` | Rest: the record stops |

Examples: Baby in eighths `F.B. F.B. F.B. F.B.` · Forward on the beat `Fb.. Fb.. Fb.. Fb..` · Triplet tear `FBB FBB FBB FBB`.

### Design

- UI design (Connect, Practice, Results): https://claude.ai/artifact/6XfaWDdTDEgZQYZ3spxKgH
- Rhythm reference (each scratch on a 16-step grid, with sound): https://claude.ai/artifact/BDBN4YQy14ZHBABwCUH9Lk

Style: background `#0b0d12`, lane `#0f121a`, record blue `#38bdf8`, fader amber `#fbbf24`, good green `#34d399`. Fonts: Space Grotesk (titles, numbers) and Inter (text).

## Contributing

Issues and pull requests are welcome. **Controller presets are a great first contribution**: add yours to `src/input/presets.ts` so others can plug in and play.

## License

[MIT](LICENSE). Backing loops are CC0; see [`src/audio/loops/CREDITS.md`](src/audio/loops/CREDITS.md).
