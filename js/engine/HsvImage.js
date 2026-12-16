import { Native } from './Native.js';

export function hsvImage(image, hue, saturation, value) {
  return Native.processPixels(image, (api) => api.hsv_pixels(hue, saturation, value));
}
