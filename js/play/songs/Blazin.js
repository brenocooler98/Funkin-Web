import { WIDTH } from '../../config.js';
import { SongScript } from './SongScript.js';

export class Blazin extends SongScript {
  start() {
    const { opponent, player } = this.play;
    opponent.hidden = true;
    player.x = (WIDTH - player.width) / 2;
  }
}
