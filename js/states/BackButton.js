import { HEIGHT, WIDTH } from '../config.js';
import { Frames } from '../engine/Frames.js';
import { Input } from '../engine/Input.js';
import { TouchButton } from './TouchButton.js';

const STYLE = {
  image: 'preload/images/backButton.png',
  prefix: 'back',
  hold: 5,
  confirm: Array.from({ length: 17 }, (_, index) => index + 6),
  sound: 'cancelMenu'
};

export class BackButton extends TouchButton {
  constructor(x = WIDTH - 180, y = HEIGHT - 160, scale = 0.6, restingAlpha = 1) {
    super(x, y, scale, STYLE, restingAlpha);
  }

  static load() {
    return Frames.sparrow(STYLE.image, true);
  }

  get pressed() {
    return Input.justPressed('back') || this.tapped;
  }
}
