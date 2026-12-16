import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Sprite } from '../../engine/Sprite.js';
import { Character } from '../Character.js';

const BULLET = 'weekend1:PicoBullet';
const SHOTS = ['shot1', 'shot2', 'shot3', 'shot4'];
const WEEKEND_SOUNDS = ['Gun_Prep', 'Pico_Bonk', ...SHOTS];

class Casing extends Sprite {
  constructor(x, y) {
    super(x, y);
    this.setSheet(Assets.get(`frames:${Paths.image(BULLET)}`));
    this.animation.addByPrefix('pop', 'Pop0');
    this.animation.addByPrefix('idle', 'Bullet0', { looped: true });
    this.animation.play('pop');
    this.animation.onFrame = (name, frame) => {
      if (name === 'pop' && frame === 40) this.roll();
    };
    this.zIndex = 1900;
    this.spin = 0;
    this.drag = 0;
  }

  roll() {
    const { frame } = this.frameData;
    this.x += frame.offsetX - 1;
    this.y += frame.offsetY + 1;
    this.angle = 125.1;
    const factor = randomFloat(1, 2);
    this.drag = randomFloat(3, 10) * factor;
    this.velocity.x = 20 * factor;
    this.spin = 100;
    this.spinDrag = (this.drag / this.velocity.x) * 100;
    this.animation.play('idle');
  }

  update(elapsed) {
    super.update(elapsed);
    if (!this.spin) return;
    this.velocity.x = Math.max(0, this.velocity.x - this.drag * elapsed);
    this.spin = Math.max(0, this.spin - this.spinDrag * elapsed);
    this.angle += this.spin * elapsed;
  }
}

export class Pico extends Character {
  constructor(id, data) {
    super(id, data);
    this.lockExceptions.push('shoot');
    this.casings = [];
  }

  get armed() {
    return this.animation.has('cock');
  }

  attach(stage, play) {
    this.stage = stage;
    this.play = play;
    for (const casing of this.casings) stage.remove(casing);
    this.casings = [];
    this.visible = true;
    this.animation.onFrame = (name, frame) => {
      if (name === 'cock' && frame === 3 && Assets.get(`frames:${Paths.image(BULLET)}`)) this.dropCasing();
    };
  }

  async loadExtras(play) {
    if (play.metadata.playData.stage.startsWith('phillyStreets')) {
      await Promise.all([Frames.sparrow(Paths.image(BULLET)), play.loadSounds(WEEKEND_SOUNDS, 'weekend1')]);
    }
  }

  dropCasing() {
    const casing = new Casing(this.x + 250, this.y + 100);
    this.casings.push(casing);
    this.stage.add(casing);
    this.stage.sort();
  }

  noteHit(note) {
    if (note.kind === 'weekend-1-cockgun') this.cock();
    else if (note.kind === 'weekend-1-firegun') this.shoot();
    else super.noteHit(note);
  }

  miss(note) {
    if (note.kind !== 'weekend-1-cockgun' && note.kind !== 'weekend-1-firegun') {
      super.miss(note);
      return;
    }
    this.special('shootMISS');
    this.play.playSound('Pico_Bonk', 1, 'weekend1');
  }

  cock() {
    this.special('cock');
    this.play.playSound('Gun_Prep', 1, 'weekend1');
    const ghost = Object.create(this);
    const { current, frame } = this.animation;
    ghost.animation = { current, frameIndex: current.frames[frame] };
    ghost.scale = { ...this.scale };
    ghost.alpha = 0.3;
    ghost.update = () => {};
    ghost.zIndex = this.zIndex - 3;
    this.stage.add(ghost);
    this.stage.sort();
    this.play.tweens.tween(ghost.scale, { x: ghost.scale.x * 1.3, y: ghost.scale.y * 1.3 }, 0.4);
    this.play.tweens.tween(ghost, { alpha: 0 }, 0.4, { onComplete: () => this.stage.remove(ghost) });
  }

  shoot() {
    this.special('shoot');
    this.play.playSound(SHOTS[randomInt(0, 3)], 1, 'weekend1');
  }

  animationFinished(name) {
    super.animationFinished(name);
    if (name === 'shootMISS' && this.play?.health > 0 && !this.isDead) this.flicker();
  }

  flicker() {
    const { tweens } = this.play;
    const holder = { time: 0 };
    tweens.tween(holder, { time: 1.5 }, 1.5, {
      onUpdate: () => (this.visible = Math.floor(holder.time * (holder.time < 1 ? 30 : 60)) % 2 === 0),
      onComplete: () => (this.visible = true)
    });
  }
}

export class PicoHoldingNene extends Character {
  animationFinished(name) {
    super.animationFinished(name);
    if (this.animation.has(`${name}-loop`)) this.playAnimation(`${name}-loop`, true);
  }
}
