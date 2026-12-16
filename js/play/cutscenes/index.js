import { RosesIntro, SenpaiIntro, ThornsIntro } from './Dialogue.js';
import { DoubleIntro, HorrorIntro, SantaOutro, SserafimIntro, StressPicoOutro } from './Scenes.js';
import { videoPath, VideoCutscene } from './VideoCutscene.js';
import { DarnellIntro, TwoHotOutro } from './Weekend.js';

const STORY_INTROS = {
  ugh: (play) => new VideoCutscene(play, 'ugh'),
  guns: (play) => new VideoCutscene(play, 'guns'),
  stress: (play) => new VideoCutscene(play, 'stress'),
  darnell: (play) => new DarnellIntro(play, 'darnell'),
  senpai: (play) => new SenpaiIntro(play, 'senpai'),
  roses: (play) => new RosesIntro(play, 'roses', { censored: true }),
  thorns: (play) => new ThornsIntro(play, 'thorns')
};

const STORY_OUTROS = {
  '2hot': (play) => new TwoHotOutro(play),
  blazin: (play) => new VideoCutscene(play, 'blazin', { ending: true })
};

const INTROS = {
  'winter-horrorland': (play) => new HorrorIntro(play),
  spaghetti: (play) => new SserafimIntro(play),
  'senpai:pico': (play) => new SenpaiIntro(play, 'senpai-pico'),
  'roses:pico': (play) => new RosesIntro(play, 'roses-pico', { censored: true }),
  'stress:pico': (play) => new VideoCutscene(play, 'stress-pico')
};

const OUTROS = {
  'eggnog:erect': (play) => new SantaOutro(play),
  'stress:pico': (play) => new StressPicoOutro(play)
};

const SONG_VIDEOS = { ugh: ['ugh'], guns: ['guns'], stress: ['stress', 'stress-pico'], darnell: ['darnell'], '2hot': ['2hot'], blazin: ['blazin'] };

export const songVideos = (id) => (SONG_VIDEOS[id] ?? []).map(videoPath);

export function createCutscenes(play) {
  const { song, variation, metadata, params } = play;
  const { stage, characters } = metadata.playData;
  const pick = (always, story) => always[`${song.id}:${variation}`] ?? always[song.id] ?? (params.story ? story[song.id] : null);
  const double = stage === 'phillyTrainErect' && characters.player === 'pico-playable';
  const intro = double ? (entry) => new DoubleIntro(entry) : pick(INTROS, STORY_INTROS);
  return { intro: intro?.(play) ?? null, outro: pick(OUTROS, STORY_OUTROS)?.(play) ?? null };
}
