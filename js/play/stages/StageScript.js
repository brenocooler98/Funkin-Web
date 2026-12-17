import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';

export class StageScript {
  constructor(stage, play) {
    this.stage = stage;
    this.play = play;
    this.weather = null;
  }

  get bf() {
    return this.stage.characters.bf;
  }

  get gf() {
    return this.stage.characters.gf;
  }

  get dad() {
    return this.stage.characters.dad;
  }

  prop(name) {
    return this.stage.props.get(name);
  }

  loadImages(...keys) {
    return Promise.all(keys.map((key) => Frames.auto(Paths.image(key, this.stage.level))));
  }

  loadSounds(...keys) {
    return SoundEffects.preload(keys, this.stage.level);
  }

  sound(key, volume = 1) {
    return this.play.playSound(key, volume, this.stage.level);
  }

  sprite(key, x, y) {
    return new Sprite(x, y).setSheet(Assets.get(`frames:${Paths.image(key, this.stage.level)}`));
  }

  async load() {}

  build() {}

  characterAdded() {}

  start() {}

  cameraStart() {}

  songEvent() {}

  noteEvent() {}

  singers() {
    return null;
  }

  stepHit() {}

  beatHit() {}

  update() {}

  reset() {}

  died() {}

  destroy() {}
}
