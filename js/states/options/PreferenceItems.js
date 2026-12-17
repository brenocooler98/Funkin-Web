import { Assets } from '../../engine/Assets.js';
import { Input } from '../../engine/Input.js';
import { clamp, wrap } from '../../engine/MathUtil.js';
import { Sprite } from '../../engine/Sprite.js';
import { AtlasText } from '../../engine/Text.js';
import { MenuItem } from './MenuList.js';

export const CHECKBOX = 'preload/images/checkboxThingie.png';

const HOLD_DELAY = 0.3;
const CHANGE_RATE = 0.08;
const DRAG_DISTANCE = 90;

function dragDirection() {
  for (const pointer of Input.pointers.values()) {
    const x = pointer.current.x - pointer.start.x;
    const y = pointer.current.y - pointer.start.y;
    if (Math.abs(x) > DRAG_DISTANCE && Math.abs(x) > Math.abs(y) * 2) return Math.sign(x);
  }
  return 0;
}

class PreferenceItem extends MenuItem {
  constructor(y, name, description, callback) {
    super(0, y, name, callback, { instant: true });
    this.description = description;
  }

  get indent() {
    return 0;
  }

  place() {
    this.x = this.indent + (this.selected ? 150 : 120);
  }

  overlaps(point) {
    return point.x >= 0 && point.x <= this.x + this.width + 20 && point.y >= this.y - 20 && point.y <= this.y + 90;
  }
}

export class CheckboxItem extends PreferenceItem {
  constructor(y, name, description, value, onChange) {
    super(y, name, description, () => {
      this.set(!this.value);
      onChange(this.value);
    });
    this.box = new Sprite(0, y - 30);
    this.box.setSheet(Assets.get(`frames:${CHECKBOX}`));
    this.box.animation.addByPrefix('static', 'Check Box unselected');
    this.box.animation.addByPrefix('checked', 'Check Box selecting animation');
    this.box.animation.play('static');
    this.box.setScale(0.7);
    this.box.updateHitbox();
    this.set(value);
  }

  set(value) {
    this.value = value;
    this.box.animation.play(value ? 'checked' : 'static', value);
    this.box.offset.x = value ? 17 : 0;
    this.box.offset.y = value ? 70 : 0;
  }

  update(elapsed) {
    super.update(elapsed);
    this.box.update(elapsed);
    this.place();
  }

  draw(renderer, camera) {
    super.draw(renderer, camera);
    this.box.draw(renderer, camera);
  }
}

class ValueItem extends PreferenceItem {
  constructor(y, name, description) {
    super(y, name, description, () => this.advance());
    this.valueText = new AtlasText(15, y, '', 'default');
  }

  get indent() {
    return this.valueText.width - 75;
  }

  advance() {}

  change() {}

  update(elapsed) {
    super.update(elapsed);
    this.change(elapsed);
    this.valueText.text = this.formatted;
    this.valueText.update(elapsed);
    this.place();
  }

  draw(renderer, camera) {
    super.draw(renderer, camera);
    this.valueText.draw(renderer, camera);
  }
}

export class NumberItem extends ValueItem {
  constructor(y, name, description, { read, write, min, max, step, precision = 0, format = String }) {
    super(y, name, description);
    Object.assign(this, { read, write, min, max, step, precision, format });
    this.enabled = true;
    this.delay = HOLD_DELAY;
    this.rate = 0;
    this.valueText.text = this.formatted;
  }

  get formatted() {
    return this.format(this.read().toFixed(this.precision).replace(/\.0+$/, ''));
  }

  shift(direction) {
    const next = clamp(this.read() + this.step * direction, this.min, this.max);
    this.write(Number(next.toFixed(this.precision)));
  }

  change(elapsed) {
    if (!this.selected || !this.enabled) return;
    const pressed = Input.horizontal();
    if (pressed) {
      this.delay = HOLD_DELAY;
      this.rate = 0;
      this.shift(Math.sign(pressed));
      return;
    }
    const held = (Input.isHeld('uiRight') ? 1 : 0) - (Input.isHeld('uiLeft') ? 1 : 0) || dragDirection();
    if (!held) {
      this.delay = HOLD_DELAY;
      return;
    }
    this.delay -= elapsed;
    if (this.delay > 0) return;
    this.rate -= elapsed;
    if (this.rate > 0) return;
    this.rate = CHANGE_RATE;
    this.shift(held);
  }
}

export class EnumItem extends ValueItem {
  constructor(y, name, description, values, read, write) {
    super(y, name, description);
    Object.assign(this, { values, read, write });
    this.valueText.text = this.formatted;
  }

  get formatted() {
    return this.read();
  }

  advance(direction = 1) {
    this.write(this.values[wrap(this.values.indexOf(this.read()) + direction, this.values.length)]);
  }

  change() {
    const direction = this.selected ? Math.sign(Input.horizontal()) : 0;
    if (direction) this.advance(direction);
  }
}
