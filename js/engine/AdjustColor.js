import { Effects } from './Effects.js';
import { Native } from './Native.js';

const listOf = ({ hue = 0, saturation = 0, brightness = 0, contrast = 0 }) => [hue, saturation, brightness, contrast];

function convertImage(image, values) {
  const list = listOf(values);
  return (Effects.enabled && Effects.wrap(image, list)) || Native.processPixels(image.source ?? image, (api) => api.adjust_pixels(...list));
}

export function adjustRgb(color, values) {
  return Native.api.adjust_rgb(color, ...listOf(values));
}

export function adjustColor(sprite, values, live = null) {
  const key = live ? live.id : JSON.stringify(values);
  const cache = new Map();
  const convert = (image) => {
    if (!cache.has(image)) cache.set(image, live ? live.wrap(image) : convertImage(image, values));
    return cache.get(image);
  };
  for (const part of sprite.colorParts ?? []) {
    if (part.solid) part.color = adjustRgb(0xffffff, values);
    else adjustColor(part, values);
  }
  const sources = new Set([sprite.atlas, sprite.sheet]);
  for (const animation of sprite.animation.map.values()) {
    sources.add(animation.atlas);
    sources.add(animation.sheet);
  }
  for (const source of sources) {
    if (!source || source.adjusted === key) continue;
    source.adjusted = key;
    if (source.sprites) {
      for (const entry of source.sprites.values()) entry.image = convert(entry.image);
    } else {
      source.image = convert(source.image);
    }
  }
}
