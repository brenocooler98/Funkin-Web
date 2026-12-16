import { LEVELS } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Assets, Paths } from './Assets.js';

const WORKERS = 5;
const MENU_PREFIXES = [
  'preload/images/freeplay/',
  'preload/images/mainmenu/',
  'preload/images/storymenu/',
  'preload/images/fonts/',
  'preload/images/transitionSwag/',
  'preload/data/levels/',
  'preload/data/stickerpacks/',
  'preload/data/ui/freeplay/',
  'preload/data/characters/',
  'preload/data/stages/',
  'preload/data/notestyles/',
  'shared/images/transitionSwag/stickers-set-1/',
  'shared/sounds/stickersounds/',
  'preload/music/freakyMenu/',
  'preload/music/offsetsLoop/',
  'shared/music/freakyMenu/',
  'shared/music/offsetsLoop/',
  ...['menuBG', 'menuBGMagenta', 'menuDesat', 'checkboxThingie', 'backButton', 'digital_numbers', 'funkay'].map((name) => `preload/images/${name}.`),
  ...['fav', 'unfav', 'scrollMenu', 'confirmMenu', 'cancelMenu'].map((name) => `preload/sounds/${name}.`),
  'fonts/YoureGone-Regular.otf'
];
const PLAY_PREFIXES = [
  'preload/data/players/bf.json',
  'preload/sounds/cartoons/',
  ...['remote_click', 'tv_on', 'channel_switch'].map((name) => `preload/sounds/${name}.`),
  'shared/images/resultScreen/',
  'shared/music/results',
  'shared/music/breakfast/',
  'shared/music/breakfast.',
  'shared/music/gameplay/',
  'shared/sounds/gameplay/',
  'shared/sounds/missnote'
];
const SKIPPED = /-pico[./]|\/ref\.png$/;
const ALL = 'all';

export const MISSING_MESSAGE = 'You are offline. Download this week in Options, Offline Mode';

const usable = (path) => !/\.(ogg|mp3)$/.test(path) || path.endsWith(`.${Assets.soundExtension}`);

const listAll = (prefixes) => prefixes.flatMap((prefix) => Assets.list(prefix)).filter((path) => usable(path) && !SKIPPED.test(path));

const sizeOf = (paths) => paths.reduce((total, path) => total + Assets.size(path), 0);

function imageFiles(key, level = null) {
  const folder = Paths.atlasFolder(key, level);
  const path = Paths.image(key, level);
  const files = path ? ['.png', '.xml', '.txt'].map((extension) => path.replace(/\.png$/, extension)).filter(Assets.exists) : [];
  return folder ? [...files, ...Assets.list(`${folder}/`)] : files;
}

async function characterFiles(id) {
  const data = await Registry.character(id);
  const keys = new Set([data.assetPath, ...data.animations.map((animation) => animation.assetPath).filter(Boolean)]);
  const icon = Paths.image(`default:icons/icon-${data.healthIcon?.id ?? id}`) ?? Paths.image('default:icons/icon-face');
  return [Paths.data(`characters/${id}.json`), icon, icon.replace(/\.png$/, '.xml'), ...[...keys].flatMap((key) => imageFiles(key))].filter(Assets.exists);
}

async function styleFiles(id) {
  const { assets } = await Registry.noteStyle(id);
  const files = [Paths.data(`notestyles/${id}.json`)];
  const visit = (value) => {
    if (!value || typeof value !== 'object') return;
    if (value.assetPath) files.push(...imageFiles(value.assetPath));
    if (value.audioPath) files.push(Paths.sound(value.audioPath));
    Object.values(value).forEach(visit);
  };
  visit(assets);
  return files.filter(Boolean);
}

async function stageFiles(id) {
  const data = await Registry.stage(id);
  const level = data.directory ?? 'shared';
  const props = data.props.filter(({ assetPath }) => !assetPath.startsWith('#')).flatMap(({ assetPath }) => imageFiles(assetPath, level));
  return { level, files: [Paths.data(`stages/${id}.json`), ...props] };
}

async function songFiles(song, variation) {
  const { playData } = song.metadata[variation];
  const { player, girlfriend, opponent, playerVocals, opponentVocals } = playData.characters;
  const suffix = variation === 'default' ? '' : `-${variation}`;
  const [stage, style, ...characters] = await Promise.all([stageFiles(playData.stage), styleFiles(playData.noteStyle), ...[player, girlfriend, opponent].filter(Boolean).map(characterFiles)]);
  const files = [
    Paths.data(`songs/${song.id}/${song.id}-chart${suffix}.json`),
    song.instrumental(variation),
    ...song.voices(variation, playerVocals, player),
    ...song.voices(variation, opponentVocals, opponent),
    ...imageFiles('healthBar'),
    ...imageFiles('pauseButton'),
    ...stage.files,
    ...style,
    ...characters.flat()
  ];
  return { level: stage.level, files: files.filter((path) => path && usable(path)) };
}

async function stickerFiles(pack) {
  const path = Paths.data(`stickerpacks/${pack}.json`);
  if (!Assets.exists(path)) return [];
  const { stickers } = await Assets.json(path, true);
  return stickers.flatMap((key) => imageFiles(key));
}

async function menuFiles() {
  const levels = await Registry.loadLevels();
  const songs = levels.flatMap((level) => level.songs.map((id) => `preload/data/songs/${id}/${id}-metadata`));
  return [...new Set(listAll([...MENU_PREFIXES, ...songs]))];
}

async function weekFiles(level) {
  const files = new Set([...(await menuFiles()), ...listAll(PLAY_PREFIXES)]);
  const add = (paths) => paths.forEach((path) => files.add(path));
  for (const id of level.songs) {
    const song = await Registry.loadSong(id);
    for (const [variation, { playData }] of Object.entries(song.metadata)) {
      const needed = await songFiles(song, variation);
      add(needed.files);
      if (needed.level !== 'shared') add(listAll(['images', 'sounds', 'music'].map((folder) => `${needed.level}/${folder}/`)));
      if (playData.stickerPack) add(await stickerFiles(playData.stickerPack));
      const chart = await Assets.json(Paths.data(`songs/${id}/${id}-chart${variation === 'default' ? '' : `-${variation}`}.json`));
      add(chart.events.filter((event) => event.e === 'SetHealthIcon').flatMap((event) => imageFiles(`default:icons/icon-${event.v.id}`)));
    }
  }
  return [...files];
}

async function holdScreen() {
  try {
    return await navigator.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export const Offline = {
  packs: [],
  saved: new Set(),
  active: null,
  token: null,
  queue: [],
  failure: null,
  onFinished: null,
  preparing: null,
  savingMenus: false,

  async prepare() {
    Offline.saved = await Assets.saved();
    if (Offline.packs.length) return;
    Offline.preparing ??= (async () => {
      const levels = await Registry.loadLevels();
      const weeks = await Promise.all(levels.map(async (level, index) => ({ id: level.id, name: index ? `Week ${index}` : 'Tutorial', songs: level.songs, files: await weekFiles(level) })));
      const files = [...new Set(weeks.flatMap((week) => week.files))];
      Offline.packs = [{ id: ALL, name: 'All weeks', songs: [], files }, ...weeks];
    })().finally(() => (Offline.preparing = null));
    await Offline.preparing;
  },

  missing(pack) {
    return pack.files.filter((path) => !Offline.saved.has(path));
  },

  status(pack) {
    const missing = Offline.missing(pack);
    const total = sizeOf(pack.files);
    const left = sizeOf(missing);
    const state = !missing.length ? 'saved' : Offline.active === pack ? 'active' : Offline.queue.includes(pack) ? 'queued' : 'idle';
    return { state, left, total, progress: total ? (total - left) / total : 1 };
  },

  download(pack) {
    if (Offline.active === pack || Offline.queue.includes(pack)) return;
    Offline.failure = null;
    Offline.queue.push(pack);
    if (!Offline.active) Offline.run();
  },

  cancel(pack) {
    Offline.queue = Offline.queue.filter((entry) => entry !== pack);
    if (Offline.active === pack) Offline.active = Offline.token = null;
  },

  async run() {
    navigator.storage?.persist?.().catch(() => {});
    const lock = await holdScreen();
    while (!Offline.active && Offline.queue.length) {
      const pack = Offline.queue.shift();
      const token = {};
      Offline.active = pack;
      Offline.token = token;
      try {
        await Offline.fetchAll(Offline.missing(pack), () => Offline.token === token);
        if (Offline.token !== token) continue;
        Offline.onFinished?.(pack);
      } catch (error) {
        if (Offline.token !== token) continue;
        Offline.queue = [];
        Offline.failure = error.name === 'QuotaExceededError' ? 'There is not enough free space on this device' : 'The download stopped. Check your connection and select it again to continue';
      }
      Offline.active = Offline.token = null;
    }
    lock?.release().catch(() => {});
  },

  async fetchAll(paths, wanted = () => true) {
    const files = [...paths];
    const work = async () => {
      while (files.length && wanted()) {
        const path = files.shift();
        try {
          await Assets.prefetch(path);
        } catch (error) {
          files.length = 0;
          throw error;
        }
        Offline.saved.add(path);
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, work));
  },

  async remove(pack) {
    Offline.cancel(pack);
    const others = pack.id === ALL ? [] : Offline.packs.filter((entry) => entry !== pack && entry.id !== ALL && Offline.status(entry).state !== 'idle');
    const kept = new Set([...(await menuFiles()), ...others.flatMap((entry) => entry.files)]);
    await Promise.all(pack.files.filter((path) => !kept.has(path)).map(async (path) => {
      await Assets.evict(path);
      Offline.saved.delete(path);
    }));
  },

  async saveMenus() {
    if (Offline.savingMenus || !Assets.cacheable) return;
    Offline.savingMenus = true;
    try {
      await Offline.fetchAll(await menuFiles());
    } catch {
      Offline.savingMenus = false;
    }
  },

  async canPlay(ids, difficulty) {
    if (navigator.onLine || !Assets.cacheable) return true;
    try {
      const saved = await Assets.saved();
      for (const id of ids) {
        const song = await Registry.loadSong(id);
        const { files } = await songFiles(song, song.variationOf(difficulty));
        if (!files.every((path) => saved.has(path))) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
};
