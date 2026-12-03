import { describe, expect, it } from 'vitest';
import { AutoInput } from '../src/input/auto';
import { travel } from '../src/input/types';
import { buildLoop } from '../src/music/patterns';

describe('AutoInput (the virtual player)', () => {
  // Forward 1 at 60 BPM: push with sound on beat 1 (half a beat), silent pull after.
  const strokes = buildLoop(['F.b. F.b. F.b. F.b.'], 60);
  let t = 0;
  const hands = new AutoInput(strokes, () => t);

  it('rests at the cue before the first stroke', () => {
    t = -1;
    expect(travel(hands.state())).toBe(0);
    expect(hands.state().touch).toBe(false);
  });

  it('pushes with the fader open, then pulls with it closed', () => {
    t = 0.25;
    expect(hands.state().fader).toBe(1);
    expect(hands.state().touch).toBe(true);
    t = 0.5;
    expect(travel(hands.state())).toBeCloseTo(1);
    expect(hands.state().fader).toBe(0);
    t = 1;
    expect(travel(hands.state())).toBeCloseTo(0);
  });

  it('moves the jog by STROKE_TURNS per stroke, as a real wheel would', () => {
    t = 0.5;
    expect(hands.state().jogTurns).toBeCloseTo(0.25);
  });
});
