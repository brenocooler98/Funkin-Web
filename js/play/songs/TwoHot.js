import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Haptics } from '../../engine/Haptics.js';
import { Sprite } from '../../engine/Sprite.js';
import { EXPLOSION } from '../Deaths.js';
import { GameOver } from '../GameOver.js';
import { HEALTH_MAX } from '../Scoring.js';
import { SongScript } from './SongScript.js';

const CAN = 'weekend1:spraycanAtlas';
const EXPLOSIONS = { shot: ['weekend1:SpraypaintExplosion', 'Explosion 1 movie0', 150, -250], hit: ['weekend1:spraypaintExplosionEZ', 'explosion round 1 short0', 750, -100] };
const COCK_TIME = 1;
const DAMAGE = HEALTH_MAX * 0.25;

class Spraycan extends Sprite {
  constructor(script, x, y) {
    super(x, y);
    this.script = script;
    this.setAtlas(Assets.get(`atlas:${Paths.atlasFolder(CAN)}`));
    for (const name of ['Can Start', 'Hit Pico', 'Can Shot']) this.animation.addFromAtlas(name, name);
    this.state = 'arcing';
    this.animation.onFinish = (name) => {
      if (name === 'Can Start') this.animation.play('Hit Pico', true);
      else script.removeCan(this);
      if (name === 'Hit Pico') script.explode('hit', this);
    };
    this.animation.onFrame = (name, frame) => {
      if (name === 'Can Shot' && frame === 3) script.explode('shot', this);
    };
    this.animation.play('Can Start');
  }
}

export class TwoHot extends SongScript {
  constructor(play) {
    super(play);
    this.cans = [];
    this.cocked = 0;
  }

  load() {
    return Promise.all([
      AnimateAtlas.load(Paths.atlasFolder(CAN)),
      ...Object.values(EXPLOSIONS).map(([key]) => Frames.sparrow(Paths.image(key))),
      GameOver.load(EXPLOSION)
    ]);
  }

  start() {
    for (const can of this.cans) this.play.stage.remove(can);
    this.cans = [];
    this.cocked = 0;
    this.play.deathOverride = null;
  }

  removeCan(can) {
    this.cans = this.cans.filter((entry) => entry !== can);
    this.play.stage.remove(can);
  }

  explode(kind, can) {
    const { stage } = this.play;
    const [key, prefix, x, y] = EXPLOSIONS[kind];
    const explosion = new Sprite(can.x + x, can.y + y).setSheet(Assets.get(`frames:${Paths.image(key)}`));
    explosion.animation.addByPrefix('idle', prefix);
    explosion.animation.onFinish = () => stage.remove(explosion);
    explosion.animation.play('idle');
    explosion.zIndex = 5000;
    stage.add(explosion);
    stage.sort();
  }

  throwCan() {
    const { stage } = this.play;
    const pile = stage.props.get('spraycanPile');
    const can = new Spraycan(this, pile.x - 10, pile.y - 550);
    can.zIndex = pile.zIndex - 1;
    this.cans.push(can);
    stage.add(can);
    stage.sort();
  }

  accepts(note) {
    return note.kind !== 'weekend-1-firegun' || this.play.botplay || this.play.conductor.songPosition < this.cocked;
  }

  missDamage(note) {
    if (note.kind === 'weekend-1-cockgun') return 0;
    return note.kind === 'weekend-1-firegun' ? -DAMAGE : null;
  }

  noteEvent({ type, note }) {
    if (type === 'hit') {
      if (note.kind === 'weekend-1-kickcan') this.throwCan();
      else if (note.kind === 'weekend-1-cockgun') this.cocked = this.play.conductor.songPosition + COCK_TIME * 1000;
      else if (note.kind === 'weekend-1-firegun') this.shootCan();
    } else if (type === 'miss' && note.kind === 'weekend-1-firegun') {
      this.cocked = 0;
      const can = this.cans.find((entry) => entry.state === 'arcing');
      if (can) can.state = 'impacted';
      Haptics.menu(80);
      if (this.play.health - DAMAGE <= 0) this.play.deathOverride = EXPLOSION;
    }
  }

  shootCan() {
    const can = this.cans.find((entry) => entry.state === 'arcing');
    if (!can) return;
    can.state = 'shot';
    can.animation.play('Can Shot', true);
    Haptics.menu(40);
    this.play.tweens.timer(1 / 24, () => this.play.stage.script.darken?.());
  }
}
