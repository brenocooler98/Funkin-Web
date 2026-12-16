import { HEIGHT, WIDTH } from '../../config.js';
import { Assets } from '../../engine/Assets.js';

export const ROOT = 'preload/images/freeplay/';
export const GRADIENT = `${ROOT}transitionGradient.png`;
export const EDGE = 393;
export const SLANT = 0.171;
export const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
export const WHITE_TINT = Object.freeze({ r: 0, g: 0, b: 0, a: 1, ro: 255, go: 255, bo: 255 });

export const sheetOf = (name) => Assets.get(`frames:${ROOT}${name}.png`);

export const styleSheet = (asset) => Assets.get(`frames:preload/images/${asset}.png`);

export function clipped(renderer, camera, points, callback) {
  const { target } = renderer;
  target.save();
  renderer.apply(camera.matrix, 1, null, true);
  target.beginPath();
  points.forEach(([x, y], index) => (index ? target.lineTo(x, y) : target.moveTo(x, y)));
  target.clip();
  callback();
  target.restore();
}

export const cardShape = () => [[0, 0], [EDGE, 0], [EDGE + SLANT * HEIGHT, HEIGHT], [0, HEIGHT]];

export const imageShape = (shift) => [[EDGE + shift, 0], [WIDTH + shift, 0], [WIDTH + shift, HEIGHT], [EDGE + SLANT * HEIGHT + shift, HEIGHT]];

export function greyscale(amount) {
  const channel = Math.round(255 * Math.max(0, Math.min(1, amount)));
  return (channel << 16) | (channel << 8) | channel;
}

export function mixColor(from, to, amount) {
  const channel = (shift) => Math.round(((from >> shift) & 255) + (((to >> shift) & 255) - ((from >> shift) & 255)) * amount) << shift;
  return channel(16) | channel(8) | channel(0);
}
