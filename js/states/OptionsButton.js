import { Frames } from '../engine/Frames.js';
import { TouchButton } from './TouchButton.js';

const STYLE = {
  image: 'preload/images/mainmenu/optionsButton.png',
  prefix: 'options',
  hold: 3,
  confirm: Array.from({ length: 13 }, (_, index) => index + 4),
  sound: 'confirmMenu'
};

export class OptionsButton extends TouchButton {
  constructor(x, y) {
    super(x, y, 0.7, STYLE);
  }

  static load() {
    return Frames.sparrow(STYLE.image, true);
  }
}
