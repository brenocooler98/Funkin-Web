import { Save } from '../data/Save.js';
import { randomInt } from '../engine/MathUtil.js';

const QUOTES = {
  bf: { folder: 'jeffGameover', count: 25, censored: [1, 3, 8, 13, 17, 21] },
  pico: { folder: 'jeffGameover-pico', count: 10, censored: [4, 7, 8, 9] }
};

const KNIFE = { image: 'shared:characters/NeneKnifeToss', prefix: 'knife toss0', offset: [120, 0] };

const PICO = { music: '-pico', sound: '-pico', frame: 35, toss: KNIFE, pause: 'breakfast-pico' };

const STYLES = {
  'bf-holding-gf': { quote: 'bf' },
  'pico-playable': PICO,
  'pico-dark': PICO,
  'pico-christmas': { ...PICO, toss: { image: 'shared:characters/neneChristmasKnife', prefix: 'knife toss xmas0', offset: [0, -40] } },
  'pico-pixel': {
    music: '-pixel-pico',
    sound: '-pixel-pico',
    toss: { image: 'shared:characters/nenePixel/nenePixelKnifeToss', prefix: 'knifetosscolor0', offset: [280, 170], scale: 6 }
  },
  'pico-holding-nene': { music: '-pico', sound: '-pico-and-nene', level: 'week7', quote: 'pico', pause: 'breakfast-pico' },
  'pico-blazin': { music: '-pico', sound: '-pico-gutpunch', level: 'weekend1', time: 1.25, pause: 'breakfast-pico' }
};

export const EXPLOSION = {
  music: '-pico',
  start: 'weekend1:gameplay/gameover/gameOverStart-pico-explode',
  sound: '-pico-explode',
  level: 'weekend1',
  animation: '-explosion',
  time: 3,
  loopSound: 'singed_loop',
  offset: [-10, -140]
};

export function deathStyle(play) {
  if (play.deathOverride) return play.deathOverride;
  const { player, opponent } = play.metadata.playData.characters;
  const style = STYLES[player] ?? {};
  if (STYLES[player]) {
    const quote = style === PICO && opponent === 'tankman' ? 'pico' : style.quote;
    return { music: '', sound: '', ...style, quote };
  }
  const suffix = play.metadata.playData.noteStyle === 'pixel' ? '-pixel' : '';
  return { music: suffix, sound: suffix };
}

export function pickQuote(name) {
  const { folder, count, censored } = QUOTES[name];
  let line = randomInt(1, count);
  while (!Save.options.naughtyness && censored.includes(line)) line = randomInt(1, count);
  return `${folder}/jeffGameover-${line}`;
}
