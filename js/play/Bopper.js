import { Sprite } from '../engine/Sprite.js';

export class Bopper extends Sprite {
  constructor(danceEvery = 0) {
    super();
    this.danceEvery = danceEvery;
    this.shouldBop = true;
    this.idleSuffix = '';
    this.hasDanced = false;
    this.animationOffsets = new Map();
    this.animationOffset = [0, 0];
    this.globalOffsets = [0, 0];
    this.locked = false;
    this.lockExceptions = [];
    this.animation.onFinish = (name) => this.animationFinished(name);
  }

  animationFinished() {
    this.locked = false;
  }

  resolveAnimation(name) {
    let current = name;
    while (!this.animation.has(current)) {
      const index = current.lastIndexOf('-');
      if (index < 0) return null;
      current = current.slice(0, index);
    }
    return current;
  }

  playAnimation(name, restart = false, ignoreOther = false, reversed = false) {
    if (this.locked && !(this.animation.name === name && restart) && !this.lockExceptions.some((entry) => name.startsWith(entry))) return;
    const resolved = this.resolveAnimation(name);
    if (!resolved) return;
    this.animation.play(resolved, restart, reversed);
    if (ignoreOther) this.locked = true;
    this.animationOffset = this.animationOffsets.get(resolved) ?? [0, 0];
  }

  dance(force = false) {
    if (this.animation.has('danceLeft')) {
      this.playAnimation(`${this.hasDanced ? 'danceRight' : 'danceLeft'}${this.idleSuffix}`, force);
      this.hasDanced = !this.hasDanced;
    } else {
      this.playAnimation(`idle${this.idleSuffix}`, force);
    }
  }

  stepHit(step) {
    if (this.danceEvery > 0 && step % Math.round(this.danceEvery * 4) === 0) this.dance(this.shouldBop);
  }

  screenPosition(camera) {
    const position = super.screenPosition(camera);
    position.x -= (this.animationOffset[0] - this.globalOffsets[0]) * this.scale.x;
    position.y -= (this.animationOffset[1] - this.globalOffsets[1]) * this.scale.y;
    return position;
  }
}
