import { DEFAULT_BINDS } from '../engine/Input.js';

const KEY = 'funkin-web-save';

const DEFAULT_OPTIONS = {
  downscroll: false,
  ghostTapping: true,
  flashing: true,
  zoomCamera: true,
  botplay: false,
  practice: false,
  lowQuality: false,
  showFps: false,
  offset: 0,
  strumlineBackground: 0,
  volume: 1
};

const ranks = ['shit', 'good', 'great', 'excellent', 'perfect', 'perfectGold'];

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

const stored = read();

export const Save = {
  options: { ...DEFAULT_OPTIONS, ...stored.options },
  binds: { ...structuredClone(DEFAULT_BINDS), ...stored.binds },
  songs: stored.songs ?? {},
  levels: stored.levels ?? {},

  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ options: Save.options, binds: Save.binds, songs: Save.songs, levels: Save.levels }));
    } catch {
      return false;
    }
    return true;
  },

  song(id, difficulty) {
    return Save.songs[`${id}:${difficulty}`] ?? null;
  },

  level(id, difficulty) {
    return Save.levels[`${id}:${difficulty}`] ?? null;
  },

  setSong(id, difficulty, result) {
    const key = `${id}:${difficulty}`;
    const previous = Save.songs[key];
    const best = !previous || result.score > previous.score;
    const rank = previous && ranks.indexOf(previous.rank) > ranks.indexOf(result.rank) ? previous.rank : result.rank;
    Save.songs[key] = {
      score: Math.max(result.score, previous?.score ?? 0),
      completion: Math.max(result.completion, previous?.completion ?? 0),
      rank
    };
    Save.flush();
    return best;
  },

  setLevel(id, difficulty, score) {
    const key = `${id}:${difficulty}`;
    const best = !(key in Save.levels) || score > Save.levels[key].score;
    if (best) Save.levels[key] = { score };
    Save.flush();
    return best;
  },

  clearScores() {
    Save.songs = {};
    Save.levels = {};
    Save.flush();
  }
};
