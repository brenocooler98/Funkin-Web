import { Haptics } from '../../engine/Haptics.js';
import { Input } from '../../engine/Input.js';
import { wrap } from '../../engine/MathUtil.js';
import { SoundEffects } from '../../engine/Sound.js';
import { AtlasText } from '../../engine/Text.js';

const FLICKER_TIME = 1;
const FLICKER_RATE = 0.06;

export class MenuItem {
  constructor(x, y, name, callback = null, { font = 'bold', instant = false } = {}) {
    this.name = name;
    this.label = new AtlasText(x, y, name, font);
    this.callback = callback;
    this.instant = instant;
    this.selected = false;
    this.label.alpha = 0.6;
  }

  get x() {
    return this.label.x;
  }

  set x(value) {
    this.label.x = value;
  }

  get y() {
    return this.label.y;
  }

  set y(value) {
    this.label.y = value;
  }

  get width() {
    return this.label.width;
  }

  center() {
    this.label.screenCenter();
    return this;
  }

  setSelected(selected) {
    this.selected = selected;
    this.label.alpha = selected ? 1 : 0.6;
  }

  overlaps(point) {
    return this.label.overlaps(point);
  }

  update(elapsed) {
    this.label.update(elapsed);
  }

  draw(renderer, camera) {
    this.label.draw(renderer, camera);
  }
}

export class MenuList {
  constructor(camera, { columns = 1, horizontal = false } = {}) {
    this.camera = camera;
    this.columns = columns;
    this.horizontal = horizontal;
    this.items = [];
    this.index = 0;
    this.enabled = true;
    this.busy = false;
    this.flicker = null;
    this.onChange = null;
  }

  add(item) {
    this.items.push(item);
    item.setSelected(this.items.length - 1 === this.index);
    return item;
  }

  get selected() {
    return this.items[this.index];
  }

  select(index, silent = false) {
    if (index !== this.index && !silent) {
      SoundEffects.play('scrollMenu', 0.4);
      Haptics.menu();
    }
    this.selected.setSelected(false);
    this.index = index;
    this.selected.setSelected(true);
    this.onChange?.(this.selected);
  }

  navigate() {
    const vertical = Input.vertical();
    const horizontal = Input.horizontal();
    if (this.horizontal) return horizontal ? wrap(this.index + horizontal, this.items.length) : this.index;
    if (this.columns === 1) return vertical ? wrap(this.index + vertical, this.items.length) : this.index;
    const rows = Math.ceil(this.items.length / this.columns);
    const row = wrap(Math.floor(this.index / this.columns) + vertical, rows);
    const column = wrap((this.index % this.columns) + horizontal, this.columns);
    return row * this.columns + column;
  }

  accept() {
    const item = this.selected;
    if (!item.callback) return;
    if (item.instant) {
      item.callback();
      return;
    }
    this.busy = true;
    SoundEffects.play('confirmMenu');
    this.flicker = { item, time: 0 };
  }

  updateFlicker(elapsed) {
    const { flicker } = this;
    flicker.time += elapsed;
    flicker.item.label.visible = Math.floor(flicker.time / FLICKER_RATE) % 2 === 1;
    if (flicker.time < FLICKER_TIME) return;
    flicker.item.label.visible = true;
    this.flicker = null;
    this.busy = false;
    flicker.item.callback();
  }

  updateInput() {
    const next = this.navigate();
    if (next !== this.index) this.select(next);
    for (const tap of Input.taps) {
      const point = this.camera.toWorld ? this.camera.toWorld(tap) : tap;
      const index = this.items.findIndex((item) => item.overlaps(point));
      if (index < 0) continue;
      if (index === this.index || !Input.touch) {
        this.select(index, index === this.index);
        this.accept();
      } else {
        this.select(index);
      }
      return;
    }
    if (Input.justPressed('accept')) this.accept();
  }

  update(elapsed) {
    for (const item of this.items) item.update(elapsed);
    if (this.flicker) this.updateFlicker(elapsed);
    else if (this.enabled && !this.busy) this.updateInput();
  }

  draw(renderer) {
    for (const item of this.items) item.draw(renderer, this.camera);
  }
}
