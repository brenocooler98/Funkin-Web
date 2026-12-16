import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Input } from '../../engine/Input.js';
import { wrap } from '../../engine/MathUtil.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { greyscale, ROOT, sheetOf } from './shared.js';

const ATLAS = `${ROOT}sortedLetters`;
const FILTERS = ['#', 'fav', 'ALL', 'A-B', 'C-D', 'E-H', 'I-L', 'M-N', 'O-R', 'S', 'T', 'U-Z'];
const CENTER = 2;
const SPACING = 80;
const TICK = 1 / 24;
const SHIFTS = [-10, -22, 2, 0];

class Letter extends Sprite {
  constructor(x, y, index) {
    super(x, y);
    this.baseX = x;
    this.atlas = Assets.get(`atlas:${ATLAS}`);
    for (const filter of FILTERS) this.animation.addFromAtlas(filter, `${filter.replace('-', '')} move`, { animType: 'symbol', looped: true });
    this.setScale(index === CENTER ? 1 : 0.8);
    this.color = greyscale(1 - Math.max(Math.abs(index - CENTER) / 6, 0.01));
    this.index = index;
    this.show(index);
  }

  show(filter) {
    this.filter = filter;
    this.animation.play(FILTERS[filter], true);
    this.centerOrigin();
    if (this.index !== CENTER) this.animation.pause();
  }
}

export class LetterSort {
  constructor(x, y, callback) {
    this.x = x;
    this.y = y;
    this.callback = callback;
    this.visible = false;
    this.shiftTime = Infinity;
    this.shiftSign = 1;
    this.offset = { y: 0 };
    this.letters = [];
    this.separators = [];
    for (let index = 0; index < 5; index++) {
      this.letters.push(new Letter(x + index * SPACING, y - 10, index));
      if (index === 4) continue;
      const separator = new Sprite(x + index * SPACING + 60, y + 20);
      separator.setSheet(sheetOf('seperator'));
      separator.color = greyscale((1 - Math.max(Math.abs(index - CENTER) / 6, 0.01)) ** 2);
      separator.baseX = separator.x;
      this.separators.push(separator);
    }
    this.arrows = [-20, 380].map((left, index) => {
      const arrow = new Sprite(x + left, y + 15);
      arrow.setSheet(sheetOf('miniArrow'));
      arrow.flipX = index === 0;
      arrow.baseX = arrow.x;
      return arrow;
    });
  }

  static load() {
    return Promise.all([AnimateAtlas.load(ATLAS, true), Frames.image(`${ROOT}seperator.png`, true), Frames.image(`${ROOT}miniArrow.png`, true)]);
  }

  get filter() {
    return FILTERS[this.letters[CENTER].filter];
  }

  contains(point) {
    return point.y >= this.y - 15 && point.y <= this.y + 45 && point.x >= this.x - 18 && point.x <= this.x + 410;
  }

  change(amount) {
    for (const letter of this.letters) letter.show(wrap(letter.filter + amount, FILTERS.length));
    this.shiftTime = 0;
    this.shiftSign = Math.sign(amount);
    SoundEffects.play('scrollMenu', 0.4);
    this.callback(this.filter);
  }

  handle() {
    if (Input.justPressed('freeplayLeft')) this.change(-1);
    else if (Input.justPressed('freeplayRight')) this.change(1);
    else if ((Input.swipe === 'left' || Input.swipe === 'right') && this.contains(Input.swipeStart)) this.change(Input.swipe === 'left' ? 1 : -1);
    else {
      const point = Input.taps.find((entry) => this.contains(entry));
      if (!point) return false;
      const amount = Math.max(-2, Math.min(2, Math.floor((point.x - this.x + 10) / SPACING) - CENTER));
      if (amount) this.change(amount);
    }
    return true;
  }

  update(elapsed) {
    this.shiftTime += elapsed;
    const frame = Math.min(3, Math.floor(this.shiftTime / TICK));
    const shift = (SHIFTS[frame] || 0) * this.shiftSign;
    for (const member of [...this.letters, ...this.separators]) {
      member.x = member.baseX - shift;
      member.update(elapsed);
    }
    this.letters[0].visible = frame !== 1;
    this.arrows.forEach((arrow, index) => {
      const active = this.shiftSign < 0 ? index === 0 : index === 1;
      arrow.x = arrow.baseX - (active && frame < 2 ? 3 * this.shiftSign : 0);
    });
  }

  draw(renderer, camera) {
    if (!this.visible) return;
    for (const member of [...this.separators, ...this.arrows, ...this.letters]) {
      const { y } = member;
      member.y = y + this.offset.y;
      member.draw(renderer, camera);
      member.y = y;
    }
  }
}
