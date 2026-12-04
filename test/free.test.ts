import { describe, expect, it } from 'vitest';
import { MoveCounter } from '../src/game/free';

const play = (c: MoveCounter, path: number[]) => path.forEach((pos, i) => c.push({ t: i * 0.05, pos, fader: 1 }));

describe('MoveCounter', () => {
  it('counts a push and a pull as two moves', () => {
    const c = new MoveCounter();
    play(c, [0, 0.3, 0.7, 1, 0.6, 0.2, 0]);
    expect(c.count).toBe(2);
  });

  it('ignores jitter of a resting hand', () => {
    const c = new MoveCounter();
    play(c, [0, 0.01, 0, 0.012, 0.002, 0.01]);
    expect(c.count).toBe(0);
  });

  it('does not count the jump across a pause', () => {
    const c = new MoveCounter();
    play(c, [0, 0.5, 1]);
    c.resync();
    play(c, [0, 0]);
    expect(c.count).toBe(1);
  });
});
