import { Save } from '../../data/Save.js';
import { chance, randomInt } from '../../engine/MathUtil.js';
import { StageScript } from './StageScript.js';

export class SpookyMansion extends StageScript {
  constructor(stage, play) {
    super(stage, play);
    this.reset();
  }

  load() {
    return this.loadSounds('thunder_1', 'thunder_2');
  }

  reset() {
    this.strikeBeat = 0;
    this.strikeOffset = 8;
  }

  flash() {
    if (Save.options.flashing) this.prop('halloweenBG')?.playAnimation('lightning', true);
  }

  strike(beat, audible) {
    if (audible) this.sound(`thunder_${randomInt(1, 2)}`);
    this.flash();
    this.strikeBeat = beat;
    this.strikeOffset = randomInt(8, 24);
    if (this.bf?.animation.has('scared') && this.bf.animation.name !== 'cheer') this.bf.playAnimation('scared', true, true);
    if (this.gf?.animation.has('scared')) this.gf.playAnimation('scared', true, true);
  }

  beatHit(beat) {
    if (beat === 4 && this.play.song.id === 'spookeez') this.strike(beat, false);
    else if (chance(10) && beat > this.strikeBeat + this.strikeOffset) this.strike(beat, true);
  }
}

export class SpookyMansionErect extends SpookyMansion {
  build() {
    for (const name of ['bgLight', 'stairsLight']) this.prop(name).alpha = 0;
  }

  flash() {
    if (!Save.options.flashing) return;
    const tweens = this.play.tweens;
    const lights = ['bgLight', 'stairsLight'].map((name) => this.prop(name));
    for (const light of lights) {
      tweens.cancel(light);
      light.alpha = 1;
    }
    tweens.timer(0.06, () => lights.forEach((light) => (light.alpha = 0)));
    tweens.timer(0.12, () => {
      for (const light of lights) {
        light.alpha = 1;
        tweens.tween(light, { alpha: 0 }, 1.5);
      }
    });
  }
}
