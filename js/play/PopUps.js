import { HEIGHT, WIDTH } from '../config.js';
import { stepped } from '../engine/Ease.js';
import { randomFloat, randomInt } from '../engine/MathUtil.js';
import { Group } from '../engine/Sprite.js';

export class PopUps extends Group {
  constructor(style, conductor, tweens) {
    super();
    this.style = style;
    this.conductor = conductor;
    this.tweens = tweens;
    this.shift = [0, 0];
  }

  fade(sprite, startDelay) {
    sprite.x += this.shift[0];
    sprite.y += this.shift[1];
    this.add(sprite);
    this.tweens.tween(sprite, { alpha: 0 }, 0.2, {
      startDelay,
      ease: this.style.isPixel ? stepped(2) : undefined,
      onComplete: () => this.remove(sprite)
    });
  }

  rating(name) {
    const sprite = this.style.judgement(name);
    sprite.x = WIDTH * 0.474 - sprite.width / 2;
    sprite.y = HEIGHT * 0.45 - 60 - sprite.height / 2;
    sprite.acceleration.y = 550;
    sprite.velocity.y = -randomInt(140, 175);
    sprite.velocity.x = -randomInt(0, 10);
    this.fade(sprite, this.conductor.beatLength * 0.001);
  }

  combo(count) {
    const digits = String(count).padStart(3, '0').split('').reverse();
    digits.forEach((digit, index) => {
      const sprite = this.style.digit(digit);
      sprite.x = WIDTH * 0.507 - 36 * (index + 1) - 65;
      sprite.y = HEIGHT * 0.44;
      sprite.acceleration.y = randomInt(250, 300);
      sprite.velocity.y = -randomInt(130, 150);
      sprite.velocity.x = randomFloat(-5, 5);
      this.fade(sprite, this.conductor.beatLength * 0.002);
    });
  }
}
