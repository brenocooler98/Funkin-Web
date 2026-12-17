import { WIDTH } from '../../config.js';
import { adjustColor } from '../../engine/AdjustColor.js';
import { chance, randomInt } from '../../engine/MathUtil.js';
import { StageScript } from './StageScript.js';

const TRAIN_TIME = 4700;

export class PhillyTrain extends StageScript {
  constructor(stage, play) {
    super(stage, play);
    this.colors = [0x31a2fd, 0x31fd8c, 0xfb33f5, 0xfba633, 0xfd4531];
    this.cooldown = 0;
    this.moving = false;
    this.started = false;
    this.finishing = false;
    this.cars = 8;
    this.timing = 0;
    this.train = null;
  }

  load() {
    return this.loadSounds('train_passes');
  }

  build() {
    this.lights = this.prop('lights');
    this.lightColor = this.colors[0];
    this.dimming = 1;
    this.paintLights();
  }

  update(elapsed) {
    this.dimming = Math.min(1, this.dimming + (this.play.conductor.beatLength / 1000) * elapsed * 1.5);
    this.paintLights();
    if (!this.moving) return;
    this.timing += elapsed;
    if (this.timing < 1 / 24) return;
    this.timing = 0;
    this.moveTrain();
  }

  beatHit(beat) {
    if (!this.moving) this.cooldown++;
    if (beat % 8 === 4 && chance(30) && !this.moving && this.cooldown > 8) {
      this.cooldown = randomInt(-4, 0);
      this.moving = true;
      this.train = this.sound('train_passes');
    }
    if (beat % 4 === 0) {
      this.dimming = 0;
      this.lightColor = this.colors[randomInt(0, this.colors.length - 1)];
    }
  }

  paintLights() {
    const { dimming, lightColor } = this;
    const left = 1 - dimming;
    const channel = (shift) => (left > 0 ? Math.round(Math.max(0, (((lightColor >> shift) & 255) / 255 - dimming) / left) * 255) << shift : 0);
    this.lights.alpha = left;
    this.lights.color = channel(16) | channel(8) | channel(0);
  }

  moveTrain() {
    if (!this.train) return this.reset();
    if (this.train.time >= TRAIN_TIME || !this.train.buffer) {
      this.started = true;
      if (this.gf?.animation.has('hairBlow')) this.gf.playAnimation('hairBlow');
      else if (this.gf) this.gf.windy = true;
    }
    if (!this.started) return;
    const train = this.prop('train');
    train.x -= 400;
    if (train.x < -2000 && !this.finishing) {
      train.x = -1150;
      this.cars--;
      if (this.cars <= 0) this.finishing = true;
    }
    if (train.x < -4000 && this.finishing) this.reset();
  }

  reset() {
    if (this.started && this.gf?.animation.has('hairFall')) this.gf.playAnimation('hairFall');
    if (this.gf) this.gf.windy = false;
    const train = this.prop('train');
    if (train) train.x = WIDTH + 200;
    this.moving = false;
    this.cars = 8;
    this.finishing = false;
    this.started = false;
  }
}

const ERECT_COLOR = { hue: -26, saturation: -16, brightness: -5 };

export class PhillyTrainErect extends PhillyTrain {
  constructor(stage, play) {
    super(stage, play);
    this.colors = [0xb66f43, 0x329a6d, 0x932c28, 0x2663ac, 0x502d64];
  }

  build() {
    super.build();
    adjustColor(this.prop('train'), ERECT_COLOR);
  }

  characterAdded(character) {
    adjustColor(character, ERECT_COLOR);
  }
}
