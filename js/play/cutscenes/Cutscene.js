import { WIDTH } from '../../config.js';
import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Camera } from '../../engine/Camera.js';
import { Input } from '../../engine/Input.js';
import { Sound } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Text } from '../../engine/Text.js';
import { TweenManager } from '../../engine/Tween.js';

const CONFIRM_WINDOW = 0.5;
const FADE = 0.5;

export class Cutscene {
  constructor(play) {
    this.play = play;
    this.tweens = new TweenManager();
    this.camera = new Camera();
    this.overlay = { color: 0x000000, alpha: 0 };
    this.label = 'Cutscene';
    this.restartable = false;
    this.ready = false;
    this.done = false;
    this.onEnd = null;
  }

  async prepare() {
    this.ready = (await this.load()) !== false;
  }

  async load() {}

  start() {}

  step() {}

  paint() {}

  clean() {}

  skip() {
    this.end();
  }

  restart() {}

  pause() {}

  resume() {}

  end() {
    if (this.done) return;
    this.done = true;
    this.tweens.clear();
    this.clean();
    this.onEnd?.();
  }

  update(elapsed) {
    if (this.done) return;
    this.tweens.update(elapsed);
    if (!this.done) this.step(elapsed);
  }

  draw(renderer) {
    this.paint(renderer);
    renderer.fill(this.overlay.color, this.overlay.alpha);
  }

  destroy() {
    this.tweens.clear();
  }

  at(time, callback) {
    return this.tweens.timer(time, callback);
  }

  fade(alpha, duration, options = {}) {
    return this.tweens.tween(this.overlay, { alpha }, duration, options);
  }

  sound(key, volume = 1, level = null) {
    return this.play.playSound(key, volume, level);
  }

  music(key, options) {
    const buffer = Assets.get(Paths.music(key));
    if (!buffer) return null;
    const sound = new Sound(buffer, options);
    this.play.sounds.add(sound);
    return sound.play(0);
  }

  stopSound(sound) {
    if (!sound) return;
    this.play.sounds.delete(sound);
    sound.destroy();
  }

  fadeSound(sound, duration) {
    if (sound?.buffer) this.tweens.tween(sound, { volume: 0 }, duration);
  }

  act(character, name) {
    character.locked = false;
    character.playAnimation(name, true, true);
  }

  look(x, y, duration = 0, ease) {
    const { play } = this;
    play.followTween?.cancel();
    Object.assign(play.followPoint, { x, y });
    if (!duration) {
      play.camera.follow(play.followPoint);
      play.camera.focusOn(play.followPoint);
      return;
    }
    play.camera.target = null;
    play.followTween = play.tweens.tween(play.camera.scroll, { x: x - WIDTH / 2, y: y - 360 }, duration, { ease, onComplete: () => play.camera.follow(play.followPoint) });
  }

  zoom(value, duration = 0, ease) {
    const { play } = this;
    play.zoomTween?.cancel();
    if (duration) play.zoomTween = play.tweens.tween(play, { cameraZoom: value }, duration, { ease });
    else play.cameraZoom = value;
  }

  atlas(key, x, y, labels = null) {
    const sprite = new Sprite(x, y);
    sprite.setAtlas(Assets.get(`atlas:${Paths.atlasFolder(key)}`));
    if (labels) for (const name of labels) sprite.animation.addFromAtlas(name, name);
    else sprite.animation.addTimeline('scene');
    return sprite;
  }

  place(sprite, zIndex) {
    const { stage } = this.play;
    sprite.zIndex = zIndex;
    stage.add(sprite);
    stage.sort();
    return sprite;
  }

  remove(...sprites) {
    for (const sprite of sprites) if (sprite) this.play.stage.remove(sprite);
  }

  static loadAtlases(...keys) {
    return Promise.all(keys.map((key) => AnimateAtlas.load(Paths.atlasFolder(key))));
  }
}

export class SkippableCutscene extends Cutscene {
  constructor(play) {
    super(play);
    this.hint = new Text(WIDTH - 60, 618, '', 40, { align: 'right', border: '#000000', borderSize: 2 });
    this.hint.alpha = 0;
    this.canSkip = false;
    this.locked = false;
    this.leaving = false;
  }

  advance() {
    if (this.locked || this.leaving) return;
    if (this.canSkip) {
      this.skip();
      return;
    }
    this.hint.text = Input.touch ? 'Tap again to skip' : 'Skip [ Enter ]';
    this.tweens.cancel(this.hint);
    this.tweens.tween(this.hint, { alpha: 1 }, CONFIRM_WINDOW);
    this.at(CONFIRM_WINDOW, () => (this.canSkip = true));
  }

  lockSkip() {
    this.locked = true;
    this.hideHint();
  }

  hideHint() {
    this.tweens.cancel(this.hint);
    this.tweens.tween(this.hint, { alpha: 0 }, FADE);
  }

  skip() {
    if (this.leaving) return;
    this.leaving = true;
    this.tweens.clear();
    this.hideHint();
    this.fade(1, FADE);
    this.silence(FADE);
    this.at(FADE, () => this.skipped());
  }

  silence() {}

  skipped() {
    this.end();
    this.revealStage();
  }

  revealStage() {
    if (!this.play.ended) this.play.camera.fade(0x000000, FADE, true);
  }

  paint(renderer) {
    this.hint.draw(renderer, this.camera);
  }
}
