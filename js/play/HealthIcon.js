import { Paths, Assets } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Sprite } from '../engine/Sprite.js';
import { HEALTH_MAX } from './Scoring.js';

const ICON_SIZE = 150;
const PIXEL_SIZE = 32;
const POSITION_OFFSET = 26;

export const iconPath = (id) => Paths.image(`default:icons/icon-${id}`) ?? Paths.image('default:icons/icon-face');

export class HealthIcon extends Sprite {
  constructor(data, isPlayer) {
    super();
    this.isPlayer = isPlayer;
    this.sizeNow = ICON_SIZE;
    this.configure(data);
  }

  static load(data) {
    const path = iconPath(data.id);
    return Assets.exists(path.replace('.png', '.xml')) ? Frames.sparrow(path) : Assets.image(path);
  }

  configure(data) {
    this.data = data;
    const path = iconPath(data.id);
    const image = Assets.get(path);
    if (!image) return;
    const size = data.isPixel || image.height <= PIXEL_SIZE ? PIXEL_SIZE : ICON_SIZE;
    this.sheet = Assets.get(`frames:${path}`) ?? Frames.grid(image, size, size);
    this.smooth = size !== PIXEL_SIZE;
    this.flipX = this.isPlayer ? !data.flipX : data.flipX;
    this.staticFrame = 0;
    this.refreshFrame();
    this.resize(ICON_SIZE * data.scale);
  }

  resize(size) {
    this.sizeNow = size;
    this.setGraphicSize(Math.trunc(size), 0);
    this.updateHitbox();
    this.offset.x += this.data.offsets[0];
    this.offset.y += this.data.offsets[1];
  }

  stepHit(step, conductor, tweens) {
    if (step % 4 !== 0 || this.data.shouldBop === false) return;
    const size = ICON_SIZE * this.data.scale;
    this.tween?.cancel();
    this.tween = tweens.num(size * 1.2, size, Math.min(conductor.stepLength * 0.002, 0.175), {}, (value) => this.resize(value));
    this.resize(size * 1.2);
  }

  place(bar, health) {
    const own = this.isPlayer ? health : HEALTH_MAX - health;
    const count = this.sheet?.frames.length ?? 1;
    this.staticFrame = own < 0.4 ? Math.min(1, count - 1) : own > 1.6 && count > 2 ? 2 : 0;
    const split = bar.x + bar.width * (1 - health / HEALTH_MAX);
    this.x = this.isPlayer ? split - POSITION_OFFSET : split - (this.width - POSITION_OFFSET);
    this.y = bar.y - this.height / 2;
  }
}
