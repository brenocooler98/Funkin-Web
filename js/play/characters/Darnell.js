import { Character } from '../Character.js';

const ACTIONS = { 'weekend-1-lightcan': ['lightCan', true], 'weekend-1-kickcan': ['kickCan', false], 'weekend-1-kneecan': ['kneeCan', true] };

export class Darnell extends Character {
  noteHit(note) {
    const action = ACTIONS[note.kind];
    if (!action) {
      super.noteHit(note);
      return;
    }
    this.holdTimer = 0;
    this.playAnimation(action[0], true, action[1]);
  }
}

export class TankmanBloody extends Character {
  constructor(id, data) {
    super(id, data);
    this.bloody = false;
  }

  attach() {
    this.bloody = false;
    this.dance(true);
  }

  playAnimation(name, restart, ignoreOther, reversed) {
    super.playAnimation(this.bloody ? `${name}-bloody` : name, restart, ignoreOther, reversed);
    if (name === 'redheadsAnim') this.bloody = true;
  }
}
