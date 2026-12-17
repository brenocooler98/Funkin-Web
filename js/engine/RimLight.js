import { adjustColor } from './AdjustColor.js';
import { Assets } from './Assets.js';
import { Effects } from './Effects.js';
import { spriteArea } from './Filters.js';

const RADIANS = Math.PI / 180;
const PADDING = 60;
const MASK_LIMIT = 2048;

const times = (a, b) => a.map((row) => [0, 1, 2].map((column) => row[0] * b[0][column] + row[1] * b[1][column] + row[2] * b[2][column]));

function rowsOf({ hue = 0, saturation = 0, brightness = 0, contrast = 0 }) {
  const c = Math.cos(hue * RADIANS);
  const s = Math.sin(hue * RADIANS);
  const [r, g, b] = [0.299, 0.587, 0.114];
  const rotation = [
    [r + (1 - r) * c - r * s, g - g * c - g * s, b - b * c + (1 - b) * s],
    [r - r * c + 0.143 * s, g + (1 - g) * c + 0.14 * s, b - b * c - 0.283 * s],
    [r - r * c - (1 - r) * s, g - g * c + g * s, b + (1 - b) * c + b * s]
  ];
  const amount = 1 + (saturation > 0 ? saturation * 3 : saturation) / 100;
  const inverse = 1 - amount;
  const weights = [0.2126 * inverse, 0.7152 * inverse, 0.0722 * inverse];
  const desaturation = [0, 1, 2].map((row) => weights.map((weight, column) => weight + (row === column ? amount : 0)));
  let gain = 1 + contrast / 100;
  if (gain > 1) gain = (0.00852259 * Math.exp(4.76454 * (gain - 1)) * 1.01 - 0.0086078159) * 10 + 1;
  const shift = brightness / 255;
  const sum = ([x, y, z]) => x + y + z;
  return times(desaturation, rotation).flatMap((row, index) => [...row.map((value) => value * gain), sum(row) * gain * shift + sum(desaturation[index]) * 0.25 * (1 - gain)]);
}

const channels = (color) => [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];

export async function loadMask(path) {
  if (!Effects.enabled || !path) return null;
  return Assets.custom(`mask:${path}`, async () => {
    const image = await Assets.image(path);
    const scale = Math.min(1, MASK_LIMIT / Math.max(image.width, image.height));
    if (scale === 1) return image;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  });
}

export function rimLight(sprite, { colors, color, angle, distance = 15, threshold = 0.1, mask = null, maskThreshold = 1 }) {
  if (!Effects.enabled) {
    adjustColor(sprite, colors);
    return;
  }
  for (const part of sprite.colorParts ?? []) adjustColor(part, colors);
  const x = Math.cos(angle * RADIANS) * distance;
  const y = -Math.sin(angle * RADIANS) * distance;
  const uniforms = { u_rows: rowsOf(colors), u_color: channels(color), u_threshold: [threshold, maskThreshold], u_offset: [0, 0], u_texel: [0, 0] };
  sprite.screenEffect = (renderer, camera, paint) => {
    const scaleX = Math.abs(sprite.scale.x) * camera.zoom;
    const scaleY = Math.abs(sprite.scale.y) * camera.zoom;
    const flipped = sprite.flipX !== (sprite.animation.current?.flipX ?? false);
    uniforms.u_offset = [x * scaleX * (flipped ? -1 : 1), y * scaleY];
    uniforms.u_texel = [Math.max(scaleX, 1 / renderer.pixelScale), Math.max(scaleY, 1 / renderer.pixelScale)];
    renderer.filter('rim', { ...uniforms }, paint, spriteArea(sprite, camera, PADDING * camera.zoom), mask && (() => paint(mask)));
  };
}
