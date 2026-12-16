import { clamp } from './MathUtil.js';
import { context, Volume } from './Sound.js';

export class Visualizer {
  constructor(sound, { bars = 7, minDb = -65, maxDb = -25, minFrequency = 40, maxFrequency = 16000 } = {}) {
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.55;
    this.data = new Float32Array(this.analyser.frequencyBinCount);
    this.minDb = minDb;
    this.maxDb = maxDb;
    const width = context.sampleRate / this.analyser.fftSize;
    const edge = (index) => minFrequency * (maxFrequency / minFrequency) ** (index / bars);
    this.bands = Array.from({ length: bars }, (_, index) => {
      const first = Math.min(this.data.length - 1, Math.floor(edge(index) / width));
      return [first, Math.min(this.data.length, Math.max(first + 1, Math.ceil(edge(index + 1) / width)))];
    });
    sound.connect(this.analyser);
  }

  levels() {
    if (Volume.muted || Volume.level === 0) return this.bands.map(() => 0);
    this.analyser.getFloatFrequencyData(this.data);
    return this.bands.map(([first, last]) => {
      let peak = -Infinity;
      for (let index = first; index < last; index++) peak = Math.max(peak, this.data[index]);
      return clamp((peak - this.minDb) / (this.maxDb - this.minDb), 0, 1);
    });
  }
}
