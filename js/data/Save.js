import { DEFAULT_BINDS } from '../engine/Input.js';

const KEY = 'funkin-web-save';

const DEFAULT_OPTIONS = {
  naughtyness: true,
  downscroll: false,
  ghostTapping: true,
  flashing: true,
  zoomCamera: true,
  botplay: false,
  practice: false,
  lowQuality: false,
  haptics: 'All',
  hapticsIntensity: 1,
  debugDisplay: 'Off',
  debugDisplayBackground: 50,
  autoPause: true,
  autoFullscreen: false,
  offset: 0,
  strumlineBackground: 0,
  subtitles: true,
  hitboxMode: 'Arrows',
  invisibleHitbox: false,
  invisiblePause: false,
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

const loadBinds = (saved = {}) => Object.fromEntries(Object.entries(DEFAULT_BINDS).map(([name, keys]) => [name, [0, 1].map((index) => (saved[name] ? (saved[name][index] ?? null) : keys[index]))]));

export const Save = {
  options: { ...DEFAULT_OPTIONS, ...stored.options },
  binds: loadBinds(stored.binds),
  songs: stored.songs ?? {},
  levels: stored.levels ?? {},
  favorites: stored.favorites ?? [],
  character: stored.character ?? 'bf',
  seenCharSelect: stored.seenCharSelect ?? false,

  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ options: Save.options, binds: Save.binds, songs: Save.songs, levels: Save.levels, favorites: Save.favorites, character: Save.character, seenCharSelect: Save.seenCharSelect }));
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

  isFavorite(key) {
    return Save.favorites.includes(key);
  },

  toggleFavorite(key) {
    const favorite = !Save.isFavorite(key);
    Save.favorites = favorite ? [...Save.favorites, key] : Save.favorites.filter((entry) => entry !== key);
    Save.flush();
    return favorite;
  },

  clearData() {
    Object.assign(Save.options, DEFAULT_OPTIONS);
    Save.binds = loadBinds();
    Save.songs = {};
    Save.levels = {};
    Save.favorites = [];
    Save.character = 'bf';
    Save.seenCharSelect = false;
    Save.flush();
  }
};
