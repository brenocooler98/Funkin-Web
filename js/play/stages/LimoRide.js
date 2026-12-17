import { adjustColor } from '../../engine/AdjustColor.js';
import { chance, randomInt } from '../../engine/MathUtil.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Backdrop } from './Backdrop.js';
import { StageScript } from './StageScript.js';

const OVERLAY = 'limo/limoOverlay';

function blendSky(image, overlay) {
  const canvas = document.createElement('canvas');
  const { width, height } = image;
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = 'overlay';
  const left = overlay.width * 0.1;
  const top = overlay.height * 0.2;
  const across = overlay.width - left;
  const down = overlay.height - top;
  const right = width * 0.9;
  const bottom = height * 0.8;
  context.drawImage(overlay, left, top, across, down, 0, 0, right, bottom);
  context.drawImage(overlay, overlay.width - 1, top, 1, down, right, 0, width - right, bottom);
  context.drawImage(overlay, left, overlay.height - 1, across, 1, 0, bottom, right, height - bottom);
  context.drawImage(overlay, overlay.width - 1, overlay.height - 1, 1, 1, right, bottom, width - right, height - bottom);
  return canvas;
}

class LimoBase extends StageScript {
  load() {
    return this.loadSounds('carPass0', 'carPass1');
  }

  build() {
    this.reset();
  }

  reset() {
    const car = this.prop('fastCar');
    if (!car) return;
    car.x = -12600;
    car.y = randomInt(350, 380);
    car.velocity.x = 0;
    this.canDrive = true;
  }

  beatHit() {
    if (!chance(10) || !this.canDrive) return;
    this.canDrive = false;
    this.sound(`carPass${randomInt(0, 1)}`, 0.7);
    this.prop('fastCar').velocity.x = randomInt(170, 220) * 180;
    this.play.tweens.timer(2, () => this.reset());
  }
}

export class LimoRide extends LimoBase {
  load() {
    return Promise.all([super.load(), Assets.image(Paths.image(OVERLAY, this.stage.level))]);
  }

  build() {
    super.build();
    const sunset = this.prop('limoSunset');
    const { image } = sunset.frameData;
    sunset.setSheet(Frames.grid(blendSky(image.source ?? image, Assets.get(Paths.image(OVERLAY, this.stage.level)))));
  }
}

const ERECT_COLOR = { hue: -30, saturation: -20, brightness: -30 };

const MISTS = [
  { image: 'mistMid', y: 100, range: 200, rate: 1, scroll: 1.1, zIndex: 400, color: 0xc6bfde, alpha: 0.4, speed: 1700, scale: 1.3 },
  { image: 'mistBack', y: 0, range: 100, rate: 0.8, scroll: 1.2, zIndex: 401, color: 0x6a4da1, alpha: 1, speed: 2100, scale: 1 },
  { image: 'mistMid', y: -20, range: 200, rate: 0.5, scroll: 0.8, zIndex: 99, color: 0xa7d9be, alpha: 0.5, speed: 900, scale: 1.5 },
  { image: 'mistBack', y: -180, range: 300, rate: 0.4, scroll: 0.6, zIndex: 98, color: 0x9c77c7, alpha: 1, speed: 700, scale: 1.5 },
  { image: 'mistMid', y: -450, range: 150, rate: 0.2, scroll: 0.2, zIndex: 15, color: 0xe7a480, alpha: 1, speed: 100, scale: 1.5 }
];

export class LimoRideErect extends LimoBase {
  load() {
    return Promise.all([super.load(), this.loadImages('limo/erect/mistMid', 'limo/erect/mistBack')]);
  }

  build() {
    super.build();
    this.time = 0;
    this.starBeat = 0;
    this.starOffset = 2;
    this.mists = MISTS.map((settings) => {
      const mist = new Backdrop(Assets.get(`frames:${Paths.image(`limo/erect/${settings.image}`, this.stage.level)}`), -650, settings.y);
      mist.setScale(settings.scale);
      mist.setScroll(settings.scroll);
      mist.zIndex = settings.zIndex;
      mist.blend = 'add';
      mist.color = settings.color;
      mist.alpha = settings.alpha;
      mist.velocity.x = settings.speed;
      this.stage.add(mist);
      return mist;
    });
    if (this.prop('shootingStar')) this.prop('shootingStar').blend = 'add';
    for (const name of ['limoDancer1', 'limoDancer2', 'limoDancer3', 'limoDancer4', 'limoDancer5', 'fastCar']) {
      if (this.prop(name)) adjustColor(this.prop(name), ERECT_COLOR);
    }
  }

  characterAdded(character) {
    adjustColor(character, ERECT_COLOR);
  }

  update(elapsed) {
    this.time += elapsed;
    this.mists.forEach((mist, index) => {
      mist.y = MISTS[index].y + Math.sin(this.time * MISTS[index].rate) * MISTS[index].range;
    });
  }

  beatHit(beat) {
    super.beatHit(beat);
    if (!chance(10) || beat <= this.starBeat + this.starOffset) return;
    const star = this.prop('shootingStar');
    star.x = randomInt(50, 900);
    star.y = randomInt(-10, 20);
    star.flipX = chance(50);
    star.playAnimation('shooting star', true);
    this.starBeat = beat;
    this.starOffset = randomInt(4, 8);
  }

  reset() {
    super.reset();
    this.starBeat = 0;
  }
}
