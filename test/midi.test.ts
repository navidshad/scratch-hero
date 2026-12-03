import { describe, expect, it } from 'vitest';
import { encodingOf, FaderLearner, JogLearner, PlayLearner } from '../src/input/learn';
import { MidiInput, parseMidi, relDelta } from '../src/input/midi';
import { mapFromPreset, presetFor, PRESETS, withPresetPlay } from '../src/input/presets';
import { MAP_VERSION, STROKE_TURNS, type ControllerMap } from '../src/input/types';

const cc = (ch: number, n: number, v: number) => new Uint8Array([0xb0 | ch, n, v]);

describe('parseMidi', () => {
  it('reads CC and notes', () => {
    expect(parseMidi(cc(2, 31, 100))).toEqual({ type: 'cc', ch: 2, cc: 31, value: 100 });
    expect(parseMidi(new Uint8Array([0x90, 54, 127]))).toEqual({ type: 'note', ch: 0, note: 54, on: true });
    expect(parseMidi(new Uint8Array([0x90, 54, 0]))).toMatchObject({ on: false });
    expect(parseMidi(new Uint8Array([0x80, 54, 64]))).toMatchObject({ on: false });
    expect(parseMidi(new Uint8Array([0xf8]))).toBeNull();
  });
});

describe('relDelta', () => {
  it('offset64', () => {
    expect(relDelta(65, 'offset64')).toBe(1);
    expect(relDelta(62, 'offset64')).toBe(-2);
    expect(relDelta(0, 'offset64')).toBe(0); // "no move" on some Denons
  });
  it('twos complement', () => {
    expect(relDelta(3, 'twos')).toBe(3);
    expect(relDelta(127, 'twos')).toBe(-1);
  });
});

describe('learn', () => {
  it('guesses the jog encoding', () => {
    expect(encodingOf([65, 66, 63, 62])).toBe('offset64');
    expect(encodingOf([1, 2, 127, 126])).toBe('twos');
    expect(encodingOf([0, 40, 90, 127])).toBeNull();
  });

  it('finds the fader as the CC that sweeps the range', () => {
    const f = new FaderLearner();
    for (let v = 0; v <= 127; v += 8) f.feed(parseMidi(cc(6, 31, v))!);
    f.feed(parseMidi(cc(0, 34, 65))!); // jog noise
    expect(f.best()).toMatchObject({ ch: 6, cc: 31, lsb: null, done: true });
  });

  it('picks the coarse CC of a 14-bit fader, not the jumpy fine one', () => {
    const f = new FaderLearner();
    // Slide 0 -> 127: coarse (MSB) on CC 31 goes up slowly,
    // fine (LSB) on CC 63 wraps 0..127 over and over.
    // Step 400 makes the fine value move in even steps of 16 at first,
    // which looks smooth: it must still lose to its coarse partner.
    for (let x = 0; x < 127 * 128; x += 400) {
      f.feed(parseMidi(cc(6, 31, x >> 7))!);
      f.feed(parseMidi(cc(6, 63, x & 127))!);
    }
    const b = f.best()!;
    expect(b).toMatchObject({ cc: 31, lsb: 63, done: true });
    expect(b.value).toBeGreaterThan(0.95);
  });

  it('finds the jog and measures one full turn', () => {
    const j = new JogLearner([31], 6);
    let t = 0;
    for (let i = 0; i < 100; i++) j.feed(parseMidi(cc(0, 34, 66))!, (t += 5)); // +200 steps
    expect(j.result()).toBeNull(); // not back yet
    for (let i = 0; i < 100; i++) j.feed(parseMidi(cc(0, 34, 62))!, (t += 5)); // -200 steps
    expect(j.result()).toEqual({ sources: [{ ch: 0, cc: [34] }], encoding: 'offset64', ticksPerTurn: 200 });
  });

  it('does not finish on a small wiggle (the "1-2 cm = one turn" bug)', () => {
    const j = new JogLearner();
    let t = 0;
    for (let i = 0; i < 10; i++) j.feed(parseMidi(cc(0, 34, 66))!, (t += 5)); // +20
    for (let i = 0; i < 9; i++) j.feed(parseMidi(cc(0, 34, 62))!, (t += 5)); // -18
    expect(j.result()).toBeNull();
  });

  it('adds up the top and side CCs that take turns reporting the wheel', () => {
    const j = new JogLearner();
    let t = 0;
    // Half the turn on the top (CC 34), half on the side ring (CC 33), then back on top.
    for (let i = 0; i < 50; i++) j.feed(parseMidi(cc(0, 34, 66))!, (t += 5));
    for (let i = 0; i < 50; i++) j.feed(parseMidi(cc(0, 33, 66))!, (t += 5));
    for (let i = 0; i < 100; i++) j.feed(parseMidi(cc(0, 34, 62))!, (t += 5));
    expect(j.result()).toEqual({ sources: [{ ch: 0, cc: [33, 34] }], encoding: 'offset64', ticksPerTurn: 200 });
  });

  it('drops a CC that is a copy of another (same moments)', () => {
    const j = new JogLearner();
    let t = 0;
    for (const v of [66, 62]) {
      for (let i = 0; i < 100; i++) {
        t += 5;
        j.feed(parseMidi(cc(0, 34, v))!, t);
        if (i % 2 === 0) j.feed(parseMidi(cc(0, 33, v))!, t + 1);
      }
    }
    expect(j.result()).toMatchObject({ sources: [{ cc: [34] }], ticksPerTurn: 200 });
  });

});

describe('presets', () => {
  it('recognises controllers by their MIDI port name', () => {
    expect(presetFor('DDJ-FLX4')?.name).toBe('Pioneer DDJ-FLX4');
    expect(presetFor('DDJ-FLX4 MIDI 1', 'Pioneer DJ')?.name).toBe('Pioneer DDJ-FLX4');
    expect(presetFor('DJControl Inpulse 500')?.name).toBe('Hercules DJControl Inpulse 500');
    expect(presetFor('Mixtrack Pro 3')?.name).toBe('Numark Mixtrack Pro 3');
    expect(presetFor('Party Mix II')).toBeNull(); // different hardware
    expect(presetFor('Some Keyboard')).toBeNull();
    expect(presetFor(null)).toBeNull();
  });

  it('every preset matches its own name and no other preset comes first', () => {
    for (const p of PRESETS) expect(presetFor(p.name)?.name).toBe(p.name);
  });

  it('a preset map reads both decks, the 14-bit fader and touch', () => {
    const map = mapFromPreset(presetFor('DDJ-FLX4')!);
    expect(map).toMatchObject({ fader: { ch: 6, cc: 31, lsb: 63 }, preset: 'Pioneer DDJ-FLX4' });
    const dev = new EventTarget();
    const m = new MidiInput(dev as unknown as MIDIInput, map);
    const send = (d: number[]) => dev.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(d) }));
    for (let i = 0; i < 90; i++) send([0xb0, 0x22, 66]); // deck 1 top: +180 = 1/4 turn
    for (let i = 0; i < 90; i++) send([0xb1, 0x21, 66]); // deck 2 side: +180
    expect(m.state().jogTurns).toBeCloseTo(0.5);
    send([0x91, 0x36, 127]);
    expect(m.state().touch).toBe(true);
    send([0xb1, 0x29, 66]); // shift + jog search: ignored
    expect(m.state().jogTurns).toBeCloseTo(0.5);
  });
});

describe('MidiInput', () => {
  const map: ControllerMap = {
    v: MAP_VERSION,
    fader: { ch: 6, cc: 31, lsb: 63 },
    jog: { sources: [{ ch: 0, cc: [34] }], encoding: 'offset64', ticksPerTurn: 200 },
    touch: [],
  };
  const send = (target: EventTarget, data: number[]) =>
    target.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(data) }));

  it('turns the dial 1:1 with the wheel', () => {
    const dev = new EventTarget();
    const m = new MidiInput(dev as unknown as MIDIInput, map);
    for (let i = 0; i < 25; i++) send(dev, [0xb0, 34, 66]); // 50 ticks = 1/4 turn
    expect(m.state().jogTurns).toBeCloseTo(0.25);
    expect(m.state().recordPos).toBeCloseTo(0.25 / STROKE_TURNS > 1.1 ? 1.1 : 0.25 / STROKE_TURNS);
  });

  it('reads the fader with 14-bit precision and no jumps', () => {
    const dev = new EventTarget();
    const m = new MidiInput(dev as unknown as MIDIInput, map);
    let last = -1;
    for (let x = 0; x < 127 * 128; x += 97) {
      send(dev, [0xb6, 31, x >> 7]);
      send(dev, [0xb6, 63, x & 127]);
      const f = m.state().fader;
      expect(f).toBeGreaterThanOrEqual(last - 1 / 127); // never jumps back
      last = f;
    }
    expect(last).toBeGreaterThan(0.99);
  });
});

describe('crossfader follows the deck', () => {
  const send = (target: EventTarget, data: number[]) =>
    target.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(data) }));
  // DDJ-FLX4: decks on channels 0 (left) and 1 (right), jog CC 0x22, fader ch 6 CC 0x1f (+0x3f).
  const setup = () => {
    const dev = new EventTarget();
    const m = new MidiInput(dev as unknown as MIDIInput, mapFromPreset(presetFor('DDJ-FLX4')!));
    const fader = (x: number) => {
      const v = Math.round(x * 127 * 128);
      send(dev, [0xb6, 0x1f, v >> 7]);
      send(dev, [0xb6, 0x3f, v & 127]);
    };
    const jog = (ch: number) => send(dev, [0xb0 | ch, 0x22, 65]);
    return { m, fader, jog };
  };

  it('left deck: open with the fader to the left, closed to the right', () => {
    const { m, fader, jog } = setup();
    jog(0);
    fader(0);
    expect(m.state().deck).toBe('left');
    expect(m.state().fader).toBeCloseTo(1);
    fader(1);
    expect(m.state().fader).toBeCloseTo(0);
  });

  it('right deck: the other way round', () => {
    const { m, fader, jog } = setup();
    jog(1);
    fader(1);
    expect(m.state().deck).toBe('right');
    expect(m.state().fader).toBeCloseTo(1);
    fader(0);
    expect(m.state().fader).toBeCloseTo(0);
  });

  it('switching decks swaps which end is open, without moving the fader', () => {
    const { m, fader, jog } = setup();
    fader(0.1);
    jog(0);
    expect(m.state().fader).toBeCloseTo(0.9);
    jog(1);
    expect(m.state().fader).toBeCloseTo(0.1);
    expect(m.state().faderPos).toBeCloseTo(0.1); // the picture still shows where it really is
  });

  it('stays closed until the fader first reports where it is', () => {
    const { m, jog } = setup();
    jog(0);
    expect(m.state().fader).toBe(0);
  });

  it('a learned one-deck map is the right deck unless the player picked left', () => {
    const dev = new EventTarget();
    const map: ControllerMap = {
      v: MAP_VERSION,
      fader: { ch: 6, cc: 31, lsb: null },
      jog: { sources: [{ ch: 0, cc: [34] }], encoding: 'offset64', ticksPerTurn: 200 },
      touch: [],
    };
    const m = new MidiInput(dev as unknown as MIDIInput, map);
    send(dev, [0xb6, 31, 127]);
    send(dev, [0xb0, 34, 65]);
    expect(m.state().fader).toBeCloseTo(1);
    expect(m.state().deck).toBe('right');

    const dev2 = new EventTarget();
    const left = { ...map, jog: { ...map.jog!, sources: [{ ch: 0, cc: [34], side: 'left' as const }] } };
    const m2 = new MidiInput(dev2 as unknown as MIDIInput, left);
    send(dev2, [0xb6, 31, 127]); // fader all the way right
    send(dev2, [0xb0, 34, 65]);
    expect(m2.state().deck).toBe('left');
    expect(m2.state().fader).toBeCloseTo(0);
    expect(m2.state().faderPos).toBeCloseTo(1); // drawn where it really is
  });
});

describe('play buttons', () => {
  const send = (target: EventTarget, data: number[]) =>
    target.dispatchEvent(Object.assign(new Event('midimessage'), { data: new Uint8Array(data) }));

  it('either deck\'s Play press fires onPlay once; release, touch and other notes do not', () => {
    const map = mapFromPreset(presetFor('DDJ-FLX4')!);
    const dev = new EventTarget();
    const m = new MidiInput(dev as unknown as MIDIInput, map);
    let n = 0;
    m.onPlay = () => n++;
    send(dev, [0x90, 0x0b, 127]); // deck 1 play
    send(dev, [0x90, 0x0b, 0]); // release (note on, velocity 0)
    send(dev, [0x91, 0x0b, 127]); // deck 2 play
    send(dev, [0x81, 0x0b, 0]); // release (note off)
    send(dev, [0x90, 0x36, 127]); // touch
    send(dev, [0x90, 0x47, 127]); // shift + play: not play
    expect(n).toBe(2);
  });

  it('every preset has a Play note on each of its two deck channels', () => {
    for (const p of PRESETS) {
      const chs = new Set(p.jog.decks.map((d) => d.ch));
      expect(p.play?.length, p.name).toBe(2);
      expect(new Set(p.play!.map((x) => x.ch)), p.name).toEqual(chs);
    }
  });

  it('a map saved before Play buttons existed gets them from its preset', () => {
    const { play: _drop, ...old } = mapFromPreset(presetFor('Inpulse 500')!);
    expect(withPresetPlay(old).play).toEqual([{ ch: 1, note: 7 }, { ch: 2, note: 7 }]);
    const learned: ControllerMap = { ...old, preset: undefined };
    expect(withPresetPlay(learned).play).toBeUndefined();
  });

  it('PlayLearner takes the first two different presses, skipping touch notes', () => {
    const l = new PlayLearner([{ ch: 0, note: 0x36 }]);
    const note = (ch: number, n: number, v = 127) => parseMidi(new Uint8Array([0x90 | ch, n, v]))!;
    expect(l.feed(note(0, 0x36))).toBe(false); // touch
    expect(l.feed(note(0, 0x0b))).toBe(true);
    expect(l.feed(note(0, 0x0b, 0))).toBe(false); // release
    expect(l.feed(note(0, 0x0b))).toBe(false); // same button again
    expect(l.feed(note(1, 0x0b))).toBe(true);
    expect(l.found).toEqual([{ ch: 0, note: 0x0b }, { ch: 1, note: 0x0b }]);
  });
});
