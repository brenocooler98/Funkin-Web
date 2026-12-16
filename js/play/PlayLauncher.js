import { Registry } from '../data/Registry.js';
import { Game } from '../engine/Game.js';
import { FreeplayState } from '../states/FreeplayState.js';
import { LoadingScreen } from '../states/LoadingScreen.js';
import { ResultState } from '../states/ResultState.js';
import { StoryMenuState } from '../states/StoryMenuState.js';
import { PlayState } from './PlayState.js';
import { emptyTallies } from './Scoring.js';

export const PlayLauncher = {
  launch(params) {
    return Game.switchState(new PlayState(params), { loader: new LoadingScreen() });
  },

  async freeplay(song, difficulty) {
    return PlayLauncher.launch({ song, difficulty, story: null });
  },

  async story(level, difficulty) {
    const song = await Registry.loadSong(level.songs[0]);
    const story = { level: level.id, name: level.name, songs: level.songs, index: 0, score: 0, valid: true, tallies: emptyTallies() };
    return PlayLauncher.launch({ song, difficulty, story });
  },

  results(params) {
    return Game.switchState(new ResultState(params));
  },

  leave(params) {
    return Game.switchState(params.story ? new StoryMenuState(params.story.level, params.difficulty) : new FreeplayState(params.song.id, params.difficulty));
  }
};
