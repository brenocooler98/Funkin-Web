import { HEIGHT, WIDTH } from '../config.js';

export class Camera {
  constructor() {
    this.scroll = { x: 0, y: 0 };
    this.zoom = 1;
    this.alpha = 1;
    this.target = null;
    this.followLerp = 0.04;
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.shakeOffset = { x: 0, y: 0 };
    this.cover = { color: 0x000000, alpha: 0 };
    this.coverRate = 0;
    this.coverTarget = 0;
    this.coverDone = null;
  }

  get matrix() {
    return [this.zoom, 0, 0, this.zoom, (WIDTH / 2) * (1 - this.zoom) + this.shakeOffset.x, (HEIGHT / 2) * (1 - this.zoom) + this.shakeOffset.y];
  }

  follow(target, followLerp = 0.04) {
    this.target = target;
    this.followLerp = followLerp;
  }

  focusOn(point) {
    this.scroll.x = point.x - WIDTH / 2;
    this.scroll.y = point.y - HEIGHT / 2;
  }

  shake(intensity, duration) {
    this.shakeIntensity = intensity;
    this.shakeTime = duration;
  }

  flash(color, duration) {
    this.startCover(color, 1, 0, duration);
  }

  fade(color, duration, inward, onComplete) {
    this.startCover(color, inward ? 1 : 0, inward ? 0 : 1, duration, onComplete);
  }

  startCover(color, from, to, duration, onComplete = null) {
    this.cover.color = color;
    this.cover.alpha = from;
    this.coverTarget = to;
    this.coverRate = (to - from) / Math.max(duration, 0.001);
    this.coverDone = onComplete;
  }

  clearCover() {
    this.cover.alpha = 0;
    this.coverRate = 0;
    this.coverDone = null;
  }

  update(elapsed) {
    if (this.shakeTime > 0) {
      this.shakeTime -= elapsed;
      const active = this.shakeTime > 0 ? this.shakeIntensity * this.zoom : 0;
      this.shakeOffset.x = (Math.random() * 2 - 1) * active * WIDTH;
      this.shakeOffset.y = (Math.random() * 2 - 1) * active * HEIGHT;
    }
    if (this.target) {
      const ratio = 1 - (1 - this.followLerp) ** (elapsed * 60);
      this.scroll.x += (this.target.x - WIDTH / 2 - this.scroll.x) * ratio;
      this.scroll.y += (this.target.y - HEIGHT / 2 - this.scroll.y) * ratio;
    }
    if (this.coverRate) {
      this.cover.alpha += this.coverRate * elapsed;
      const done = this.coverRate > 0 ? this.cover.alpha >= this.coverTarget : this.cover.alpha <= this.coverTarget;
      if (done) {
        this.cover.alpha = this.coverTarget;
        this.coverRate = 0;
        const callback = this.coverDone;
        this.coverDone = null;
        callback?.();
      }
    }
  }

  drawCover(renderer) {
    renderer.fill(this.cover.color, this.cover.alpha);
  }
}
