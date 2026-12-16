import { chance } from '../../engine/MathUtil.js';
import { Character } from '../Character.js';
import { HEALTH_MAX } from '../Scoring.js';

const PREFIX = 'weekend-1-';
const BACK = 2000;
const FRONT = 3000;
const LOW_HEALTH = HEALTH_MAX * 0.3;

class Fighter extends Character {
  constructor(id, data) {
    super(id, data);
    this.lockExceptions = [''];
    this.cantUppercut = false;
    this.alternate = false;
  }

  attach(stage, play) {
    this.stage = stage;
    this.play = play;
    this.danceEvery = 0;
    this.cantUppercut = false;
    this.playAnimation('idle', true);
  }

  dance(force) {
    if (!this.play) super.dance(force);
  }

  noteHit() {}

  miss() {}

  sing() {}

  act(name, { front = false, force = true, shake = null, reversed = false } = {}) {
    let animation = name;
    if (name.startsWith('punch')) {
      this.alternate = !this.alternate;
      animation = `${name}${this.alternate ? 1 : 2}`;
    }
    this.playAnimation(animation, force, false, reversed);
    if (shake) this.play.camera.shake(...shake);
    this.zIndex = front ? FRONT : BACK;
    this.stage.sort();
  }

  block() {
    this.act('block', { shake: [0.002, 0.1] });
  }

  dodge() {
    this.act('dodge');
  }

  idle() {
    this.act('idle', { force: false });
  }

  hit(name) {
    this.act(name, { shake: [0.0025, 0.15], reversed: name === 'hitSpin' && this.type === 'bf' });
  }

  punch(name) {
    this.act(name, { front: true });
  }

  poorly(rating) {
    return rating === 'bad' || rating === 'shit';
  }
}

const height = (move) => (move.includes('low') ? 'Low' : 'High');

const wound = (move) => (move.endsWith('spin') ? 'hitSpin' : `hit${height(move)}`);

export class PicoBlazin extends Fighter {
  get darnell() {
    return this.play.dad.animation.name;
  }

  noteEvent({ type, note, rating, lethal }) {
    if (type === 'ghost') {
      if (lethal) this.hit('hitLow');
      else this.punch('punchHigh');
      return;
    }
    if (!note.player || !note.kind?.startsWith(PREFIX)) return;
    const move = note.kind.slice(PREFIX.length);
    if (type === 'miss') this.missMove(move, lethal);
    else this.hitMove(move, rating);
  }

  uppercut(hit) {
    this.act('uppercut', { front: true, shake: hit ? [0.005, 0.25] : null });
  }

  uppercutHit() {
    this.act('uppercutHit', { shake: [0.005, 0.25] });
  }

  taunt(forced) {
    if (forced || this.animation.name === 'fakeout') this.act('taunt');
    else this.idle();
  }

  hitMove(move, rating) {
    if (this.poorly(rating) && this.play.health <= LOW_HEALTH && this.darnell === 'uppercutPrep') return this.punch('punchHigh');
    if (this.cantUppercut) {
      this.cantUppercut = false;
      return this.block();
    }
    if (move.startsWith('punch')) return this.punch(`punch${height(move)}`);
    if (move.startsWith('block')) return this.block();
    if (move.startsWith('dodge')) return this.dodge();
    if (move.startsWith('hit')) return this.hit(wound(move));
    switch (move) {
      case 'picouppercutprep':
        return this.act('uppercutPrep', { front: true });
      case 'picouppercut':
        return this.uppercut(true);
      case 'darnelluppercut':
        return this.uppercutHit();
      case 'fakeout':
        return this.act('fakeout');
      case 'taunt':
      case 'tauntforce':
        return this.taunt(move === 'tauntforce');
      default:
        return this.idle();
    }
  }

  missMove(move, lethal) {
    if (this.darnell.startsWith('uppercut') && this.darnell !== 'uppercutPrep' && this.darnell !== 'uppercutHit') return this.uppercutHit();
    if (lethal) return this.hit('hitLow');
    if (this.cantUppercut) return this.hit('hitHigh');
    if (/^(punch|block|dodge|hit)/.test(move)) return this.hit(wound(move));
    switch (move) {
      case 'picouppercutprep':
        this.punch('punchHigh');
        this.cantUppercut = true;
        return null;
      case 'picouppercut':
        return this.uppercut(false);
      case 'darnelluppercut':
        return this.uppercutHit();
      case 'fakeout':
        return this.hit('hitHigh');
      case 'taunt':
      case 'tauntforce':
        return this.taunt(move === 'tauntforce');
      default:
        return this.idle();
    }
  }
}

export class DarnellBlazin extends Fighter {
  noteEvent({ type, note, rating, lethal }) {
    if (type === 'ghost') {
      if (lethal) this.punch('punchLow');
      else if (chance(50)) this.dodge();
      else this.block();
      return;
    }
    if (!note.player || !note.kind?.startsWith(PREFIX)) return;
    const move = note.kind.slice(PREFIX.length);
    if (type === 'miss') this.missMove(move, lethal);
    else this.hitMove(move, rating);
  }

  pissed(forced) {
    if (forced || this.animation.name === 'cringe') this.act('pissed');
    else this.idle();
  }

  shared(move) {
    switch (move) {
      case 'darnelluppercutprep':
        return this.act('uppercutPrep', { front: true });
      case 'darnelluppercut':
        return this.act('uppercut', { front: true });
      case 'fakeout':
        return this.act('cringe');
      case 'taunt':
      case 'tauntforce':
        return this.pissed(move === 'tauntforce');
      case 'reversefakeout':
        return this.act('fakeout');
      default:
        return this.idle();
    }
  }

  hitMove(move, rating) {
    if (this.poorly(rating) && this.play.health <= LOW_HEALTH && chance(30)) return this.act('uppercutPrep', { front: true });
    if (this.cantUppercut) {
      this.cantUppercut = false;
      return this.punch('punchHigh');
    }
    if (move.startsWith('punch')) {
      if (move.endsWith('blocked')) return this.block();
      if (move.endsWith('dodged')) return this.dodge();
      return this.hit(wound(move));
    }
    if (/^(block|dodge|hit)/.test(move)) return this.punch(`punch${height(move)}`);
    if (move === 'picouppercutprep') return null;
    if (move === 'picouppercut') return this.act('uppercutHit');
    return this.shared(move);
  }

  missMove(move, lethal) {
    if (this.animation.name === 'uppercutPrep') return this.act('uppercut', { front: true });
    if (lethal) return this.punch('punchLow');
    if (this.cantUppercut) {
      this.cantUppercut = false;
      return this.punch('punchHigh');
    }
    if (/^(punch|block|dodge|hit)/.test(move)) return this.punch(`punch${height(move)}`);
    if (move === 'picouppercutprep') {
      this.hit('hitHigh');
      this.cantUppercut = true;
      return null;
    }
    if (move === 'picouppercut') return this.dodge();
    return this.shared(move);
  }
}
