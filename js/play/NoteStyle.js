import { Registry } from '../data/Registry.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';

const NAMES = ['left', 'down', 'up', 'right'];

const COLORS = ['Purple', 'Blue', 'Green', 'Red'];

const POPUPS = ['judgementSick', 'judgementGood', 'judgementBad', 'judgementShit', ...Array.from({ length: 10 }, (_, digit) => `comboNumber${digit}`)];

const COUNTDOWN = ['countdownThree', 'countdownTwo', 'countdownOne', 'countdownGo'];

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);

export class NoteStyle {
  constructor(id, data) {
    this.id = id;
    this.data = data;
    this.sheets = {};
  }

  static async load(id) {
    const style = new NoteStyle(id, await Registry.noteStyle(id));
    const assets = style.data.assets;
    const sheet = async (key, path, loader = Frames.sparrow) => {
      style.sheets[key] = await loader(Paths.image(path));
    };
    const cover = assets.holdNoteCover;
    await Promise.all([
      sheet('note', assets.note.assetPath),
      sheet('strum', assets.noteStrumline.assetPath),
      sheet('splash', assets.noteSplash.assetPath),
      Assets.image(Paths.image(assets.holdNote.assetPath)).then((image) => (style.holdImage = image)),
      ...NAMES.map((name) => sheet(`cover:${name}`, cover.data[name].assetPath || cover.assetPath)),
      ...POPUPS.map((key) => sheet(key, assets[key].assetPath, Frames.image)),
      ...COUNTDOWN.filter((key) => assets[key].assetPath).map((key) => sheet(key, assets[key].assetPath, Frames.image)),
      SoundEffects.preload(COUNTDOWN.map((key) => assets[key].data.audioPath))
    ]);
    return style;
  }

  get isPixel() {
    return this.data.assets.note.isPixel ?? false;
  }

  asset(key) {
    return this.data.assets[key];
  }

  noteSprite(direction) {
    const settings = this.asset('note');
    const sprite = new Sprite();
    sprite.sheet = this.sheets.note;
    sprite.animation.addByPrefix('scroll', settings.data[NAMES[direction]].prefix, { looped: true });
    sprite.animation.play('scroll');
    sprite.setScale(settings.scale ?? 1);
    sprite.updateHitbox();
    sprite.smooth = !settings.isPixel;
    return sprite;
  }

  strumSprite(direction) {
    const settings = this.asset('noteStrumline');
    const sprite = new Sprite();
    sprite.sheet = this.sheets.strum;
    for (const [name, key] of [['static', 'Static'], ['press', 'Press'], ['confirm', 'Confirm'], ['confirm-hold', 'ConfirmHold']]) {
      const animation = settings.data[NAMES[direction] + key];
      sprite.animation.addData({ ...animation, name }, this.sheets.strum);
    }
    sprite.setScale(settings.scale ?? 1);
    sprite.animation.play('static');
    sprite.updateHitbox();
    sprite.smooth = !settings.isPixel;
    return sprite;
  }

  splashSprite() {
    const settings = this.asset('noteSplash');
    const sprite = new Sprite();
    sprite.setSheet(this.sheets.splash);
    NAMES.forEach((name, direction) => {
      settings.data[`${name}Splashes`].forEach((animation, index) => {
        sprite.animation.addData({ ...animation, name: `${direction}:${index}` }, this.sheets.splash);
      });
    });
    sprite.setScale(settings.scale ?? 1);
    sprite.updateHitbox();
    sprite.alpha = settings.alpha ?? 1;
    sprite.blend = settings.data.blendMode === 'screen' ? 'screen' : null;
    sprite.smooth = !settings.isPixel;
    return sprite;
  }

  coverSprite() {
    const settings = this.asset('holdNoteCover');
    const sprite = new Sprite();
    sprite.setSheet(this.sheets['cover:left']);
    NAMES.forEach((name, direction) => {
      const sheet = this.sheets[`cover:${name}`];
      const data = settings.data[name];
      sprite.animation.addData({ ...data.start, name: `start${COLORS[direction]}` }, sheet);
      sprite.animation.addData({ ...data.hold, name: `hold${COLORS[direction]}`, looped: true }, sheet);
      sprite.animation.addData({ ...data.end, name: `end${COLORS[direction]}` }, sheet);
    });
    sprite.setScale(settings.scale ?? 1);
    sprite.updateHitbox();
    sprite.smooth = !settings.isPixel;
    return sprite;
  }

  imageSprite(key) {
    const settings = this.asset(key);
    if (!this.sheets[key]) return null;
    const sprite = new Sprite();
    sprite.setSheet(this.sheets[key]);
    sprite.setScale(settings.scale ?? 1);
    sprite.updateHitbox();
    sprite.smooth = !settings.isPixel;
    return sprite;
  }

  judgement(name) {
    return this.imageSprite(`judgement${capitalize(name)}`);
  }

  digit(value) {
    return this.imageSprite(`comboNumber${value}`);
  }

  countdown(step) {
    const key = COUNTDOWN[step];
    return { sprite: this.imageSprite(key), sound: this.asset(key).data.audioPath, offsets: this.asset(key).offsets ?? [0, 0] };
  }

  coverName(phase, direction) {
    return `${phase}${COLORS[direction]}`;
  }
}
