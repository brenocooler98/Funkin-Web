import { HEIGHT, WIDTH } from '../../config.js';
import { Camera } from '../../engine/Camera.js';
import { AtlasText } from '../../engine/Text.js';
import { MenuItem, MenuList } from './MenuList.js';

const MARGIN = 100;

export class Prompt {
  constructor(text, buttons = null) {
    this.camera = new Camera();
    this.field = new AtlasText(0, MARGIN, text).screenCenter();
    this.buttons = null;
    if (!buttons) return;
    this.buttons = new MenuList(this.camera, { horizontal: true });
    const yes = this.buttons.add(new MenuItem(0, 0, buttons.yes, buttons.onYes));
    const no = this.buttons.add(new MenuItem(MARGIN, 0, buttons.no, buttons.onNo));
    yes.x = WIDTH - yes.width - MARGIN;
    for (const item of [yes, no]) item.y = HEIGHT - item.label.height - MARGIN;
  }

  update(elapsed) {
    this.field.update(elapsed);
    this.buttons?.update(elapsed);
  }

  draw(renderer) {
    renderer.rect([1, 0, 0, 1, MARGIN, MARGIN], WIDTH - MARGIN * 2, HEIGHT - MARGIN * 2, 0xfafd6d);
    this.field.draw(renderer, this.camera);
    this.buttons?.draw(renderer);
  }
}
