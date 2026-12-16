import { Native } from './Native.js';

export const EFFECT_LIMIT = 31;

class AdjustedImage {
  constructor(source, effect) {
    this.source = source;
    this.effect = effect;
    this.width = source.width;
    this.height = source.height;
  }
}

const indices = new Map();

export const Effects = {
  enabled: false,
  version: 0,
  rows: new Float32Array(EFFECT_LIMIT * 12),

  wrap(image, values) {
    const key = values.join();
    let index = indices.get(key);
    if (!index) {
      if (indices.size >= EFFECT_LIMIT) return null;
      index = indices.size + 1;
      indices.set(key, index);
      const pointer = Native.api.adjust_rows(...values);
      Effects.rows.set(new Float32Array(Native.memory.buffer, pointer, 12), (index - 1) * 12);
      Effects.version++;
    }
    return new AdjustedImage(image.source ?? image, index);
  }
};
