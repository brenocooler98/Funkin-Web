import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from '../engine/Assets.js';
import { Camera } from '../engine/Camera.js';
import { smoothLerp } from '../engine/MathUtil.js';
import { Sprite } from '../engine/Sprite.js';

const IMAGE = 'preload/images/funkay.png';

export class LoadingScreen {
  constructor() {
    this.progress = 0;
    this.shown = 0;
    this.camera = new Camera();
  }

  async load() {
    await Assets.image(IMAGE, true);
    this.art = Sprite.from(IMAGE);
    this.art.setGraphicSize(0, HEIGHT);
    this.art.updateHitbox();
    this.art.screenCenter();
  }

  update(elapsed) {
    this.shown = smoothLerp(this.shown, this.progress, elapsed, 0.6);
  }

  draw(renderer) {
    if (!this.art) return;
    renderer.fill(0xcaff4d, 1);
    this.art.draw(renderer, this.camera);
    renderer.rect([1, 0, 0, 1, 0, HEIGHT - 20], WIDTH * this.shown, 10, 0xff16d2);
  }
}
