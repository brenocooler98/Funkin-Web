import { Registry, Song } from '../data/Registry.js';
import { songVideos } from '../play/cutscenes/index.js';
import { deathStyle, EXPLOSION } from '../play/Deaths.js';
import { twinOf } from '../play/stages/SpookyMansion.js';
import { Assets, Paths } from './Assets.js';

const WORKERS = 5;
const MENU_PREFIXES = [
  'preload/images/freeplay/',
  'preload/images/mainmenu/',
  'preload/images/storymenu/',
  'preload/images/fonts/',
  'preload/images/transitionSwag/',
  'preload/images/charSelect/',
  'preload/data/players/',
  'preload/music/stayFunky/stayFunky.',
  'preload/sounds/CS_',
  'preload/sounds/static loop.',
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
  ...['menuBG', 'menuBGMagenta', 'menuDesat', 'checkboxThingie', 'backButton', 'digital_numbers', 'digital_numbers_pico', 'funkay'].map((name) => `preload/images/${name}.`),
  ...['fav', 'unfav', 'scrollMenu', 'confirmMenu', 'cancelMenu'].map((name) => `preload/sounds/${name}.`),
  'videos/videos/introSelect.mp4',
  'fonts/YoureGone-Regular.otf'
];
const PLAY_PREFIXES = [
  'preload/sounds/cartoons/',
  ...['remote_click', 'tv_on', 'channel_switch'].map((name) => `preload/sounds/${name}.`),
  'shared/images/resultScreen/',
  'shared/music/results',
  'shared/music/breakfast/',
  'shared/music/breakfast.',
  'shared/music/breakfast-pico/',
  'shared/music/gameplay/',
  'shared/sounds/gameplay/',
  'shared/sounds/missnote',
  'shared/sounds/ANGRY_TEXT_BOX.',
  'preload/data/dialogue/',
  'fonts/pixel.otf'
];
const SKIPPED = /\/(ref|placement|charSelectTemp|bfChill|picoChill|gfChill|neneChill|randomChill)\.(png|xml)$/;
const NAMES = { tutorial: 'Tutorial', weekend1: 'Weekend 1', sserafim: 'LE SSERAFIM' };
const ABOT = ['abot/abotSystem', 'abot/systemEyes', 'abot/stereoBG', 'abot/aBotViz'];
const EXTRAS = {
  nene: ABOT,
  'nene-christmas': ABOT,
  'nene-dark': ['abot/dark/abotSystem', ...ABOT.slice(1)],
  'nene-tankmen': [...ABOT, 'Nene_comboHeart'],
  'nene-pixel': ['abotHead', 'aBotPixelBody', 'aBotPixelSpeaker', 'aBotPixelBack', 'aBotVizPixel'].map((name) => `abotPixel/${name}`),
  'otis-speaker': [...ABOT, 'otis/muzzle-flashes/otis_flashes']
};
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
  for (const extra of EXTRAS[id] ?? []) keys.add(`shared:characters/${extra}`);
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

async function deathFiles(song, variation) {
  const styles = [deathStyle({ metadata: song.metadata[variation] }), ...(song.id === '2hot' ? [EXPLOSION] : [])];
  return styles.flatMap((style) => [
    Paths.sound(`gameplay/gameover/fnf_loss_sfx${style.sound}`, style.level),
    style.loopSound ? Paths.sound(style.loopSound, style.level) : null,
    Paths.music(`gameplay/gameover/gameOver${style.music}`),
    Paths.music(`gameplay/gameover/gameOverEnd${style.music}`),
    style.start ? Paths.music(style.start) : null,
    ...(style.toss ? imageFiles(style.toss.image) : [])
  ]);
}

async function stageExtras(song, playData) {
  const { stage } = playData;
  if (stage === 'sserafim') {
    const girls = await Promise.all(['sserafim-yunjin', 'sserafim-chaewon', 'sserafim-eunchae'].map(characterFiles));
    return [...girls.flat(), ...listAll(['sserafim/images/', 'sserafim/sounds/'])];
  }
  if (stage === 'spookyMansionErect') {
    const { player, girlfriend, opponent } = playData.characters;
    const twins = await Promise.all([player, girlfriend, opponent].map(twinOf).filter(Boolean).map(characterFiles));
    return twins.flat();
  }
  if (stage.startsWith('philly') && song.metadata.default.playData.stage.match(/^philly(Streets|Blazin)/)) return listAll(['weekend1/images/', 'weekend1/sounds/']);
  return [];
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
    'fonts/vcr-bmp.png',
    'fonts/vcr-bmp.fnt',
    ...imageFiles('pauseButton'),
    ...stage.files,
    ...style,
    ...characters.flat(),
    ...(await deathFiles(song, variation)),
    ...(await stageExtras(song, playData))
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
    add(songVideos(id));
    add(listAll([`preload/data/songs/${id}/subtitles/`]));
    for (const [variation, { playData }] of Object.entries(song.metadata)) {
      const needed = await songFiles(song, variation);
      add(needed.files);
      if (needed.level !== 'shared') add(listAll(['images', 'sounds', 'music'].map((folder) => `${needed.level}/${folder}/`)));
      add(await stickerFiles(playData.stickerPack ?? (await Registry.playerOf(playData.characters.player)).data.stickerPack));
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
      const weeks = await Promise.all(levels.map(async (level, index) => ({ id: level.id, name: NAMES[level.id] ?? `Week ${index}`, songs: level.songs, files: await weekFiles(level) })));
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

  async canPlay(list, difficulty) {
    if (navigator.onLine || !Assets.cacheable) return true;
    try {
      const saved = await Assets.saved();
      for (const entry of list) {
        const song = entry instanceof Song ? entry : await Registry.loadSong(entry);
        const { files } = await songFiles(song, song.variationOf(difficulty));
        if (!files.every((path) => saved.has(path))) return false;
      }
      return true;
    } catch {
      return false;
    }
  }
};
