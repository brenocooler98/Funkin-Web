import { HEIGHT, WIDTH } from '../../config.js';
import { Save } from '../../data/Save.js';
import { Camera } from '../../engine/Camera.js';
import { Input } from '../../engine/Input.js';
import { SoundEffects } from '../../engine/Sound.js';
import { AtlasText } from '../../engine/Text.js';
import { BackButton } from '../BackButton.js';
import { MenuItem, MenuList } from './MenuList.js';
import { Prompt } from './Prompt.js';
import { ScrollCamera } from './ScrollCamera.js';

const COLUMNS = 2;
const BASE_X = 50;
const MARGIN_X = 700;
const SPACING_X = 300;
const SPACER = 70;

const SECTIONS = [
  ['NOTES', [['left', 'LEFT'], ['down', 'DOWN'], ['up', 'UP'], ['right', 'RIGHT']]],
  ['UI', [['uiLeft', 'LEFT'], ['uiDown', 'DOWN'], ['uiUp', 'UP'], ['uiRight', 'RIGHT'], ['accept', 'ACCEPT'], ['back', 'BACK'], ['pause', 'PAUSE'], ['reset', 'RESET']]],
  ['FREEPLAY', [['freeplayFavorite', 'FAVORITE'], ['freeplayLeft', 'LEFT'], ['freeplayRight', 'RIGHT'], ['freeplayTop', 'JUMP TO TOP'], ['freeplayBottom', 'JUMP TO BOTTOM'], ['freeplayCharSelect', 'CHARACTER SELECT']]],
  ['WINDOW', [['fullscreen', 'FULLSCREEN']]],
  ['VOLUME', [['volumeUp', 'UP'], ['volumeDown', 'DOWN'], ['mute', 'MUTE']]],
  ['DEBUG', [['debugDisplay', 'DISPLAY']]]
];

const UI_GROUP = ['uiLeft', 'uiDown', 'uiUp', 'uiRight', 'accept', 'back'];

const GROUPS = [['left', 'down', 'up', 'right'], UI_GROUP, ['volumeUp', 'volumeDown', 'mute'], ['freeplayFavorite', 'freeplayLeft', 'freeplayRight', 'freeplayTop', 'freeplayBottom', 'freeplayCharSelect']];

const KEY_NAMES = {
  Equal: 'Plus',
  Backspace: 'BckSpc',
  PageUp: 'PgUp',
  PageDown: 'PgDown',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  CapsLock: 'Caps',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '~',
  PrintScreen: 'PrtScrn',
  NumpadSubtract: '#-',
  NumpadAdd: '#+',
  NumpadDecimal: '#.',
  NumpadMultiply: '#*',
  NumpadDivide: '#/',
  NumpadEnter: '#Enter'
};

export function keyName(code) {
  if (!code) return '---';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (/^Numpad\d$/.test(code)) return `#${code.slice(-1)}`;
  if (/^(Shift|Control|Alt)(Left|Right)$/.test(code)) return code.replace('Control', 'Ctrl').replace(/Left|Right/, '');
  return code.replace(/^(Key|Digit|Arrow)/, '');
}

class InputItem extends MenuItem {
  constructor(x, y, action, column, callback) {
    super(x, y, keyName(Save.binds[action][column]), callback, { font: 'default', instant: true });
    this.action = action;
    this.column = column;
  }

  refresh() {
    this.label.text = keyName(Save.binds[this.action][this.column]);
  }

  overlaps(point) {
    return point.x >= this.x - 20 && point.x <= this.x + SPACING_X - 40 && point.y >= this.y && point.y <= this.y + SPACER;
  }
}

export class ControlsMenu {
  constructor(state) {
    this.state = state;
    this.camera = ScrollCamera.withMargin(100, 0.06);
    this.hud = new Camera();
    this.grid = new MenuList(this.camera, { columns: COLUMNS });
    this.headers = [];
    this.labels = [];
    this.prompt = null;
    this.popup = null;
    this.back = new BackButton(WIDTH - 230, HEIGHT - 200, 0.7);
    let y = 30;
    for (const [title, controls] of SECTIONS) {
      this.headers.push(new AtlasText(0, y, title).screenCenter());
      y += SPACER;
      for (const [action, name] of controls) {
        const label = new AtlasText(BASE_X, y, name);
        label.alpha = 0.6;
        this.labels.push(label);
        for (let column = 0; column < COLUMNS; column++) this.grid.add(new InputItem(BASE_X + MARGIN_X + column * SPACING_X, y, action, column, () => this.openPrompt()));
        y += SPACER;
      }
    }
    this.grid.onChange = () => this.refresh();
    this.refresh();
  }

  refresh() {
    const row = Math.floor(this.grid.index / COLUMNS);
    this.labels.forEach((label, index) => (label.alpha = index === row ? 1 : 0.6));
    this.camera.focusY = this.grid.selected.y;
  }

  openPrompt() {
    this.prompt = new Prompt('\nPress any key to rebind\n\n\nBackspace to unbind\n    Escape to cancel');
    Input.captured = true;
  }

  closePrompt() {
    this.prompt = null;
    this.popup = null;
    Input.captured = false;
  }

  bind(code) {
    const { action, column } = this.grid.selected;
    const keys = Save.binds[action];
    if (!code && UI_GROUP.includes(action) && !keys[1 - column]) {
      this.prompt = null;
      this.popup = new Prompt('\nYou cannot unbind\nthat key!\n\n\nEscape to exit');
      return;
    }
    if (!code || !keys.includes(code)) {
      const group = GROUPS.find((entries) => entries.includes(action)) ?? [action];
      if (code) {
        for (const other of group) {
          if (other !== action) Save.binds[other] = Save.binds[other].map((key) => (key === code ? keys[column] : key));
        }
      }
      keys[column] = code;
      for (const name of group) if (!Save.binds[name][0] && Save.binds[name][1]) Save.binds[name].reverse();
      Input.binds = Save.binds;
      Save.flush();
      for (const item of this.grid.items) item.refresh();
    }
    this.closePrompt();
  }

  update(elapsed) {
    this.camera.update(elapsed);
    this.back.update(elapsed);
    for (const text of [...this.headers, ...this.labels]) text.update(elapsed);
    const overlay = this.prompt ?? this.popup;
    if (overlay) {
      overlay.update(elapsed);
      const key = Input.lastKey;
      if (Input.taps.length || key === 'Escape') this.closePrompt();
      else if (this.prompt && key) this.bind(key === 'Backspace' ? null : key);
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
    this.grid.update(elapsed);
  }

  draw(renderer) {
    for (const text of [...this.labels, ...this.headers]) text.draw(renderer, this.camera);
    this.grid.draw(renderer);
    this.back.draw(renderer, this.hud);
    (this.prompt ?? this.popup)?.draw(renderer);
  }

  destroy() {
    Input.captured = false;
  }
}
