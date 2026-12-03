/**
 * The scratch voice, on the audio thread: the sample is locked to the record.
 *
 * Like a real record, each place on it is one moment of the sound. The `pos`
 * param says where the needle is (in samples of the buffer), and every output
 * sample reads the buffer right there. So a push plays a stretch of the
 * sound, the pull plays the very same stretch backwards, a fast move is high
 * and a slow one low, and a record that stands still is silent. Speed, pitch
 * and direction all come from the position alone.
 */

// Audio-worklet globals (not in the DOM lib types).
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: unknown): void;

class VoiceProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'pos', defaultValue: 0, automationRate: 'a-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'a-rate' },
    ];
  }

  private buf: Float32Array | null = null;

  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<Float32Array>) => (this.buf = e.data);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][], params: Record<string, Float32Array>): boolean {
    const out = outputs[0][0];
    const buf = this.buf;
    if (!out || !buf) return true;
    const { pos, gain } = params;
    const n = buf.length;
    for (let i = 0; i < out.length; i++) {
      // Past either end, the needle reads back the way it came (no jump, no click).
      let x = (pos.length > 1 ? pos[i] : pos[0]) % (2 * n);
      if (x < 0) x += 2 * n;
      if (x >= n) x = 2 * n - x - 1e-3;
      const i0 = Math.floor(x);
      const a = buf[i0];
      const b = buf[Math.min(n - 1, i0 + 1)];
      out[i] = (a + (b - a) * (x - i0)) * (gain.length > 1 ? gain[i] : gain[0]);
    }
    return true;
  }
}

registerProcessor('scratch-voice', VoiceProcessor);
