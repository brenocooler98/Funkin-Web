import { HEIGHT, WIDTH } from '../config.js';
import { Input } from './Input.js';
import { multiply } from './Matrix.js';

const COLORS = ['195, 75, 154', '0, 255, 255', '18, 251, 6', '249, 57, 63'];
const LANE = WIDTH / 4;
const BAND = Math.floor(HEIGHT * 0.035);
const SCALE = 4;
const OPACITY = 0.3;

let lanes = null;

function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'));
  return canvas;
}

function paintGlow(color) {
  return paint(LANE / SCALE, HEIGHT / SCALE, (context) => {
    context.scale(LANE / SCALE / 2, HEIGHT / SCALE / 2);
    context.translate(1, 1);
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(60 / 255, `rgba(${color}, 0)`);
    gradient.addColorStop(1, `rgba(${color}, 1)`);
    context.fillStyle = gradient;
    context.fillRect(-1, -1, 2, 2);
  });
}

function paintBand(color) {
  return paint(8, BAND, (context) => {
    const gradient = context.createLinearGradient(0, 0, 0, BAND);
    gradient.addColorStop(0, `rgba(${color}, 1)`);
    gradient.addColorStop(1, `rgba(${color}, 0)`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 8, BAND);
  });
}

export function drawTouchZones(renderer, matrix, alpha = 1) {
  if (!Input.touch) return;
  lanes ??= COLORS.map((color) => ({ glow: paintGlow(color), band: paintBand(color) }));
  lanes.forEach(({ glow, band }, index) => {
    const x = LANE * index;
    const place = (image, transform) => renderer.draw(image, 0, 0, image.width, image.height, multiply(matrix, transform), OPACITY * alpha);
    if (Input.zoneHeld(index)) {
      place(glow, [SCALE, 0, 0, SCALE, x, 0]);
      return;
    }
    place(band, [LANE / 8, 0, 0, 1, x, 0]);
    place(band, [LANE / 8, 0, 0, -1, x, HEIGHT]);
  });
}
