import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';

const IMAGE = 'preload/images/backButton.png';
const CONFIRM_FRAMES = Array.from({ length: 17 }, (_, index) => index + 6);

export class BackButton extends Sprite {
  constructor(x = WIDTH - 180, y = HEIGHT - 160, scale = 0.6) {
    super(x, y);
    this.setSheet(Assets.get(`frames:${IMAGE}`));
    this.animation.addByIndices('idle', 'back', [0]);
    this.animation.addByIndices('hold', 'back', [5]);
    this.animation.addByIndices('confirm', 'back', CONFIRM_FRAMES);
    this.animation.play('idle');
    this.setScale(scale);
    this.updateHitbox();
    this.setScroll(0);
    this.confirming = false;
    this.enabled = true;
  }

  static load() {
    return Frames.sparrow(IMAGE, true);
  }

  get pressed() {
    return Input.justPressed('back') || (Input.touch && Input.tapped(this));
  }

  confirm(callback) {
    if (this.confirming) return;
    this.confirming = true;
    Haptics.menu(25);
    SoundEffects.play('cancelMenu');
    this.animation.play('confirm', true);
    this.animation.onFinish = (name) => {
      if (name !== 'confirm') return;
      this.confirming = false;
      this.animation.play('idle');
      callback();
    };
  }

  handle(callback) {
    if (!Input.touch || !this.enabled || this.confirming) return false;
    if (Input.tapped(this)) {
      this.confirm(callback);
      return true;
    }
    this.animation.play(Input.isTouching(this) ? 'hold' : 'idle');
    return false;
  }

  draw(renderer, camera) {
    if (Input.touch || this.confirming) super.draw(renderer, camera);
  }
}
