// AudioWorklet: converts microphone audio (any sample rate) to 16 kHz mono PCM16
// and posts ~100 ms chunks (3200 bytes) to the main thread.
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000; // `sampleRate` is the AudioContext rate (worklet global)
    this.pos = 0; // fractional read position into the incoming stream
    this.out = new Int16Array(1600);
    this.outLen = 0;
    this.prev = 0; // last sample of the previous block, for interpolation across blocks
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;

    // Linear-interpolation resample from `sampleRate` to 16 kHz.
    while (this.pos < input.length) {
      const i = Math.floor(this.pos);
      const frac = this.pos - i;
      const a = i === 0 ? this.prev : input[i - 1];
      const b = input[i];
      const s = Math.max(-1, Math.min(1, a + (b - a) * frac));
      this.out[this.outLen++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.outLen === this.out.length) {
        this.port.postMessage(this.out.buffer.slice(0));
        this.outLen = 0;
      }
      this.pos += this.ratio;
    }
    this.pos -= input.length;
    this.prev = input[input.length - 1];
    return true;
  }
}

registerProcessor("pcm-capture", PcmCaptureProcessor);
