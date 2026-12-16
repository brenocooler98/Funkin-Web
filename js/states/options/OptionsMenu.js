import { HEIGHT, WIDTH } from '../../config.js';
import { Input } from '../../engine/Input.js';
import { Assets } from '../../engine/Assets.js';
import { Install } from '../../engine/Install.js';
import { SoundEffects } from '../../engine/Sound.js';
import { BackButton } from '../BackButton.js';
import { MenuItem, MenuList } from './MenuList.js';
import { Prompt } from './Prompt.js';
import { ScrollCamera } from './ScrollCamera.js';

const CAMERA_MARGIN = 150;

let remembered = 0;

export class OptionsMenu {
  constructor(state) {
    this.state = state;
    this.camera = new ScrollCamera(CAMERA_MARGIN / 2, HEIGHT - CAMERA_MARGIN + 40, -CAMERA_MARGIN / 2, 0.085);
    this.items = new MenuList(this.camera);
    this.back = new BackButton(WIDTH - 230, HEIGHT - 200, 0.7);
    this.prompt = null;
    if (Input.touch) this.create('MOBILE OPTIONS', () => state.openPage('mobile'));
    this.create('PREFERENCES', () => state.openPage('preferences'));
    if (!Input.touch) this.create('CONTROLS', () => state.openPage('controls'));
    this.create('LAG ADJUSTMENT', () => state.openPage('offsets'));
    if (Assets.cacheable) this.create('OFFLINE MODE', () => state.openPage('offline'));
    if (Install.available) this.create('INSTALL APP', () => this.install());
    this.create('CLEAR SAVE DATA', () => this.openClearPrompt());
    if (!Input.touch) this.create('EXIT', () => state.exit());
    this.items.onChange = (item) => {
      remembered = this.items.index;
      this.camera.focusY = item.y;
    };
    this.items.select(Math.min(remembered, this.items.items.length - 1), true);
    this.camera.snap();
  }

  create(name, callback) {
    this.items.add(new MenuItem(0, 100 + this.items.items.length * 100, name, callback).center());
  }

  install() {
    if (!Install.manual) {
      Install.prompt();
      return;
    }
    const close = () => {
      this.prompt = null;
    };
    this.prompt = new Prompt('Open the Share menu\n\nand tap\n\nAdd to Home Screen', { yes: 'OK', no: 'Back', onYes: close, onNo: close });
  }

  openClearPrompt() {
    const close = () => {
      this.prompt = null;
    };
    this.prompt = new Prompt('This will delete\n\nALL your save data.\n\nAre you sure?', {
      yes: 'Delete',
      no: 'Cancel',
      onYes: () => this.state.clearData(),
      onNo: close
    });
  }

  update(elapsed) {
    this.camera.update(elapsed);
    this.back.update(elapsed);
    if (this.prompt) {
      if (Input.justPressed('back') && !this.prompt.buttons.busy) this.prompt = null;
      else this.prompt.update(elapsed);
      return;
    }
    if (this.back.confirming) return;
    if (!this.items.busy) {
      if (this.back.handle(() => this.state.exit())) return;
      if (Input.justPressed('back')) {
        SoundEffects.play('cancelMenu');
        this.state.exit();
        return;
      }
    }
    this.items.update(elapsed);
  }

  draw(renderer) {
    this.items.draw(renderer);
    this.back.draw(renderer, this.camera);
    this.prompt?.draw(renderer);
  }

  destroy() {}
}
