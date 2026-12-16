import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { Ease } from '../../engine/Ease.js';
import { Frames } from '../../engine/Frames.js';
import { translate } from '../../engine/Matrix.js';
import { Sprite } from '../../engine/Sprite.js';
import { BackingCardBase, glow } from './BackingCard.js';
import { cardShape, clipped, ROOT } from './shared.js';

const FOLDER = 'backingCards/pico/';
const CONFIRM = `${ROOT}${FOLDER}pico-confirm`;
const SHEETS = ['lowerLoop', 'middleLoop', 'topLoop', 'blueBar', 'glow'];
const COLOR = 0x98a2f3;
const FLASHES = ['backplate flat blue', 'pink back', 'black flash', 'white flash', 'blue flash', 'blue flash 2', 'pink flash'];
const WEAPONS = [['uzi', 'uzi info', 0, 300], ['sniper', 'sniper info', 500, 700], ['rifle', 'rifle info', 700, 1300], ['rocket launcher', 'rocket launcher info', 1450, 2000]];
const LIGHTS = [[0, 10, 1, 0.541], [10, 3, 0.2, 0.41], [14, 3, 0.16, 0.42], [18, 3, 0.17, 0.39], [21, 3, 0.16, 0.39], [24, 3, 0.15, 0.5]];

class Loop extends Sprite {
  constructor(name, y, speed, gap, lift) {
    super(0, y);
    this.setSheet(Assets.get(`frames:${ROOT}${FOLDER}${name}.png`));
    this.speed = speed;
    this.gap = gap;
    this.lift = lift;
    this.scrolled = 0;
  }

  get step() {
    return this.frameWidth + this.gap;
  }

  move(elapsed, strength) {
    this.update(elapsed);
    this.scrolled += this.speed * elapsed * strength;
  }

  draw(renderer, camera) {
    const start = (((this.scrolled % this.step) + this.step) % this.step) - this.step;
    for (let x = start; x < 540; x += this.step) {
      this.x = x;
      super.draw(renderer, camera);
    }
  }
}

export class PicoCard extends BackingCardBase {
  constructor(tweens) {
    super(tweens, COLOR);
    this.back = new Loop('lowerLoop', 200, 110, 20, -50);
    this.back.flipX = true;
    this.back.alpha = 0.39;
    this.lower = new Loop('lowerLoop', 406, -110, 20, -60);
    this.top = new Loop('topLoop', 80, -220, 20, -90);
    for (const [name, prefix] of WEAPONS) this.top.animation.addByPrefix(name, prefix);
    this.top.animation.addByPrefix('base', 'base');
    this.top.animation.play('base');
    this.middle = new Loop('middleLoop', 346, 220, 15, -80);
    this.bar = new Sprite(0, 239).setSheet(Assets.get(`frames:${ROOT}${FOLDER}blueBar.png`));
    this.bar.blend = 'multiply';
    this.bar.alpha = 0.4;
    this.beatDark = glow(`${FOLDER}glow`, -300, 330, 'multiply');
    this.beatGlow = glow(`${FOLDER}glow`, -300, 330);
    this.strength = { value: 1 };
    this.flashImage = new Sprite(-120, 55).setAtlas(Assets.get(`atlas:${CONFIRM}`));
    const { atlas } = this.flashImage;
    this.flashBounds = atlas.timeline.bounds;
    for (const name of FLASHES) atlas.scaleSymbol(name, 2, 100);
    this.flashImage.animation.addTimeline('confirm');
    this.flashImage.visible = false;
  }

  static load() {
    return Promise.all([AnimateAtlas.load(CONFIRM, true), ...SHEETS.map((name) => Frames.auto(`${ROOT}${FOLDER}${name}.png`, true))]);
  }

  enterCharSelect() {
    this.tweens.tween(this.strength, { value: 0 }, 0.8, { ease: Ease.sineIn });
  }

  pulse() {
    this.beatGlow.alpha = 1;
    this.beatDark.alpha = 0;
    this.tweens.tween(this.beatGlow, { alpha: 0 }, 16 / 24, { ease: Ease.quartOut });
    this.tweens.tween(this.beatDark, { alpha: 1 }, 18 / 24, { ease: Ease.quartOut });
  }

  confirm() {
    this.flashImage.visible = true;
    this.flashImage.animation.play('confirm', true);
  }

  lightUp(light) {
    this.tweens.cancel(light);
    for (const [start, length, from, to] of LIGHTS) {
      this.tweens.timer(start / 24, () => {
        this.tweens.cancel(light);
        light.value = from;
        this.tweens.tween(light, { value: to }, length / 24, { ease: Ease.expoOut });
      });
    }
  }

  update(elapsed) {
    for (const loop of [this.back, this.lower, this.top, this.middle]) loop.move(elapsed, this.strength.value);
    this.flashImage.update(elapsed);
    if (!this.top.animation.finished) return;
    const progress = Math.abs(this.top.scrolled % this.top.step);
    const weapon = WEAPONS.find(([name, , from, to]) => progress >= from && progress <= to && this.top.animation.name !== name);
    if (weapon) this.top.animation.play(weapon[0], true);
  }

  draw(renderer, camera, lift) {
    this.card.draw(renderer, lift(-100));
    clipped(renderer, camera, cardShape(), () => {
      if (this.active) {
        this.back.draw(renderer, lift(this.back.lift));
        this.lower.draw(renderer, lift(this.lower.lift));
        this.bar.draw(renderer, lift(-70));
        this.top.draw(renderer, lift(this.top.lift));
        this.middle.draw(renderer, lift(this.middle.lift));
        this.beatDark.draw(renderer, camera);
        this.beatGlow.draw(renderer, camera);
      }
      if (this.flashImage.visible) {
        const { x, y, animation, atlas } = this.flashImage;
        atlas.timeline.draw(renderer, animation.frameIndex, translate(camera.matrix, x - this.flashBounds.x, y - this.flashBounds.y));
      }
    });
    this.cardGlow.draw(renderer, camera);
  }
}
