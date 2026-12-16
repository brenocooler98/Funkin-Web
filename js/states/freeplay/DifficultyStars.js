import { WIDTH } from '../../config.js';
import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { randomInt } from '../../engine/MathUtil.js';
import { Sprite } from '../../engine/Sprite.js';
import { ROOT, sheetOf } from './shared.js';

const ATLAS = `${ROOT}freeplayStars`;
const MAX_STARS = 15;
const FRAMES_PER_RATING = 100;
const FLAMES = 5;
const FLAME_DELAY = 0.25;

export class DifficultyStars {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.visible = false;
    this.stars = new Sprite(x, y);
    this.stars.setAtlas(Assets.get(`atlas:${ATLAS}`));
    const { timeline } = this.stars.atlas;
    this.stars.animation.register('stars', { timeline, atlas: this.stars.atlas }, Array.from({ length: timeline.frameCount }, (_, index) => index));
    this.flames = Array.from({ length: FLAMES }, (_, index) => {
      const flame = new Sprite(WIDTH - 367 + 29 * index, 91 + 6 * index);
      flame.setSheet(sheetOf('freeplayFlame'));
      flame.animation.addByPrefix('flame', 'fire loop full instance 1', { frameRate: randomInt(23, 25) });
      flame.animation.onFinish = () => flame.animation.play('flame', true, false, 2);
      flame.visible = false;
      flame.delay = 0;
      return flame;
    });
    this.rating = 0;
  }

  static load() {
    return Promise.all([AnimateAtlas.load(ATLAS, true), Frames.sparrow(`${ROOT}freeplayFlame.png`, true)]);
  }

  get rating() {
    return this.value;
  }

  set rating(value) {
    const next = Math.max(0, Math.min(MAX_STARS, value));
    if (next === this.value) return;
    this.value = next;
    this.start = next === 0 ? MAX_STARS * FRAMES_PER_RATING : (next - 1) * FRAMES_PER_RATING;
    this.stars.animation.play('stars', true, false, this.start);
    if (next === 0) this.stars.animation.pause();
    this.lightFlames();
  }

  show() {
    this.visible = true;
    this.lightFlames();
  }

  hide() {
    this.visible = false;
    for (const flame of this.flames) flame.visible = false;
  }

  lightFlames() {
    const count = this.visible ? Math.max(0, this.value - 10) : 0;
    let waiting = 0;
    this.flames.forEach((flame, index) => {
      if (index >= count) {
        flame.visible = false;
        flame.delay = 0;
      } else if (!flame.visible) {
        flame.delay = FLAME_DELAY * waiting++ + 0.001;
      }
    });
  }

  update(elapsed) {
    this.stars.update(elapsed);
    if (this.value > 0 && this.stars.animation.frame >= this.start + FRAMES_PER_RATING) this.stars.animation.play('stars', true, false, this.start);
    for (const flame of this.flames) {
      if (flame.delay > 0) {
        flame.delay -= elapsed;
        if (flame.delay <= 0) {
          flame.visible = true;
          flame.animation.play('flame', true);
        }
      }
      if (flame.visible) flame.update(elapsed);
    }
  }

  draw(renderer, camera, shift = 0) {
    if (!this.visible) return;
    this.flames.forEach((flame, index) => {
      flame.x = WIDTH - 367 + 29 * index + shift;
      flame.draw(renderer, camera);
    });
    this.stars.x = this.x + shift;
    this.stars.draw(renderer, camera);
  }
}
