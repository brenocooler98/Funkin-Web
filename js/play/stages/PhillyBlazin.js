import { Save } from '../../data/Save.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { chance, randomFloat, randomInt, smoothLerp } from '../../engine/MathUtil.js';
import { Backdrop } from './Backdrop.js';
import { Rain } from './Rain.js';
import { StageScript } from './StageScript.js';

const SKY = 'phillyBlazin/skyBlur';
const FLASHES = [['skyAdditive', 0.7, 1.5], ['foregroundMultiply', 0.64, 1.5], ['additionalLighten', 0.3, 0.3]];
const FADE_STEPS = 4;
const FADE_TIME = 0.3;

const grey = (amount) => {
  const value = Math.round(amount);
  return (value << 16) | (value << 8) | value;
};

export class PhillyBlazin extends StageScript {
  load() {
    return Promise.all([this.loadImages(SKY), this.loadSounds('Lightning1', 'Lightning2', 'Lightning3')]);
  }

  build() {
    const blends = { skyAdditive: 'add', foregroundMultiply: 'multiply', additionalLighten: 'add', lightning: null };
    for (const [name, blend] of Object.entries(blends)) {
      const prop = this.prop(name);
      prop.blend = blend;
      prop.visible = false;
    }
    const sky = new Backdrop(Assets.get(`frames:${Paths.image(SKY, this.stage.level)}`), -700, -120);
    sky.setScroll(0);
    sky.zIndex = 10;
    sky.velocity.x = -35;
    this.stage.add(sky);
    this.rain = this.stage.add(new Rain('#8fa6dc'));
    this.rain.intensity = 0.5;
    this.weather = this.rain;
    this.timer = 3;
  }

  characterAdded(character, type) {
    character.color = type === 'gf' ? 0x888888 : 0xdedede;
    if (type === 'gf' && character.abot) character.abot.body.color = 0x888888;
  }

  cameraStart(point) {
    Object.assign(point, { x: this.gf.focus.x + 50, y: this.gf.focus.y - 90 });
    this.play.camera.fade(0x000000, 1.5, true);
    this.play.popups.shift = [480, -50];
  }

  noteEvent({ type }) {
    if (type === 'hit') this.rain.timeScale += 0.7;
  }

  update(elapsed) {
    this.rain.timeScale = smoothLerp(this.rain.timeScale, 0.02, elapsed, 1.535);
    if (this.play.ended) return;
    this.timer -= elapsed;
    if (this.timer > 0) return;
    this.timer = randomFloat(7, 15);
    this.strike();
  }

  strike() {
    const { tweens } = this.play;
    this.sound(`Lightning${randomInt(1, 3)}`);
    if (!Save.options.flashing) return;
    for (const [name, alpha, duration] of FLASHES) {
      const prop = this.prop(name);
      tweens.cancel(prop);
      Object.assign(prop, { visible: true, alpha });
      tweens.tween(prop, { alpha: 0 }, duration, { onComplete: () => (prop.visible = false) });
    }
    const lightning = this.prop('lightning');
    lightning.visible = true;
    lightning.playAnimation('strike', true);
    lightning.x = chance(65) ? randomInt(-250, 280) : randomInt(780, 900);
    tweens.timer(1.5, () => (lightning.visible = false));
    for (let step = 0; step <= FADE_STEPS; step++) {
      tweens.timer((FADE_TIME * step) / FADE_STEPS, () => {
        const blend = (target) => grey(0x60 + (target - 0x60) * (step / FADE_STEPS));
        this.bf.color = this.dad.color = blend(0xde);
        this.gf.color = blend(0x88);
      });
    }
  }

  reset() {
    this.timer = 3;
    for (const name of ['skyAdditive', 'foregroundMultiply', 'additionalLighten', 'lightning']) this.prop(name).visible = false;
  }
}
