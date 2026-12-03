import { describe, expect, it } from 'vitest';
import { snapTrail, trailStep } from '../src/game/lane';

const PULL = 250;
const PUSH = 470;
const MID = 360;

describe('jog trail', () => {
  it('stays where the record stops (no drift back to the middle)', () => {
    let x = trailStep(MID, 0.1);
    const held = x;
    for (let k = 0; k < 100; k++) x = trailStep(x, 0);
    expect(x).toBe(held);
  });
  it('half a stroke goes from one column to the other', () => {
    expect(trailStep(PULL, 0.5)).toBe(PUSH);
    expect(trailStep(PUSH, -0.5)).toBe(PULL);
  });
  it('waits at a column past it, and leaves it on the first move back', () => {
    const x = trailStep(PUSH, 2); // pushed far past
    expect(x).toBe(PUSH);
    expect(trailStep(x, -0.1)).toBeLessThan(PUSH);
  });
  it('snaps onto a column when near it, not in the middle', () => {
    expect(snapTrail(PUSH - 10)).toBe(PUSH);
    expect(snapTrail(PULL + 10)).toBe(PULL);
    expect(snapTrail(MID)).toBe(MID);
  });
});
