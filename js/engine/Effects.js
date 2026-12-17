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
let count = 0;

function write(index, values) {
  const pointer = Native.api.adjust_rows(...values);
  Effects.rows.set(new Float32Array(Native.memory.buffer, pointer, 12), (index - 1) * 12);
  Effects.version++;
}

export const Effects = {
  enabled: false,
  version: 0,
  rows: new Float32Array(EFFECT_LIMIT * 12),

  wrap(image, values) {
    const key = values.join();
    let index = indices.get(key);
    if (!index) {
      if (count >= EFFECT_LIMIT) return null;
      index = ++count;
      indices.set(key, index);
      write(index, values);
    }
    return new AdjustedImage(image.source ?? image, index);
  },

  live(id) {
    if (!Effects.enabled) return null;
    const index = indices.get(id) ?? (count < EFFECT_LIMIT ? ++count : 0);
    if (!index) return null;
    indices.set(id, index);
    return { id, wrap: (image) => new AdjustedImage(image.source ?? image, index), set: (values) => write(index, values) };
  }
};
