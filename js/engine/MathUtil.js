export const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const lerp = (from, to, ratio) => from + (to - from) * ratio;

export const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

export const randomFloat = (min, max) => min + Math.random() * (max - min);

export const chance = (percent) => Math.random() * 100 < percent;

export const wrap = (value, length) => ((value % length) + length) % length;

export function smoothLerp(current, target, elapsed, duration, precision = 0.01) {
  if (current === target) return target;
  const result = lerp(current, target, 1 - precision ** (elapsed / duration));
  return Math.abs(result - target) < 0.001 ? target : result;
}

export const formatScore = (score) => Math.trunc(score).toLocaleString('en-US');

export const titleCase = (text) => text.replace(/\b\w/g, (letter) => letter.toUpperCase());
