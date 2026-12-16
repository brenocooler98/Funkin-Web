import { Registry } from '../data/Registry.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Paths } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Bopper } from './Bopper.js';

const DIRECTION_NAMES = ['LEFT', 'DOWN', 'UP', 'RIGHT'];

async function loadSource(renderType, path) {
  switch (renderType) {
    case 'animateatlas':
    case 'multianimateatlas':
      return AnimateAtlas.load(Paths.atlasFolder(path));
    case 'packer':
      return Frames.packer(Paths.image(path));
    default:
      return Frames.sparrow(Paths.image(path));
  }
}

export class Character extends Bopper {
  constructor(id, data) {
    super(data.danceEvery ?? 1);
    this.id = id;
    this.data = data;
    this.type = null;
    this.flipX = data.flipX ?? false;
    this.singTime = data.singTime ?? 8;
    this.globalOffsets = data.offsets ?? [0, 0];
    this.cameraOffsets = data.cameraOffsets ?? [0, 0];
    this.smooth = !data.isPixel;
    this.shouldBop = false;
    this.lockExceptions = ['sing'];
    this.holdTimer = 0;
    this.isDead = false;
    this.focus = { x: 0, y: 0 };
    this.original = { x: 0, y: 0 };
    this.isHolding = () => false;
  }

  static async load(id, Type = Character) {
    const data = await Registry.character(id);
    const character = new Type(id, data);
    const renderType = data.renderType ?? 'sparrow';
    const paths = [...new Set([data.assetPath, ...data.animations.map((animation) => animation.assetPath).filter(Boolean)])];
    const sources = new Map();
    await Promise.all(paths.map(async (path) => {
      const animation = data.animations.find((entry) => entry.assetPath === path);
      sources.set(path, await loadSource(path === data.assetPath ? renderType : (animation?.renderType ?? renderType), path));
    }));
    const main = sources.get(data.assetPath);
    if (main.timeline) character.atlas = main;
    else character.sheet = main;
    for (const animation of data.animations) {
      const source = sources.get(animation.assetPath ?? data.assetPath);
      if (!source) continue;
      character.animation.addData(animation, source);
      character.animationOffsets.set(animation.name, animation.offsets ?? [0, 0]);
    }
    const counts = (prefix) => character.animation.names.filter((name) => name.startsWith(prefix)).map((name) => parseInt(name.slice(prefix.length), 10)).filter(Boolean).sort((a, b) => a - b);
    character.dropCounts = counts('drop');
    character.setScale(data.scale ?? 1);
    character.dance(true);
    character.updateHitbox();
    return character;
  }

  async loadExtras() {}

  attach() {}

  songStart() {}

  songEvent() {}

  noteEvent() {}

  get iconData() {
    const icon = this.data.healthIcon ?? {};
    return {
      id: icon.id ?? this.id,
      scale: icon.scale ?? 1,
      flipX: icon.flipX ?? false,
      isPixel: icon.isPixel ?? this.data.isPixel ?? false,
      offsets: icon.offsets ?? [0, 0],
      shouldBop: icon.shouldBop ?? true
    };
  }

  place(stageData) {
    this.locked = false;
    this.isDead = false;
    this.danceEvery = this.data.danceEvery ?? 1;
    this.dance(true);
    this.setScale((this.data.scale ?? 1) * (stageData.scale ?? 1));
    this.updateHitbox();
    this.zIndex = stageData.zIndex ?? 0;
    this.x = stageData.position[0] - this.width / 2 + this.globalOffsets[0];
    this.y = stageData.position[1] - this.height + this.globalOffsets[1];
    this.original = { x: this.x, y: this.y };
    const scroll = stageData.scroll ?? [1, 1];
    this.setScroll(scroll[0], scroll[1]);
    this.alpha = stageData.alpha ?? 1;
    this.angle = stageData.angle ?? 0;
    const offsets = stageData.cameraOffsets ?? [0, 0];
    this.stageCameraOffsets = offsets;
    this.focus = {
      x: this.x + this.width / 2 + this.cameraOffsets[0] + offsets[0],
      y: this.y + this.height / 2 + this.cameraOffsets[1] + offsets[1]
    };
  }

  get isSinging() {
    const name = this.animation.name;
    return name.startsWith('sing') && !name.endsWith('-end');
  }

  animationFinished(name) {
    super.animationFinished(name);
    const ending = name.endsWith('-end') && !name.startsWith('idle') && !name.startsWith('dance');
    if (ending || name.startsWith('combo') || name.startsWith('drop')) this.dance(true);
  }

  dance(force = false) {
    if (this.isDead) return;
    if (!force) {
      if (this.isSinging) return;
      const name = this.animation.name;
      if (!this.animation.finished && (name.startsWith('hair') || (!name.startsWith('dance') && !name.startsWith('idle')))) return;
    }
    super.dance();
  }

  sing(direction, miss = false, suffix = '') {
    this.holdTimer = 0;
    this.playAnimation(`sing${DIRECTION_NAMES[direction]}${miss ? 'miss' : ''}${suffix ? `-${suffix}` : ''}`, true);
  }

  special(name) {
    this.holdTimer = 0;
    this.playAnimation(name, true, true);
  }

  noteHit(note) {
    if (note.kind === 'noanim') return;
    if (note.kind === 'mom' && this.animation.has('singLEFT-alt')) return this.sing(note.direction, false, 'alt');
    if (note.kind === 'censor') return this.sing(note.direction, false, 'censor');
    if (note.kind && this.animation.has(note.kind)) return this.special(note.kind);
    this.sing(note.direction);
  }

  miss(note) {
    this.sing(note.direction, true);
  }

  comboReached(count) {
    if (this.animation.has(`combo${count}`)) this.playAnimation(`combo${count}`, true, true);
  }

  comboDropped(count) {
    const reached = this.dropCounts.filter((value) => count >= value).pop();
    if (reached) this.playAnimation(`drop${reached}`, true, true);
  }

  updateSinging(elapsed, conductor) {
    if (this.isDead) return;
    const name = this.animation.name;
    if (this.animation.finished && !name.endsWith('-hold') && this.animation.has(`${name}-hold`)) this.playAnimation(`${name}-hold`);
    if (!this.isSinging) {
      this.holdTimer = 0;
      return;
    }
    this.holdTimer += elapsed;
    const limit = this.singTime * (conductor.stepLength / 1000) * (this.animation.name.endsWith('miss') ? 2 : 1);
    if (this.holdTimer <= limit || this.isHolding()) return;
    this.holdTimer = 0;
    const ending = `${this.animation.name.replace(/-hold$/, '')}-end`;
    if (this.animation.has(ending)) this.playAnimation(ending);
    else this.dance(true);
  }
}
