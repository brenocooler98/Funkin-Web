import { Assets } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { TweenManager } from '../engine/Tween.js';

export class TouchButton extends Sprite {
  constructor(x, y, scale, { image, prefix, hold, confirm, sound }, restingAlpha = 1) {
    super(x, y);
    this.setSheet(Assets.get(`frames:${image}`));
    this.animation.addByIndices('idle', prefix, [0]);
    this.animation.addByIndices('hold', prefix, [hold]);
    this.animation.addByIndices('confirm', prefix, confirm);
    this.animation.play('idle');
    this.setScale(scale);
    this.updateHitbox();
    this.setScroll(0);
    this.sound = sound;
    this.restingAlpha = restingAlpha;
    this.alpha = restingAlpha;
    this.tweens = new TweenManager();
    this.held = false;
    this.confirming = false;
    this.enabled = true;
  }

  get tapped() {
    return Input.touch && Input.tapped(this);
  }

  hold() {
    this.held = true;
    this.tweens.clear();
    this.alpha = 1;
    this.animation.play('hold');
    Haptics.menu(10);
  }

  release() {
    this.held = false;
    this.animation.play('idle');
    this.tweens.tween(this, { alpha: this.restingAlpha }, 0.5, { ease: Ease.expoOut });
  }

  disable() {
    this.enabled = false;
    this.tweens.clear();
    if (!this.held) return;
    this.held = false;
    this.alpha = this.restingAlpha;
    this.animation.play('idle');
  }

  playConfirm() {
    this.held = false;
    this.tweens.clear();
    this.alpha = 1;
    this.animation.play('confirm', true);
  }

  confirm(callback) {
    if (this.confirming) return;
    this.confirming = true;
    Haptics.menu(25);
    SoundEffects.play(this.sound);
    this.playConfirm();
    this.animation.onFinish = (name) => {
      if (name !== 'confirm') return;
      this.confirming = false;
      this.animation.play('idle');
      callback();
    };
  }

  handle(callback) {
    if (!this.enabled || this.confirming || !this.tapped) return false;
    this.confirm(callback);
    return true;
  }

  update(elapsed) {
    super.update(elapsed);
    this.tweens.update(elapsed);
    if (!this.enabled || this.confirming) return;
    const touching = Input.touch && Input.isTouching(this);
    if (touching && !this.held) this.hold();
    else if (!touching && this.held) this.release();
  }

  draw(renderer, camera) {
    if (Input.touch || this.confirming) super.draw(renderer, camera);
  }
}
