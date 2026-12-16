import { WIDTH } from '../../config.js';
import { Sprite } from '../../engine/Sprite.js';

export class Backdrop extends Sprite {
  constructor(sheet, x, y) {
    super(x, y);
    this.setSheet(sheet);
  }

  draw(renderer, camera) {
    const step = this.frameWidth * this.scale.x;
    const origin = this.x;
    const view = WIDTH / Math.min(camera.zoom, 1) + step;
    const screen = origin - camera.scroll.x * this.scroll.x;
    const first = screen - Math.ceil((screen + (view - WIDTH)) / step) * step;
    for (let offset = first; offset < WIDTH + view; offset += step) {
      this.x = offset + camera.scroll.x * this.scroll.x;
      super.draw(renderer, camera);
    }
    this.x = origin;
  }
}
