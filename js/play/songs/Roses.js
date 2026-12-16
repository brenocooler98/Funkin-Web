import { SongScript } from './SongScript.js';

const OUTRO_BEAT = 180;
const RED = 0xff1b31;

export class Roses extends SongScript {
  start() {
    this.red = { alpha: 0 };
  }

  beatHit(beat) {
    if (beat !== OUTRO_BEAT || !this.play.params.story) return;
    this.play.tweens.tween(this.play, { hudAlpha: 0 }, 1.5);
    this.play.tweens.tween(this.red, { alpha: 1 }, 2);
  }

  draw(renderer) {
    renderer.fill(RED, this.red.alpha);
  }
}
