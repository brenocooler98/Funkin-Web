import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Assets } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { DEFAULT_BINDS, DIRECTIONS, Input } from '../engine/Input.js';
import { clamp, smoothLerp, wrap } from '../engine/MathUtil.js';
import { SoundEffects, Volume } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { AtlasText, Text } from '../engine/Text.js';
import { BackButton } from './BackButton.js';
import { MenuState } from './MenuState.js';

const BACKGROUND = 'preload/images/menuDesat.png';
const CHECKBOX = 'preload/images/checkboxThingie.png';
const SPACING = 110;

const toggle = (key, name, description) => ({ type: 'toggle', key, name, description });

const number = (key, name, description, settings) => ({ type: 'number', key, name, description, ...settings });

const PAGES = {
  main: () => [
    { type: 'link', name: 'Preferences', page: 'preferences', description: 'Gameplay, visuals and performance' },
    { type: 'link', name: 'Controls', page: 'controls', description: 'Change the note keys' },
    { type: 'action', name: 'Clear Scores', description: 'Delete every saved score and rank', run: (state) => state.clearScores() },
    { type: 'action', name: 'Exit', description: 'Return to the main menu', run: (state) => state.leave() }
  ],
  preferences: () => [
    toggle('downscroll', 'Downscroll', 'Notes move downwards'),
    toggle('ghostTapping', 'Ghost Tapping', 'Pressing a key without a note does not count as a miss'),
    toggle('botplay', 'Bot Play', 'The game plays by itself, scores are not saved'),
    toggle('practice', 'Practice Mode', 'You cannot die, scores are not saved'),
    number('offset', 'Offset', 'Audio offset in milliseconds', { min: -500, max: 500, step: 5, unit: 'ms' }),
    number('strumlineBackground', 'Lane Opacity', 'Black background behind the notes', { min: 0, max: 100, step: 10, unit: '' }),
    number('volume', 'Volume', 'Master volume', { min: 0, max: 1, step: 0.1, unit: '', scale: 10 }),
    toggle('zoomCamera', 'Camera Zooming', 'The camera bops with the beat'),
    toggle('flashing', 'Flashing Lights', 'Turn off if you are sensitive to flashing'),
    toggle('lowQuality', 'Low Resolution', 'Renders fewer pixels for slower phones'),
    toggle('showFps', 'FPS Counter', 'Shows the frame rate')
  ],
  controls: () => [
    ...DIRECTIONS.map((direction) => ({ type: 'bind', name: direction, direction, description: 'Press enter, then press the new key' })),
    { type: 'action', name: 'Reset Keys', description: 'Back to D F J K and the arrow keys', run: (state) => state.resetBinds() }
  ]
};

const keyName = (code) => code.replace(/^Key|^Digit/, '').replace('Arrow', '');

export class OptionsState extends MenuState {
  load() {
    return Promise.all([Assets.image(BACKGROUND, true), Frames.sparrow(CHECKBOX, true), BackButton.load()]);
  }

  create() {
    const background = this.add(Sprite.from(BACKGROUND));
    background.setGraphicSize(WIDTH * 1.1);
    background.updateHitbox();
    background.screenCenter();
    background.color = 0xea71fd;
    this.footer = new Text(WIDTH / 2, HEIGHT - 46, '', 24, { align: 'center' });
    this.back = new BackButton(WIDTH - 180, 20);
    this.scroll = 0;
    this.openPage('main');
    this.playMenuMusic();
  }

  openPage(page, selected = 0) {
    this.page = page;
    this.waiting = null;
    this.entries = PAGES[page]().map((entry) => {
      const row = { ...entry, label: new AtlasText(0, 0, entry.name) };
      if (entry.type === 'toggle') {
        row.box = new Sprite();
        row.box.setSheet(Assets.get(`frames:${CHECKBOX}`));
        row.box.animation.addByPrefix('static', 'Check Box unselected');
        row.box.animation.addByPrefix('checked', 'Check Box selecting animation');
        row.box.animation.play('static');
        row.box.setScale(0.7);
        row.box.updateHitbox();
        this.check(row);
        row.box.animation.finish();
      } else if (entry.type === 'number') {
        row.value = new Text(0, 0, '', 56, { border: '#000000', borderSize: 5 });
      } else if (entry.type === 'bind') {
        row.value = new AtlasText(0, 0, '');
      }
      return row;
    });
    this.selected = selected;
    this.refresh();
    this.scroll = this.targetScroll;
  }

  check(row) {
    const checked = Save.options[row.key];
    row.box.animation.play(checked ? 'checked' : 'static', true);
    row.box.offset.x = checked ? 17 : 0;
    row.box.offset.y = checked ? 70 : 0;
  }

  get targetScroll() {
    const total = (this.entries.length - 1) * SPACING;
    if (total < HEIGHT - 260) return -(HEIGHT - 80 - total) / 2 + 35;
    return clamp(this.selected * SPACING - HEIGHT / 2 + 60, -50, total - HEIGHT + 190);
  }

  refresh() {
    for (const row of this.entries) {
      if (row.type === 'number') {
        const value = Math.round(Save.options[row.key] * (row.scale ?? 1));
        row.value.text = `${value}${row.unit}`;
      } else if (row.type === 'bind') {
        row.value.text = this.waiting === row ? '...' : Save.binds[row.direction].map(keyName).join(' / ');
      }
    }
    this.footer.text = this.waiting ? 'Press a key' : this.entries[this.selected].description;
  }

  select(change) {
    SoundEffects.play('scrollMenu', 0.4);
    this.selected = wrap(this.selected + change, this.entries.length);
    this.refresh();
  }

  adjust(direction) {
    const row = this.entries[this.selected];
    if (row.type !== 'number') return;
    const value = clamp(Save.options[row.key] + row.step * direction, row.min, row.max);
    Save.options[row.key] = Math.round(value * 10) / 10;
    if (row.key === 'volume') {
      Volume.level = Save.options.volume;
      Volume.apply();
    }
    SoundEffects.play('scrollMenu', 0.4);
    Save.flush();
    this.refresh();
  }

  activate() {
    const row = this.entries[this.selected];
    if (row.type === 'toggle') {
      Save.options[row.key] = !Save.options[row.key];
      this.check(row);
      SoundEffects.play('scrollMenu', 0.4);
      Save.flush();
      if (row.key === 'lowQuality') Game.resize();
    } else if (row.type === 'link') {
      SoundEffects.play('confirmMenu', 0.5);
      this.openPage(row.page);
    } else if (row.type === 'action') {
      row.run(this);
    } else if (row.type === 'bind') {
      this.waiting = row;
      this.refresh();
    } else {
      this.adjust(1);
    }
  }

  bind(code) {
    const { direction } = this.waiting;
    this.waiting = null;
    if (code !== 'Escape') {
      const arrow = DEFAULT_BINDS[direction][1];
      for (const name of DIRECTIONS) Save.binds[name] = Save.binds[name].map((key, index) => (key === code ? Save.binds[direction][0] : key)).filter((key, index, list) => list.indexOf(key) === index);
      Save.binds[direction] = code === arrow ? [arrow] : [code, arrow];
      Input.binds = Save.binds;
      Save.flush();
      SoundEffects.play('confirmMenu', 0.5);
    }
    this.refresh();
  }

  resetBinds() {
    Save.binds = structuredClone(DEFAULT_BINDS);
    Input.binds = Save.binds;
    Save.flush();
    SoundEffects.play('confirmMenu', 0.5);
    this.refresh();
  }

  clearScores() {
    if (!this.armed) {
      this.armed = true;
      this.footer.text = 'Select again to delete all scores';
      return;
    }
    this.armed = false;
    Save.clearScores();
    SoundEffects.play('confirmMenu', 0.5);
    this.footer.text = 'Scores deleted';
  }

  async leave() {
    SoundEffects.play('cancelMenu', 0.7);
    if (this.page !== 'main') {
      this.openPage('main', this.page === 'controls' ? 1 : 0);
      return;
    }
    this.leaving = true;
    const { MainMenuState } = await import('./MainMenuState.js');
    Game.switchState(new MainMenuState());
  }

  update(elapsed) {
    super.update(elapsed);
    this.scroll = smoothLerp(this.scroll, this.targetScroll, elapsed, 0.3);
    this.entries.forEach((row, index) => {
      const y = index * SPACING - this.scroll;
      row.label.x = row.type === 'toggle' ? 210 : 120;
      row.label.y = y;
      row.label.alpha = index === this.selected ? 1 : 0.6;
      row.label.update(elapsed);
      if (row.box) {
        row.box.x = 60;
        row.box.y = y - 12;
        row.box.update(elapsed);
      }
      if (row.value) {
        row.value.x = row.type === 'bind' ? 560 : 830;
        row.value.y = row.type === 'number' ? y + 8 : y;
        row.value.alpha = row.label.alpha;
        row.value.update(elapsed);
      }
    });
    if (this.leaving) return;
    if (this.waiting) {
      if (Input.lastKey) this.bind(Input.lastKey);
      return;
    }
    if (this.back.pressed) {
      this.leave();
      return;
    }
    const vertical = Input.vertical();
    if (vertical) {
      this.armed = false;
      this.select(vertical);
    }
    const horizontal = Input.horizontal();
    if (horizontal) this.adjust(horizontal);
    if (Input.justPressed('accept')) {
      this.activate();
      return;
    }
    const point = Input.taps[0];
    if (!point) return;
    const index = this.entries.findIndex((row) => point.y > row.label.y - 20 && point.y < row.label.y + 90);
    if (index < 0) return;
    if (index !== this.selected) this.select(index - this.selected);
    if (this.entries[index].type === 'number') this.adjust(point.x < 830 ? -1 : 1);
    else this.activate();
  }

  draw(renderer) {
    super.draw(renderer);
    for (const row of this.entries) {
      row.label.draw(renderer, this.camera);
      row.box?.draw(renderer, this.camera);
      row.value?.draw(renderer, this.camera);
    }
    renderer.rect([1, 0, 0, 1, 0, HEIGHT - 64], WIDTH, 64, 0x000000, 0.7);
    this.footer.draw(renderer, this.camera);
    this.back.draw(renderer, this.camera);
  }
}
