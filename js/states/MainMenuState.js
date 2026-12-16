import { HEIGHT, VERSION, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Assets } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { wrap } from '../engine/MathUtil.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { Text } from '../engine/Text.js';
import { CreditsState } from './CreditsState.js';
import { FreeplayState } from './FreeplayState.js';
import { MenuState } from './MenuState.js';
import { OptionsState } from './OptionsState.js';
import { StoryMenuState } from './StoryMenuState.js';
import { TitleState } from './TitleState.js';

const BACKGROUND = 'preload/images/menuBG.png';
const MAGENTA = 'preload/images/menuBGMagenta.png';

const ITEMS = [
  { id: 'storymode', open: () => new StoryMenuState() },
  { id: 'freeplay', open: () => new FreeplayState() },
  { id: 'options', open: () => new OptionsState() },
  { id: 'credits', open: () => new CreditsState() }
];

const pathOf = (id) => `preload/images/mainmenu/${id}.png`;

let remembered = 0;

export class MainMenuState extends MenuState {
  load() {
    return Promise.all([Assets.image(BACKGROUND, true), Assets.image(MAGENTA, true), ...ITEMS.map((item) => Frames.sparrow(pathOf(item.id), true))]);
  }

  create() {
    const background = (path) => {
      const sprite = this.add(Sprite.from(path));
      sprite.setScroll(0, 0.17);
      sprite.setGraphicSize(WIDTH * 1.2);
      sprite.updateHitbox();
      sprite.screenCenter();
      return sprite;
    };
    background(BACKGROUND);
    this.magenta = background(MAGENTA);
    this.magenta.visible = false;
    const spacing = 160;
    const top = (HEIGHT - spacing * (ITEMS.length - 1)) / 2;
    this.items = ITEMS.map((item, index) => {
      const sprite = this.add(Sprite.from(pathOf(item.id), WIDTH / 2, top + spacing * index));
      sprite.animation.addByPrefix('idle', `${item.id} idle`, { looped: true });
      sprite.animation.addByPrefix('selected', `${item.id} selected`, { looped: true });
      sprite.setScroll(0, 0.4);
      return sprite;
    });
    this.add(new Text(5, HEIGHT - 22, `Funkin Web v${VERSION}`, 16, { border: '#000000', borderSize: 1 }));
    this.follow = { x: WIDTH / 2, y: HEIGHT / 2 };
    this.camera.follow(this.follow, 0.06);
    this.selected = remembered;
    this.leaving = false;
    this.select(0);
    this.camera.focusOn(this.follow);
    this.playMenuMusic();
  }

  select(change) {
    if (change) SoundEffects.play('scrollMenu', 0.4);
    this.selected = wrap(this.selected + change, this.items.length);
    remembered = this.selected;
    this.items.forEach((sprite, index) => {
      sprite.animation.play(index === this.selected ? 'selected' : 'idle');
      sprite.updateHitbox();
      sprite.offset.x = sprite.origin.x;
      sprite.offset.y = sprite.origin.y;
    });
    this.follow.y = this.items[this.selected].y;
  }

  itemAt(point) {
    return this.items.findIndex((sprite) => {
      const y = sprite.y - this.camera.scroll.y * 0.4;
      return Math.abs(point.y - y) < 70 && Math.abs(point.x - sprite.x) < sprite.width / 2 + 30;
    });
  }

  confirm() {
    this.leaving = true;
    SoundEffects.play('confirmMenu', 0.7);
    let time = 0;
    const chosen = this.items[this.selected];
    this.items.forEach((sprite) => {
      if (sprite !== chosen) this.tweens.tween(sprite, { alpha: 0 }, 0.4, { ease: Ease.quadOut });
    });
    this.tweens.tween(chosen, {}, 1, {
      onUpdate: (progress) => {
        time = progress;
        chosen.visible = Math.floor(time / 0.06) % 2 === 0;
        this.magenta.visible = Save.options.flashing && Math.floor(time / 0.15) % 2 === 0;
      },
      onComplete: () => Game.switchState(ITEMS[this.selected].open())
    });
  }

  update(elapsed) {
    super.update(elapsed);
    if (this.leaving) return;
    const change = Input.vertical();
    if (change) this.select(change);
    const tapped = Input.taps.length ? this.itemAt(Input.taps[0]) : -1;
    if (tapped >= 0 && tapped !== this.selected) this.select(tapped - this.selected);
    if (Input.justPressed('accept') || tapped >= 0) {
      this.confirm();
    } else if (Input.justPressed('back')) {
      this.leaving = true;
      SoundEffects.play('cancelMenu', 0.7);
      Game.switchState(new TitleState());
    }
  }
}
