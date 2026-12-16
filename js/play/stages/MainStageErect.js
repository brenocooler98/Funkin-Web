import { adjustColor } from '../../engine/AdjustColor.js';
import { StageScript } from './StageScript.js';

const COLORS = {
  bf: { brightness: -23, hue: 12, contrast: 7 },
  gf: { brightness: -30, hue: -9, contrast: -4 },
  dad: { brightness: -33, hue: -32, contrast: -23 }
};

export class MainStageErect extends StageScript {
  build() {
    for (const name of ['brightLightSmall', 'orangeLight', 'lightgreen', 'lightred', 'lightAbove']) {
      const prop = this.prop(name);
      if (prop) prop.blend = 'add';
    }
  }

  characterAdded(character, type) {
    adjustColor(character, COLORS[type]);
  }
}
