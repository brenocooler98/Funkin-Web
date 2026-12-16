import { LEVELS } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Assets } from './Assets.js';

const WORKERS = 4;
const FOLDERS = [
  'preload/images/freeplay/',
  'preload/images/mainmenu/',
  'preload/images/storymenu/',
  'preload/images/fonts/',
  'preload/images/transitionSwag/',
  'preload/data/levels/',
  'preload/data/stickerpacks/',
  'preload/data/ui/freeplay/',
  'shared/images/transitionSwag/stickers-set-1/',
  'shared/sounds/stickersounds/',
  'preload/music/freakyMenu/',
  'preload/music/offsetsLoop/',
  'shared/music/freakyMenu/',
  'shared/music/offsetsLoop/'
];
const FILES = ['menuBG', 'menuBGMagenta', 'menuDesat', 'checkboxThingie', 'backButton', 'digital_numbers', 'funkay'].flatMap((name) => [`preload/images/${name}.png`, `preload/images/${name}.xml`]);
const SOUNDS = ['fav', 'unfav', 'scrollMenu', 'confirmMenu', 'cancelMenu'];
const SKIPPED = /freeplay-pico|-pico\.|\/ref\.png$/;

let started = false;

async function menuFiles() {
  const extension = `.${Assets.soundExtension}`;
  const levels = await Promise.all(LEVELS.map(Registry.loadLevel));
  const songs = levels.flatMap((level) => level.songs.map((id) => `preload/data/songs/${id}/${id}-metadata`));
  const files = [...FOLDERS, ...songs, ...SOUNDS.map((name) => `preload/sounds/${name}.`)].flatMap((prefix) => Assets.list(prefix));
  return [...new Set([...files, ...FILES, 'fonts/YoureGone-Regular.otf'])].filter((path) => Assets.exists(path) && !SKIPPED.test(path) && (!/\.(ogg|mp3)$/.test(path) || path.endsWith(extension)));
}

export const Offline = {
  async saveMenus() {
    if (started || !Assets.cacheable) return;
    started = true;
    try {
      const files = await menuFiles();
      const work = async () => {
        while (files.length) await Assets.prefetch(files.pop());
      };
      await Promise.all(Array.from({ length: WORKERS }, work));
    } catch {
      started = false;
    }
  }
};
