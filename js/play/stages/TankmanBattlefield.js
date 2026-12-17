import { chance, randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Frames } from '../../engine/Frames.js';
import { loadMask, rimLight } from '../../engine/RimLight.js';
import { Backdrop } from './Backdrop.js';
import { StageScript } from './StageScript.js';
import { Tankmen } from './Tankmen.js';

const RUNNER = 'week7:tankmanKilled1';

class TankmanBase extends StageScript {
  get runnerSettings() {
    return {};
  }

  load() {
    return this.play.song.id === 'stress' ? Frames.sparrow(Paths.image(RUNNER)) : null;
  }

  build() {
    const sheet = Assets.get(`frames:${Paths.image(RUNNER)}`);
    if (sheet) this.tankmen = new Tankmen(this.stage, this.play.conductor, sheet, this.runnerSettings);
  }

  characterAdded(character) {
    if (character.id !== 'pico-speaker' && character.id !== 'otis-speaker') return;
    character.lockExceptions.push('shoot');
    if (character.id === 'pico-speaker') character.danceEvery = 0;
    this.shooter = character;
    this.reset();
  }

  reset() {
    this.shots = (this.play.chart.extra.picospeaker ?? []).map((note) => ({ time: note.t, direction: note.d % 4 })).sort((a, b) => a.time - b.time);
    if (this.shooter && this.shooter.id !== 'otis-speaker') this.shooter.danceEvery = 0;
    this.tankmen?.reset(this.shots);
  }

  update(elapsed) {
    this.tankmen?.update(elapsed);
    while (this.shooter && this.shots.length && this.shots[0].time <= this.play.conductor.songPosition) {
      const { direction } = this.shots.shift();
      if (this.shooter.shoot) {
        this.shooter.shoot(direction);
        continue;
      }
      const shot = direction === 3 ? direction - randomInt(0, 1) : direction + randomInt(0, 1);
      this.shooter.playAnimation(`shoot${shot + 1}`, true, true);
    }
  }
}

export class TankmanBattlefield extends TankmanBase {
  load() {
    return Promise.all([super.load(), this.loadImages('tankClouds')]);
  }

  build() {
    super.build();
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

const ERECT_COLOR = { brightness: -46, hue: -38, contrast: -25, saturation: -20 };
const SUN = { colors: ERECT_COLOR, color: 0xdfef3c };

export class TankmanBattlefieldErect extends TankmanBase {
  async load() {
    const masked = this.play.metadata.playData.characters.girlfriend === 'gf-tankmen';
    const [mask] = await Promise.all([masked ? loadMask(Paths.image('erect/masks/gfTankmen_mask', this.stage.level)) : null, super.load()]);
    this.mask = mask;
  }

  get runnerSettings() {
    return { scale: 1.1, rim: { ...SUN, angle: 135, threshold: 0.4 }, y: () => 350 };
  }

  characterAdded(character, type) {
    super.characterAdded(character, type);
    if (type === 'dad') rimLight(character, { ...SUN, angle: 25, threshold: 0.3 });
    else rimLight(character, { ...SUN, angle: 90, mask: type === 'gf' ? this.mask : null, maskThreshold: 0.4 });
    if (type !== 'gf') return;
    const bricks = this.prop('tankBricks');
    if (bricks) Object.assign(bricks, { x: 445, y: 774 });
  }

  died() {
    this.bf.screenEffect = null;
  }

  beatHit() {
    if (chance(2)) this.prop('sniper')?.playAnimation('sip', false, true);
  }
}
