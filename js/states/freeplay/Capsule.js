import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { Assets } from '../../engine/Assets.js';
import { Ease } from '../../engine/Ease.js';
import { randomFloat, smoothLerp } from '../../engine/MathUtil.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Text } from '../../engine/Text.js';
import { CapsuleText } from './CapsuleText.js';
import { DIGITS, ROOT, sheetOf, styleSheet } from './shared.js';

const SCALE = 0.8;
const TICK = 1 / 24;
const STRETCH = [1.7, 1.8, 0.85, 0.85, 0.97, 0.97, 1];
const JUMP_OUT = [0.245, 0.75, 0.98, 0.98, 1.2];
const ICON_ORIGINS = { 'parents-christmas': 140, 'sserafim-kazuha': 195 };
const CLIPS = [290, 245, 210];
const RANKS = { shit: 'LOSS rank0', good: 'GOOD rank0', great: 'GREAT rank0', excellent: 'EXCELLENT rank0', perfect: 'PERFECT rank0', perfectGold: 'PERFECT rank GOLD' };

export const CAPSULE_SHEETS = [
  'freeplayCapsule/bignumbers',
  'freeplayCapsule/smallnumbers',
  'freeplayCapsule/bpmtext',
  'freeplayCapsule/difficultytext',
  'rankbadges',
  'favHeart',
  'sparkle'
];

export function iconPath(character) {
  const parts = (character ?? '').split('-');
  while (parts.length) {
    const path = `${ROOT}icons/${parts.join('-')}pixel.png`;
    if (Assets.exists(path)) return path;
    parts.pop();
  }
  return null;
}

const levelTitle = (id) => id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/(\D)(\d)/g, '$1 $2').replace(/(\d)(\D)/g, '$1 $2');

class Digit extends Sprite {
  constructor(sheet, x, y) {
    super();
    this.baseX = x;
    this.baseY = y;
    this.setSheet(sheetOf(sheet));
    for (const name of DIGITS) this.animation.addByPrefix(name, name);
    this.animation.play('ZERO');
    this.setScale(0.9);
    this.updateHitbox();
  }

  set value(digit) {
    this.animation.play(DIGITS[digit], true);
    this.centerOffsets();
    if (digit === 1) this.offset.x -= 4;
    if (digit === 3) this.offset.x -= 1;
  }
}

export class Capsule {
  constructor(entry, style) {
    this.song = entry?.song ?? null;
    this.x = WIDTH;
    this.y = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.nudge = { y: 0 };
    this.selected = false;
    this.jump = null;
    this.jumpTime = 0;
    this.back = new Sprite();
    this.back.setSheet(styleSheet(style.capsuleAsset));
    this.back.animation.addByPrefix('selected', 'mp3 capsule w backing0', { looped: true });
    this.back.animation.addByPrefix('unselected', 'mp3 capsule w backing NOT SELECTED', { looped: true });
    this.back.animation.play('unselected');
    this.back.setScale(SCALE);
    this.height = this.back.frameHeight * SCALE;
    this.width = this.back.frameWidth;
    this.title = new CapsuleText(this.song ? this.song.name : 'Random', style.capsuleTextColors[0]);
    this.bpmLabel = new Sprite().setSheet(sheetOf('freeplayCapsule/bpmtext')).setScale(0.9);
    this.ratingLabel = new Sprite().setSheet(sheetOf('freeplayCapsule/difficultytext')).setScale(0.9);
    this.rating = [0, 1].map((index) => new Digit('freeplayCapsule/bignumbers', 466 + index * 30, 32));
    this.bpm = [0, 1, 2].map((index) => new Digit('freeplayCapsule/smallnumbers', 185 + index * 11, 88.5));
    this.week = entry ? new Text(0, 0, entry.label ?? levelTitle(entry.level), 18, { font: 'YoureGone', color: '#21242e' }) : null;
    this.icon = null;
    this.rank = new Sprite().setSheet(sheetOf('rankbadges'));
    for (const [name, prefix] of Object.entries(RANKS)) this.rank.animation.addByPrefix(name, prefix);
    this.rank.setScale(0.9);
    this.rank.blend = 'add';
    this.rank.visible = false;
    this.sparkle = new Sprite().setSheet(sheetOf('sparkle')).setScale(0.8);
    this.sparkle.animation.addByPrefix('sparkle', 'sparkle Export0');
    this.sparkle.blend = 'add';
    this.sparkle.visible = false;
    this.sparkleTimer = 1;
    this.sparkleX = 420;
    this.sparkleY = 41;
    this.heart = new Sprite().setSheet(sheetOf('favHeart'));
    this.heart.animation.addByPrefix('fav', 'favorite heart');
    this.heart.setGraphicSize(50, 50);
    this.heart.blend = 'add';
    this.heart.visible = false;
  }

  setIcon(character) {
    const path = iconPath(character);
    const sheet = path && Assets.get(`frames:${path}`);
    this.icon = null;
    if (!sheet) return;
    const icon = new Sprite().setSheet(sheet).setScale(2);
    icon.animation.addByPrefix('idle', 'idle0', { frameRate: 10, looped: true });
    icon.animation.addByPrefix('confirm', 'confirm0', { frameRate: 10 });
    icon.animation.addByPrefix('confirm-hold', 'confirm-hold0', { frameRate: 10, looped: true });
    icon.animation.onFinish = (name) => {
      if (name === 'confirm') icon.animation.play('confirm-hold');
    };
    icon.animation.play('idle');
    icon.origin.x = ICON_ORIGINS[character] ?? 100;
    icon.smooth = false;
    this.icon = icon;
  }

  refresh(difficulty) {
    if (!this.song) return;
    const { song } = this;
    this.favoriteKey = `${song.id}:${song.variationOf(difficulty)}`;
    this.title.text = song.nameOf(difficulty);
    this.setIcon(song.opponentOf(difficulty));
    const rating = song.ratingOf(difficulty);
    this.rating[0].value = Math.floor(rating / 10) % 10;
    this.rating[1].value = rating % 10;
    this.setBpm(song.bpmOf(difficulty));
    const rank = Save.song(song.id, song.saveKey(difficulty))?.rank;
    this.rank.visible = Boolean(rank);
    if (rank) {
      this.rank.animation.play(rank, true);
      this.rank.updateHitbox();
    }
    this.sparkle.visible = rank === 'perfectGold';
    this.heart.visible = Save.isFavorite(this.favoriteKey);
    this.heart.animation.play('fav', true);
    this.heart.animation.finish();
    this.updateClip();
  }

  setBpm(bpm) {
    const digits = [Math.floor(bpm / 100) % 10, Math.floor(bpm / 10) % 10, bpm % 10];
    const start = digits[0] === 1 ? 186 : 191;
    let shift = 0;
    this.bpm.forEach((digit, index) => {
      digit.value = digits[index];
      if (index === 1 && digits[1] === 1) shift = -4;
      if (index === 2 && digits[2] === 1) shift -= 4;
      digit.baseX = start + index * 11 + shift;
    });
  }

  updateClip() {
    this.title.setLimit(CLIPS[Number(this.rank.visible) + Number(this.heart.visible)]);
  }

  select(selected) {
    this.selected = selected;
    this.back.animation.play(selected ? 'selected' : 'unselected');
    this.back.offset.x = selected ? 0 : -5;
    this.title.select(selected);
  }

  toggleFavorite(tweens) {
    const favorite = Save.toggleFavorite(this.favoriteKey);
    const { animation } = this.heart;
    this.heart.visible = true;
    animation.onFinish = null;
    if (favorite) {
      animation.play('fav', true);
      this.updateClip();
    } else {
      animation.play('fav', true, true, 3);
      tweens.timer(0.2, () => {
        this.heart.visible = Save.isFavorite(this.favoriteKey);
        this.updateClip();
      });
    }
    SoundEffects.play(favorite ? 'fav' : 'unfav');
    tweens.cancel(this.nudge);
    this.nudge.y = 0;
    tweens.tween(this.nudge, { y: favorite ? -5 : 5 }, 0.1, { ease: Ease.expoOut, onComplete: () => tweens.tween(this.nudge, { y: 0 }, 0.1, { ease: Ease.expoIn }) });
  }

  jumpIn() {
    this.jump = 'in';
    this.jumpTime = 0;
    this.x = WIDTH;
    this.title.appear();
  }

  jumpOut() {
    this.jump = 'out';
    this.jumpTime = 0;
  }

  settle() {
    this.jump = null;
    this.back.setScale(SCALE);
    this.x = this.targetX;
    this.y = this.targetY;
  }

  confirm() {
    this.settle();
    this.title.appear();
    this.title.flicker();
    this.icon?.animation.play('confirm', true);
  }

  overlaps(point) {
    return point.x > this.x + 100 && point.x < this.x + this.width * 0.9 && point.y > this.y + 10 && point.y < this.y + this.height;
  }

  updateJump(elapsed) {
    if (!this.jump) return;
    this.jumpTime += elapsed;
    const frame = Math.floor(this.jumpTime / TICK) - 1;
    if (frame < 0) return;
    const stretch = STRETCH[Math.min(frame, STRETCH.length - 1)];
    this.back.setScale(stretch * SCALE, SCALE / stretch);
    if (this.jump === 'out') this.x = WIDTH * JUMP_OUT[Math.min(frame, JUMP_OUT.length - 1)];
    else if (frame >= STRETCH.length - 1) this.jump = null;
  }

  update(elapsed) {
    this.updateJump(elapsed);
    if (this.jump !== 'out') {
      this.x = smoothLerp(this.x, this.targetX, elapsed, 0.256);
      this.y = smoothLerp(this.y, this.targetY, elapsed, 0.192);
    }
    this.back.update(elapsed);
    this.title.update(elapsed);
    this.icon?.update(elapsed);
    this.rank.update(elapsed);
    this.heart.update(elapsed);
    if (!this.sparkle.visible) return;
    this.sparkle.update(elapsed);
    this.sparkleTimer -= elapsed;
    if (this.sparkleTimer > 0) return;
    this.sparkleX = 420 + randomFloat(-20, 3);
    this.sparkleY = 41 + randomFloat(-29, 4);
    this.sparkle.animation.play('sparkle', true);
    this.sparkleTimer = randomFloat(1.2, 4.5);
  }

  draw(renderer, camera) {
    if (this.y < -this.height - 40 || this.y > HEIGHT || this.x >= WIDTH) return;
    const x = this.x;
    const y = this.y + this.nudge.y;
    const place = (sprite, left, top, alpha = 1) => {
      sprite.x = x + left;
      sprite.y = y + top;
      sprite.alpha = alpha;
      sprite.draw(renderer, camera);
    };
    place(this.back, 0, 0);
    if (this.jump === 'out') return;
    if (this.song) {
      place(this.bpmLabel, 144, 87);
      place(this.ratingLabel, 414, 87);
      this.week.x = x + 294;
      this.week.y = y + 91;
      this.week.draw(renderer, camera);
      for (const digit of [...this.rating, ...this.bpm]) place(digit, digit.baseX, digit.baseY);
      if (this.rank.visible) {
        place(this.rank, 420, 41, this.selected ? 1 : 0.7);
        if (this.selected) place(this.rank, 420, 41);
      }
      if (this.sparkle.visible && !this.sparkle.animation.finished) place(this.sparkle, this.sparkleX, this.sparkleY, 0.7);
    }
    this.title.draw(renderer, camera, x + this.width * 0.26, y + 45, this.selected ? 1 : 0.6);
    if (this.icon) place(this.icon, 160, 35);
    if (!this.heart.visible) return;
    const left = this.rank.visible ? 370 : 405;
    place(this.heart, left, 40, this.selected ? 1 : 0.6);
    if (this.selected) place(this.heart, left, 40);
  }
}
