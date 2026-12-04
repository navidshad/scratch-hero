import { describe, expect, it } from 'vitest';
import { previewHand } from '../src/audio/preview';

describe('previewHand', () => {
  it('starts on the cue and ends by itself', () => {
    expect(previewHand(0)).toEqual({ pos: 0, fader: 1 });
    expect(previewHand(10)).toBeNull();
  });

  it('closes the fader on the quick way back', () => {
    expect(previewHand(1.2)!.fader).toBe(0);
    expect(previewHand(1.6)!.fader).toBe(1);
  });
});
