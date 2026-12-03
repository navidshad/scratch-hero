import { describe, expect, it } from 'vitest';
import { Ghost } from '../src/game/ghost';
import { buildLoop } from '../src/music/patterns';

// Quarter-note baby at 60 BPM: push at 0 s, pull at 1 s, push at 2 s, pull at 3 s.
const strokes = buildLoop(['F... B... F... B...'], 60);
const beat = 1;

describe('Ghost', () => {
  it('is hidden until the player moves', () => {
    expect(new Ghost(strokes).state(0.5, beat)).toBeNull();
  });

  it('sits on the playhead when the player is on time', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    expect(g.state(0.4, beat)!.t).toBeCloseTo(0.4);
  });

  it('runs ahead when the move was early', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    g.move(-1, 0.85, 1); // pull 150 ms early
    expect(g.state(0.9, beat)!.t).toBeCloseTo(1.05);
  });

  it('waits on the next note when the player is late', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    expect(g.state(1.3, beat)!.t).toBeCloseTo(1); // stopped at the pull, 300 ms behind
  });

  it('moves on with extra moves made far too early (rushing)', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    g.move(-1, 0.5, null); // the pull, half a beat early: no note near it
    expect(g.state(0.5, beat)!.t).toBeCloseTo(1);
  });

  it('turns red on a move the wrong way, then clears', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    g.move(1, 0.5, null); // push again where a pull is due
    expect(g.state(0.6, beat)!.wrong).toBe(true);
    expect(g.state(0.6, beat)!.t).toBeCloseTo(0.6); // stays on its note
    expect(g.state(1.2, beat)).not.toBeNull();
    expect(g.state(1.2, beat)!.wrong).toBe(false);
  });

  it('hides once the player has stopped for a beat', () => {
    const g = new Ghost(strokes);
    g.move(1, 0, 0);
    expect(g.state(2.1, beat)).toBeNull();
  });
});
