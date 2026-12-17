import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from '../engine/Assets.js';
import { Camera } from '../engine/Camera.js';
import { smoothLerp } from '../engine/MathUtil.js';
import { Sprite } from '../engine/Sprite.js';
import { Text } from '../engine/Text.js';

const IMAGE = 'preload/images/funkay.png';
const LABEL_X = 890;

export class LoadingScreen {
  constructor(message = null) {
    this.progress = 0;
    this.shown = 0;
    this.camera = new Camera();
    this.label = message && new Text(LABEL_X, HEIGHT - 80, '', 36, { align: 'center', border: '#000000', borderSize: 3 });
    this.message = message;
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
    if (this.label) this.label.text = `${this.message} ${Math.round(this.shown * 100)}%`;
  }

  draw(renderer) {
    if (!this.art) return;
    renderer.fill(0xcaff4d, 1);
    this.art.draw(renderer, this.camera);
    renderer.rect([1, 0, 0, 1, 0, HEIGHT - 20], WIDTH * this.shown, 10, 0xff16d2);
    this.label?.draw(renderer, this.camera);
  }
}
