import { Save } from '../../data/Save.js';
import { chance, randomInt } from '../../engine/MathUtil.js';
import { Character } from '../Character.js';
import { rainOn } from './Rain.js';
import { StageScript } from './StageScript.js';

export class SpookyMansion extends StageScript {
  constructor(stage, play) {
    super(stage, play);
    this.reset();
  }

  load() {
    return this.loadSounds('thunder_1', 'thunder_2');
  }

  reset() {
    this.strikeBeat = 0;
    this.strikeOffset = 8;
  }

  flash() {
    if (Save.options.flashing) this.prop('halloweenBG')?.playAnimation('lightning', true);
  }

  strike(beat, audible) {
    if (audible) this.sound(`thunder_${randomInt(1, 2)}`);
    this.flash();
    this.strikeBeat = beat;
    this.strikeOffset = randomInt(8, 24);
    if (this.bf?.animation.has('scared') && this.bf.animation.name !== 'cheer') this.bf.playAnimation('scared', true, true);
    if (this.gf?.animation.has('scared')) this.gf.playAnimation('scared', true, true);
  }

  beatHit(beat) {
    if (beat === 4 && this.play.song.id === 'spookeez') this.strike(beat, false);
    else if (chance(10) && beat > this.strikeBeat + this.strikeOffset) this.strike(beat, true);
  }
}

const LIGHTS = ['bgLight', 'stairsLight'];
const TWINS = {
  'bf-dark': { id: 'bf', x: -1, y: -11 },
  'pico-dark': { id: 'pico-playable' },
  'spooky-dark': { id: 'spooky' },
  'gf-dark': { id: 'gf', x: -45.5, depth: -1 },
  'nene-dark': { id: 'nene', depth: -3 }
};

export const twinOf = (id) => TWINS[id]?.id ?? null;

export class SpookyMansionErect extends SpookyMansion {
  async load() {
    const { player, girlfriend, opponent } = this.play.metadata.playData.characters;
    const ids = [player, girlfriend, opponent].filter(twinOf);
    const [twins] = await Promise.all([Promise.all(ids.map((id) => Character.load(twinOf(id)))), super.load()]);
    this.twins = new Map(ids.map((id, index) => [id, twins[index]]));
  }

  build() {
    for (const name of LIGHTS) this.prop(name).alpha = 0;
    rainOn(this.prop('bgTrees'), 0.4);
  }

  characterAdded(character) {
    const twin = this.twins.get(character.id);
    if (!twin) return;
    const { depth } = TWINS[character.id];
    twin.source = character;
    twin.setScale(character.scale.x, character.scale.y);
    twin.updateHitbox();
    twin.setScroll(character.scroll.x, character.scroll.y);
    twin.flipX = character.flipX;
    twin.zIndex = depth ? character.zIndex + depth : 199;
    twin.visible = false;
    this.stage.remove(twin);
    this.stage.add(twin);
  }

  update() {
    for (const [id, twin] of this.twins) {
      const { source } = twin;
      if (!source) continue;
      if (source.abot) source.abot.darkness = source.alpha;
      twin.visible = source.visible && source.alpha < 1;
      if (!twin.visible) continue;
      const { name, frame } = source.animation;
      if (twin.animation.name !== name) twin.playAnimation(name, true);
      twin.animation.frame = Math.min(frame, twin.animation.current.frames.length - 1);
      twin.refreshFrame();
      twin.x = source.x + (TWINS[id].x ?? 0);
      twin.y = source.y + (TWINS[id].y ?? 0);
    }
  }

  setLight(lights, darkness) {
    for (const name of LIGHTS) this.prop(name).alpha = lights;
    for (const { source } of this.twins.values()) source.alpha = darkness;
  }

  reset() {
    super.reset();
    if (this.twins) this.setLight(0, 1);
  }

  flash() {
    if (!Save.options.flashing) return;
    const { tweens } = this.play;
    const lights = LIGHTS.map((name) => this.prop(name));
    const members = [...this.twins.values()].map(({ source }) => source);
    for (const target of [...lights, ...members]) tweens.cancel(target);
    this.setLight(1, 0);
    tweens.timer(0.06, () => this.setLight(0, 1));
    tweens.timer(0.12, () => {
      this.setLight(1, 0);
      for (const light of lights) tweens.tween(light, { alpha: 0 }, 1.5);
      for (const member of members) tweens.tween(member, { alpha: 1 }, 1.5);
    });
  }
}
