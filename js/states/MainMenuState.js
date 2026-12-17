import { HEIGHT, VERSION, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Assets } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Gyroscope } from '../engine/Gyroscope.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { smoothLerp, wrap } from '../engine/MathUtil.js';
import { SoundEffects } from '../engine/Sound.js';
import { Group, imagesOf, Sprite } from '../engine/Sprite.js';
import { Text } from '../engine/Text.js';
import { BackButton } from './BackButton.js';
import { CreditsState } from './CreditsState.js';
import { FreeplayState } from './FreeplayState.js';
import { MenuState } from './MenuState.js';
import { OptionsButton } from './OptionsButton.js';
import { OptionsState } from './OptionsState.js';
import { StoryMenuState } from './StoryMenuState.js';
import { TitleState } from './TitleState.js';

const BACKGROUND = 'preload/images/menuBG.png';
const MAGENTA = 'preload/images/menuBGMagenta.png';
const MERCH_URL = 'https://needlejuicerecords.com/en-ca/pages/friday-night-funkin';
const SPACING = 160;
const FADE_TIME = 0.4;
const GYRO_STRENGTH = 1.25;

const ITEMS = {
  storymode: { open: () => new StoryMenuState() },
  freeplay: { open: () => new FreeplayState(), instant: true },
  merch: { url: MERCH_URL },
  options: { open: () => new OptionsState() },
  credits: { open: () => new CreditsState() }
};
const DESKTOP_ITEMS = ['storymode', 'freeplay', 'options', 'credits'];
const TOUCH_ITEMS = ['storymode', 'freeplay', 'merch', 'credits'];

const pathOf = (id) => `preload/images/mainmenu/${id}.png`;

let remembered = 'storymode';

export class MainMenuState extends MenuState {
  load() {
    return Promise.all([
      Assets.image(BACKGROUND, true),
      Assets.image(MAGENTA, true),
      BackButton.load(),
      OptionsButton.load(),
      ...Object.keys(ITEMS).map((id) => Frames.sparrow(pathOf(id), true))
    ]);
  }

  create() {
    this.addBackground(BACKGROUND);
    this.magenta = this.addBackground(MAGENTA);
    this.magenta.visible = false;
    this.list = this.add(new Group());
    this.add(new Text(5, HEIGHT - 22, `Funkin Web v${VERSION}`, 16, { border: '#000000', borderSize: 1 }));
    this.options = this.add(new OptionsButton(35, HEIGHT - 210));
    this.back = this.add(new BackButton(WIDTH - 230, HEIGHT - 200, 0.7));
    this.gyroscope = new Gyroscope();
    this.pan = { x: 0, y: 0 };
    this.follow = { x: WIDTH / 2, y: HEIGHT / 2 };
    this.camera.follow(this.follow, 0.06);
    this.busy = false;
    this.armed = false;
    this.buildItems();
    this.camera.focusOn(this.follow);
    this.playMenuMusic();
  }

  get canReload() {
    return !this.busy;
  }

  get images() {
    return imagesOf([...this.group.members, ...this.items]);
  }

  addBackground(path) {
    const sprite = this.add(Sprite.from(path));
    sprite.setScroll(0.17);
    sprite.setGraphicSize(WIDTH * 1.2);
    sprite.updateHitbox();
    sprite.screenCenter();
    return sprite;
  }

  buildItems() {
    this.mobile = Input.touch;
    this.armed = false;
    this.ids = this.mobile ? TOUCH_ITEMS : DESKTOP_ITEMS;
    const top = (HEIGHT - SPACING * (this.ids.length - 1)) / 2;
    this.list.clear();
    this.items = this.ids.map((id, index) => {
      const sprite = this.list.add(Sprite.from(pathOf(id), WIDTH / 2, top + SPACING * index));
      sprite.animation.addByPrefix('idle', `${id} idle`, { looped: true });
      sprite.animation.addByPrefix('selected', `${id} selected`, { looped: true });
      sprite.setScroll(0.4);
      return sprite;
    });
    this.follow.x = WIDTH / 2;
    this.follow.y = HEIGHT / 2;
    this.select(Math.max(0, this.ids.indexOf(remembered)));
  }

  select(index) {
    this.selected = index;
    remembered = this.ids[index];
    this.items.forEach((sprite, position) => {
      this.tweens.cancel(sprite.scale);
      sprite.setScale(1);
      sprite.animation.play(position === index ? 'selected' : 'idle');
      sprite.updateHitbox();
      sprite.offset.x = sprite.origin.x;
      sprite.offset.y = sprite.origin.y;
    });
    if (!this.mobile) this.follow.y = this.items[index].y;
  }

  itemAt(point) {
    return this.items.findIndex((sprite) => {
      const { x, y } = sprite.screenPosition(this.camera);
      return Math.abs(point.y - y) < SPACING / 2 && Math.abs(point.x - x) < sprite.width / 2;
    });
  }

  bounce(sprite, scale) {
    sprite.setScale(scale);
    this.tweens.tween(sprite.scale, { x: 1, y: 1 }, 0.3, { ease: Ease.backOut });
  }

  accept() {
    const id = this.ids[this.selected];
    const { open, url, instant } = ITEMS[id];
    if (url) {
      window.open(url, '_blank', 'noopener');
      return;
    }
    this.busy = true;
    this.options.disable();
    this.back.disable();
    SoundEffects.play('confirmMenu', 0.7);
    const chosen = this.items[this.selected];
    this.tweens.tween(null, {}, 1.1, {
      onUpdate: (progress) => (this.magenta.visible = Save.options.flashing && Math.floor((progress * 1.1) / 0.15) % 2 === 0),
      onComplete: () => (this.magenta.visible = false)
    });
    this.tweens.tween(null, {}, 1, {
      onUpdate: (progress) => (chosen.visible = Math.floor(progress / 0.06) % 2 === 0),
      onComplete: () => {
        chosen.visible = instant === true;
        if (instant) Game.switchState(open());
        else this.exit(open);
      }
    });
  }

  exit(open) {
    const chosen = this.items[this.selected];
    chosen.visible = false;
    for (const sprite of [...this.items, this.options, this.back]) {
      if (sprite !== chosen) this.tweens.tween(sprite, { alpha: 0 }, FADE_TIME, { ease: Ease.quadOut });
    }
    this.tweens.timer(FADE_TIME, () => Game.switchState(open()));
  }

  goBack() {
    this.busy = true;
    this.options.disable();
    Game.switchState(new TitleState());
  }

  updatePan(elapsed) {
    const { pan, gyroscope } = this;
    const strength = GYRO_STRENGTH * elapsed * 60;
    pan.x = smoothLerp(pan.x - gyroscope.x * strength, 0, elapsed, 2.5);
    pan.y = smoothLerp(pan.y - gyroscope.y * strength, 0, elapsed, 2.5);
    this.follow.x = WIDTH / 2 - pan.x;
    this.follow.y = HEIGHT / 2 - pan.y;
  }

  touchItems() {
    const press = Input.presses.find(({ point }) => point);
    if (press) {
      const index = this.itemAt(press.point);
      this.armed = false;
      if (index < 0) return;
      const again = index === this.selected;
      SoundEffects.play('scrollMenu', 0.4);
      this.select(index);
      this.bounce(this.items[index], again ? 1.1 : 0.94);
      Haptics.menu(again ? 50 : 10);
      if (!again) return;
      if (ITEMS[this.ids[index]].url) this.armed = true;
      else this.accept();
    }
    if (this.armed && Input.taps.length) {
      this.armed = false;
      this.accept();
    }
  }

  update(elapsed) {
    super.update(elapsed);
    if (this.mobile) this.updatePan(elapsed);
    if (this.busy) return;
    if (this.mobile !== Input.touch) {
      this.buildItems();
      if (this.mobile) return;
    }
    if (this.options.handle(() => this.exit(ITEMS.options.open)) || this.back.handle(() => this.goBack())) {
      this.busy = true;
      return;
    }
    if (this.mobile) {
      this.touchItems();
      return;
    }
    const change = Input.vertical();
    if (change) {
      SoundEffects.play('scrollMenu', 0.4);
      this.select(wrap(this.selected + change, this.items.length));
    }
    const clicked = Input.taps.length ? this.itemAt(Input.taps[0]) : -1;
    if (clicked >= 0) this.select(clicked);
    if (Input.justPressed('accept') || clicked >= 0) {
      this.accept();
    } else if (Input.justPressed('back')) {
      SoundEffects.play('cancelMenu', 0.7);
      this.goBack();
    }
  }

  destroy() {
    super.destroy();
    this.gyroscope.destroy();
  }
}
