import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { Camera } from '../../engine/Camera.js';
import { Game } from '../../engine/Game.js';
import { Haptics } from '../../engine/Haptics.js';
import { Input } from '../../engine/Input.js';
import { SoundEffects, Volume } from '../../engine/Sound.js';
import { Text } from '../../engine/Text.js';
import { usesArrows } from '../../play/Strumline.js';
import { BackButton } from '../BackButton.js';
import { MenuList } from './MenuList.js';
import { CheckboxItem, EnumItem, NumberItem } from './PreferenceItems.js';
import { ScrollCamera } from './ScrollCamera.js';

const SPACING = 120;
const DESCRIPTION_WIDTH = 1180;
const BACK_BUTTON_SPACE = 250;
const DESCRIPTION_SIZE = 32;

export class PreferencesMenu {
  constructor(state) {
    this.state = state;
    this.camera = ScrollCamera.withMargin(160, 0.085);
    this.hud = new Camera();
    this.items = new MenuList(this.camera);
    this.back = new BackButton(WIDTH - 230, HEIGHT - 200, 0.7);
    this.description = new Text(WIDTH / 2, 0, '', DESCRIPTION_SIZE, { align: 'center', border: '#000000', borderSize: 3 });
    this.createItems();
    this.items.onChange = () => this.refresh();
    this.refresh();
  }

  get nextY() {
    return SPACING * this.items.items.length + 30;
  }

  checkbox(key, name, description, onChange = null) {
    this.items.add(new CheckboxItem(this.nextY, name, description, Save.options[key], (value) => {
      this.write(key, value);
      onChange?.(value);
    }));
  }

  number(key, name, description, settings) {
    const defaults = { read: () => Save.options[key], write: (value) => this.write(key, value) };
    this.items.add(new NumberItem(this.nextY, name, description, { ...defaults, ...settings }));
  }

  percentage(key, name, description, settings = {}) {
    this.number(key, name, description, { min: 0, max: 100, step: 10, format: (value) => `${value}%`, ...settings });
  }

  choice(key, name, description, values) {
    this.items.add(new EnumItem(this.nextY, name, description, values, () => Save.options[key], (value) => this.write(key, value)));
  }

  write(key, value) {
    Save.options[key] = value;
    Save.flush();
  }

  createItems() {
    this.checkbox('naughtyness', 'Naughtyness', 'When enabled, raunchy content (such as swearing, etc.) is displayed.');
    this.checkbox('downscroll', 'Downscroll', usesArrows() ? 'Always on with the Arrows hitbox. Change the Hitbox Mode in Mobile Options to use this.' : 'When enabled, notes move downwards toward the strumline at the bottom of the screen.');
    this.percentage('strumlineBackground', 'Strumline Background', 'Show a semi-transparent background behind the strumline.');
    this.checkbox('subtitles', 'Subtitles', 'When enabled, subtitles appear during some cutscenes.');
    if (Haptics.supported) {
      this.choice('haptics', 'Haptics', 'When enabled, the game plays haptic feedback effects.', ['All', 'Notes Only', 'None']);
      this.number('hapticsIntensity', 'Haptics Intensity', 'Intensity multiplier for all haptic feedback effects.', { min: 0.1, max: 5, step: 0.1, precision: 1 });
    }
    this.checkbox('flashing', 'Flashing Lights', 'When disabled, flashing effects are dampened. Useful for people with photosensitive epilepsy.');
    this.checkbox('zoomCamera', 'Camera Zooms', 'When enabled, the camera bounces during songs.');
    this.choice('debugDisplay', 'Debug Display', 'When enabled, FPS and other debug stats are displayed.', ['Advanced', 'Simple', 'Off']);
    this.percentage('debugDisplayBackground', 'Debug Display BG', "Adjust the debug display's background opacity.");
    if (!Input.touch) {
      this.checkbox('autoPause', 'Pause on Unfocus', 'When enabled, the game automatically pauses when losing focus.');
      this.checkbox('autoFullscreen', 'Launch in Fullscreen', 'When enabled, the game automatically starts up in fullscreen mode.');
    }
    this.checkbox('ghostTapping', 'Ghost Tapping', 'When enabled, pressing a key without a note does not count as a miss.');
    this.checkbox('botplay', 'Bot Play', 'When enabled, the game plays by itself. Scores are not saved.');
    this.checkbox('practice', 'Practice Mode', 'When enabled, you cannot die. Scores are not saved.');
    this.checkbox('lowQuality', 'Low Resolution', 'When enabled, the game renders fewer pixels. Useful for slower phones.', () => Game.resize());
    this.percentage('volume', 'Volume', 'Adjust the master volume.', {
      read: () => Math.round(Volume.level * 100),
      write: (value) => {
        Volume.muted = false;
        Volume.level = value / 100;
        Volume.apply();
        this.write('volume', Volume.level);
      }
    });
  }

  refresh() {
    this.camera.focusY = this.items.selected.y;
    const reserved = Input.touch ? BACK_BUTTON_SPACE : 0;
    this.description.x = (WIDTH - reserved) / 2;
    this.description.text = this.description.wrap(this.items.selected.description, DESCRIPTION_WIDTH - reserved);
    this.description.y = HEIGHT / 2 + 270 - this.description.height / 2;
  }

  update(elapsed) {
    this.camera.update(elapsed);
    this.back.update(elapsed);
    if (this.back.confirming) return;
    const leave = () => this.state.openPage('main');
    if (this.back.handle(leave)) return;
    if (Input.justPressed('back')) {
      SoundEffects.play('cancelMenu');
      leave();
      return;
    }
    this.items.update(elapsed);
  }

  draw(renderer) {
    this.items.draw(renderer);
    const { x, y, width, height } = this.description;
    renderer.rect([1, 0, 0, 1, x - width / 2 - 10, y - 10], width + 20, height + 20, 0x000000, 0.6);
    this.description.draw(renderer, this.hud);
    this.back.draw(renderer, this.hud);
  }

  destroy() {}
}
