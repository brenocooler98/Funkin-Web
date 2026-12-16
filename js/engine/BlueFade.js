import { HEIGHT, WIDTH } from '../config.js';
import { IDENTITY } from './Matrix.js';

export class BlueFade {
  constructor(value = 1) {
    this.value = value;
  }

  draw(renderer) {
    const { value } = this;
    if (value >= 1) return;
    const dim = Math.round(255 * value * value);
    renderer.rect(IDENTITY, WIDTH, HEIGHT, (dim << 16) | (dim << 8) | Math.round(255 * value), 1, 'multiply');
  }
}
