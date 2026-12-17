import { Paths } from '../../engine/Assets.js';
import { loadMask, rimLight } from '../../engine/RimLight.js';
import { StageScript } from './StageScript.js';
import { makeWiggly } from './WigglySprite.js';

export class School extends StageScript {
  build() {
    const freaks = this.prop('freaks');
    if (freaks && this.play.song.id === 'roses') {
      freaks.idleSuffix = '-scared';
      freaks.dance(true);
    }
  }
}

const SUNSET = { brightness: -66, hue: -10, contrast: 24, saturation: -23 };
const SUNSET_FAR = { brightness: -42, hue: -10, contrast: 5, saturation: -25 };
const GLOW = 0x52351d;
const MASKS = { 'bf-pixel': 'bfPixel', 'pico-pixel': 'picoPixel', 'gf-pixel': 'gfPixel', 'nene-pixel': 'nenePixel', senpai: 'senpai', 'senpai-angry': 'senpai', speaker: 'aBotPixelSpeaker' };

export class SchoolErect extends School {
  async load() {
    const { player, girlfriend, opponent } = this.play.metadata.playData.characters;
    const ids = [player, girlfriend, opponent, girlfriend === 'nene-pixel' ? 'speaker' : null].filter((id) => MASKS[id]);
    const masks = await Promise.all(ids.map((id) => loadMask(Paths.image(`weeb/erect/masks/${MASKS[id]}_mask`, 'week6'))));
    this.masks = Object.fromEntries(ids.map((id, index) => [id, masks[index]]));
  }

  characterAdded(character, type) {
    const far = type === 'gf';
    rimLight(character, { colors: far ? SUNSET_FAR : SUNSET, color: GLOW, angle: 90, distance: far ? 3 : 5, threshold: far ? 0.3 : 0.1, mask: this.masks[character.id] });
    const speaker = character.abot?.speaker;
    if (speaker) rimLight(speaker, { colors: SUNSET, color: GLOW, angle: 90, distance: 5, threshold: 1, mask: this.masks.speaker, maskThreshold: 0 });
  }
}

export class SchoolEvil extends StageScript {
  build() {
    const settings = { backTrees: [1.6, 1.6, 0.011], school: [2, 4, 0.017], street: [2, 4, 0.007], trees: [2, 4, 0.007], evilstreet: [2, 4, 0.007], backspikes: [1.6, 1.6, 0.011], backspike: [2, 4, 0.01] };
    for (const [name, values] of Object.entries(settings)) {
      const prop = this.prop(name);
      if (prop) makeWiggly(prop, ...values);
    }
    this.ghosts = [];
    this.timer = 0;
  }

  characterAdded(character, type) {
    if (type !== 'dad') return;
    const history = [];
    const draw = character.draw.bind(character);
    character.draw = (renderer, camera) => {
      const alpha = character.alpha;
      const { current, frame } = character.animation;
      const { x, y, animationOffset } = character;
      history.forEach((ghost, index) => {
        Object.assign(character.animation, { current: ghost.current, frame: ghost.frame });
        Object.assign(character, { x: ghost.x, y: ghost.y, animationOffset: ghost.offset, alpha: 0.3 - index * 0.069 });
        draw(renderer, camera);
      });
      Object.assign(character.animation, { current, frame });
      Object.assign(character, { x, y, animationOffset, alpha });
      draw(renderer, camera);
    };
    this.history = history;
    this.spirit = character;
  }

  update(elapsed) {
    if (!this.history) return;
    this.timer += elapsed;
    if (this.timer < 0.1) return;
    this.timer = 0;
    const { animation, x, y, animationOffset } = this.spirit;
    this.history.unshift({ current: animation.current, frame: animation.frame, x, y, offset: animationOffset });
    this.history.length = Math.min(this.history.length, 4);
  }
}
