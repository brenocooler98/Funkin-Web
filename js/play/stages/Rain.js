import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { parseColor } from '../../engine/Renderer.js';

const LAYERS = [
  { share: 0.5, length: 26, speed: 900, width: 1.2, alpha: 0.3 },
  { share: 0.32, length: 44, speed: 1300, width: 1.8, alpha: 0.38 },
  { share: 0.18, length: 74, speed: 1900, width: 2.6, alpha: 0.45 }
];
const DENSITY = 620;
const SLANT = 0.16;

export class Rain {
  constructor(color) {
    this.color = parseColor(color);
    this.intensity = 0;
    this.timeScale = 1;
    this.zIndex = 8000;
    this.active = true;
    this.layers = LAYERS.map((settings) => ({ ...settings, drops: [] }));
  }

  update(elapsed) {
    const amount = DENSITY * this.intensity * (Save.options.lowQuality ? 0.5 : 1);
    for (const layer of this.layers) {
      const count = Math.round(amount * layer.share);
      while (layer.drops.length < count) layer.drops.push({ x: Math.random() * WIDTH * 1.2, y: Math.random() * HEIGHT });
      layer.drops.length = count;
      const distance = layer.speed * elapsed * this.timeScale;
      for (const drop of layer.drops) {
        drop.y += distance;
        drop.x -= distance * SLANT;
        if (drop.y < HEIGHT) continue;
        drop.y = -layer.length - Math.random() * 60;
        drop.x = Math.random() * WIDTH * 1.2;
      }
    }
  }

  draw(renderer) {
    for (const { drops, width, alpha, length } of this.layers) {
      if (drops.length) renderer.lines(this.color, width, alpha, drops, -length * SLANT, length);
    }
  }
}

export class Shade {
  constructor(zIndex) {
    this.zIndex = zIndex;
    this.alpha = 0;
    this.active = true;
  }

  update() {}

  draw(renderer) {
    renderer.fill(0x000000, this.alpha);
  }
}
