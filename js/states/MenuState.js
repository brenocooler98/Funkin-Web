import { Conductor } from '../engine/Conductor.js';
import { context, Music } from '../engine/Sound.js';
import { State } from '../engine/State.js';

export const MENU_BPM = 102;

export class MenuState extends State {
  constructor() {
    super();
    this.conductor = new Conductor();
    this.conductor.map([{ t: 0, bpm: MENU_BPM }]);
    this.conductor.onBeat = (beat) => this.beatHit(beat);
    this.conductor.onStep = (step) => this.stepHit(step);
    this.silentTime = 0;
  }

  playMenuMusic() {
    return Music.play('freakyMenu', { persist: true, volume: 0.8 });
  }

  beatHit() {}

  stepHit() {}

  update(elapsed) {
    if (context.state !== 'running') {
      this.silentTime += elapsed * 1000;
      this.conductor.update(this.silentTime);
    } else if (Music.current) {
      if (this.silentTime) {
        Music.current.play(this.silentTime % (Music.current.length || 1));
        this.silentTime = 0;
      }
      this.conductor.update(Music.current.time);
    }
    super.update(elapsed);
  }
}
