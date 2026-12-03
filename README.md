# Scratch Trainer

Practice DJ scratching like Guitar Hero, in your browser.

Connect a DJ controller. A timeline falls down the screen. You scratch along with the jog wheel and the crossfader, and your moves are drawn on top of the target so you can see if you are right.

> Open source. Planned to run on GitHub Pages so anyone can use it.

## Design

UI design (Claude Design canvas, 3 screens: Connect, Practice, Results):
**https://claude.ai/artifact/6XfaWDdTDEgZQYZ3spxKgH**

Simple rhythm reference page (each scratch on a 16-step grid, with sound):
**https://claude.ai/artifact/BDBN4YQy14ZHBABwCUH9Lk**

Claude Code: read these links for the layout, colors and screen flow before building the UI.

### The core idea: one line, two hands

The jog wheel and the crossfader work together, so they are shown as **one line** in **one lane**:

| Control | What it changes on the line |
|---|---|
| Jog wheel | **Wave size**. Turn the record more, the wave goes further right. |
| Crossfader | **Ink**, like pen pressure. Open = bold and thick. Closed = faint and thin. |

- The **target** shape is grey and falls from the top.
- When it reaches the **white hit line**, your line is drawn in blue over it.
- A green ✕ marks a hit on time. A yellow ✕ marks a hit that was early or late.

Example, **Chirp**: push forward with the fader open (bold stroke to the right), pull back with the fader closed (faint stroke back).

### Screens

1. **Connect**: find the controller, then "learn" the controls (move the fader, spin the jog, touch the platter). Keyboard mode for people without a controller.
2. **Practice**: the lane in the middle, a small jog and fader view under it, play / progress / BPM at the bottom. Keep it clean: no extra panels.
3. **Results**: accuracy, timing (early / late), and one or two tips.

Style: dark background `#0b0d12`, lane `#0f121a`, record line blue `#38bdf8`, fader amber `#fbbf24`, good green `#34d399`. Fonts: Space Grotesk (titles, numbers), Inter (text).

## Scratches and rhythms

Grid is one 4/4 bar, 16 steps. `F` = forward with sound, `B` = back with sound, `f`/`b` = move with fader closed, `.` = rest. One beat pattern repeats 4 times.

| Scratch | Rhythm | One beat |
|---|---|---|
| Baby | 1/8 | `F.B.` |
| Forward | 1/4 | `F.b.` |
| Backward | 1/4 | `f.B.` |
| Tear | 1/8 | `F.Fb` |
| Chirp | 1/8 | `FbFb` |
| Transformer | 1/8 – 1/16 | `F.FF` |
| Flare (2-click) | 1/16 | `F.FB` |
| Crab | 1/16 | `FFFF` |
| Scribble | 1/16+ | `FBFB` |

Orbit and Hydroplane have no fixed rhythm. 1-click Flare is a triplet and does not fit this grid.

## How it works (plan)

- **Input**: [Web MIDI API](https://developer.mozilla.org/en-US/docs/Web/API/Web_MIDI_API). Read jog wheel (direction, speed, touch) and crossfader position.
- **Mapping**: every controller sends different MIDI messages, so the app has a "learn" step and saves the map in `localStorage`.
- **Sound**: Web Audio. Play a sample forward/backward at the jog speed, volume from the fader.
- **Scoring**: compare the user's line with the target in time (ms early/late), size (jog) and ink (fader).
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

Keyboard mode: drag in the lane or hold `←` `→` to move the record, hold `Space` to open the fader, `Enter` to play/stop.

Deploy: push to `main`. The workflow in `.github/workflows/pages.yml` builds and publishes to GitHub Pages (set **Settings → Pages → Source** to *GitHub Actions* once).

### Code map

| Path | What it does |
|---|---|
| `src/music/patterns.ts` | Scratch table, pattern string → target strokes |
| `src/input/` | MIDI + keyboard sources, controller "learn", sample recorder |
| `src/game/scoring.ts` | Finds your push/pull onsets, matches them to targets, judges timing and fader |
| `src/game/lane.ts` | Canvas drawing of the falling lane |
| `src/audio/engine.ts` | Metronome and scratch sound (Web Audio) |
| `src/screens/` | Connect, Practice, Results |

## Contributing

Issues and pull requests are welcome. Controller MIDI maps are a great first contribution: add yours so others can plug in and play.

## License

MIT
