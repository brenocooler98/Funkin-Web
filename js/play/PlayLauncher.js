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

  async leave(params) {
    const { song, story, difficulty } = params;
    const next = story ? new StoryMenuState(story.level, difficulty) : new FreeplayState(song.id, difficulty, { skipIntro: true });
    const { player } = song.metadata[song.variationOf(difficulty)].playData.characters;
    const pack = song.stickerPackOf(difficulty) ?? (await Registry.playerOf(player))?.data.stickerPack;
    return Game.switchWithStickers(next, pack);
  }
};
