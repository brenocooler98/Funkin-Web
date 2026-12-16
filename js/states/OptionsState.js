import { WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Assets } from '../engine/Assets.js';
import { hsvImage } from '../engine/HsvImage.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { Music, Volume } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { BackButton } from './BackButton.js';
import { MenuState } from './MenuState.js';
import { ControlsMenu } from './options/ControlsMenu.js';
import { MobileOptionsMenu } from './options/MobileOptionsMenu.js';
import { OffsetMenu } from './options/OffsetMenu.js';
import { OfflineMenu } from './options/OfflineMenu.js';
import { OptionsMenu } from './options/OptionsMenu.js';
import { CHECKBOX } from './options/PreferenceItems.js';
import { PreferencesMenu } from './options/PreferencesMenu.js';

const BACKGROUND = 'preload/images/menuBG.png';
const TINTED = 'options:background';

const PAGES = { main: OptionsMenu, mobile: MobileOptionsMenu, preferences: PreferencesMenu, controls: ControlsMenu, offsets: OffsetMenu, offline: OfflineMenu };

export class OptionsState extends MenuState {
  load() {
    return Promise.all([
      Assets.image(BACKGROUND, true).then((image) => Assets.custom(TINTED, async () => hsvImage(image, -0.6, 0.9, 3.6), true)),
      Frames.sparrow(CHECKBOX, true),
      BackButton.load()
    ]);
  }

  create() {
    this.background = new Sprite();
    this.background.setSheet(Frames.grid(Assets.get(TINTED)));
    this.background.setGraphicSize(Math.trunc(WIDTH * 1.1));
    this.background.updateHitbox();
    this.background.screenCenter();
    this.leaving = false;
    this.openPage('main');
    this.playMenuMusic();
  }

  async openPage(name) {
    if (name === 'offsets') {
      this.loading = true;
      if (Music.current) this.tweens.tween(Music.current, { volume: 0 }, 0.5);
      const ready = await Promise.all([OffsetMenu.load(), new Promise((resolve) => setTimeout(resolve, 500))]).catch(() => null);
      this.loading = false;
      if (Game.state !== this) return;
      if (!ready) {
        this.restoreMusic();
        return;
      }
      Music.stop();
    }
    this.page?.destroy();
    this.page = new PAGES[name](this);
  }

  async restoreMusic() {
    if (!Music.current) await this.playMenuMusic();
    if (!Music.current || Game.state !== this) return;
    this.tweens.cancel(Music.current);
    Music.current.volume = 0;
    this.tweens.tween(Music.current, { volume: 0.8 }, 0.5);
  }

  async clearData() {
    this.leaving = true;
    Save.clearData();
    Input.binds = Save.binds;
    Volume.level = Save.options.volume;
    Volume.apply();
    Game.resize();
    const { TitleState } = await import('./TitleState.js');
    Game.switchState(new TitleState());
  }

  async exit() {
    this.leaving = true;
    const { MainMenuState } = await import('./MainMenuState.js');
    Game.switchState(new MainMenuState());
  }

  update(elapsed) {
    super.update(elapsed);
    if (!this.leaving && !this.loading) this.page.update(elapsed);
  }

  draw(renderer) {
    this.background.draw(renderer, this.camera);
    this.page.draw(renderer);
    this.camera.drawCover(renderer);
  }

  destroy() {
    this.page?.destroy();
    super.destroy();
  }
}
