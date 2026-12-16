import { WIDTH } from '../config.js';
import { Camera } from './Camera.js';
import { Ease } from './Ease.js';
import { Text } from './Text.js';

const DURATION = 3.5;
const SLIDE = 0.3;
const HEIGHT = 56;
const camera = new Camera();

export const Toast = {
  label: null,
  time: 0,

  show(message) {
    Toast.label = new Text(WIDTH / 2, 0, message, 26, { align: 'center' });
    Toast.time = 0;
  },

  update(elapsed) {
    if (!Toast.label) return;
    Toast.time += elapsed;
    if (Toast.time >= DURATION) Toast.label = null;
  },

  draw(renderer) {
    const { label, time } = Toast;
    if (!label) return;
    const visible = Ease.quartOut(Math.min(1, time / SLIDE, (DURATION - time) / SLIDE));
    const y = -HEIGHT + (HEIGHT + 20) * visible;
    const width = label.width + 48;
    renderer.rect([1, 0, 0, 1, (WIDTH - width) / 2, y], width, HEIGHT, 0x000000, 0.85);
    label.y = y + 15;
    label.draw(renderer, camera);
  }
};
