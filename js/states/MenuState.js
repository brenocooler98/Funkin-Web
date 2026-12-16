import { Conductor } from '../engine/Conductor.js';
import { Music } from '../engine/Sound.js';
import { State } from '../engine/State.js';

export const MENU_BPM = 102;

export class MenuState extends State {
  constructor() {
    super();
    this.conductor = new Conductor();
    this.conductor.map([{ t: 0, bpm: MENU_BPM }]);
    this.conductor.onBeat = (beat) => this.beatHit(beat);
    this.conductor.onStep = (step) => this.stepHit(step);
  }

  playMenuMusic() {
    return Music.play('freakyMenu', { persist: true, volume: 0.8 });
  }

  beatHit() {}

  stepHit() {}

  update(elapsed) {
    if (Music.current) this.conductor.update(Music.current.time);
    super.update(elapsed);
  }
}
