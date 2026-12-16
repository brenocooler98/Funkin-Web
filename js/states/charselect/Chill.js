import { Assets, Paths } from '../../engine/Assets.js';
import { Sprite } from '../../engine/Sprite.js';
import { Visualizer } from '../../engine/Visualizer.js';

const PLAYER_LABELS = ['idle', 'slidein', 'slidein idle point', 'slideout', 'select', 'deselect', 'deselect loop start', 'cannot select Label'];
const PARTNER_LABELS = ['idle', 'confirm', 'deselect'];
const NEXT = { deselect: 'deselect loop start', 'slidein idle point': 'idle', 'cannot select Label': 'idle' };
const BAR_LAYER = 'VIZ_bars';
const BAR_FRAMES = 12;

export const playerKey = (character) => `charSelect/${character}Chill`;

const atlasOf = (key) => Assets.get(`atlas:${Paths.atlasFolder(key)}`);

class ChillSprite extends Sprite {
  constructor(labels) {
    super();
    this.stageMatrix = true;
    this.labels = labels;
  }

  use(key) {
    this.animation.map.clear();
    this.animation.current = null;
    this.setAtlas(atlasOf(key));
    for (const name of this.labels) this.animation.addFromAtlas(name, name, { looped: name === 'confirm' });
  }
}

export class ChillPlayer extends ChillSprite {
  constructor(character) {
    super(PLAYER_LABELS);
    this.onSlideOut = null;
    this.animation.onFinish = (name) => this.finished(name);
    this.switchTo(character, false);
  }

  switchTo(character, slide = true) {
    this.character = character;
    this.use(playerKey(character));
    this.animation.play(slide ? 'slidein' : 'idle', true);
  }

  finished(name) {
    const { animation } = this;
    if (name === 'slideout') this.onSlideOut?.();
    else if (name === 'slidein') animation.play(animation.has('slidein idle point') ? 'slidein idle point' : 'idle', true);
    else if (name in NEXT) animation.play(NEXT[name], true);
    else if (name === 'idle' && this.character === 'locked') animation.play('idle', true);
  }

  beatHit() {
    if (this.animation.name === 'idle' && this.animation.finished) this.animation.play('idle', true);
  }
}

export class ChillPartner extends ChillSprite {
  constructor() {
    super(PARTNER_LABELS);
    this.key = null;
    this.visualizer = null;
  }

  listen(sound) {
    this.visualizer = new Visualizer(sound, { minFrequency: 40, maxFrequency: 12000 });
  }

  switchTo(data) {
    this.visible = Boolean(data);
    if (!data) return;
    if (this.key !== data.assetPath) {
      this.key = data.assetPath;
      this.use(data.assetPath);
    }
    this.bars = data.visualizer ? this.atlas.timeline.layers.find((layer) => layer.name === BAR_LAYER) : null;
    this.animation.play('idle', true);
  }

  beatHit(beat) {
    if (this.animation.name === 'idle' && beat % 2 === 0) this.animation.play('idle', true);
  }

  draw(renderer, camera) {
    if (this.visible && this.bars) {
      const levels = this.visualizer?.levels() ?? [];
      const elements = this.bars.frameAt(this.animation.frameIndex)?.elements ?? [];
      elements.slice(0, 7).forEach((element, index) => (element.first = BAR_FRAMES - Math.round((levels[index] ?? 0) * BAR_FRAMES)));
    }
    super.draw(renderer, camera);
  }
}
