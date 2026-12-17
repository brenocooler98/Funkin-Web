import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { randomInt } from '../engine/MathUtil.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { AtlasText } from '../engine/Text.js';
import { MainMenuState } from './MainMenuState.js';
import { MenuState } from './MenuState.js';

const LOGO = 'preload/images/logoBumpin.png';
const GIRLFRIEND = 'preload/images/gfDanceTitle.png';
const NEWGROUNDS = 'preload/images/newgrounds_logo.png';

let introSeen = false;

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

export class TitleState extends MenuState {
  async load() {
    this.promptFolder = Paths.atlasFolder(Input.touch ? 'title-screen-text-mobile' : 'title-screen-text');
    const [, , , , text] = await Promise.all([
      Frames.sparrow(LOGO),
      Frames.sparrow(GIRLFRIEND),
      Assets.image(NEWGROUNDS),
      AnimateAtlas.load(this.promptFolder),
      Assets.text(Paths.data('introText.txt'))
    ]);
    const lines = text.split(/\r?\n/).filter(Boolean).map((line) => line.split('--'));
    this.quote = lines[randomInt(0, lines.length - 1)];
  }

  get canReload() {
    return !this.confirmed;
  }

  create() {
    this.logo = this.add(Sprite.from(LOGO, -150, -100));
    this.logo.animation.addByPrefix('bump', 'logo bumpin');
    this.logo.animation.play('bump');
    this.logo.updateHitbox();
    this.girlfriend = this.add(Sprite.from(GIRLFRIEND, WIDTH * 0.4, HEIGHT * 0.07));
    this.girlfriend.animation.addByIndices('danceLeft', 'gfDance', [30, ...range(0, 14)]);
    this.girlfriend.animation.addByIndices('danceRight', 'gfDance', range(15, 29));
    this.girlfriend.animation.play('danceRight');
    this.prompt = this.add(new Sprite(Input.touch ? 50 : 100, HEIGHT * 0.8));
    this.prompt.setAtlasFolder(this.promptFolder);
    this.prompt.animation.addFromAtlas('idle', 'Idle', { looped: true });
    this.prompt.animation.addFromAtlas('press', 'Confirm', { looped: true });
    this.prompt.animation.play('idle');
    this.prompt.updateHitbox();
    this.newgrounds = Sprite.from(NEWGROUNDS, 0, HEIGHT * 0.52);
    this.newgrounds.setScale(0.8);
    this.newgrounds.updateHitbox();
    this.newgrounds.screenCenter('X');
    this.newgrounds.visible = false;
    this.hue = 0;
    this.texts = [];
    this.inIntro = !introSeen;
    this.confirmed = false;
    this.playMenuMusic();
  }

  say(...lines) {
    for (const line of lines) {
      this.texts.push(new AtlasText(0, this.texts.length * 60 + 200, line).screenCenter());
    }
  }

  clearText() {
    this.texts = [];
    this.newgrounds.visible = false;
  }

  introBeat(beat) {
    switch (beat) {
      case 1:
        return this.say('The', 'Funkin Crew Inc');
      case 3:
        return this.say('presents');
      case 5:
        return this.say('In association', 'with');
      case 7:
        this.newgrounds.visible = true;
        return this.say('newgrounds');
      case 4:
      case 8:
      case 12:
        return this.clearText();
      case 9:
        return this.say(this.quote[0]);
      case 11:
        return this.say(this.quote[1] ?? '');
      case 13:
        return this.say('Friday');
      case 14:
        return this.say('Night');
      case 15:
        return this.say('Funkin');
      case 16:
        return this.skipIntro();
      default:
        return null;
    }
  }

  skipIntro() {
    if (!this.inIntro) return;
    this.inIntro = false;
    introSeen = true;
    this.clearText();
    this.camera.flash(0xffffff, Save.options.flashing ? 4 : 1);
  }

  get hueDirection() {
    const direction = Number(Input.isHeld('uiRight')) - Number(Input.isHeld('uiLeft'));
    if (direction) return direction;
    for (const { moved, current, start } of Input.pointers.values()) if (moved) return Math.sign(current.x - start.x);
    return 0;
  }

  beatHit(beat) {
    if (this.inIntro) this.introBeat(beat);
    this.logo.animation.play('bump', true);
    this.girlfriend.animation.play(beat % 2 ? 'danceRight' : 'danceLeft');
  }

  update(elapsed) {
    super.update(elapsed);
    for (const text of this.texts) text.update(elapsed);
    this.hue += this.hueDirection * elapsed * 0.1;
    if (!Input.justPressed('accept') && !Input.taps.length) return;
    if (this.inIntro) {
      this.skipIntro();
      return;
    }
    if (this.confirmed) {
      Game.switchState(new MainMenuState());
      return;
    }
    this.confirmed = true;
    this.prompt.animation.play('press');
    if (Save.options.flashing) this.camera.flash(0xffffff, 1);
    SoundEffects.play('confirmMenu', 0.7);
    this.tweens.timer(1.6, () => Game.switchState(new MainMenuState()));
  }

  draw(renderer) {
    if (!this.inIntro) {
      if (this.hue && renderer.filter) renderer.filter('hue', { u_amount: this.hue }, () => super.draw(renderer));
      else super.draw(renderer);
      return;
    }
    renderer.fill(0x000000, 1);
    if (this.newgrounds.visible) this.newgrounds.draw(renderer, this.camera);
    for (const text of this.texts) text.draw(renderer, this.camera);
  }
}
