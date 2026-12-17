import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Ease } from '../engine/Ease.js';
import { Input } from '../engine/Input.js';
import { multiply } from '../engine/Matrix.js';
import { randomInt } from '../engine/MathUtil.js';
import { HIT_WINDOW } from './Scoring.js';

export const STRUMLINE_SIZE = 104;

const SPACING = STRUMLINE_SIZE + 8;
const INITIAL_OFFSET = -0.275 * STRUMLINE_SIZE;
const NUDGE = 2;
const PIXELS_PER_MS = 0.45;
const SPLASH_CAP = 6;
const CONFIRM_TIME = 0.15;

const CLASSIC = { scale: 1, spacing: 1, gap: 0, noteScale: 1, background: { x: 16, scale: 1 } };
const ARROWS_SCALE = (HEIGHT / WIDTH) * 1.95;
const ARROWS_SPACING = (HEIGHT / WIDTH) * 2.8;
const ARROWS = {
  player: {
    scale: ARROWS_SCALE,
    spacing: ARROWS_SPACING,
    gap: 35,
    noteScale: ARROWS_SCALE - (HEIGHT / WIDTH) * 0.2,
    background: { x: 116, scale: 1.84 },
    place: (height, isPixel) => ({ x: (WIDTH - SPACING * 4 * ARROWS_SPACING * ARROWS_SCALE) / 2 + 48, y: (HEIGHT - height) * 0.95 - 24 + (isPixel ? -10 : 10) })
  },
  opponent: { ...CLASSIC, scale: 0.4, mini: true, place: () => ({ x: 18, y: 7.2 }) }
};

export const usesArrows = () => Input.touch && Save.options.hitboxMode === 'Arrows';

class Receptor {
  constructor(style, direction, isPlayer, scale) {
    this.direction = direction;
    this.isPlayer = isPlayer;
    this.sprite = style.strumSprite(direction);
    this.sprite.setScale(this.sprite.scale.x * scale);
    this.timer = -1;
    this.shift = 0;
    this.alpha = 1;
    this.sprite.animation.onFinish = (name) => {
      if (isPlayer && name === 'confirm') this.timer = 0;
    };
  }

  play(name, force = true) {
    this.sprite.animation.play(name, force);
    this.sprite.centerOffsets();
    this.sprite.centerOrigin();
  }

  get name() {
    return this.sprite.animation.name;
  }

  confirm() {
    this.play('confirm');
    this.timer = this.isPlayer ? -1 : 0;
  }

  holdConfirm() {
    if (this.name === 'confirm-hold') {
      this.timer = -1;
      return;
    }
    if (this.name === 'confirm') {
      if (!this.sprite.animation.finished) return;
      this.timer = -1;
      this.play('confirm-hold', false);
      return;
    }
    this.play('confirm', false);
  }

  update(elapsed) {
    this.sprite.update(elapsed);
    if (this.timer < 0) return;
    this.timer += elapsed;
    if (this.timer < CONFIRM_TIME) return;
    this.timer = -1;
    this.play('static');
  }
}

export class Strumline {
  constructor(style, isPlayer, notes, scrollSpeed, conductor, tweens, arrows = false) {
    this.layout = arrows ? ARROWS[isPlayer ? 'player' : 'opponent'] : CLASSIC;
    this.style = style;
    this.isPlayer = isPlayer;
    this.conductor = conductor;
    this.tweens = tweens;
    this.baseSpeed = scrollSpeed;
    this.scrollSpeed = scrollSpeed;
    this.data = notes;
    this.downscroll = arrows || Save.options.downscroll;
    this.offsets = style.asset('noteStrumline').offsets ?? [0, 0];
    this.receptors = [0, 1, 2, 3].map((direction) => new Receptor(style, direction, isPlayer, this.layout.scale));
    this.x = isPlayer ? WIDTH / 2 + 48 : 48;
    this.y = this.downscroll ? HEIGHT - this.receptors[0].sprite.height - 24 - this.offsets[1] : 24;
    if (arrows) Object.assign(this, this.layout.place(this.receptors[0].sprite.height, style.isPixel));
    this.held = [new Set(), new Set(), new Set(), new Set()];
    this.splashes = [];
    this.covers = [];
    this.onIncoming = null;
    this.startTime = -Infinity;
    this.clean();
    for (const receptor of this.receptors) {
      receptor.shift = -10;
      receptor.alpha = 0;
      tweens.tween(receptor, { shift: 0, alpha: 1 }, 1, { ease: Ease.circOut, startDelay: 0.5 + 0.2 * receptor.direction });
    }
  }

  clean() {
    this.nextIndex = 0;
    this.notes = [];
    this.holds = [];
    this.splashes = [];
    this.covers = [];
    this.vwoosh = 0;
    this.scrollSpeed = this.baseSpeed;
    for (const set of this.held) set.clear();
    for (const receptor of this.receptors) receptor.play('static');
  }

  get width() {
    return this.layout === ARROWS.player ? SPACING * 4 * ARROWS_SPACING * ARROWS_SCALE : SPACING * 4 - 8;
  }

  xOf(direction) {
    const { scale, spacing, gap } = this.layout;
    return this.x + direction * SPACING * spacing * scale + (direction < 2 ? -2 * gap : gap);
  }

  get touchAreas() {
    const pixel = this.style.isPixel;
    return this.receptors.map(({ direction, sprite }) => ({
      x: this.xOf(direction) + INITIAL_OFFSET + this.offsets[0] - sprite.width * 0.175 - (pixel ? 43.265 : 0),
      y: this.y + this.offsets[1] - 220 - (pixel ? 57.65 : 0),
      width: sprite.width * 1.35 + (pixel ? 93.05 : 0),
      height: HEIGHT
    }));
  }

  noteY(time) {
    return PIXELS_PER_MS * (this.conductor.songPosition - time) * this.scrollSpeed * (this.downscroll ? 1 : -1);
  }

  isHeld(direction) {
    return this.held[direction].size > 0;
  }

  get isAnyHeld() {
    return this.held.some((set) => set.size > 0);
  }

  press(direction, key) {
    this.held[direction].add(key);
  }

  release(direction, key) {
    this.held[direction].delete(key);
    if (!this.isHeld(direction)) this.receptors[direction].play('static');
  }

  hittable() {
    const position = this.conductor.songPosition;
    return this.notes.filter((note) => !note.hit && !note.missed && Math.abs(position - note.time) <= HIT_WINDOW);
  }

  spawn() {
    const position = this.conductor.songPosition;
    const distance = HEIGHT / PIXELS_PER_MS / Math.min(this.scrollSpeed, 1);
    while (this.nextIndex < this.data.length) {
      const data = this.data[this.nextIndex];
      if (data.time > position + distance) break;
      this.nextIndex++;
      if (data.time < this.startTime || data.time < position - HIT_WINDOW) continue;
      const note = { ...data, sprite: this.style.noteSprite(data.direction), hit: false, missed: false, handled: false, ghosted: false, hold: null };
      if (this.layout.noteScale !== 1) {
        note.sprite.setScale(note.sprite.scale.x * this.layout.noteScale);
        note.sprite.updateHitbox();
      }
      note.sprite.x = this.xOf(note.direction) - (note.sprite.width - STRUMLINE_SIZE) / 2 - NUDGE;
      if (data.length > 0) {
        note.hold = { note, time: data.time, direction: data.direction, full: data.length, length: data.length, hit: false, missed: false, handled: false, dead: false, alpha: 1, cover: null };
        this.holds.push(note.hold);
      }
      this.notes.push(note);
      this.onIncoming?.(note);
    }
  }

  update(elapsed) {
    this.spawn();
    const position = this.conductor.songPosition;
    for (const note of this.notes) {
      note.sprite.y = this.y - INITIAL_OFFSET + this.noteY(note.time) + this.vwoosh;
      note.sprite.update(elapsed);
      if (!note.hit && !note.missed && position > note.time + HIT_WINDOW) {
        note.missed = true;
        if (note.hold) note.hold.missed = true;
      }
      const offscreen = this.downscroll ? note.sprite.y > HEIGHT : note.sprite.y < -note.sprite.height;
      if ((note.missed || note.ghosted) && note.handled && offscreen) note.dead = true;
    }
    this.notes = this.notes.filter((note) => !note.dead);
    for (const hold of this.holds) this.updateHold(hold, position);
    this.holds = this.holds.filter((hold) => !hold.dead);
    for (const receptor of this.receptors) {
      receptor.update(elapsed);
      if (this.isHeld(receptor.direction) && receptor.name === 'static') receptor.play('press');
    }
    for (const splash of this.splashes) splash.update(elapsed);
    this.splashes = this.splashes.filter((splash) => splash.alive);
    for (const cover of this.covers) cover.update(elapsed);
    this.covers = this.covers.filter((cover) => cover.alive);
  }

  updateHold(hold, position) {
    if (position > hold.time && hold.hit && !hold.missed && this.isPlayer && !this.autoplay && !this.isHeld(hold.direction)) {
      this.receptors[hold.direction].play('static');
      hold.missed = true;
      hold.alpha = 0;
    }
    const end = hold.time + hold.full + HIT_WINDOW + HEIGHT / PIXELS_PER_MS / Math.min(this.scrollSpeed, 1) / 8;
    if (hold.missed && position >= end) {
      hold.dead = true;
    } else if (hold.hit && hold.length <= 0) {
      this.receptors[hold.direction].play(this.isHeld(hold.direction) ? 'press' : 'static');
      if (hold.cover) {
        if (this.isPlayer) hold.cover.animation.play(this.style.coverName('end', hold.direction), true);
        else hold.cover.kill();
      }
      hold.dead = true;
    } else if (hold.missed && hold.full > hold.length) {
      hold.cover?.kill();
      hold.cover = null;
    } else if (position > hold.time && hold.hit) {
      this.receptors[hold.direction].holdConfirm();
      hold.length = Math.max(0, hold.time + hold.full - position);
    }
  }

  hit(note, remove = true) {
    this.receptors[note.direction].confirm();
    note.hit = true;
    if (remove) note.dead = true;
    else {
      note.ghosted = true;
      note.handled = true;
      note.sprite.alpha = 0.5;
    }
    if (note.hold) {
      note.hold.hit = true;
      note.hold.missed = false;
      note.hold.length = Math.min(note.hold.full, note.hold.time + note.hold.full - this.conductor.songPosition);
    }
  }

  splash(direction) {
    if (this.splashes.length >= SPLASH_CAP) this.splashes.shift();
    const settings = this.style.asset('noteSplash');
    const offsets = settings.offsets ?? [0, 0];
    const sprite = this.style.splashSprite();
    const variants = sprite.animation.names.filter((name) => name.startsWith(`${direction}:`));
    sprite.animation.play(variants[randomInt(0, variants.length - 1)]);
    const variance = settings.data.framerateVariance ?? 2;
    sprite.animation.current.frameRate = (settings.data.framerateDefault ?? 24) + randomInt(-variance, variance);
    sprite.animation.onFinish = () => sprite.kill();
    sprite.offset.x = sprite.width * 0.3;
    sprite.offset.y = sprite.height * 0.3;
    sprite.x = this.xOf(direction) + INITIAL_OFFSET + offsets[0] * sprite.scale.x;
    sprite.y = this.y - INITIAL_OFFSET + offsets[1] * sprite.scale.y;
    this.splashes.push(sprite);
  }

  cover(hold) {
    const offsets = this.style.asset('holdNoteCover').offsets ?? [0, 0];
    const sprite = this.style.coverSprite();
    const name = (phase) => this.style.coverName(phase, hold.direction);
    sprite.x = this.xOf(hold.direction) + STRUMLINE_SIZE / 2 - sprite.width / 2 + offsets[0] * sprite.scale.x - 12;
    sprite.y = this.y + INITIAL_OFFSET + STRUMLINE_SIZE / 2 + offsets[1] * sprite.scale.y - 96;
    sprite.animation.onFinish = (finished) => {
      if (finished === name('start')) sprite.animation.play(name('hold'));
      else if (finished === name('end')) sprite.kill();
    };
    sprite.animation.play(name('start'));
    hold.cover = sprite;
    this.covers.push(sprite);
  }

  vwooshOut() {
    this.tweens.cancel(this);
    this.tweens.tween(this, { vwoosh: this.downscroll ? -HEIGHT : HEIGHT }, 0.5, { ease: Ease.expoIn });
  }

  vwooshIn() {
    this.vwoosh = this.downscroll ? -200 : 200;
    this.tweens.cancel(this);
    this.tweens.tween(this, { vwoosh: 0 }, 0.5, { ease: Ease.expoOut });
  }

  drawHold(renderer, camera, hold) {
    if (hold.alpha <= 0 || hold.length <= 0) return;
    const settings = this.style.asset('holdNote');
    const image = this.style.holdImage;
    const scale = settings.scale ?? 1;
    const offsets = settings.offsets ?? [0, 0];
    const endOffset = settings.isPixel ? 1 : 0.5;
    const bottomClip = settings.isPixel ? 1 : 0.9;
    const column = image.width / 8;
    const width = column * scale;
    const height = hold.length * PIXELS_PER_MS * this.scrollSpeed;
    const capHeight = image.height * scale * endOffset;
    const bodyHeight = height - capHeight;
    const x = this.xOf(hold.direction) + STRUMLINE_SIZE / 2 - width / 2 - offsets[0];
    const center = this.y - INITIAL_OFFSET + STRUMLINE_SIZE / 2 - offsets[1];
    const attached = hold.hit && !hold.missed && this.conductor.songPosition > hold.time;
    let y = center + (attached ? 0 : this.noteY(hold.time) + this.vwoosh);
    if (this.downscroll) y -= height;
    else if (hold.missed && hold.full > hold.length) y += (hold.full - hold.length) * PIXELS_PER_MS * this.scrollSpeed;
    const flip = this.downscroll ? [1, 0, 0, -1, x, y + height] : [1, 0, 0, 1, x, y];
    const matrix = multiply(camera.matrix, flip);
    const smooth = !settings.isPixel;
    const source = hold.direction * 2 * column;
    if (bodyHeight > 0) {
      const sample = Math.max(1, image.height);
      renderer.draw(image, source, 0, column, sample, multiply(matrix, [scale, 0, 0, (bodyHeight + 1) / sample, 0, 0]), hold.alpha, null, smooth);
    }
    const top = bodyHeight > 0 ? 0 : (capHeight - height) / scale;
    const visible = image.height * bottomClip - top;
    if (visible <= 0) return;
    renderer.draw(image, source + column, top, column, visible, multiply(matrix, [scale, 0, 0, scale, 0, Math.max(0, bodyHeight)]), hold.alpha, null, smooth);
  }

  draw(renderer, camera) {
    if (this.hidden) return;
    const background = Save.options.strumlineBackground / 100;
    const { mini, background: area } = this.layout;
    if (background > 0 && !mini) renderer.rect(multiply(camera.matrix, [1, 0, 0, 1, this.x - area.x, 0]), (SPACING * 4 + 32) * area.scale, HEIGHT, 0x000000, background);
    for (const receptor of this.receptors) {
      receptor.sprite.x = this.xOf(receptor.direction) + INITIAL_OFFSET + this.offsets[0];
      receptor.sprite.y = this.y + this.offsets[1] + receptor.shift;
      receptor.sprite.alpha = receptor.alpha;
      receptor.sprite.draw(renderer, camera);
    }
    if (mini) return;
    for (const hold of this.holds) this.drawHold(renderer, camera, hold);
    for (const note of this.notes) note.sprite.draw(renderer, camera);
    for (const cover of this.covers) cover.draw(renderer, camera);
    for (const splash of this.splashes) splash.draw(renderer, camera);
  }
}
