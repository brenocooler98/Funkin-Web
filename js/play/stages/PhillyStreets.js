import { Save } from '../../data/Save.js';
import { adjustColor } from '../../engine/AdjustColor.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Ease } from '../../engine/Ease.js';
import { chance, lerp, randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Backdrop } from './Backdrop.js';
import { Rain, Shade } from './Rain.js';
import { StageScript } from './StageScript.js';

const PARKED = [1200, 818];
const APPROACH = [[1173.4, 860.7], [1383.4, 835.7], [1563.4, 826.7]];
const DEPART = [[1563.4, 826.7], [2093.4, 761.7], [2795.4, 1058.7]];
const PASS = [[1263.4, 850.7], [2093.4, 761.7], [2795.4, 1058.7]];
const RETURN = [[2795.4, 1018.7], [2093.4, 781.7], [1263.4, 870.7]];
const CARS = [
  { offset: [0, 0], fast: [1, 1.7], slow: [1, 1.7] },
  { offset: [20, -15], fast: [0.6, 1.2], slow: [0.9, 1.5] },
  { offset: [30, 50], fast: [1.5, 2.5], slow: [1.5, 2.5] },
  { offset: [10, 60], fast: [1.5, 2.5], slow: [1.5, 2.5] }
];
const RAIN = { darnell: [0, 0.1], 'lit-up': [0.1, 0.2], '2hot': [0.2, 0.4] };

export class PhillyStreets extends StageScript {
  constructor(stage, play) {
    super(stage, play);
    this.skybox = 'phillyStreets/phillySkybox';
    this.rainColor = '#8fa6dc';
    this.rainTint = 0x6680cc;
    this.rainDensity = 1;
    this.rainFactor = 1;
  }

  load() {
    return this.loadImages(this.skybox);
  }

  build() {
    const sky = new Backdrop(Assets.get(`frames:${Paths.image(this.skybox, this.stage.level)}`), -139, -249);
    sky.setScale(0.65);
    sky.updateHitbox();
    sky.setScroll(0.1);
    sky.zIndex = 10;
    sky.velocity.x = -14.3;
    this.stage.add(sky);
    this.rain = this.stage.add(new Rain(this.rainColor, { tint: this.rainTint, density: this.rainDensity }));
    this.weather = this.rain;
    this.shade = this.stage.add(new Shade(299));
    for (const [name, prop] of this.stage.props) {
      if (!name.endsWith('_lightmap')) continue;
      prop.blend = 'add';
      prop.alpha = 0.6;
    }
    this.reset();
  }

  reset() {
    this.stopped = false;
    this.lastChange = 0;
    this.interval = 8;
    this.waiting = false;
    this.busy = { phillyCars: false, phillyCars2: false };
    this.shade.alpha = 0;
    this.play.tweens.cancel(this.shade);
    for (const name of ['phillyCars', 'phillyCars2']) {
      const car = this.prop(name);
      this.play.tweens.cancel(car);
      Object.assign(car, { x: PARKED[0], y: PARKED[1], angle: 0 });
    }
    this.prop('phillyTraffic').playAnimation('togreen');
  }

  darken() {
    const { tweens } = this.play;
    tweens.cancel(this.shade);
    this.shade.alpha = 0.93;
    tweens.tween(this.shade, { alpha: 0.87 }, 1 / 24, { onComplete: () => tweens.tween(this.shade, { alpha: 0 }, 1.4) });
  }

  drive(name, path, angles, speed, options = {}) {
    const car = this.prop(name);
    const settings = CARS[randomInt(0, 3)];
    this.busy[name] = true;
    this.play.tweens.cancel(car);
    car.playAnimation(`car${CARS.indexOf(settings) + 1}`, true);
    [car.offset.x, car.offset.y] = settings.offset;
    this.follow(car, path, angles, randomFloat(...settings[speed]), options);
  }

  follow(car, path, [from, to], duration, { ease, startDelay = 0, onComplete }) {
    this.play.tweens.curve(car, path, duration, { ease, startDelay, onUpdate: () => (car.angle = lerp(from, to, car.progress)), onComplete });
  }

  depart() {
    this.waiting = false;
    const car = this.prop('phillyCars');
    this.follow(car, DEPART, [-5, 18], randomFloat(1.8, 3), { ease: Ease.sineIn, startDelay: randomFloat(0.2, 1.2), onComplete: () => (this.busy.phillyCars = false) });
  }

  changeLights(beat) {
    this.lastChange = beat;
    this.stopped = !this.stopped;
    this.interval = this.stopped ? 20 : 30;
    this.prop('phillyTraffic').playAnimation(this.stopped ? 'tored' : 'togreen', true);
    if (!this.stopped && this.waiting) this.depart();
  }

  beatHit(beat) {
    if (beat === this.lastChange + this.interval) {
      this.changeLights(beat);
      return;
    }
    if (chance(10) && !this.busy.phillyCars) {
      if (this.stopped) {
        this.drive('phillyCars', APPROACH, [-7, -5], 'slow', {
          ease: Ease.cubeOut,
          onComplete: () => {
            this.waiting = true;
            if (!this.stopped) this.depart();
          }
        });
      } else {
        this.drive('phillyCars', PASS, [-8, 18], 'fast', { onComplete: () => (this.busy.phillyCars = false) });
      }
    }
    if (chance(10) && !this.busy.phillyCars2 && !this.stopped) this.drive('phillyCars2', RETURN, [18, -8], 'fast', { onComplete: () => (this.busy.phillyCars2 = false) });
  }

  update() {
    const [from, to] = RAIN[this.play.song.id] ?? [0, 0.1];
    const length = this.play.instrumental?.length || 1;
    this.rain.intensity = lerp(from, to, Math.max(0, Math.min(1, this.play.conductor.songPosition / length))) * this.rainFactor;
  }
}

const COLORS = { hue: -5, saturation: -40, contrast: -25, brightness: -20 };

const MISTS = [
  { image: 'mistMid', y: 660, rate: 0.35, range: 70, scroll: 1.2, zIndex: 1000, alpha: 0.6, speed: 172, scale: 1 },
  { image: 'mistMid', y: 500, rate: 0.3, range: 80, scroll: 1.1, zIndex: 1000, alpha: 0.6, speed: 150, scale: 1 },
  { image: 'mistBack', y: 540, rate: 0.4, range: 60, scroll: 1.2, zIndex: 1001, alpha: 0.8, speed: -80, scale: 1 },
  { image: 'mistMid', y: 230, rate: 0.3, range: 70, scroll: 0.95, zIndex: 99, alpha: 0.5, speed: -50, scale: 0.8 },
  { image: 'mistBack', y: 170, rate: 0.35, range: 50, scroll: 0.8, zIndex: 88, alpha: 1, speed: 40, scale: 0.7 },
  { image: 'mistMid', y: -80, rate: 0.08, range: 100, scroll: 0.5, zIndex: 39, alpha: 1, speed: 20, scale: 1.1 }
];

export class PhillyStreetsErect extends PhillyStreets {
  constructor(stage, play) {
    super(stage, play);
    this.skybox = 'phillyStreets/erect/phillySkybox';
    this.rainColor = '#a8adb5';
    this.rainTint = 0xa8adb5;
    this.rainDensity = 2.5;
    this.rainFactor = 0.1;
    this.time = 0;
  }

  load() {
    return Promise.all([super.load(), this.loadImages('phillyStreets/erect/mistMid', 'phillyStreets/erect/mistBack')]);
  }

  build() {
    super.build();
    this.prop('grey1').blend = 'add';
    this.prop('grey2').blend = 'multiply';
    this.mists = (Save.options.lowQuality ? [] : MISTS).map((settings) => {
      const mist = new Backdrop(Assets.get(`frames:${Paths.image(`phillyStreets/erect/${settings.image}`, this.stage.level)}`), -650, settings.y);
      mist.setScale(settings.scale);
      mist.setScroll(settings.scroll);
      mist.zIndex = settings.zIndex;
      mist.blend = 'add';
      mist.color = 0x5c5c5c;
      mist.alpha = settings.alpha;
      mist.velocity.x = settings.speed;
      return this.stage.add(mist);
    });
  }

  characterAdded(character) {
    adjustColor(character, COLORS);
  }

  update(elapsed) {
    super.update(elapsed);
    this.time += elapsed;
    this.mists.forEach((mist, index) => {
      mist.y = MISTS[index].y + Math.sin(this.time * MISTS[index].rate) * MISTS[index].range;
    });
  }
}
