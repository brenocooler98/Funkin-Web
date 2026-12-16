import { Ease } from '../../engine/Ease.js';
import { Text } from '../../engine/Text.js';
import { scale, translate } from '../../engine/Matrix.js';

const SIZE = 32;
const TICK = 1 / 24;
const MOVE_DELAY = 0.6;
const MOVE_TIME = 2;
const MOVE_PAUSE = 0.3;
const FLICKERS = 19;
const OUTLINE = 2.5;
const BLUR = 10;

export class CapsuleText {
  constructor(text, glow = '#00ccff') {
    this.glow = glow;
    this.label = new Text(0, 0, text, SIZE, { font: '5by7' });
    this.limit = 290;
    this.selected = false;
    this.scroll = 0;
    this.moveTime = 0;
    this.appearTime = Infinity;
    this.flickerTime = Infinity;
    this.measure();
  }

  get text() {
    return this.label.text;
  }

  set text(value) {
    if (value === this.label.text) return;
    this.label.text = value;
    this.measure();
  }

  measure() {
    this.width = this.label.width;
    this.reset();
  }

  get tooLong() {
    return this.width > this.limit;
  }

  setLimit(limit) {
    if (this.limit === limit) return;
    this.limit = limit;
    this.reset();
  }

  select(selected) {
    if (this.selected === selected) return;
    this.selected = selected;
    this.reset();
  }

  reset() {
    this.scroll = 0;
    this.moveTime = 0;
  }

  appear() {
    this.appearTime = 0;
  }

  flicker() {
    this.reset();
    this.flickerTime = 0;
  }

  update(elapsed) {
    this.appearTime += elapsed;
    this.flickerTime += elapsed;
    if (!this.selected || !this.tooLong || this.flickerTime < Infinity) return;
    this.moveTime += elapsed;
    const time = this.moveTime - MOVE_DELAY;
    if (time <= 0) return;
    const leg = MOVE_TIME + MOVE_PAUSE;
    const phase = time % (leg * 2);
    const progress = Ease.sineInOut(Math.min(1, (phase % leg) / MOVE_TIME));
    this.scroll = (this.width - this.limit) * (phase < leg ? progress : 1 - progress);
  }

  get stretch() {
    if (this.appearTime < TICK) return [1.7, 0.2];
    if (this.appearTime < TICK * 3) return [0.4, 1.4];
    return [1, 1];
  }

  draw(renderer, camera, x, y, alpha) {
    const flickering = this.flickerTime < TICK * (FLICKERS + 1);
    const bright = flickering && Math.floor(this.flickerTime / TICK) % 2 === 1;
    const flash = bright ? '#ffffff' : '#dddddd';
    const lit = this.flickerTime < Infinity;
    const [stretchX, stretchY] = this.stretch;
    const visible = Math.min(this.width, this.limit);
    let matrix = translate(camera.matrix, x + visible / 2, y + SIZE / 2);
    matrix = translate(scale(matrix, stretchX, stretchY), -visible / 2 - this.scroll, -SIZE / 2);
    const outline = lit ? flash : this.glow;
    const shadow = this.selected ? (bright ? '#ffffff' : this.glow) : null;
    const fill = lit ? flash : '#ffffff';
    const draw = () =>
      renderer.raster(`capsule|${outline}|${fill}|${shadow}|${this.text}`, () => this.bounds, matrix, alpha, bright ? 'add' : null, (target, pixels) => {
        target.font = this.label.css;
        target.textAlign = 'left';
        target.textBaseline = 'top';
        target.lineJoin = 'round';
        target.lineWidth = OUTLINE * 2;
        target.strokeStyle = outline;
        target.fillStyle = fill;
        if (shadow) {
          target.shadowColor = shadow;
          target.shadowBlur = BLUR * pixels;
        }
        target.strokeText(this.text, 0, 0);
        target.shadowBlur = 0;
        target.shadowColor = 'transparent';
        target.fillText(this.text, 0, 0);
      });
    if (!this.tooLong) {
      draw();
      return;
    }
    const left = this.scroll - OUTLINE;
    const right = this.scroll + this.limit;
    renderer.clip(matrix, [[left, -12], [right, -12], [right, SIZE + 12], [left, SIZE + 12]], draw);
  }

  get bounds() {
    const pad = OUTLINE + BLUR * 2;
    return { x: -pad, y: -pad, width: this.width + pad * 2, height: SIZE + pad * 2 };
  }
}
