# Scratch Hero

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
- [Run it yourself](#run-it-yourself)
- [Contributing](#contributing)
- [License](#license)

## Features

- **Real controller input** over Web MIDI: jog wheel (direction, speed, touch), crossfader and Play buttons. A one-time "learn" step works with any controller; known models are set up for you.
- **Keyboard and mouse mode** for people without a controller.
- **12 scratches in 3 levels**, each with short rhythm exercises from quarter notes to triplets.
- **Two views in sync**: a one-line rhythm staff you can count out loud, and a falling lane with your jog trail.
- **Fair scoring**: timing and direction count, not how far you turn the record.
- **Listen first**: a virtual player plays any exercise so you hear and see how it should go.
- **See the sound on the record**: its waveform runs beside the lane with a needle marker, so you know where it is silent.
- **Free play**: no notes and no score. Practice anything over the music and watch your jog trail against the beat.
- **Backing music** that follows your tempo: recorded drum loops, a synth groove, or a metronome. Preview any track or jog sound before you play.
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

A note is judged by **what your hand does nearest to it**: the move you are in when it reaches the hit line (starting a bit early is fine), or else the move that starts nearest to it, within ±180 ms. The right way is a hit; the other way is a miss marked **WRONG WAY**. A hit within 35 ms of the note, early or late, is **PERFECT**; any other hit is **GOOD**.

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

Everything runs in the browser, with no server and no account. The app reads your controller over Web MIDI, plays the scratch sound with Web Audio at the speed you turn the jog, and scores each move by when it starts and which way it goes. The backing loops are CC0 drum loops from Freesound ([credits](src/audio/loops/CREDITS.md)), sped up or slowed down to match your tempo.

## Run it yourself

```bash
npm install
npm run dev      # http://localhost:5173
```

Pushing to `main` deploys the site to GitHub Pages.

## Contributing

Issues and pull requests are welcome. Support for more DJ controllers is a great first contribution, so others can plug in and play.

## License

[MIT](LICENSE). Backing loops are CC0; see [`src/audio/loops/CREDITS.md`](src/audio/loops/CREDITS.md).
