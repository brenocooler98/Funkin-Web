import { Blazin } from './Blazin.js';
import { Roses } from './Roses.js';
import { SongScript } from './SongScript.js';
import { TwoHot } from './TwoHot.js';

const SCRIPTS = { '2hot': TwoHot, blazin: Blazin, roses: Roses };

export function createSongScript(play) {
  return new (SCRIPTS[play.song.id] ?? SongScript)(play);
}
