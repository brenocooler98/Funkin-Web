import { Assets, Paths } from '../../engine/Assets.js';
import { Sprite } from '../../engine/Sprite.js';
import { iconPath } from '../freeplay/Capsule.js';
import { WHITE_TINT } from '../freeplay/shared.js';

const LEFT = 450;
const TOP = 120;
const SPACING = { x: 107, y: 127 };
const HITBOX = 86;
const OUTLINE = 2.6;
const SHADOW = 9;
const BLACK_TINT = Object.freeze({ r: 0, g: 0, b: 0, a: 1, ro: 0, go: 0, bo: 0 });
const LOCK_COLORS = [0x31f2a5, 0x20eccd, 0x24d9e8, 0x20eccd, 0x20c8d4, 0x209bdd, 0x209bdd, 0x2362c9, 0x243fb9];
const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

export const LOCK = 'charSelect/lock';

class Lock extends Sprite {
  constructor(index) {
    super();
    this.setAtlas(Assets.get(`atlas:${Paths.atlasFolder(LOCK)}`));
    for (const name of ['idle', 'selected', 'clicked']) this.animation.addFromAtlas(name, name);
    this.animation.play('idle');
    this.offset.x = 230;
    this.offset.y = 110;
    const color = LOCK_COLORS[index];
    this.paint = { r: 0, g: 0, b: 0, a: 1, ro: (color >> 16) & 255, go: (color >> 8) & 255, bo: color & 255 };
    this.setScroll(0);
  }

  setSelected(selected) {
    if (!selected) this.animation.play('idle');
    else if (this.animation.name === 'idle') this.animation.play('selected');
  }

  click() {
    this.animation.play('clicked', true);
  }

  draw(renderer, camera) {
    this.atlas.paintLayer('color', this.paint);
    super.draw(renderer, camera);
  }
}

class Icon extends Sprite {
  constructor(character) {
    super();
    this.setSheet(Assets.get(`frames:${iconPath(character)}`));
    this.animation.addByPrefix('idle', 'idle0', { frameRate: 10, looped: true });
    this.animation.addByPrefix('confirm', 'confirm0', { frameRate: 10 });
    this.animation.addByPrefix('confirm-hold', 'confirm-hold0', { frameRate: 10, looped: true });
    this.animation.onFinish = (name) => {
      if (name === 'confirm') this.animation.play(this.animation.reversed ? 'idle' : 'confirm-hold');
    };
    this.animation.play('idle');
    this.setGraphicSize(128, 128);
    this.updateHitbox();
    this.smooth = false;
    this.selected = false;
    this.setScroll(0);
  }

  setSelected(selected) {
    this.selected = selected;
    this.setScale(selected ? 2.6 : 2);
  }

  click() {
    this.animation.play('confirm');
  }

  release() {
    if (this.animation.name !== 'idle') this.animation.play('confirm', true, true);
  }

  draw(renderer, camera) {
    if (this.selected) {
      const { x, y, tint } = this;
      const copy = (left, top, color) => {
        this.x = x + left;
        this.y = y + top;
        this.tint = color;
        super.draw(renderer, camera);
      };
      for (const [left, top] of RING) copy(left * OUTLINE + SHADOW, top * OUTLINE + SHADOW, BLACK_TINT);
      for (const [left, top] of RING) copy(left * OUTLINE, top * OUTLINE, WHITE_TINT);
      copy(0, 0, tint);
    }
    super.draw(renderer, camera);
  }
}

export class Grid {
  constructor(characters) {
    this.members = Array.from({ length: 9 }, (_, index) => (characters.has(index) ? new Icon(characters.get(index)) : new Lock(index)));
    this.shift = { y: 0 };
    this.selected = -1;
  }

  indexAt(point) {
    return this.members.findIndex((_, index) => {
      const x = LEFT + (index % 3) * SPACING.x + 20;
      const y = TOP + Math.floor(index / 3) * SPACING.y + 20;
      return point.x >= x && point.x <= x + HITBOX && point.y >= y && point.y <= y + HITBOX;
    });
  }

  select(index) {
    if (this.selected === index) return;
    this.selected = index;
    this.members.forEach((member, position) => member.setSelected(position === index));
  }

  get current() {
    return this.members[this.selected];
  }

  update(elapsed) {
    this.members.forEach((member, index) => {
      member.x = LEFT + (index % 3) * SPACING.x;
      member.y = TOP + Math.floor(index / 3) * SPACING.y + this.shift.y;
      member.update(elapsed);
    });
  }

  draw(renderer, camera) {
    this.members.forEach((member, index) => {
      if (index !== this.selected) member.draw(renderer, camera);
    });
    this.current?.draw(renderer, camera);
  }
}
