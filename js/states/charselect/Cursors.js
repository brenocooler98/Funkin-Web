import { Assets, Paths } from '../../engine/Assets.js';
import { smoothLerp } from '../../engine/MathUtil.js';
import { Sprite } from '../../engine/Sprite.js';
import { mixColor } from '../freeplay/shared.js';

const PULSE = 0.2;

const build = (key) => new Sprite().setImage(Paths.image(`charSelect/${key}`)).setScroll(0);

export class Cursors {
  constructor() {
    this.alpha = 1;
    this.time = 0;
    this.dark = build('charSelector');
    this.light = build('charSelector');
    this.main = build('charSelector');
    this.dark.color = 0x3c74f7;
    this.light.color = 0x3ebbff;
    this.dark.blend = this.light.blend = 'screen';
    this.confirmed = build('charSelectorConfirm');
    this.confirmed.animation.addByPrefix('idle', 'cursor ACCEPTED instance 1', { looped: true });
    this.denied = build('charSelectorDenied');
    this.denied.animation.addByPrefix('idle', 'cursor DENIED instance 1');
    this.denied.animation.onFinish = () => (this.denied.visible = false);
    this.confirmed.visible = this.denied.visible = false;
  }

  get trail() {
    return [this.dark, this.light, this.main];
  }

  confirm() {
    this.confirmed.visible = true;
    this.confirmed.animation.play('idle', true);
    for (const cursor of this.trail) cursor.visible = false;
  }

  unconfirm() {
    this.confirmed.visible = false;
    for (const cursor of this.trail) cursor.visible = true;
  }

  deny() {
    this.denied.visible = true;
    this.denied.animation.play('idle', true);
  }

  resetDeny() {
    this.denied.visible = false;
  }

  snap(point) {
    for (const cursor of this.trail) Object.assign(cursor, point);
  }

  update(elapsed, target) {
    this.time += elapsed;
    const phase = (this.time / PULSE) % 2;
    this.main.color = mixColor(0xffff00, 0xffcc00, phase < 1 ? phase : 2 - phase);
    for (const axis of ['x', 'y']) {
      const value = smoothLerp(this.main[axis], target[axis], elapsed, 0.1);
      this.main[axis] = Math.abs(value - target[axis]) < 1 ? target[axis] : value;
      this.light[axis] = smoothLerp(this.light[axis], this.main[axis], elapsed, 0.202);
      this.dark[axis] = smoothLerp(this.dark[axis], target[axis], elapsed, 0.404);
    }
    for (const cursor of [this.confirmed, this.denied]) {
      cursor.x = this.main.x - 2;
      cursor.y = this.main.y - 4;
      cursor.update(elapsed);
    }
  }

  draw(renderer, camera) {
    for (const cursor of [...this.trail, this.confirmed, this.denied]) {
      cursor.alpha = this.alpha;
      cursor.draw(renderer, camera);
    }
  }
}

export const CURSOR_FILES = ['charSelector', 'charSelectorConfirm', 'charSelectorDenied'];

export const cursorSize = () => Assets.get(Paths.image('charSelect/charSelector')) ?? { width: 0, height: 0 };
