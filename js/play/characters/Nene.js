import { adjustColor } from '../../engine/AdjustColor.js';
import { Paths, Assets } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { randomInt } from '../../engine/MathUtil.js';
import { HEALTH_MAX } from '../Scoring.js';
import { Sprite } from '../../engine/Sprite.js';
import { Character } from '../Character.js';
import { ABot, PixelABot } from './ABot.js';

const LOW_HEALTH = HEALTH_MAX * 0.25;
const RAISE_FRAME = 13;
const TANKMEN_COLORS = { hue: -40, saturation: -20, brightness: -40, contrast: -25 };
const TANKMEN_BARS = { hue: -30, saturation: -10, brightness: -12 };
const DARK_BARS = { hue: -26, saturation: -45, brightness: -12 };
const LOOKS = { 'weekend-1-lightcan': true, 'weekend-1-cockgun': false };

export class Nene extends Character {
  constructor(id, data) {
    super(id, data);
    this.state = 'default';
    this.blink = 3;
    this.windy = false;
    this.abot = null;
  }

  get abotPosition() {
    return [-95 + this.globalOffsets[0] * this.scale.x, 384 + this.globalOffsets[1] * this.scale.y];
  }

  loadExtras() {
    return ABot.load();
  }

  createABot() {
    return new ABot();
  }

  attach(stage, play) {
    this.stage = stage;
    this.play = play;
    this.state = 'default';
    this.windy = false;
    if (!this.abot) {
      this.abot = this.createABot();
      this.colorParts = this.abot.parts;
    }
    const [x, y] = this.abotPosition;
    this.abot.place(this.x + x, this.y + y);
    this.abot.addTo(stage, this.zIndex - 10);
  }

  songStart() {
    this.abot.start(this.play.instrumental);
  }

  songEvent(event) {
    if (event.kind !== 'FocusCamera') return;
    const target = Number(typeof event.value === 'object' ? (event.value?.char ?? 0) : event.value);
    if (target === 0 || target === 1) this.abot?.look(target === 1);
  }

  noteEvent({ type, note }) {
    if (type !== 'ghost' && note.kind in LOOKS) this.abot?.look(LOOKS[note.kind]);
  }

  get lowHealth() {
    return this.play.health <= LOW_HEALTH;
  }

  enter(state, animation = null) {
    this.state = state;
    if (animation) this.playAnimation(animation, true);
  }

  dance(force = false) {
    this.abot?.dance(this.hasDanced);
    switch (this.state ?? 'default') {
      case 'default':
        super.dance(force);
        break;
      case 'preRaise':
        this.playAnimation('danceLeft');
        this.hasDanced = false;
        break;
      case 'ready':
        if (this.blink-- > 0) break;
        this.playAnimation(this.blinkAnimation, true);
        this.blink = randomInt(3, 7);
        break;
      default:
        break;
    }
  }

  get blinkAnimation() {
    return 'idleKnife';
  }

  animationFinished(name) {
    super.animationFinished(name);
    switch (this.state) {
      case 'raise':
        this.state = 'ready';
        break;
      case 'lower':
      case 'hairFall':
        this.state = 'default';
        break;
      case 'hairBlow':
        this.playAnimation('hairBlowNormal', true);
        break;
      case 'hairBlowKnife':
        this.playAnimation('hairBlowKnife', true);
        break;
      case 'hairFallKnife':
        this.state = 'ready';
        break;
      default:
        break;
    }
  }

  update(elapsed) {
    super.update(elapsed);
    if (!this.play || this.isDead || this.play.bf.id === 'pico-blazin') return;
    this.updateState();
  }

  updateState() {
    const raised = this.state === 'raise' || this.state === 'ready';
    const blowing = this.state === 'hairBlow' || this.state === 'hairBlowKnife';
    if (this.windy && !blowing && !this.state.startsWith('hairFall') && this.animation.has('hairBlowNormal')) {
      this.enter(raised ? 'hairBlowKnife' : 'hairBlow', raised ? 'hairBlowKnife' : 'hairBlowNormal');
      return;
    }
    if (!this.windy && blowing) {
      const knife = this.state === 'hairBlowKnife';
      this.enter(knife ? 'hairFallKnife' : 'hairFall', knife ? 'hairFallKnife' : 'hairFallNormal');
      return;
    }
    if (this.state === 'default' && this.lowHealth) this.state = 'preRaise';
    else if (this.state === 'preRaise' && !this.lowHealth) this.state = 'default';
    else if (this.state === 'preRaise' && this.animation.name === 'danceLeft' && this.animation.frame >= RAISE_FRAME) this.enter('raise', 'raiseKnife');
    else if (this.state === 'ready' && !this.lowHealth) this.enter('lower', 'lowerKnife');
  }
}

export class NeneDark extends Nene {
  loadExtras() {
    return ABot.load({ dark: true });
  }

  createABot() {
    return new ABot({ dark: true, barColors: DARK_BARS });
  }
}

const HEART = 'shared:characters/Nene_comboHeart';

export class NeneTankmen extends Nene {
  loadExtras() {
    return Promise.all([super.loadExtras(), Frames.sparrow(Paths.image(HEART))]);
  }

  createABot() {
    return new ABot({ colors: TANKMEN_COLORS, barColors: TANKMEN_BARS });
  }

  attach(stage, play) {
    super.attach(stage, play);
    if (!this.heart) {
      const heart = new Sprite().setSheet(Assets.get(`frames:${Paths.image(HEART)}`));
      heart.animation.addByPrefix('idle', 'hearts aflutter');
      heart.animation.onFinish = () => (heart.visible = false);
      adjustColor(heart, TANKMEN_COLORS);
      this.heart = heart;
    }
    Object.assign(this.heart, { x: this.x + 174.5, y: this.y - 66, zIndex: this.zIndex + 1, visible: false });
    stage.remove(this.heart);
    stage.add(this.heart);
  }

  playAnimation(name, ...options) {
    super.playAnimation(name, ...options);
    if (name !== 'combo50' || !this.heart) return;
    this.heart.visible = true;
    this.heart.animation.play('idle', true);
  }
}

export class NenePixel extends Nene {
  get abotPosition() {
    return [296 + this.globalOffsets[0] * this.scale.x, 430 + this.globalOffsets[1] * this.scale.y];
  }

  get blinkAnimation() {
    return 'idleKnifeBlink';
  }

  loadExtras() {
    return PixelABot.load();
  }

  createABot() {
    return new PixelABot();
  }
}
