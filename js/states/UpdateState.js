import { Game } from '../engine/Game.js';
import { State } from '../engine/State.js';
import { Update } from '../engine/Update.js';
import { TitleState } from './TitleState.js';

const MINIMUM_TIME = 1200;
const SETTLE_TIME = 500;

const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

export class UpdateState extends State {
  async load(loader) {
    await Promise.all([Update.install((progress) => (loader.progress = progress)), wait(MINIMUM_TIME)]);
    loader.progress = 1;
    await wait(SETTLE_TIME);
  }

  update(elapsed) {
    super.update(elapsed);
    Game.switchState(new TitleState());
  }

  draw(renderer) {
    renderer.fill(0x000000, 1);
  }
}
