import { WIDTH } from '../../config.js';
import { adjustColor } from '../../engine/AdjustColor.js';
import { chance, randomFloat, randomInt } from '../../engine/MathUtil.js';
import { Sprite } from '../../engine/Sprite.js';

const LIMIT = 4;
const AHEAD = 3000;

export class Tankmen {
  constructor(stage, conductor, sheet, { scale = 1, colors = null, y = () => 200 + randomInt(50, 100) } = {}) {
    this.stage = stage;
    this.conductor = conductor;
    this.sheet = sheet;
    this.settings = { scale, colors, y };
    this.runners = [];
    this.queue = [];
  }

  reset(shots) {
    for (const runner of this.runners) this.stage.remove(runner);
    this.runners = [];
    this.queue = shots.filter(() => chance(100 / 16)).map(({ time, direction }) => ({ time, goingRight: direction < 2 }));
  }

  spawn({ time, goingRight }) {
    const runner = new Sprite(9999, this.settings.y()).setSheet(this.sheet);
    runner.animation.addByPrefix('run', 'tankman running', { looped: true });
    runner.animation.addByPrefix('shot', `John Shot ${randomInt(1, 2)}`);
    runner.animation.play('run');
    runner.setScale(0.4);
    runner.updateHitbox();
    runner.setScale(this.settings.scale);
    runner.flipX = !goingRight;
    runner.zIndex = 30;
    Object.assign(runner, { time, goingRight, ending: randomFloat(50, 200), speed: randomFloat(0.6, 1), gone: 0 });
    if (this.settings.colors) adjustColor(runner, this.settings.colors);
    this.runners.push(runner);
    this.stage.add(runner);
    this.stage.sort();
  }

  update(elapsed) {
    const position = this.conductor.songPosition;
    while (this.queue.length && this.queue[0].time <= position + AHEAD) {
      const next = this.queue.shift();
      if (this.runners.length < LIMIT) this.spawn(next);
    }
    for (const runner of this.runners.slice()) {
      if (runner.animation.name === 'run') {
        const distance = (position - runner.time) * runner.speed;
        runner.x = runner.goingRight ? WIDTH * 0.74 + runner.ending - distance : WIDTH * 0.02 - runner.ending + distance;
        if (position >= runner.time) {
          runner.animation.play('shot');
          runner.offset.x = 300;
          runner.offset.y = 200;
        }
      } else if (runner.animation.frame >= 10) {
        runner.gone += elapsed;
        runner.visible = Math.floor(runner.gone * (runner.gone < 0.3 ? 10 : 20)) % 2 === 0;
        if (runner.gone < 0.6) continue;
        this.stage.remove(runner);
        this.runners.splice(this.runners.indexOf(runner), 1);
      }
    }
  }
}
