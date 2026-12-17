import { Assets } from './Assets.js';
import { Frames } from './Frames.js';
import { Sprite } from './Sprite.js';

const SYMBOLS = {
  '&': '-andpersand-',
  "'": '-apostraphie-',
  '\\': '-back slash-',
  ',': '-comma-',
  '-': '-dash-',
  '"': '-end quote-',
  '!': '-exclamation point-',
  '/': '-forward slash-',
  '>': '-greater than-',
  '<': '-less than-',
  '*': '-multiply x-',
  '.': '-period-',
  '?': '-question mark-',
  '←': '-left arrow-',
  '→': '-right arrow-',
  '↑': '-up arrow-',
  '↓': '-down arrow-'
};

export class AtlasText {
  constructor(x, y, text, font = 'bold') {
    this.x = x;
    this.y = y;
    this.alpha = 1;
    this.visible = true;
    this.zIndex = 0;
    this.scale = { x: 1, y: 1 };
    this.sheet = Assets.get(`frames:preload/images/fonts/${font}.png`);
    this.font = font;
    this.maxHeight = this.sheet.frames.reduce((height, frame) => Math.max(height, frame.h), 0);
    this.letters = [];
    this.text = text;
  }

  static preload() {
    return Promise.all([Frames.sparrow('preload/images/fonts/bold.png', true), Frames.sparrow('preload/images/fonts/default.png', true), Frames.sparrow('preload/images/fonts/freeplay-clear.png', true)]);
  }

  get text() {
    return this.value;
  }

  set text(value) {
    if (value === this.value) return;
    this.value = value;
    this.letters = [];
    let x = 0;
    let y = 0;
    this.width = 0;
    for (const letter of this.font === 'bold' ? value.toUpperCase() : value) {
      if (letter === ' ') {
        x += 40;
        continue;
      }
      if (letter === '\n') {
        x = 0;
        y += this.maxHeight;
        continue;
      }
      const sprite = new Sprite();
      sprite.sheet = this.sheet;
      if (!sprite.animation.addByPrefix('anim', SYMBOLS[letter] ?? letter, { looped: true })) continue;
      sprite.animation.play('anim');
      sprite.updateHitbox();
      this.letters.push({ sprite, x, y: y + this.maxHeight - sprite.height });
      x += sprite.width;
      this.width = Math.max(this.width, x);
    }
    this.height = y + this.maxHeight;
  }

  overlaps(point) {
    return this.visible && point.x >= this.x - 20 && point.x <= this.x + this.width + 20 && point.y >= this.y - 10 && point.y <= this.y + this.height + 10;
  }

  screenCenter() {
    this.x = (1280 - this.width) / 2;
    return this;
  }

  update(elapsed) {
    for (const letter of this.letters) letter.sprite.update(elapsed);
  }

  draw(renderer, camera) {
    if (!this.visible || this.alpha <= 0) return;
    for (const { sprite, x, y } of this.letters) {
      sprite.x = this.x + x;
      sprite.y = this.y + y;
      sprite.alpha = this.alpha;
      sprite.draw(renderer, camera);
    }
  }
}

const GUTTER = 2;
const METRICS = { VCR: { ascent: 1800 / 2048, height: 2000 / 2048 }, 'Pixel Arial 11 Bold': { ascent: 1.125, height: 1.375 } };
const CROSS = [[0, -1], [-1, 0], [1, 0], [0, 1]];
const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

const measure = document.createElement('canvas').getContext('2d');

export class Text {
  constructor(x, y, text, size = 32, options = {}) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.font = options.font ?? 'VCR';
    this.weight = options.weight ?? '';
    this.color = options.color ?? '#ffffff';
    this.border = options.border ?? null;
    this.borderSize = options.borderSize ?? 1;
    this.ring = options.stroke ? CROSS : RING;
    this.shadow = options.shadow ?? null;
    this.metrics = METRICS[this.font] ?? null;
    this.align = options.align ?? 'left';
    this.lineHeight = options.lineHeight ?? this.metrics?.height ?? 1;
    this.spacing = options.spacing ?? 0;
    this.alpha = 1;
    this.angle = 0;
    this.visible = true;
    this.zIndex = 0;
    this.scroll = { x: options.scroll ?? 0, y: options.scroll ?? 0 };
    this.text = String(text);
  }

  get css() {
    return `${this.weight} ${this.size}px "${this.font}", monospace`.trim();
  }

  get width() {
    measure.font = this.css;
    return Math.max(...this.text.split('\n').map((line) => measure.measureText(line).width + this.spacing * line.length));
  }

  wrap(text, limit) {
    measure.font = this.css;
    const lines = [];
    for (const word of text.split(' ')) {
      const candidate = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && measure.measureText(candidate).width <= limit) lines[lines.length - 1] = candidate;
      else lines.push(word);
    }
    return lines.join('\n');
  }

  get height() {
    return this.text.split('\n').length * this.size * this.lineHeight + (this.metrics ? GUTTER * 2 : 0);
  }

  overlaps(point) {
    const width = this.width;
    const left = this.align === 'right' ? this.x - width : this.align === 'center' ? this.x - width / 2 : this.x;
    return this.visible && point.x >= left - 16 && point.x <= left + width + 16 && point.y >= this.y - 10 && point.y <= this.y + this.height + 10;
  }

  update() {}

  draw(renderer, camera) {
    if (!this.visible || this.alpha <= 0 || !this.text) return;
    const base = camera.matrix;
    const x = this.x - camera.scroll.x * this.scroll.x;
    const y = this.y - camera.scroll.y * this.scroll.y;
    const radians = (this.angle * Math.PI) / 180;
    const cos = Math.cos(radians) * base[0];
    const sin = Math.sin(radians) * base[0];
    const matrix = [cos, sin, -sin, cos, base[0] * x + base[4], base[3] * y + base[5]];
    renderer.raster(this.rasterKey, () => this.bounds, matrix, this.alpha, null, (target) => this.paint(target));
  }

  get rasterKey() {
    return `${this.css}|${this.color}|${this.border}|${this.borderSize}|${this.ring.length}|${this.shadow}|${this.align}|${this.spacing}|${this.lineHeight}|${this.text}`;
  }

  get bounds() {
    const { width } = this;
    const pad = this.size * 0.3 + (this.border ? this.borderSize : 0);
    const left = this.align === 'right' ? -width : this.align === 'center' ? -width / 2 : 0;
    return { x: left - pad, y: -pad, width: width + pad * 2, height: this.height + pad * 2 };
  }

  paint(target) {
    target.font = this.css;
    target.textAlign = this.align;
    target.textBaseline = this.metrics ? 'alphabetic' : 'top';
    if ('letterSpacing' in target) target.letterSpacing = `${this.spacing}px`;
    const left = this.metrics ? { left: GUTTER, right: -GUTTER, center: 0 }[this.align] : 0;
    const top = this.metrics ? GUTTER + this.metrics.ascent * this.size : 0;
    const write = (color, x, y) => {
      target.fillStyle = color;
      this.text.split('\n').forEach((line, index) => target.fillText(line, left + x, top + y + index * this.size * this.lineHeight));
    };
    if (this.shadow) write(this.shadow, GUTTER, GUTTER);
    if (this.border) {
      for (let distance = 1; distance <= this.borderSize; distance++) {
        for (const [x, y] of this.ring) write(this.border, x * distance, y * distance);
      }
    }
    write(this.color, 0, 0);
  }
}
