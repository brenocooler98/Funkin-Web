import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets } from '../../engine/Assets.js';
import { randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Sound, SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';

const TV_SYMBOL = 'Boyfriend DJ watchin tv OG';
const TV_SOUNDS = ['remote_click', 'tv_on', 'channel_switch'];
const EGG_PERIOD = 60;
const CARTOON_PERIOD = 120;

const atlasOf = (player) => `preload/images/${player.data.freeplayDJ.assetPath}`;

export class FreeplayDJ extends Sprite {
  constructor(player) {
    super();
    this.atlas = Assets.get(`atlas:${atlasOf(player)}`);
    this.stageMatrix = true;
    for (const { name, prefix } of player.data.freeplayDJ.animations) this.animation.addFromAtlas(name, prefix);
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

  static load(player) {
    return AnimateAtlas.load(atlasOf(player), true);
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

  toCharSelect() {
    this.animation.play('charSelect', true);
    this.stopCartoon();
  }

  finishAnimation(name) {
    if (name === 'confirm' || name === 'charSelect') return;
    if (name === 'intro') this.onIntroDone?.();
    if (name === 'idle' && this.idleTime >= EGG_PERIOD && !this.seenEgg) {
      this.seenEgg = true;
      this.animation.play('idleEasterEgg', true);
      return;
    }
    if (name === 'idle' && this.idleTime >= CARTOON_PERIOD && this.animation.has('cartoon')) {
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
