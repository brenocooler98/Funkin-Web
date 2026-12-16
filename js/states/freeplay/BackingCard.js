import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { Ease } from '../../engine/Ease.js';
import { multiply } from '../../engine/Matrix.js';
import { Sprite } from '../../engine/Sprite.js';
import { Text } from '../../engine/Text.js';
import { cardShape, clipped, mixColor, ROOT, sheetOf } from './shared.js';

const YEAH = `${ROOT}backing-text-yeah`;
const PINK = 0xffd4e9;
const YELLOW = 0xffd863;
const BEATS = [1, 2, 4, 8];

export const CARD_SHEETS = ['pinkBack', 'cardGlow', 'confirmGlow', 'confirmGlow2', 'glowingText', 'beatglow'];

class Scroller {
  constructor(y, text, size, color, speed, bold) {
    this.speed = speed;
    this.label = new Text(0, y, text, size, { font: '5by7', color, weight: bold ? 'bold' : '' });
    this.offset = 0;
    this.step = this.label.width + 20;
  }

  update(elapsed) {
    this.offset = (this.offset - this.speed * elapsed * 60) % this.step;
  }

  draw(renderer, camera) {
    for (let x = this.offset - this.step; x < 540; x += this.step) {
      this.label.x = x;
      this.label.draw(renderer, camera);
    }
  }
}

export function glow(name, x, y, blend = 'add') {
  const sprite = new Sprite(x, y);
  sprite.setSheet(sheetOf(name));
  sprite.blend = blend;
  sprite.alpha = 0;
  return sprite;
}

export class BackingCardBase {
  constructor(tweens, color) {
    this.tweens = tweens;
    this.color = color;
    this.active = false;
    this.card = new Sprite();
    this.card.setSheet(sheetOf('pinkBack'));
    this.card.x = -this.card.width;
    this.card.color = PINK;
    this.cardGlow = glow('cardGlow', -30, -30);
  }

  slideIn() {
    this.tweens.tween(this.card, { x: 0 }, 0.6, { ease: Ease.quartOut });
  }

  flash(duration) {
    const { cardGlow } = this;
    cardGlow.alpha = 1;
    cardGlow.setScale(1);
    this.tweens.tween(cardGlow, { alpha: 0 }, duration, { ease: Ease.sineOut });
    this.tweens.tween(cardGlow.scale, { x: 1.2, y: 1.2 }, duration, { ease: Ease.sineOut });
  }

  fadeColor(from, to, duration) {
    this.tweens.num(0, 1, duration, { ease: Ease.quadOut }, (amount) => (this.card.color = mixColor(from, to, amount)));
  }

  introDone() {
    this.tweens.cancel(this.card);
    this.card.x = 0;
    this.card.color = this.color;
    this.active = true;
    this.flash(0.45);
  }

  beatHit(beat, bpm) {
    if (!this.active || beat % (BEATS[Math.floor(bpm / 140)] ?? 8)) return;
    this.tweens.cancel(this.beatGlow);
    this.tweens.cancel(this.beatDark);
    this.pulse();
  }

  enterCharSelect() {}

  lightUp(light) {
    light.value = 0.659;
    this.tweens.cancel(light);
    this.tweens.tween(light, { value: 0.392 }, 0.33, {
      onComplete: () => {
        light.value = 0.804;
        this.tweens.tween(light, { value: 0.333 }, 2, { ease: Ease.expoOut });
      }
    });
  }

  disappear() {
    this.active = false;
    this.fadeColor(this.color, 0xffd0d5, 0.25);
    this.flash(0.25);
    this.tweens.cancel(this.card);
    this.tweens.tween(this.card, { x: -this.card.width }, 0.4, { ease: Ease.expoIn });
  }
}

export class BackingCard extends BackingCardBase {
  constructor(tweens) {
    super(tweens, YELLOW);
    this.scrollers = [
      new Scroller(160, 'HOT BLOODED IN MORE WAYS THAN ONE', 43, '#fff383', 6.8, true),
      new Scroller(220, 'BOYFRIEND', 60, '#ff9963', -3.8, false),
      new Scroller(285, 'PROTECT YO NUTS', 43, '#ffffff', 3.5, true),
      new Scroller(335, 'BOYFRIEND', 60, '#ff9963', -3.8, false),
      new Scroller(397, 'HOT BLOODED IN MORE WAYS THAN ONE', 43, '#fff383', 6.8, true),
      new Scroller(450, 'BOYFRIEND', 60, '#fea400', -3.8, false)
    ];
    this.confirmGlow = glow('confirmGlow', -30, 240);
    this.confirmGlow2 = glow('confirmGlow2', -30, 240, null);
    this.textGlow = glow('glowingText', -8, 115);
    this.beatDark = glow('beatglow', -300, 330, 'multiply');
    this.beatGlow = glow('beatglow', -300, 330);
    this.yeah = new Sprite(-320, 120);
    this.yeah.setAtlas(Assets.get(`atlas:${YEAH}`));
    const { atlas } = this.yeah;
    this.yeah.animation.register('yeah', { timeline: atlas.timeline, atlas }, Array.from({ length: atlas.timeline.frameCount }, (_, index) => index));
    this.yeah.visible = false;
  }

  static load() {
    return AnimateAtlas.load(YEAH, true);
  }

  pulse() {
    this.beatGlow.alpha = 0.8;
    this.beatDark.alpha = 0;
    this.tweens.tween(this.beatGlow, { alpha: 0 }, 16 / 24, { ease: Ease.quartOut });
    this.tweens.tween(this.beatDark, { alpha: 0.6 }, 18 / 24, { ease: Ease.quartOut });
  }

  confirm() {
    this.active = false;
    this.fadeColor(0xffd0d5, 0x171831, 0.33);
    this.yeah.visible = true;
    this.yeah.animation.play('yeah', true);
    this.tweens.tween(this.confirmGlow2, { alpha: 0.5 }, 0.33, {
      ease: Ease.quadOut,
      onComplete: () => {
        this.confirmGlow2.alpha = 0.6;
        this.confirmGlow.alpha = 1;
        this.textGlow.alpha = 1;
        this.tweens.tween(this.textGlow, { alpha: 0.4 }, 0.5);
        this.tweens.tween(this.confirmGlow, { alpha: 0 }, 0.5);
      }
    });
  }

  update(elapsed) {
    for (const scroller of this.scrollers) scroller.update(elapsed);
    this.yeah.update(elapsed);
  }

  draw(renderer, camera, lift) {
    this.card.draw(renderer, lift(-100));
    for (const member of [this.confirmGlow2, this.confirmGlow, this.textGlow, this.yeah]) member.draw(renderer, camera);
    if (this.active) {
      clipped(renderer, camera, cardShape(), () => {
        const { matrix } = lift(-40);
        renderer.rect(multiply(matrix, [1, 0, 0, 1, 84, 440]), 524, 75, 0xfeda00);
        renderer.rect(multiply(matrix, [1, 0, 0, 1, 0, 440]), 100, 75, 0xffd400);
        for (const scroller of this.scrollers) scroller.draw(renderer, lift(-60));
        this.beatDark.draw(renderer, camera);
        this.beatGlow.draw(renderer, camera);
      });
    }
    this.cardGlow.draw(renderer, camera);
  }
}
