import { Camera } from './Camera.js';
import { Group, imagesOf } from './Sprite.js';
import { TweenManager } from './Tween.js';

export class State {
  constructor() {
    this.camera = new Camera();
    this.group = new Group();
    this.tweens = new TweenManager();
    this.substate = null;
  }

  async load() {}

  create() {}

  get images() {
    return imagesOf(this.group.members);
  }

  add(member) {
    return this.group.add(member);
  }

  remove(member) {
    this.group.remove(member);
  }

  async openSubstate(substate) {
    this.substate = substate;
    substate.parent = this;
    await substate.load();
    if (this.substate === substate) {
      substate.create();
      substate.ready = true;
    }
  }

  closeSubstate() {
    this.substate?.destroy();
    this.substate = null;
  }

  update(elapsed) {
    this.tweens.update(elapsed);
    this.group.update(elapsed);
    this.camera.update(elapsed);
  }

  draw(renderer) {
    this.group.draw(renderer, this.camera);
    this.camera.drawCover(renderer);
  }

  destroy() {
    this.tweens.clear();
  }
}
