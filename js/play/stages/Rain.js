import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { cameraView, frameArea } from '../../engine/Filters.js';
import { parseColor } from '../../engine/Renderer.js';

const LAYERS = [
  { share: 0.5, length: 26, speed: 900, width: 1.2, alpha: 0.3 },
  { share: 0.32, length: 44, speed: 1300, width: 1.8, alpha: 0.38 },
  { share: 0.18, length: 74, speed: 1900, width: 2.6, alpha: 0.45 }
];
const DENSITY = 620;
const SLANT = 0.16;
const SCALE = HEIGHT / 200;
const SCREEN = [0, 0, WIDTH, HEIGHT];
const TINT = 0x6680cc;

const channels = (color) => [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];

export class Rain {
  constructor(color, { tint = TINT, density = 1 } = {}) {
    this.color = parseColor(color);
    this.tint = channels(tint);
    this.density = density;
    this.time = 1;
    this.shaded = false;
    this.intensity = 0;
    this.timeScale = 1;
    this.zIndex = 8000;
    this.active = true;
    this.layers = LAYERS.map((settings) => ({ ...settings, drops: [] }));
  }

  wrap(renderer, camera, paint) {
    this.shaded = Boolean(renderer.filter);
    if (!this.shaded) {
      paint();
      return;
    }
    const uniforms = { u_view: cameraView(camera), u_area: SCREEN, u_shift: [camera.zoom, camera.zoom], u_color: this.tint, u_scale: SCALE, u_intensity: this.intensity, u_time: this.time };
    renderer.filter('rain', uniforms, () => {
      renderer.fill(0x000000, 1);
      paint();
    });
  }

  update(elapsed) {
    this.time += elapsed * this.timeScale;
    if (this.shaded) return;
    const amount = DENSITY * this.density * this.intensity * (Save.options.lowQuality ? 0.5 : 1);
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
    if (this.shaded) return;
    for (const { drops, width, alpha, length } of this.layers) {
      if (drops.length) renderer.lines(this.color, width, alpha, drops, -length * SLANT, length);
    }
  }
}

export function rainOn(sprite, intensity) {
  let time = 1;
  const update = sprite.update.bind(sprite);
  sprite.update = (elapsed) => {
    time += elapsed;
    update(elapsed);
  };
  sprite.screenEffect = (renderer, camera, paint) => {
    const { x, y, w, h } = frameArea(sprite, camera);
    const { image } = sprite.frameData;
    const shift = [(image.width * sprite.scale.x * camera.zoom) / WIDTH, (image.height * sprite.scale.y * camera.zoom) / HEIGHT];
    renderer.filter('rain', { u_view: SCREEN, u_area: [x, y, w, h], u_shift: shift, u_color: channels(TINT), u_scale: SCALE * 2, u_intensity: intensity, u_time: time }, paint);
  };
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
