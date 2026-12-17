import { Registry } from '../data/Registry.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { parseColor } from '../engine/Renderer.js';
import { Group } from '../engine/Sprite.js';
import { Bopper } from './Bopper.js';
import { createStageScript } from './stages/index.js';

const BLENDS = { 0: 'add', 9: 'multiply', 12: 'screen', 11: 'overlay', 10: null };

export class Stage extends Group {
  constructor(id, data) {
    super();
    this.id = id;
    this.data = data;
    this.level = data.directory ?? 'shared';
    this.props = new Map();
    this.boppers = [];
    this.characters = {};
    this.script = null;
  }

  static async load(id, play) {
    const data = await Registry.stage(id);
    const stage = new Stage(id, data);
    stage.play = play;
    stage.script = createStageScript(id, stage, play);
    await Promise.all([
      ...data.props.map(async (prop) => {
        if (prop.assetPath.startsWith('#')) return;
        if (prop.animType === 'animateatlas' && prop.animations?.length) await AnimateAtlas.load(Paths.atlasFolder(prop.assetPath, stage.level));
        else if (prop.animType === 'packer') await Frames.packer(Paths.image(prop.assetPath, stage.level));
        else if (prop.animations?.length) await Frames.sparrow(Paths.image(prop.assetPath, stage.level));
        else await Frames.image(Paths.image(prop.assetPath, stage.level));
      }),
      stage.script.load()
    ]);
    stage.build();
    return stage;
  }

  build() {
    for (const prop of this.data.props) this.buildProp(prop);
    this.script.build();
    this.sort();
  }

  buildProp(prop) {
    const animations = prop.animations ?? [];
    const sprite = new Bopper(prop.danceEvery ?? 0);
    const scale = Array.isArray(prop.scale) ? prop.scale : [prop.scale ?? 1, prop.scale ?? 1];
    if (prop.assetPath.startsWith('#')) {
      sprite.solid = { width: Math.trunc(scale[0]), height: Math.trunc(scale[1]) };
      sprite.color = parseColor(prop.assetPath);
      sprite.refreshFrame();
    } else {
      if (prop.animType === 'animateatlas' && animations.length) {
        sprite.atlas = Assets.get(`atlas:${Paths.atlasFolder(prop.assetPath, this.level)}`);
        if (!sprite.atlas) return;
      } else {
        sprite.sheet = Assets.get(`frames:${Paths.image(prop.assetPath, this.level)}`);
        if (!sprite.sheet) return;
      }
      sprite.refreshFrame();
      sprite.setScale(scale[0], scale[1]);
      sprite.color = parseColor(prop.color);
    }
    sprite.updateHitbox();
    [sprite.x, sprite.y] = prop.position;
    sprite.alpha = prop.alpha ?? 1;
    sprite.smooth = !prop.isPixel;
    const scroll = prop.scroll ?? [1, 1];
    sprite.setScroll(scroll[0], scroll[1]);
    sprite.angle = prop.angle ?? 0;
    sprite.blend = typeof prop.blend === 'number' ? BLENDS[prop.blend] : prop.blend || null;
    sprite.zIndex = prop.zIndex ?? 0;
    sprite.flipX = prop.flipX ?? false;
    sprite.flipY = prop.flipY ?? false;
    for (const animation of animations) {
      sprite.animation.addData(animation, sprite.atlas ?? sprite.sheet);
      sprite.animationOffsets.set(animation.name, animation.offsets ?? [0, 0]);
    }
    if (prop.startingAnimation) sprite.playAnimation(prop.startingAnimation);
    sprite.name = prop.name;
    this.props.set(prop.name, sprite);
    this.boppers.push(sprite);
    this.add(sprite);
  }

  get zoom() {
    return this.data.cameraZoom ?? 1;
  }

  addCharacter(character, type) {
    const data = this.data.characters[type];
    character.type = type;
    character.flipX = type === 'bf' ? !(character.data.flipX ?? false) : (character.data.flipX ?? false);
    const standsInForGf = type === 'dad' && character.id === 'gf';
    character.place(standsInForGf ? { ...data, position: this.data.characters.gf.position } : data);
    this.characters[type] = character;
    this.remove(character);
    this.add(character);
    character.attach(this, this.play);
    this.script.characterAdded(character, type);
    this.sort();
  }

  draw(renderer, camera) {
    const paint = () => super.draw(renderer, camera);
    if (this.script.weather) this.script.weather.wrap(renderer, camera, paint);
    else paint();
  }

  stepHit(step) {
    for (const bopper of this.boppers) bopper.stepHit(step);
    for (const character of Object.values(this.characters)) character.stepHit(step);
    this.script.stepHit(step);
  }

  beatHit(beat) {
    this.script.beatHit(beat);
  }

  update(elapsed) {
    super.update(elapsed);
    this.script.update(elapsed);
  }
}
