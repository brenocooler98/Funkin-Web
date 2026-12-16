import { HEIGHT, LEVELS, WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { multiply } from '../engine/Matrix.js';
import { randomInt, smoothLerp, wrap } from '../engine/MathUtil.js';
import { Music, Sound, SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { AtlasText, Text } from '../engine/Text.js';
import { MenuState, MENU_BPM } from './MenuState.js';
import { BackButton } from './BackButton.js';

const ROOT = 'preload/images/freeplay/';
const DJ = `${ROOT}freeplay-boyfriend`;
const CAPSULE_SCALE = 0.8;
const PREVIEW_DELAY = 0.6;
const EDGE = 393;
const SLANT = 0.171;
const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const RANKS = { shit: 'LOSS rank0', good: 'GOOD rank0', great: 'GREAT rank0', excellent: 'EXCELLENT rank0', perfect: 'PERFECT rank0', perfectGold: 'PERFECT rank GOLD' };

const SHEETS = {
  capsule: 'freeplayCapsule/capsule/freeplayCapsule.png',
  big: 'freeplayCapsule/bignumbers.png',
  small: 'freeplayCapsule/smallnumbers.png',
  bpm: 'freeplayCapsule/bpmtext.png',
  difficulty: 'freeplayCapsule/difficultytext.png',
  ranks: 'rankbadges.png',
  selector: 'freeplaySelector.png',
  highscore: 'highscore.png',
  clear: 'clearBox.png',
  card: 'pinkBack.png',
  background: 'freeplayBGweek1-bf.png',
  glow: 'beatglow.png'
};

const SCORE_SHEET = 'preload/images/digital_numbers.png';

const remembered = { song: null, difficulty: 'normal' };

const sheetOf = (name) => Assets.get(`frames:${ROOT}${SHEETS[name]}`);

function iconPath(character) {
  const parts = character.split('-');
  while (parts.length) {
    const path = `${ROOT}icons/${parts.join('-')}pixel.png`;
    if (Assets.exists(path)) return path;
    parts.pop();
  }
  return null;
}

class Scroller {
  constructor(y, text, size, color, speed, bold) {
    this.y = y;
    this.speed = speed;
    this.label = new Text(0, y, text, size, { font: '5by7', color, weight: bold ? 'bold' : '' });
    this.offset = 0;
    this.step = this.label.width + 20;
  }

  update(elapsed) {
    this.offset = (this.offset - this.speed * elapsed * 60) % this.step;
  }

  draw(renderer, camera) {
    for (let x = this.offset - this.step; x < 540; x += this.step) {
      this.label.x = x;
      this.label.draw(renderer, camera);
    }
  }
}

class Capsule {
  constructor(song) {
    this.song = song;
    this.x = WIDTH + 400;
    this.y = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.selected = false;
    this.visible = true;
    this.back = new Sprite();
    this.back.setSheet(sheetOf('capsule'));
    this.back.animation.addByPrefix('selected', 'mp3 capsule w backing0', { looped: true });
    this.back.animation.addByPrefix('unselected', 'mp3 capsule w backing NOT SELECTED', { looped: true });
    this.back.animation.play('unselected');
    this.back.setScale(CAPSULE_SCALE);
    this.height = this.back.frameHeight * CAPSULE_SCALE;
    this.width = this.back.frameWidth;
    this.title = new Text(0, 0, song ? song.name : 'Random', 32, { font: '5by7' });
    this.icon = null;
    if (song) {
      const path = iconPath(song.metadata.default.playData.characters.opponent);
      const sheet = path && Assets.get(`frames:${path}`);
      if (sheet) {
        this.icon = new Sprite();
        this.icon.setSheet(sheet);
        this.icon.animation.addByPrefix('idle', 'idle0', { frameRate: 10, looped: true });
        this.icon.animation.addByPrefix('confirm', 'confirm0', { frameRate: 10 });
        this.icon.animation.play('idle');
        this.icon.setScale(2);
        this.icon.origin.x = 100;
        this.icon.smooth = false;
      }
    }
    this.rank = new Sprite();
    this.rank.setSheet(sheetOf('ranks'));
    for (const [name, prefix] of Object.entries(RANKS)) this.rank.animation.addByPrefix(name, prefix);
    this.rank.setScale(0.9);
    this.rank.visible = false;
    this.digits = [];
  }

  addDigits(value, length, sheet, x, y, gap, scale) {
    String(value).padStart(length, '0').split('').forEach((digit, index) => {
      const sprite = new Sprite();
      sprite.setSheet(sheetOf(sheet));
      sprite.animation.addByPrefix('digit', DIGITS[digit]);
      sprite.animation.play('digit');
      sprite.setScale(scale);
      this.digits.push({ sprite, x: x + index * gap, y });
    });
  }

  refresh(difficulty) {
    if (!this.song) return;
    this.title.text = this.song.nameOf(difficulty);
    this.digits = [];
    this.addDigits(this.song.ratingOf(difficulty), 2, 'big', 466, 32, 30, 0.9);
    this.addDigits(this.song.bpmOf(difficulty), 3, 'small', 185, 88.5, 11, 0.9);
    const rank = Save.song(this.song.id, difficulty)?.rank;
    this.rank.visible = Boolean(rank);
    if (rank) this.rank.animation.play(rank, true);
  }

  select(selected) {
    this.selected = selected;
    this.back.animation.play(selected ? 'selected' : 'unselected');
    this.back.offset.x = selected ? 0 : -5;
  }

  overlaps(point) {
    return point.x > this.x + 100 && point.x < this.x + this.width * 0.9 && point.y > this.y + 10 && point.y < this.y + this.height;
  }

  update(elapsed) {
    this.x = smoothLerp(this.x, this.targetX, elapsed, 0.256);
    this.y = smoothLerp(this.y, this.targetY, elapsed, 0.192);
    this.back.update(elapsed);
    this.icon?.update(elapsed);
    this.rank.update(elapsed);
  }

  place(sprite, x, y, alpha, renderer, camera) {
    sprite.x = this.x + x;
    sprite.y = this.y + y;
    sprite.alpha = alpha;
    sprite.draw(renderer, camera);
  }

  draw(renderer, camera) {
    if (!this.visible || this.y < -this.height || this.y > HEIGHT) return;
    const alpha = this.selected ? 1 : 0.6;
    this.place(this.back, 0, 0, 1, renderer, camera);
    if (this.song) {
      for (const name of ['bpm', 'difficulty']) {
        const sprite = new Sprite().setSheet(sheetOf(name)).setScale(0.9);
        this.place(sprite, name === 'bpm' ? 144 : 414, 87, alpha, renderer, camera);
      }
      for (const { sprite, x, y } of this.digits) this.place(sprite, x, y, alpha, renderer, camera);
      if (this.icon) this.place(this.icon, 160, 35, alpha, renderer, camera);
      if (this.rank.visible) this.place(this.rank, 420, 41, 1, renderer, camera);
    }
    this.title.x = this.x + this.width * 0.26;
    this.title.y = this.y + 45;
    this.title.alpha = alpha;
    const limit = this.rank.visible ? 210 : 255;
    const target = renderer.target;
    target.save();
    renderer.apply(camera.matrix, 1, null, true);
    target.beginPath();
    target.rect(this.title.x - 6, this.y, limit + 6, this.height);
    target.clip();
    this.title.border = '#00ccff';
    this.title.borderSize = this.selected ? 2 : 0.001;
    this.title.draw(renderer, camera);
    target.restore();
  }
}

export class FreeplayState extends MenuState {
  constructor(song = null, difficulty = null) {
    super();
    if (song) remembered.song = song;
    if (difficulty) remembered.difficulty = difficulty;
  }

  async load() {
    const levels = await Promise.all(LEVELS.map(Registry.loadLevel));
    this.songs = await Promise.all(levels.flatMap((level) => level.songs).map(Registry.loadSong));
    this.difficulties = [...new Set(this.songs.flatMap((song) => song.difficulties.map((entry) => entry.id)))];
    const order = ['easy', 'normal', 'hard', 'erect', 'nightmare'];
    this.difficulties.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const icons = new Set(this.songs.map((song) => iconPath(song.metadata.default.playData.characters.opponent)).filter(Boolean));
    await Promise.all([
      ...Object.values(SHEETS).map((path) => Frames.auto(ROOT + path, true)),
      ...this.difficulties.map((id) => Frames.auto(`${ROOT}freeplay${id}.png`, true)),
      ...[...icons].map((path) => Frames.auto(path, true)),
      Frames.sparrow(SCORE_SHEET, true),
      AnimateAtlas.load(DJ),
      BackButton.load()
    ]);
  }

  create() {
    if (!this.difficulties.includes(remembered.difficulty)) remembered.difficulty = 'normal';
    this.dj = new Sprite();
    this.dj.atlas = Assets.get(`atlas:${DJ}`);
    this.dj.stageMatrix = true;
    for (const [name, label] of [['intro', 'Intro'], ['idle', 'Idle'], ['confirm', 'Confirm']]) this.dj.animation.addFromAtlas(name, label);
    this.dj.animation.play('intro');
    this.dj.updateHitbox();
    this.dj.animation.onFinish = (name) => {
      if (name !== 'intro') return;
      this.introDone = true;
      this.dj.animation.play('idle', true);
    };
    this.card = new Sprite();
    this.card.setSheet(sheetOf('card'));
    this.card.x = -this.card.width;
    this.card.color = 0xffd4e9;
    this.tweens.tween(this.card, { x: 0 }, 0.6, { ease: Ease.quartOut, onComplete: () => (this.card.color = 0xffd863) });
    this.background = new Sprite(EDGE - 6, 0);
    this.background.setSheet(sheetOf('background'));
    this.background.setGraphicSize(0, HEIGHT + 1);
    this.background.updateHitbox();
    this.slide = { x: WIDTH };
    this.tweens.tween(this.slide, { x: 0 }, 0.7, { ease: Ease.quintOut });
    this.scrollers = [
      new Scroller(160, 'HOT BLOODED IN MORE WAYS THAN ONE ', 43, '#fff383', 6.8, true),
      new Scroller(220, 'BOYFRIEND ', 60, '#ff9963', -3.8, false),
      new Scroller(285, 'PROTECT YO NUTS ', 43, '#ffffff', 3.5, true),
      new Scroller(335, 'BOYFRIEND ', 60, '#ff9963', -3.8, false),
      new Scroller(397, 'HOT BLOODED IN MORE WAYS THAN ONE ', 43, '#fff383', 6.8, true),
      new Scroller(450, 'BOYFRIEND ', 60, '#fea400', -3.8, false)
    ];
    this.glow = new Sprite(-300, 330);
    this.glow.setSheet(sheetOf('glow'));
    this.glow.blend = 'add';
    this.glow.alpha = 0;
    this.header = new Text(8, 10, 'FREEPLAY', 48);
    this.ost = new Text(WIDTH - 8, 10, 'OFFICIAL OST', 48, { align: 'right' });
    this.selectors = [20, 325].map((x, index) => {
      const sprite = new Sprite(x, 70);
      sprite.setSheet(sheetOf('selector'));
      sprite.animation.addByPrefix('shine', 'arrow pointer loop', { looped: true });
      sprite.animation.play('shine');
      sprite.updateHitbox();
      sprite.flipX = index === 1;
      return sprite;
    });
    this.difficultySprite = new Sprite(90, 80);
    this.highscore = new Sprite(WIDTH - 420, 70);
    this.highscore.setSheet(sheetOf('highscore'));
    this.highscore.animation.addByPrefix('highscore', 'highscore small instance 1', { looped: true });
    this.highscore.animation.play('highscore');
    this.clear = new Sprite(WIDTH - 115, 65);
    this.clear.setSheet(sheetOf('clear'));
    this.completion = new AtlasText(WIDTH - 95, 87, '0', 'freeplay-clear');
    this.scoreDigits = Array.from({ length: 7 }, (_, index) => {
      const sprite = new Sprite(WIDTH - 353 + index * 45, 120);
      sprite.setSheet(Assets.get(`frames:${SCORE_SHEET}`));
      DIGITS.forEach((name, digit) => sprite.animation.addByPrefix(String(digit), `${name} DIGITAL`));
      sprite.setScale(0.4);
      return sprite;
    });
    this.back = new BackButton(WIDTH - 180, HEIGHT - 160);
    this.shownScore = 0;
    this.shownCompletion = 0;
    this.chosen = false;
    this.introDone = false;
    this.preview = null;
    this.previewKey = null;
    this.previewTimer = 0;
    this.buildList();
    this.playMenuMusic();
  }

  buildList() {
    const { difficulty } = remembered;
    const previous = this.capsules?.[this.selected]?.song?.id ?? remembered.song;
    const songs = this.songs.filter((song) => song.has(difficulty));
    this.capsules = [new Capsule(null), ...songs.map((song) => new Capsule(song))];
    for (const capsule of this.capsules) capsule.refresh(difficulty);
    this.selected = Math.max(previous ? this.capsules.findIndex((capsule) => capsule.song?.id === previous) : 1, previous ? 1 : 0);
    const sprite = this.difficultySprite;
    const sheet = Assets.get(`frames:${ROOT}freeplay${difficulty}.png`);
    const next = new Sprite(90, 80);
    next.setSheet(sheet);
    if (sheet.frames.length > 1 && next.animation.addByPrefix('idle', sheet.frames[0].name.replace(/\d+$/, ''), { looped: true })) next.animation.play('idle');
    next.updateHitbox();
    next.x = 90 + (235 - next.width) / 2 - 10;
    if (sprite.sheet) {
      next.y = 75;
      next.alpha = 0.5;
      this.tweens.tween(next, { y: 80, alpha: 1 }, 1 / 12);
    }
    this.difficultySprite = next;
    this.select(0);
    this.capsules.forEach((capsule, index) => {
      capsule.y = capsule.targetY;
      capsule.x = capsule.targetX + 500 + index * 30;
    });
  }

  select(change) {
    if (change) SoundEffects.play('scrollMenu', 0.4);
    this.selected = wrap(this.selected + change, this.capsules.length);
    this.capsules.forEach((capsule, index) => {
      const distance = index - this.selected + 1;
      capsule.select(index === this.selected);
      capsule.targetX = 270 + 60 * Math.sin(distance);
      capsule.targetY = distance * (capsule.height + 10) + 120 - (index < this.selected ? 100 : 0);
    });
    const { song } = this.capsules[this.selected];
    remembered.song = song?.id ?? null;
    const record = song && Save.song(song.id, remembered.difficulty);
    this.score = record?.score ?? 0;
    this.completionValue = Math.floor((record?.completion ?? 0) * 100);
    this.previewTimer = PREVIEW_DELAY;
  }

  changeDifficulty(change) {
    const index = wrap(this.difficulties.indexOf(remembered.difficulty) + change, this.difficulties.length);
    remembered.difficulty = this.difficulties[index];
    SoundEffects.play('scrollMenu', 0.4);
    this.buildList();
  }

  async startPreview() {
    const { song } = this.capsules[this.selected];
    const key = song ? song.preview(remembered.difficulty) : null;
    if (key === this.previewKey) return;
    const old = this.previewKey;
    this.previewKey = key;
    if (!key) {
      this.stopPreview(old);
      this.conductor.map([{ t: 0, bpm: MENU_BPM }]);
      Music.stop();
      this.playMenuMusic();
      return;
    }
    const buffer = await Assets.sound(key).catch(() => null);
    if (!buffer || this.previewKey !== key || this.closed) return;
    this.stopPreview(old);
    Music.stop();
    this.preview = new Sound(buffer, { volume: 0, looped: true });
    this.preview.play(0);
    this.conductor.map(song.metadata[song.variationOf(remembered.difficulty)].timeChanges);
  }

  stopPreview(key) {
    this.preview?.destroy();
    this.preview = null;
    if (key) Assets.release(key);
  }

  beatHit() {
    if (!this.introDone || this.chosen) return;
    if (this.dj.animation.finished || this.conductor.currentBeat % 2 === 0) this.dj.animation.play('idle', this.dj.animation.finished);
    this.tweens.cancel(this.glow);
    this.glow.alpha = 0.8;
    this.tweens.tween(this.glow, { alpha: 0 }, 16 / 24, { ease: Ease.quartOut });
  }

  async confirm() {
    let capsule = this.capsules[this.selected];
    if (!capsule.song) {
      this.select(randomInt(1, this.capsules.length - 1));
      capsule = this.capsules[this.selected];
    }
    this.chosen = true;
    SoundEffects.play('confirmMenu', 0.7);
    this.dj.animation.play('confirm', true);
    capsule.icon?.animation.play('confirm', true);
    const { PlayLauncher } = await import('../play/PlayLauncher.js');
    this.tweens.timer(1.1, () => PlayLauncher.freeplay(capsule.song, remembered.difficulty));
  }

  async leave() {
    this.chosen = true;
    SoundEffects.play('cancelMenu', 0.7);
    const { MainMenuState } = await import('./MainMenuState.js');
    Game.switchState(new MainMenuState());
  }

  update(elapsed) {
    if (this.preview) {
      this.conductor.update(this.preview.time);
      this.preview.volume = Math.min(0.7, this.preview.volume + elapsed * 0.7);
    }
    super.update(elapsed);
    for (const member of [this.dj, ...this.scrollers, ...this.selectors, this.highscore, this.difficultySprite, this.completion, ...this.scoreDigits, ...this.capsules]) member.update(elapsed);
    this.shownScore = smoothLerp(this.shownScore, this.score, elapsed, 0.4, 0.01);
    if (Math.abs(this.shownScore - this.score) < 1) this.shownScore = this.score;
    this.shownCompletion = smoothLerp(this.shownCompletion, this.completionValue, elapsed, 0.4);
    this.completion.text = String(Math.round(this.shownCompletion));
    this.completion.x = WIDTH - 65 - this.completion.width / 2;
    String(Math.trunc(this.shownScore)).padStart(7, '0').slice(-7).split('').forEach((digit, index) => {
      const sprite = this.scoreDigits[index];
      if (sprite.animation.name !== digit) {
        sprite.animation.play(digit, true);
        sprite.updateHitbox();
      }
    });
    if (this.chosen) return;
    if (this.previewTimer > 0) {
      this.previewTimer -= elapsed;
      if (this.previewTimer <= 0) this.startPreview();
    }
    if (this.back.pressed) {
      this.leave();
      return;
    }
    const vertical = Input.vertical();
    if (vertical) this.select(vertical);
    const horizontal = Input.horizontal() || (Input.tapped(this.selectors[1]) ? 1 : 0) - (Input.tapped(this.selectors[0]) ? 1 : 0);
    if (horizontal) {
      this.changeDifficulty(horizontal);
      return;
    }
    const point = Input.taps[0];
    const tapped = point ? this.capsules.findIndex((capsule) => capsule.overlaps(point)) : -1;
    if (Input.justPressed('accept') || (tapped >= 0 && tapped === this.selected)) this.confirm();
    else if (tapped >= 0) this.select(tapped - this.selected);
  }

  draw(renderer) {
    const { camera } = this;
    renderer.fill(0x000000, 1);
    this.card.draw(renderer, camera);
    if (this.introDone && !this.chosen) {
      const target = renderer.target;
      target.save();
      renderer.apply(camera.matrix, 1, null, true);
      target.beginPath();
      target.moveTo(0, 0);
      target.lineTo(EDGE, 0);
      target.lineTo(EDGE + SLANT * HEIGHT, HEIGHT);
      target.lineTo(0, HEIGHT);
      target.clip();
      renderer.rect(multiply(camera.matrix, [1, 0, 0, 1, 84, 440]), 524, 75, 0xfeda00);
      renderer.rect(multiply(camera.matrix, [1, 0, 0, 1, 0, 440]), 100, 75, 0xffd400);
      for (const scroller of this.scrollers) scroller.draw(renderer, camera);
      this.glow.draw(renderer, camera);
      target.restore();
    }
    this.dj.draw(renderer, camera);
    const target = renderer.target;
    target.save();
    renderer.apply(camera.matrix, 1, null, true);
    target.beginPath();
    target.moveTo(EDGE + this.slide.x, 0);
    target.lineTo(WIDTH, 0);
    target.lineTo(WIDTH, HEIGHT);
    target.lineTo(EDGE + SLANT * HEIGHT + this.slide.x, HEIGHT);
    target.clip();
    this.background.draw(renderer, camera);
    target.restore();
    for (const capsule of this.capsules) capsule.draw(renderer, camera);
    renderer.rect(camera.matrix, WIDTH, 64, 0x000000);
    this.header.draw(renderer, camera);
    this.ost.draw(renderer, camera);
    this.difficultySprite.draw(renderer, camera);
    for (const member of [...this.selectors, this.highscore, this.clear, this.completion, ...this.scoreDigits, this.back]) member.draw(renderer, camera);
    camera.drawCover(renderer);
  }

  destroy() {
    super.destroy();
    this.closed = true;
    this.stopPreview(this.previewKey);
    this.previewKey = null;
  }
}
