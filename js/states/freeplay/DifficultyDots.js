import { Ease } from '../../engine/Ease.js';
import { Sprite } from '../../engine/Sprite.js';
import { mixColor, sheetOf } from './shared.js';

const NORMAL = [0x484848, 0xfafafa];
const NIGHT = [0x34296a, 0xc28aff];
const INACTIVE = 0x121212;
const SPACING = 30;

export class DifficultyDots {
  constructor(difficulties, tweens) {
    this.difficulties = difficulties;
    this.tweens = tweens;
    this.fade = { alpha: 0 };
    const left = 260 - 14.7 * (difficulties.length - 1) - SPACING * 2.5;
    this.dots = difficulties.map((id, index) => {
      const dot = new Sprite(left + index * SPACING, 170);
      dot.setSheet(sheetOf('seperator'));
      dot.colors = id === 'erect' || id === 'nightmare' ? NIGHT : NORMAL;
      dot.strength = 1;
      return dot;
    });
  }

  show() {
    this.tweens.cancel(this.fade);
    this.tweens.tween(this.fade, { alpha: 1 }, 0.5, { ease: Ease.quartOut });
  }

  hide() {
    this.tweens.cancel(this.fade);
    this.tweens.tween(this.fade, { alpha: 0 }, 0.25, { ease: Ease.quartOut });
  }

  refresh(current, previous, song) {
    this.dots.forEach((dot, index) => {
      const id = this.difficulties[index];
      const available = !song || song.has(id);
      dot.strength = available ? 1 : 0.33;
      this.tweens.cancel(dot);
      dot.color = available ? dot.colors[id === current ? 1 : 0] : INACTIVE;
      if (!available || id !== previous || previous === current) return;
      dot.progress = 0;
      this.tweens.tween(dot, { progress: 1 }, 0.5, { ease: Ease.quartOut, onUpdate: () => (dot.color = mixColor(dot.colors[1], dot.colors[0], dot.progress)) });
    });
  }

  draw(renderer, camera) {
    for (const dot of this.dots) {
      dot.alpha = this.fade.alpha * dot.strength;
      dot.draw(renderer, camera);
    }
  }
}
