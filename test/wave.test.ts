import { describe, expect, it } from 'vitest';
import { peaks } from '../src/game/wave';

describe('peaks', () => {
  it('takes the loudest value of each slice, whatever its sign', () => {
    expect(peaks(new Float32Array([0, 0, 0.5, -1, 0.25, 0]), 3)).toEqual([0, 1, 0.25]);
  });

  it('still gives n slices when there are fewer samples', () => {
    expect(peaks(new Float32Array([1, 0.5]), 4)).toHaveLength(4);
  });
});
