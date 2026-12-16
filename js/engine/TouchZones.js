import { HEIGHT, WIDTH } from '../config.js';
import { Input } from './Input.js';
import { multiply } from './Matrix.js';

const COLORS = [0xc24b99, 0x00ffff, 0x12fa05, 0xf9393f];

export function drawTouchZones(renderer, matrix, alpha = 1) {
  if (!Input.touch) return;
  COLORS.forEach((color, index) => {
    const opacity = Input.zoneHeld(index) ? 0.16 : 0.03;
    renderer.rect(multiply(matrix, [1, 0, 0, 1, (WIDTH / 4) * index, 0]), WIDTH / 4, HEIGHT, color, opacity * alpha);
  });
}
