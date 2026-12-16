import { Character } from '../Character.js';
import { DarnellBlazin, PicoBlazin } from './Blazin.js';
import { Darnell, TankmanBloody } from './Darnell.js';
import { Nene, NeneDark, NenePixel, NeneTankmen } from './Nene.js';
import { Otis } from './Otis.js';
import { Pico, PicoHoldingNene } from './Pico.js';
import { SserafimGirlfriend, SserafimSinger } from './Sserafim.js';

const CLASSES = {
  nene: Nene,
  'nene-christmas': Nene,
  'nene-dark': NeneDark,
  'nene-pixel': NenePixel,
  'nene-tankmen': NeneTankmen,
  'pico-playable': Pico,
  'pico-dark': Pico,
  'pico-christmas': Pico,
  'pico-holding-nene': PicoHoldingNene,
  'pico-blazin': PicoBlazin,
  darnell: Darnell,
  'darnell-blazin': DarnellBlazin,
  'tankman-bloody': TankmanBloody,
  'otis-speaker': Otis,
  'sserafim-gf': SserafimGirlfriend,
  'sserafim-kazuha': SserafimSinger,
  'sserafim-sakura': SserafimSinger,
  'sserafim-yunjin': SserafimSinger,
  'sserafim-chaewon': SserafimSinger,
  'sserafim-eunchae': SserafimSinger
};

export async function loadCharacter(id, play) {
  const character = await Character.load(id, CLASSES[id] ?? Character);
  await character.loadExtras(play);
  return character;
}
