import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { Sprite } from '../../engine/Sprite.js';
import { Character } from '../Character.js';
import { ABot } from './ABot.js';

const FLASH = 'shared:characters/otis/muzzle-flashes/otis_flashes';
const PREFIXES = ['shoot back0', 'shoot back low0', 'shoot forward0', 'shoot forward low0'];
const OFFSETS = [[950, 0], [950, -50], [-350, -50], [-350, -100]];

export class Otis extends Character {
  loadExtras() {
    return Promise.all([ABot.load(), Frames.sparrow(Paths.image(FLASH))]);
  }

  attach(stage, play) {
    this.play = play;
    if (!this.abot) {
      this.abot = new ABot({ colors: { hue: -40, saturation: -20, brightness: -40, contrast: -25 }, barColors: { hue: -30, saturation: -10, brightness: -12 } });
      this.flash = new Sprite().setSheet(Assets.get(`frames:${Paths.image(FLASH)}`));
      PREFIXES.forEach((prefix, index) => this.flash.animation.addByPrefix(`shoot${index + 1}`, prefix));
      this.flash.animation.onFrame = (_, frame) => {
        if (frame > 1) this.flash.blend = null;
      };
      this.flash.animation.onFinish = () => (this.flash.visible = false);
    }
    this.abot.place(this.x + 170 + this.globalOffsets[0] * this.scale.x, this.y + 455 + this.globalOffsets[1] * this.scale.y);
    this.abot.addTo(stage, this.zIndex - 10);
    this.flash.zIndex = this.zIndex - 1;
    this.flash.visible = false;
    stage.remove(this.flash);
    stage.add(this.flash);
  }

  songStart() {
    this.abot.start(this.play.instrumental);
  }

  songEvent(event) {
    if (event.kind !== 'FocusCamera') return;
    const target = Number(typeof event.value === 'object' ? (event.value?.char ?? 0) : event.value);
    if (target === 0 || target === 1) this.abot.look(target === 1);
  }

  dance(force) {
    this.abot?.dance();
    super.dance(force);
  }

  shoot(direction) {
    this.playAnimation(`shoot${direction + 1}`, true, true);
    const [x, y] = OFFSETS[direction];
    Object.assign(this.flash, { x: this.x + x, y: this.y + y, visible: true, blend: 'add' });
    this.flash.animation.play(`shoot${direction + 1}`, true);
  }
}
