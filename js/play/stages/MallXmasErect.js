import { adjustColor } from '../../engine/AdjustColor.js';
import { StageScript } from './StageScript.js';

const COLOR = { hue: 5, saturation: 20 };

export class MallXmasErect extends StageScript {
  build() {
    if (this.prop('santa')) adjustColor(this.prop('santa'), COLOR);
    if (this.prop('bottomBoppers')) adjustColor(this.prop('bottomBoppers'), { hue: 15, brightness: 20 });
  }

  characterAdded(character) {
    adjustColor(character, COLOR);
  }
}
