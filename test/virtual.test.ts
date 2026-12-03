import { describe, expect, it } from 'vitest';
import { MidiInput } from '../src/input/midi';
import { STROKE_TURNS, travel } from '../src/input/types';
import { VIRTUAL_MAP, VirtualController, VirtualMidiPort } from '../src/input/virtual/controller';
import { handAt, handStyle, minJerk } from '../src/input/virtual/hand';
import { buildLoop } from '../src/music/patterns';

describe('virtual hand', () => {
  it('reaches smoothly: at rest at both ends, fastest in the middle', () => {
    expect(minJerk(0)).toBe(0);
    expect(minJerk(1)).toBe(1);
    expect(minJerk(0.5)).toBeCloseTo(0.5);
    const speed = (u: number) => (minJerk(u + 1e-4) - minJerk(u)) / 1e-4;
    expect(speed(0.001)).toBeLessThan(0.01);
    expect(speed(0.5)).toBeGreaterThan(1.8);
  });

  // Forward 1 at 60 BPM: a push with sound on each beat (half a beat long), a silent pull after.
  const strokes = buildLoop(['F.b. F.b. F.b. F.b.'], 60);

  it('rests at the cue before the first stroke', () => {
    expect(handAt(strokes, -1)).toEqual({ pos: 0, fader: 0, touch: false });
  });

  it('pushes quickly with the fader open, then holds still until the pull', () => {
    const quick = handStyle('forward');
    expect(handAt(strokes, 0.1, quick)).toMatchObject({ fader: 1, touch: true });
    // A real move takes ~0.2 s, not the whole half beat (0.5 s).
    expect(handAt(strokes, 0.25, quick).pos).toBeCloseTo(1);
    expect(handAt(strokes, 0.25, quick).touch).toBe(false);
    expect(handAt(strokes, 0.6, quick)).toMatchObject({ fader: 0, touch: true });
    expect(handAt(strokes, 0.95, quick).pos).toBeCloseTo(0);
  });

  it('drags slowly over the whole note', () => {
    expect(handAt(strokes, 0.25, handStyle('drag')).pos).toBeCloseTo(0.5);
  });
});

describe('virtual controller', () => {
  /** The virtual controller wired to an ordinary MidiInput, as in the app. */
  const rig = () => {
    const port = new VirtualMidiPort();
    const midi = new MidiInput(port, VIRTUAL_MAP);
    return { midi, ctl: new VirtualController(port) };
  };

  it('is heard by MidiInput as the jog turning, to the tick', () => {
    const { midi, ctl } = rig();
    ctl.play({ pos: 0.5, fader: 0, touch: true }, 0.5 * STROKE_TURNS, 0);
    expect(travel(midi.state())).toBeCloseTo(0.5, 3);
    // A big jump goes as several messages (at most 63 ticks each), like a fast real wheel.
    ctl.play({ pos: -1, fader: 0, touch: true }, -1 * STROKE_TURNS, 1);
    expect(travel(midi.state())).toBeCloseTo(-1, 3);
  });

  it('opens and closes the fader and reports touch', () => {
    const { midi, ctl } = rig();
    ctl.play({ pos: 0, fader: 1, touch: true }, 0, 0);
    expect(midi.state()).toMatchObject({ fader: 1, touch: true });
    ctl.play({ pos: 0, fader: 0, touch: false }, 0, 1);
    expect(midi.state()).toMatchObject({ fader: 0, touch: false });
  });

  it('stamps each message with its own time', () => {
    const { midi, ctl } = rig();
    const times: number[] = [];
    midi.onChange = (_s, perfMs) => times.push(perfMs);
    ctl.play({ pos: 0.1, fader: 1, touch: true }, 0.1 * STROKE_TURNS, 123);
    expect(times.length).toBeGreaterThan(0);
    expect(times.every((t) => t === 123)).toBe(true);
  });
});

describe('virtual hand on a tear', () => {
  it('stops between two moves the same way', () => {
    // Tear 1 at 60 BPM: two half pushes (on 1 and the & of 1), then a pull.
    const strokes = buildLoop(['F.F. B... F.F. B...'], 60);
    const first = strokes[0];
    // Still before the second push starts.
    expect(handAt(strokes, strokes[1].t0 - 0.01).touch).toBe(false);
    expect(handAt(strokes, strokes[1].t0 - 0.01).pos).toBeCloseTo(first.x1);
  });
});
