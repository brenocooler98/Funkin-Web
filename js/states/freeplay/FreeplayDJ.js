import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Sound, SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { ROOT } from './shared.js';

const ATLAS = `${ROOT}freeplay-boyfriend`;
const TV_SYMBOL = 'Boyfriend DJ watchin tv OG';
const TV_SOUNDS = ['remote_click', 'tv_on', 'channel_switch'];
const EGG_PERIOD = 60;
const CARTOON_PERIOD = 120;
const ANIMATIONS = { intro: 'Intro', idle: 'Idle', confirm: 'Confirm', egg: 'AFK', cartoon: 'Watching TV' };

export class FreeplayDJ extends Sprite {
  constructor() {
    super();
    this.atlas = Assets.get(`atlas:${ATLAS}`);
    this.stageMatrix = true;
    for (const [name, label] of Object.entries(ANIMATIONS)) this.animation.addFromAtlas(name, label);
    this.animation.play('intro');
    this.updateHitbox();
    this.idleTime = 0;
    this.seenEgg = false;
    this.cartoon = null;
    this.closed = false;
    this.onIntroDone = null;
    this.animation.onFinish = (name) => this.finishAnimation(name);
    this.animation.onFrame = (name, frame) => this.frameChanged(name, frame);
  }

  static load() {
    return AnimateAtlas.load(ATLAS, true);
  }

  get musicVolume() {
    return this.cartoon ? 0.15 : 1;
  }

  tvFrame(label) {
    return this.atlas.symbol(TV_SYMBOL)?.labelIndices(label)[0] ?? 0;
  }

  resetIdle() {
    this.idleTime = 0;
    this.seenEgg = false;
  }

  confirm() {
    this.animation.play('confirm', true);
    this.stopCartoon();
  }

  finishAnimation(name) {
    if (name === 'confirm') return;
    if (name === 'intro') this.onIntroDone?.();
    if (name === 'idle' && this.idleTime >= EGG_PERIOD && !this.seenEgg) {
      this.seenEgg = true;
      this.animation.play('egg', true);
      return;
    }
    if (name === 'idle' && this.idleTime >= CARTOON_PERIOD) {
      SoundEffects.preload(TV_SOUNDS).catch(() => {});
      this.animation.play('cartoon', true);
      return;
    }
    if (name === 'cartoon') {
      const label = randomInt(0, 9) === 0 ? 'CHANGE_CHANNEL' : randomInt(0, 2) === 0 ? 'BLINK' : 'LOOP';
      this.animation.play('cartoon', true, false, this.tvFrame(label));
      return;
    }
    this.animation.play('idle', true);
  }

  frameChanged(name, frame) {
    if (name !== 'cartoon') return;
    if (frame === this.tvFrame('REMOTE_CLICK')) SoundEffects.play('remote_click');
    if (frame === this.tvFrame('TV_SOUND')) this.playCartoon();
  }

  async playCartoon() {
    SoundEffects.play(this.cartoon ? 'channel_switch' : 'tv_on');
    const list = Assets.list('preload/sounds/cartoons/').filter((path) => path.endsWith(Assets.soundExtension));
    if (!list.length) return;
    const path = list[randomInt(0, list.length - 1)];
    const buffer = await Assets.sound(path).catch(() => null);
    if (!buffer || this.closed || this.animation.name !== 'cartoon') return;
    this.stopCartoon();
    this.cartoon = new Sound(buffer);
    this.cartoon.path = path;
    this.cartoon.onComplete = () => {
      if (this.animation.name === 'cartoon') this.animation.play('cartoon', true, false, this.tvFrame('CHANGE_CHANNEL'));
    };
    this.cartoon.play(randomFloat(0, Math.max(this.cartoon.length - 5000, 0)));
  }

  stopCartoon() {
    if (!this.cartoon) return;
    const { path } = this.cartoon;
    this.cartoon.destroy();
    this.cartoon = null;
    Assets.release(path);
  }

  update(elapsed) {
    if (this.animation.name === 'idle') this.idleTime += elapsed;
    super.update(elapsed);
  }

  destroy() {
    this.closed = true;
    this.stopCartoon();
  }
}
