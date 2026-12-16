import { HEIGHT } from '../../config.js';
import { Camera } from '../../engine/Camera.js';

const TARGET_HEIGHT = 70;

export class ScrollCamera extends Camera {
  constructor(top, height, minimum, followLerp) {
    super();
    this.top = top;
    this.bottom = top + height;
    this.minimum = minimum;
    this.followLerp = followLerp;
    this.focusY = 0;
    this.goal = 0;
  }

  static withMargin(margin, followLerp) {
    return new ScrollCamera(margin, HEIGHT - margin * 2, 0, followLerp);
  }

  snap() {
    this.updateGoal();
    this.scroll.y = this.goal;
  }

  updateGoal() {
    this.goal = Math.min(this.goal, this.focusY - this.top);
    this.goal = Math.max(this.goal, this.focusY + TARGET_HEIGHT - this.bottom, this.minimum);
  }

  update(elapsed) {
    this.updateGoal();
    this.scroll.y += (this.goal - this.scroll.y) * (1 - (1 - this.followLerp) ** (elapsed * 60));
    super.update(elapsed);
  }

  toWorld(point) {
    return { x: point.x + this.scroll.x, y: point.y + this.scroll.y };
  }
}
