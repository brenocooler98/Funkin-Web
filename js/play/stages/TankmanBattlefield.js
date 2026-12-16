import { adjustColor } from '../../engine/AdjustColor.js';
import { chance, randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Backdrop } from './Backdrop.js';
import { StageScript } from './StageScript.js';

class TankmanBase extends StageScript {
  characterAdded(character) {
    if (character.id !== 'pico-speaker') return;
    character.lockExceptions.push('shoot');
    character.danceEvery = 0;
    this.shooter = character;
    this.reset();
  }

  reset() {
    this.shots = (this.play.chart.extra.picospeaker ?? []).map((note) => ({ time: note.t, direction: note.d % 4 })).sort((a, b) => a.time - b.time);
    if (this.shooter) this.shooter.danceEvery = 0;
  }

  update() {
    while (this.shooter && this.shots.length && this.shots[0].time <= this.play.conductor.songPosition) {
      const { direction } = this.shots.shift();
      const shot = direction === 3 ? direction - randomInt(0, 1) : direction + randomInt(0, 1);
      this.shooter.playAnimation(`shoot${shot + 1}`, true, true);
    }
  }
}

export class TankmanBattlefield extends TankmanBase {
  load() {
    return this.loadImages('tankClouds');
  }

  build() {
    const clouds = new Backdrop(Assets.get(`frames:${Paths.image('tankClouds', this.stage.level)}`), -1100, 20);
    clouds.setScroll(0.25);
    clouds.zIndex = 12;
    clouds.velocity.x = 8;
    this.stage.add(clouds);
    this.tankAngle = randomInt(-90, 45);
    this.tankSpeed = randomFloat(5, 7);
  }

  update(elapsed) {
    super.update(elapsed);
    const tank = this.prop('tankRolling');
    if (!tank) return;
    this.tankAngle += elapsed * this.tankSpeed;
    const radians = ((this.tankAngle + 180) * Math.PI) / 180;
    tank.angle = this.tankAngle - 75;
    tank.x = 400 + Math.cos(radians) * 1500;
    tank.y = 1300 + Math.sin(radians) * 1100;
  }
}

export class TankmanBattlefieldErect extends TankmanBase {
  characterAdded(character, type) {
    super.characterAdded(character, type);
    adjustColor(character, { brightness: -46, hue: -38, contrast: -25, saturation: -20 });
    if (type !== 'gf') return;
    const bricks = this.prop('tankBricks');
    if (bricks) Object.assign(bricks, { x: 445, y: 774 });
  }

  beatHit() {
    if (chance(2)) this.prop('sniper')?.playAnimation('sip', false, true);
  }
}
