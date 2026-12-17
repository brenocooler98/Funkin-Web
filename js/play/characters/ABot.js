import { adjustColor, adjustRgb } from '../../engine/AdjustColor.js';
import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Group, Sprite } from '../../engine/Sprite.js';
import { Visualizer } from '../../engine/Visualizer.js';

const running = (steps) => steps.map((_, index) => steps.slice(0, index + 1).reduce((total, value) => total + value, 0));

const BAR_X = running([0, 59, 56, 66, 54, 52, 51]);
const BAR_Y = running([0, -8, -3.5, -0.4, 0.5, 4.7, 7]);
const PIXEL_BAR_X = running([0, 42, 48, 54, 60, 36, 42]);
const PIXEL_BAR_Y = running([0, -12, -6, 0, 0, 6, 12]);
const LEVELS = 6;

const sheet = (key) => Assets.get(`frames:${Paths.image(`shared:characters/${key}`)}`);

const folderOf = (key) => Paths.atlasFolder(`shared:characters/${key}`);

class Bars extends Group {
  constructor(key, columns, rows, scale) {
    super();
    this.x = 0;
    this.y = 0;
    this.visualizer = null;
    columns.forEach((x, index) => {
      const bar = new Sprite();
      bar.setSheet(sheet(key));
      bar.animation.addByPrefix('viz', `viz${index + 1}0`, { frameRate: 0 });
      bar.animation.play('viz');
      bar.setScale(scale);
      bar.smooth = scale === 1;
      bar.baseX = x;
      bar.baseY = rows[index];
      bar.visible = false;
      this.add(bar);
    });
  }

  update() {
    const levels = this.visualizer?.levels();
    this.members.forEach((bar, index) => {
      const level = levels ? Math.round(levels[index] * LEVELS) : 0;
      bar.visible = level > 0;
      bar.x = this.x + bar.baseX;
      bar.y = this.y + bar.baseY;
      if (level > 0) {
        bar.animation.frame = Math.min(LEVELS - level, bar.animation.current.frames.length - 1);
        bar.animation.sprite.refreshFrame();
      }
    });
  }
}

class Base {
  addTo(stage, zIndex) {
    for (const [part, offset] of this.layers) {
      part.zIndex = zIndex + offset;
      stage.remove(part);
      stage.add(part);
    }
  }

  start(sound) {
    if (this.sound === sound) return;
    this.sound = sound;
    this.bars.visualizer = new Visualizer(sound);
  }
}

export class ABot extends Base {
  constructor({ dark = false, colors = null, barColors = null } = {}) {
    super();
    this.body = new Sprite().setAtlas(Assets.get(`atlas:${folderOf(dark ? 'abot/dark/abotSystem' : 'abot/abotSystem')}`));
    this.body.animation.addTimeline('dance');
    this.body.animation.play('dance');
    this.body.animation.finish();
    this.back = new Sprite().setSheet(sheet('abot/stereoBG'));
    this.whites = Sprite.solid(160, 60, 0xffffff);
    this.pupils = new Sprite().setAtlas(Assets.get(`atlas:${folderOf('abot/systemEyes')}`));
    this.pupils.animation.addTimeline('look');
    this.pupils.animation.play('look');
    this.pupils.animation.pause();
    this.pupils.animation.onFrame = (_, frame) => {
      if (frame === 16 || frame >= 30) this.pupils.animation.pause();
    };
    this.bars = new Bars('abot/aBotViz', BAR_X, BAR_Y, 1);
    this.layers = [[this.body, 0], [this.bars, -1], [this.back, -8], [this.whites, -10], [this.pupils, -5]];
    if (dark) {
      this.back.color = 0x616785;
      this.whites.color = 0x6f96ce;
    }
    if (colors) {
      for (const part of [this.body, this.back, this.pupils]) adjustColor(part, colors);
      this.whites.color = adjustRgb(0xffffff, { ...colors, brightness: colors.brightness / 2 });
    }
    if (barColors) adjustColor(this.bars.members[0], barColors);
    if (dark) {
      this.lit = new Sprite().setAtlas(Assets.get(`atlas:${folderOf('abot/abotSystem')}`));
      this.lit.animation.addTimeline('dance');
      this.lit.animation.play('dance');
      this.lit.animation.finish();
      this.lit.visible = false;
      this.layers.unshift([this.lit, -0.5]);
    }
    this.parts = dark || colors ? [] : [this.body, this.back, this.whites, this.pupils, this.bars.members[0]];
  }

  static load({ dark = false } = {}) {
    return Promise.all([
      AnimateAtlas.load(folderOf(dark ? 'abot/dark/abotSystem' : 'abot/abotSystem')),
      dark ? AnimateAtlas.load(folderOf('abot/abotSystem')) : null,
      AnimateAtlas.load(folderOf('abot/systemEyes')),
      ...['abot/stereoBG', 'abot/aBotViz'].map((key) => Frames.auto(Paths.image(`shared:characters/${key}`)))
    ]);
  }

  place(x, y) {
    const positions = [[this.body, 0, 0], [this.bars, 207, 84], [this.whites, 40, 250], [this.pupils, 50, 238], [this.back, 150, 30]];
    if (this.lit) positions.push([this.lit, 0, 0]);
    for (const [part, left, top] of positions) {
      part.x = x + left;
      part.y = y + top;
    }
  }

  set darkness(value) {
    if (!this.lit) return;
    this.lit.visible = value < 1;
    this.body.alpha = value;
    const mix = (dark) => Math.round(255 + (dark - 255) * value);
    this.whites.color = (mix(0x6f) << 16) | (mix(0x96) << 8) | mix(0xce);
  }

  dance() {
    this.body.animation.play('dance', true, false, 1);
    this.lit?.animation.play('dance', true, false, 1);
  }

  look(left) {
    this.pupils.animation.play('look', true, false, left ? 0 : 17);
  }
}

export class PixelABot extends Base {
  constructor() {
    super();
    const pixel = (key, animations = {}) => {
      const sprite = new Sprite().setSheet(sheet(`abotPixel/${key}`));
      for (const [name, prefix] of Object.entries(animations)) sprite.animation.addByPrefix(name, prefix);
      sprite.setScale(6);
      sprite.smooth = false;
      return sprite;
    };
    this.head = pixel('abotHead', { left: 'toleft0', right: 'toright0' });
    this.body = pixel('aBotPixelBody', { danceLeft: 'danceLeft', danceRight: 'danceRight' });
    this.body.animation.play('danceLeft');
    this.speaker = pixel('aBotPixelSpeaker', { dance: 'danceLeft' });
    this.speaker.animation.play('dance');
    this.back = pixel('aBotPixelBack');
    this.bars = new Bars('abotPixel/aBotVizPixel', PIXEL_BAR_X, PIXEL_BAR_Y, 6);
    this.layers = [[this.body, 0], [this.bars, -1], [this.back, -2], [this.speaker, -3], [this.head, -4]];
    this.parts = [];
    this.facingLeft = false;
    for (const part of [this.head, this.body, this.back, this.bars.members[0]]) adjustColor(part, { hue: -10, saturation: -23, brightness: -66, contrast: 24 });
  }

  static load() {
    return Promise.all(['abotHead', 'aBotPixelBody', 'aBotPixelSpeaker', 'aBotPixelBack', 'aBotVizPixel'].map((key) => Frames.auto(Paths.image(`shared:characters/abotPixel/${key}`))));
  }

  place(x, y) {
    const positions = [[this.body, 0, 0], [this.back, -55, 0], [this.speaker, -78, 9], [this.head, -325, 72], [this.bars, -162, 16]];
    for (const [part, left, top] of positions) {
      part.x = x + left;
      part.y = y + top;
    }
  }

  dance(right) {
    this.speaker.animation.play('dance', true);
    this.body.animation.play(right ? 'danceRight' : 'danceLeft', true);
  }

  look(left) {
    if (this.facingLeft === left) return;
    this.facingLeft = left;
    this.head.animation.play(left ? 'left' : 'right', true);
  }
}
