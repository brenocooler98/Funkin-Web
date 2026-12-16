import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Input } from '../engine/Input.js';
import { Sprite } from '../engine/Sprite.js';

const IMAGE = 'preload/images/backButton.png';

export class BackButton extends Sprite {
  constructor(x = WIDTH - 180, y = HEIGHT - 160) {
    super(x, y);
    this.setSheet(Assets.get(`frames:${IMAGE}`));
    this.animation.addByIndices('idle', 'back', [0]);
    this.animation.play('idle');
    this.setScale(0.6);
    this.updateHitbox();
    this.setScroll(0);
  }

  static load() {
    return Frames.sparrow(IMAGE, true);
  }

  get pressed() {
    return Input.justPressed('back') || (Input.touch && Input.tapped(this));
  }

  draw(renderer, camera) {
    if (Input.touch) super.draw(renderer, camera);
  }
}
