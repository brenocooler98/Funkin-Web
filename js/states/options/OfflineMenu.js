import { HEIGHT, WIDTH } from '../../config.js';
import { Registry } from '../../data/Registry.js';
import { Camera } from '../../engine/Camera.js';
import { Input } from '../../engine/Input.js';
import { Offline } from '../../engine/Offline.js';
import { SoundEffects } from '../../engine/Sound.js';
import { AtlasText, Text } from '../../engine/Text.js';
import { BackButton } from '../BackButton.js';
import { MenuItem, MenuList } from './MenuList.js';
import { Prompt } from './Prompt.js';
import { ScrollCamera } from './ScrollCamera.js';

const SPACING = 100;
const REFRESH_RATE = 0.2;
const STATUS_RIGHT = Input.touch ? 1010 : 1180;
const DESCRIPTION_WIDTH = 1180;
const BACK_BUTTON_SPACE = 250;

const megabytes = (bytes) => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

class PackItem extends MenuItem {
  constructor(y, pack, callback) {
    super(120, y, pack.name, callback, { font: 'default', instant: true });
    this.pack = pack;
    this.status = new AtlasText(0, y, '', 'default');
    this.refresh();
  }

  refresh() {
    const { state, left, progress } = Offline.status(this.pack);
    this.state = state;
    const percent = `${Math.floor(progress * 100)}%`;
    this.status.text = { saved: 'Saved', active: percent, queued: 'Waiting', idle: megabytes(left) }[state];
    this.status.x = STATUS_RIGHT - this.status.width;
  }

  overlaps(point) {
    return point.x >= 0 && point.x <= STATUS_RIGHT + 40 && point.y >= this.y - 15 && point.y < this.y + SPACING - 15;
  }

  update(elapsed) {
    super.update(elapsed);
    this.status.update(elapsed);
    this.status.alpha = this.label.alpha;
  }

  draw(renderer, camera) {
    super.draw(renderer, camera);
    this.status.draw(renderer, camera);
  }
}

export class OfflineMenu {
  constructor(state) {
    this.state = state;
    this.camera = ScrollCamera.withMargin(160, 0.085);
    this.hud = new Camera();
    this.items = new MenuList(this.camera);
    this.back = new BackButton(WIDTH - 230, HEIGHT - 200, 0.7);
    this.description = new Text(WIDTH / 2, 0, '', 32, { align: 'center', border: '#000000', borderSize: 3 });
    this.prompt = null;
    this.timer = 0;
    this.closed = false;
    this.songs = new Map();
    this.message = 'Checking the downloaded files...';
    this.describe();
    this.start();
  }

  async start() {
    try {
      await Offline.prepare();
      for (const pack of Offline.packs) {
        const songs = await Promise.all(pack.songs.map(Registry.loadSong));
        this.songs.set(pack, songs.map((song) => song.name).join(', ') || 'Every week and song, including the Erect, Pico and BF mixes');
      }
    } catch {
      this.message = 'Connect to the internet to see the downloads';
      this.describe();
      return;
    }
    if (this.closed) return;
    this.message = null;
    Offline.packs.forEach((pack, index) => this.items.add(new PackItem(30 + index * SPACING, pack, () => this.choose(pack))));
    this.items.onChange = () => this.describe();
    this.describe();
  }

  choose(pack) {
    const { state } = Offline.status(pack);
    if (state === 'saved') {
      this.openRemovePrompt(pack);
      return;
    }
    if (state === 'idle') {
      SoundEffects.play('confirmMenu');
      Offline.download(pack);
    } else {
      SoundEffects.play('cancelMenu');
      Offline.cancel(pack);
    }
    this.refresh();
  }

  openRemovePrompt(pack) {
    const close = () => {
      this.prompt = null;
      this.refresh();
    };
    this.prompt = new Prompt('Delete this\n\ndownload from\n\nyour device?', {
      yes: 'Delete',
      no: 'Cancel',
      onYes: () => Offline.remove(pack).then(close, close),
      onNo: close
    });
  }

  describe() {
    const item = this.items.selected;
    const actions = { saved: 'Select to delete', active: 'Downloading. Select to stop', queued: 'Waiting for the other download. Select to cancel', idle: 'Select to download' };
    const text = this.message ?? Offline.failure ?? `${this.songs.get(item.pack)}. ${actions[item.state]}.`;
    const reserved = Input.touch ? BACK_BUTTON_SPACE : 0;
    this.camera.focusY = item?.y ?? 0;
    this.description.x = (WIDTH - reserved) / 2;
    this.description.text = this.description.wrap(text, DESCRIPTION_WIDTH - reserved);
    this.description.y = HEIGHT / 2 + 270 - this.description.height / 2;
  }

  refresh() {
    for (const item of this.items.items) item.refresh();
    this.describe();
  }

  update(elapsed) {
    this.camera.update(elapsed);
    this.back.update(elapsed);
    this.timer += elapsed;
    if (this.timer >= REFRESH_RATE && this.items.items.length) {
      this.timer = 0;
      this.refresh();
    }
    if (this.prompt) {
      if (Input.justPressed('back') && !this.prompt.buttons.busy) this.prompt = null;
      else this.prompt.update(elapsed);
      return;
    }
    if (this.back.confirming) return;
    const leave = () => this.state.openPage('main');
    if (this.back.handle(leave)) return;
    if (Input.justPressed('back')) {
      SoundEffects.play('cancelMenu');
      leave();
      return;
    }
    if (this.items.items.length) this.items.update(elapsed);
  }

  draw(renderer) {
    this.items.draw(renderer);
    const { x, y, width, height } = this.description;
    renderer.rect([1, 0, 0, 1, x - width / 2 - 10, y - 10], width + 20, height + 20, 0x000000, 0.6);
    this.description.draw(renderer, this.hud);
    this.back.draw(renderer, this.hud);
    this.prompt?.draw(renderer);
  }

  destroy() {
    this.closed = true;
  }
}
