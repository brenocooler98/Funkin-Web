import { Save } from '../../data/Save.js';
import { adjustColor } from '../../engine/AdjustColor.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Ease } from '../../engine/Ease.js';
import { Effects } from '../../engine/Effects.js';
import { clamp, lerp } from '../../engine/MathUtil.js';
import { multiply, translate } from '../../engine/Matrix.js';
import { parseColor } from '../../engine/Renderer.js';
import { Sprite } from '../../engine/Sprite.js';
import { loadCharacter } from '../characters/index.js';
import { Backdrop } from './Backdrop.js';
import { StageScript } from './StageScript.js';

const GIRLS = {
  yunjin: { id: 'sserafim-yunjin', x: -621, y: 154, scroll: 0.95 },
  chaewon: { id: 'sserafim-chaewon', x: 687, y: 98, scroll: 0.95 },
  eunchae: { id: 'sserafim-eunchae', x: 770, y: 675, scroll: 0.97 }
};
const VISIBLE = [true, false, false, false, false];
const DUST = [
  { image: 'dust/dustMid', y: -200, scroll: 1.1, scale: 1.5, alpha: 0.8, speed: 350, color: 0x98847d, rise: 100, time: 20 },
  { image: 'dust/dustBack', y: -250, scroll: 1.15, scale: 1.5, alpha: 0.9, speed: -300, color: 0x8b6c63, rise: 200, time: 16 },
  { image: 'dust/dustMid', y: -400, scroll: 1.2, scale: 2, alpha: 0.8, speed: -200, color: 0x6e645c, rise: 150, time: 24 },
  { image: 'dust/dustBack', y: -1300, scroll: 1.25, scale: 3.5, alpha: 0.9, speed: -150, color: 0x886a60, rise: 100, time: 16 }
];
const LIGHTS = ['truckLight1', 'truckLight2'];
const UNSHADED = new Set(['truckLight1', 'truckLight2', 'backLightColor', 'backLightWhite', 'truckTest', 'solidCover']);
const FADED = [6, -74, -24, -26];
const CLEAR_TIME = 24;
const FLOOR = { bottom: { x: 760, y: 1375, scroll: 1.05 }, top: { x: 790, y: 625, scroll: 0.93 } };
const GLOW = 0.07;

function dimmed(color, strength) {
  const high = Math.max(...color);
  const low = Math.min(...color);
  const light = (high + low) / 2;
  const range = high - low;
  const target = light * strength;
  if (!range) return [target, target, target];
  const saturation = range / (light < 0.5 ? high + low : 2 - high - low);
  const top = target < 0.5 ? target * (1 + saturation) : target + saturation - saturation * target;
  const bottom = 2 * target - top;
  return color.map((value) => bottom + ((value - low) / range) * (top - bottom));
}

const PULSES = [['backLightColor', 0.8], ['backLightWhite', 0.7]];

export class Sserafim extends StageScript {
  async load() {
    this.girls = {};
    await Promise.all([
      this.loadImages('dust/dustMid', 'dust/dustBack', 'end/end1', 'end/end2'),
      this.loadSounds('doorKick1', 'doorKick2', 'cutscene/end1', 'cutscene/end2'),
      ...Object.entries(GIRLS).map(async ([name, { id }]) => (this.girls[name] = await loadCharacter(id, this.play)))
    ]);
  }

  build() {
    const floor = this.prop('fucker');
    if (floor) this.layFloor(floor);
    for (const name of ['backTablesCutscene', 'burgerCutscene', 'truckDoor']) this.prop(name).visible = false;
    this.prop('truckLight1').blend = 'screen';
    this.prop('backLightColor').blend = 'screen';
    this.prop('backLightWhite').blend = 'add';
    this.dust = DUST.map((settings) => {
      const dust = new Backdrop(Assets.get(`frames:${Paths.image(settings.image, this.stage.level)}`), -650, settings.y);
      dust.setScale(settings.scale);
      dust.setScroll(settings.scroll);
      dust.color = settings.color;
      dust.zIndex = 2000;
      return this.stage.add(dust);
    });
    this.dark = { alpha: 0 };
    this.tone = { hue: 0, saturation: 0, brightness: 0, contrast: 0 };
    this.grading = Effects.live('sserafim');
    this.shaded = [...this.stage.props].filter(([name]) => !UNSHADED.has(name)).map(([, prop]) => prop);
    for (const prop of this.shaded) this.grade(prop);
    this.endings = ['end/end1', 'end/end2'].map((key) => {
      const sprite = this.sprite(key, 0, 0);
      sprite.setScale(0.67);
      sprite.updateHitbox();
      sprite.screenCenter();
      sprite.setScroll(0);
      sprite.zIndex = 10000;
      sprite.camera = this.play.hud;
      sprite.visible = false;
      return this.stage.add(sprite);
    });
    for (const [name, girl] of Object.entries(this.girls)) {
      const { x, y, scroll } = GIRLS[name];
      girl.x = x - girl.width / 2;
      girl.y = y - girl.height;
      girl.type = 'dad';
      girl.setScroll(scroll);
      girl.zIndex = 1000;
      this.grade(girl);
      girl.attach(this.stage, this.play);
      this.stage.add(girl);
    }
  }

  grade(sprite) {
    if (this.grading) adjustColor(sprite, null, this.grading);
  }

  characterAdded(character) {
    this.grade(character);
  }

  layFloor(floor) {
    floor.alpha = 1;
    floor.paint = (renderer, camera) => {
      const { image, frame } = floor.frameData;
      const place = ({ x, y, scroll }) => translate(camera.matrix, x - camera.scroll.x * scroll, y - camera.scroll.y * scroll).slice(4);
      const [bottomX, bottomY] = place(FLOOR.bottom);
      const [topX, topY] = place(FLOOR.top);
      const matrix = [camera.matrix[0], 0, (bottomX - topX) / frame.h, (bottomY - topY) / frame.h, topX, topY];
      renderer.draw(image, frame.x, frame.y, frame.w, frame.h, multiply(matrix, [1, 0, 0, 1, -frame.w / 2, 0]), floor.alpha, null, true, floor.tint);
    };
  }

  updateShading() {
    const { tone } = this;
    this.grading?.set([tone.hue, tone.saturation, tone.brightness, tone.contrast]);
    const strength = this.prop('backLightColor').alpha;
    const { color } = this.prop('backLightColor');
    const glow = dimmed([16, 8, 0].map((shift) => ((color >> shift) & 255) / 255), strength);
    const lights = (this.prop('truckLight1').alpha + strength) * GLOW;
    const dark = this.dark.alpha + (this.dark.alpha > 0.65 ? -lights : lights);
    const tint = (shade, light) => glow.reduce((total, value) => (total << 8) | Math.round(clamp(lerp(1 - dark * shade, value, dark * light), 0, 1) * 255), 0);
    const stage = tint(1, 0.5);
    const character = tint(0.2, 1 / 3);
    for (const prop of this.shaded) prop.color = stage;
    for (const member of [...this.lineup, this.gf]) if (member) member.color = character;
  }

  showSet(cutscene) {
    this.show(cutscene ? [] : VISIBLE);
    for (const name of ['truck', 'backTables', 'backStools', 'frontStool']) this.prop(name).visible = !cutscene;
    for (const name of ['backTablesCutscene', 'burgerCutscene']) this.prop(name).visible = cutscene;
    for (const dust of this.dust) dust.visible = !cutscene;
    if (this.gf) this.gf.visible = !cutscene;
    const floor = this.prop('fucker');
    const path = Paths.image(cutscene ? 'sserafim:cutscene/floor-cutscene' : 'sserafim:floor');
    const sheet = floor && Assets.get(`frames:${path}`);
    if (sheet) floor.setSheet(sheet);
  }

  get lineup() {
    const { yunjin, chaewon, eunchae } = this.girls;
    return [yunjin, this.dad, chaewon, eunchae, this.bf];
  }

  start() {
    this.reset();
    this.play.opponent.hidden = true;
    if (this.play.iconOpponent) this.play.iconOpponent.visible = false;
  }

  reset() {
    const { tweens } = this.play;
    const { yunjin, chaewon, eunchae } = this.girls;
    this.pulse = null;
    this.singing = [false, false, false, false, false, false];
    this.show(VISIBLE);
    this.sing(this.singing);
    for (const girl of [chaewon, eunchae]) {
      girl.danceEvery = 1;
      girl.locked = false;
      girl.dance(true);
    }
    yunjin.danceEvery = 0;
    yunjin.locked = false;
    yunjin.playAnimation('doorclosed', true, true);
    if (this.gf) this.gf.visible = true;
    this.dark.alpha = 0;
    tweens.cancel(this.dark);
    tweens.cancel(this.tone);
    [this.tone.hue, this.tone.saturation, this.tone.brightness, this.tone.contrast] = FADED;
    for (const name of ['solidCover', 'truckLight1', 'truckLight2', 'backLightColor', 'backLightWhite']) {
      tweens.cancel(this.prop(name));
      this.prop(name).alpha = 0;
    }
    this.prop('truckDoor').visible = false;
    for (const sprite of this.endings) sprite.visible = false;
    this.dust.forEach((dust, index) => {
      tweens.cancel(dust);
      tweens.cancel(dust.velocity);
      dust.alpha = 1;
      dust.y = DUST[index].y - 200;
      dust.velocity.x = DUST[index].speed;
    });
  }

  show(list) {
    this.lineup.forEach((member, index) => {
      if (member) member.visible = Boolean(list[index]);
    });
  }

  sing(list) {
    this.singing = list;
    this.lineup.forEach((member, index) => {
      if (member) member.singer = Boolean(list[index]);
    });
  }

  singers() {
    const members = [...this.lineup, this.gf];
    return members.filter((member, index) => member && this.singing[index]);
  }

  stepHit(step) {
    for (const girl of Object.values(this.girls)) girl.stepHit(step);
  }

  beatHit(beat) {
    if (!this.pulse || !Save.options.flashing) return;
    const { colors, durations, intensities } = this.pulse;
    const amount = intensities[beat % intensities.length];
    this.prop('backLightColor').color = parseColor(colors[beat % colors.length]);
    for (const [name, strength] of PULSES) this.fadeLight(name, amount * strength, durations[beat % durations.length]);
  }

  fadeLight(name, alpha, duration) {
    const light = this.prop(name);
    this.play.tweens.cancel(light);
    light.alpha = alpha;
    this.play.tweens.tween(light, { alpha: 0 }, duration, { ease: Ease.cubeInOut });
  }

  update(elapsed) {
    this.updateShading();
    for (const girl of Object.values(this.girls)) girl.updateSinging(elapsed, this.play.conductor);
  }

  songEvent({ kind, value = {} }) {
    const { tweens } = this.play;
    switch (kind) {
      case 'sserafimShow':
        return this.show(value.visible);
      case 'sserafimSing':
        return this.sing(value.singing);
      case 'sserafimDark':
        tweens.cancel(this.dark);
        return tweens.tween(this.dark, { alpha: value.amount }, value.duration, { ease: Ease.sineInOut });
      case 'sserafimLights':
        return LIGHTS.forEach((name) => this.fadeLight(name, value.amount, value.duration));
      case 'sserafimCover':
        return (this.prop('solidCover').alpha = value.visible ? 1 : 0);
      case 'sserafimFlash':
        return Save.options.flashing && this.play.camera.flash(0xffffff, value.duration);
      case 'sserafimPulseLights':
        return (this.pulse = value.enabled && value.colors?.length ? value : null);
      case 'sserafimKick':
        return this.kick(value.final);
      case 'sserafimEnd':
        return this.finish();
      default:
        return null;
    }
  }

  kick(final) {
    const { yunjin } = this.girls;
    yunjin.locked = false;
    yunjin.playAnimation(final ? 'kick2' : 'kick1', true);
    this.sound(final ? 'doorKick2' : 'doorKick1');
    this.play.camera.shake(final ? 0.006 : 0.003, 0.2);
    if (!final) return;
    yunjin.danceEvery = 1;
    if (this.play.iconOpponent) this.play.iconOpponent.visible = true;
    const { tweens } = this.play;
    tweens.timer(1, () => (this.prop('truckDoor').visible = true));
    tweens.tween(this.tone, { hue: 0, saturation: 0, brightness: 0, contrast: 0 }, CLEAR_TIME, { ease: Ease.sineOut });
    this.dust.forEach((dust, index) => {
      const { rise, time } = DUST[index];
      tweens.tween(dust, { alpha: 0, y: dust.y + rise }, time, { ease: Ease.sineOut });
      tweens.tween(dust.velocity, { x: 0 }, time, { ease: Ease.sineOut });
    });
  }

  finish() {
    const { tweens } = this.play;
    this.sound('cutscene/end1');
    tweens.timer(0.05, () => {
      this.endings[0].visible = true;
      this.play.hudHidden = true;
      this.prop('solidCover').alpha = 1;
    });
    tweens.timer(4, () => {
      this.endings[0].visible = false;
      this.endings[1].visible = true;
      this.sound('cutscene/end2');
    });
    tweens.timer(8, () => (this.endings[1].visible = false));
  }
}
