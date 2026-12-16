import { HEIGHT, WIDTH } from '../config.js';
import { Assets, Paths } from './Assets.js';
import { Camera } from './Camera.js';
import { Frames } from './Frames.js';
import { Haptics } from './Haptics.js';
import { randomFloat, randomInt } from './MathUtil.js';
import { SoundEffects } from './Sound.js';
import { Sprite } from './Sprite.js';

const DEFAULT_PACK = 'standard-bf';
const SOUND_FOLDER = 'shared/sounds/stickersounds/';
const DURATION = 0.9;
const TICK = 1 / 24;

const pick = (list) => list[randomInt(0, list.length - 1)];

function soundKeys() {
  const extension = `.${Assets.soundExtension}`;
  return Assets.list(SOUND_FOLDER)
    .filter((path) => path.endsWith(extension))
    .map((path) => path.slice('shared/sounds/'.length, -extension.length));
}

class StickerTransition {
  constructor() {
    this.camera = new Camera();
    this.stickers = [];
    this.phase = null;
    this.time = 0;
    this.onCovered = null;
  }

  get busy() {
    return this.phase === 'loading' || this.phase === 'cover' || this.phase === 'hold';
  }

  async load(pack) {
    const path = Paths.data(`stickerpacks/${pack ?? DEFAULT_PACK}.json`);
    const { stickers } = await Assets.json(Assets.exists(path) ? path : Paths.data(`stickerpacks/${DEFAULT_PACK}.json`), true);
    const images = stickers.map((key) => Paths.image(key)).filter(Boolean);
    await Promise.all([...images.map((image) => Frames.image(image, true)), SoundEffects.preload(soundKeys(), null, true)]);
    return images.map((image) => Assets.get(`frames:${image}`));
  }

  async cover(pack) {
    this.phase = 'loading';
    let sheets = [];
    try {
      sheets = await this.load(pack);
    } catch {
      this.phase = null;
      return false;
    }
    this.sounds = soundKeys();
    this.build(sheets);
    this.phase = 'cover';
    this.time = 0;
    return new Promise((resolve) => (this.onCovered = () => resolve(true)));
  }

  build(sheets) {
    const stickers = [];
    let x = -100;
    let y = -100;
    while (x <= WIDTH) {
      const sticker = new Sprite(x, y).setSheet(pick(sheets));
      sticker.angle = randomInt(-60, 70);
      stickers.push(sticker);
      x += sticker.frameWidth * 0.5;
      if (x >= WIDTH && y <= HEIGHT) {
        x = -100;
        y += randomFloat(70, 120);
      }
    }
    for (let index = stickers.length - 1; index > 0; index--) {
      const other = randomInt(0, index);
      [stickers[index], stickers[other]] = [stickers[other], stickers[index]];
    }
    stickers.push(new Sprite().setSheet(pick(sheets)).screenCenter());
    stickers.forEach((sticker, index) => {
      sticker.visible = false;
      sticker.timing = (index / stickers.length) * DURATION;
      sticker.settle = sticker.timing + TICK * (index === stickers.length - 1 ? 2 : randomInt(0, 2));
      sticker.settled = false;
    });
    this.stickers = stickers;
  }

  reveal() {
    this.phase = 'reveal';
    this.time = 0;
  }

  clear() {
    this.phase = null;
    this.stickers = [];
  }

  toggle(visible) {
    for (const sticker of this.stickers) {
      if (sticker.visible === visible || this.time < sticker.timing) continue;
      sticker.visible = visible;
      SoundEffects.play(pick(this.sounds));
      Haptics.menu(5);
    }
  }

  update(elapsed) {
    if (this.phase === 'cover') {
      this.time += elapsed;
      this.toggle(true);
      for (const sticker of this.stickers) {
        if (sticker.settled || this.time < sticker.settle) continue;
        sticker.settled = true;
        sticker.setScale(randomFloat(0.97, 1.02));
      }
      if (this.stickers[this.stickers.length - 1].settled) {
        this.phase = 'hold';
        this.onCovered?.();
        this.onCovered = null;
      }
    } else if (this.phase === 'reveal') {
      this.time += elapsed;
      this.toggle(false);
      if (this.time >= DURATION) this.clear();
    }
  }

  draw(renderer) {
    for (const sticker of this.stickers) sticker.draw(renderer, this.camera);
  }
}

export const Stickers = new StickerTransition();
