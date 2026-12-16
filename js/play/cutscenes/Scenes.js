import { Save } from '../../data/Save.js';
import { adjustColor } from '../../engine/AdjustColor.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { Conductor } from '../../engine/Conductor.js';
import { Ease } from '../../engine/Ease.js';
import { Frames } from '../../engine/Frames.js';
import { Haptics } from '../../engine/Haptics.js';
import { chance } from '../../engine/MathUtil.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Subtitles } from '../../engine/Subtitles.js';
import { Cutscene, SkippableCutscene } from './Cutscene.js';

const HORROR_ZOOM = 2.5;
const HUD_FADE = 2;

export class HorrorIntro extends Cutscene {
  async load() {
    await SoundEffects.preload(['Lights_Turn_On'], 'week5');
  }

  start() {
    this.play.hudHidden = true;
    this.overlay.alpha = 1;
    this.at(0.1, () => {
      this.overlay.alpha = 0;
      this.look(400, -2050);
      this.zoom(HORROR_ZOOM);
      Haptics.menu(80);
      const sound = this.sound('Lights_Turn_On', 1, 'week5');
      this.at(sound ? sound.length / 1000 : 1, () => this.end());
    });
  }

  clean() {
    const { play } = this;
    this.overlay.alpha = 0;
    play.hudHidden = false;
    play.hudAlpha = 0;
    play.tweens.tween(play, { hudAlpha: 1 }, HUD_FADE, { ease: Ease.quadInOut });
    this.zoom(play.stage.zoom, HUD_FADE, Ease.quadInOut);
    this.look(play.dad.focus.x, play.dad.focus.y, HUD_FADE, Ease.quadInOut);
  }
}

const SANTA = 'week5:christmas/santa_speaks_assets';
const PARENTS = 'week5:christmas/parents_shoot_assets';
const MALL_COLOR = { hue: 5, saturation: 20 };

export class SantaOutro extends SkippableCutscene {
  async load() {
    const [, , subtitles] = await Promise.all([
      Cutscene.loadAtlases(SANTA, PARENTS),
      SoundEffects.preload(['santa_emotion', 'santa_shot_n_falls'], 'week5'),
      Subtitles.load('preload/data/songs/eggnog/subtitles/santa-emotions.srt')
    ]);
    this.subtitles = subtitles;
  }

  start() {
    const { play } = this;
    const santa = play.stage.props.get('santa');
    santa.visible = false;
    play.dad.visible = false;
    play.bf.danceEvery = play.dad.danceEvery = 0;
    const dying = this.atlas(SANTA, -1300, 100);
    const parents = this.atlas(PARENTS, -602, -3.5);
    for (const [sprite, depth] of [[dying, 1], [parents, 2]]) {
      adjustColor(sprite, MALL_COLOR);
      sprite.animation.play('scene');
      this.place(sprite, santa.zIndex - depth);
    }
    const { x, y } = dying;
    this.look(x + 1200, y + 300, 2.8, Ease.expoOut);
    this.zoom(0.73, 2, Ease.quadInOut);
    this.voice = this.sound('santa_emotion', 1, 'week5');
    this.at(2.8, () => {
      this.look(x + 1050, y + 300, 9, Ease.quartInOut);
      this.zoom(0.79, 9, Ease.quadInOut);
    });
    this.at(11.375, () => (this.shot = this.sound('santa_shot_n_falls', 1, 'week5')));
    this.at(12.83, () => {
      play.camera.shake(0.005, 0.2);
      Haptics.menu(80);
      this.look(x + 1060, y + 380, 5, Ease.expoOut);
    });
    this.at(15, () => {
      this.lockSkip();
      this.fade(1, 1);
    });
    this.at(16, () => this.end());
  }

  silence(duration) {
    this.fadeSound(this.voice, duration);
    this.fadeSound(this.shot, duration);
  }

  paint(renderer) {
    if (Save.options.subtitles && this.voice?.buffer) this.subtitles?.draw(renderer, this.camera, this.voice.time);
    super.paint(renderer);
  }
}

export class StressPicoOutro extends Cutscene {
  async load() {
    const [, subtitles] = await Promise.all([
      SoundEffects.preload(['erect/endCutscene'], 'week7'),
      Subtitles.load('preload/data/songs/stress/subtitles/end-cutscene-pico.srt')
    ]);
    this.subtitles = subtitles;
  }

  start() {
    const { play } = this;
    const { x, y } = play.dad.focus;
    play.hudHidden = true;
    play.dad.danceEvery = play.bf.danceEvery = 0;
    this.look(x + 320, y - 70, 2.8, Ease.expoOut);
    this.zoom(0.65, 2, Ease.expoOut);
    play.dad.bloody = false;
    this.act(play.dad, 'stressPicoEnding');
    this.voice = this.sound('erect/endCutscene', 1, 'week7');
    this.at(176 / 24, () => this.act(play.bf, 'laughEnd'));
    this.at(270 / 24, () => {
      this.look(x + 320, y - 370, 2, Ease.quadInOut);
      this.fade(1, 2);
    });
    this.at(320 / 24, () => this.end());
  }

  clean() {
    this.overlay.alpha = 1;
    this.stopSound(this.voice);
  }

  paint(renderer) {
    if (Save.options.subtitles && this.voice?.buffer) this.subtitles?.draw(renderer, this.camera, this.voice.time);
  }
}

const DOUBLE = 'week3:philly/erect/pico_doppleganger';
const BLOOD = 'week3:philly/erect/bloodPool';
const CIGARETTE = 'week3:philly/erect/cigarette';
const PHILLY_COLOR = { hue: -26, saturation: -16, brightness: -5 };
const PHILLY_SOUNDS = ['picoGasp', 'picoShoot', 'picoSpin', 'picoCigarette', 'picoCigarette2', 'picoExplode'].map((name) => `cutscene/${name}`);

class BloodPool extends Sprite {
  update(elapsed) {
    super.update(elapsed);
    if (this.visible && this.animation.finished) this.setScale(this.scale.x + 0.02 * elapsed);
  }
}

export class DoubleIntro extends SkippableCutscene {
  async load() {
    this.explodes = chance(8);
    this.playerShoots = chance(50);
    this.track = `week3:cutscene/cutscene${this.explodes ? '2' : ''}`;
    await Promise.all([
      Cutscene.loadAtlases(DOUBLE, BLOOD),
      Frames.sparrow(Paths.image(CIGARETTE)),
      Assets.sound(Paths.music(this.track)),
      SoundEffects.preload(PHILLY_SOUNDS, 'week3')
    ]);
  }

  double(side, base, x, y, zIndex) {
    const labels = ['shoot', 'explode', 'loop', 'cigarette'].map((name) => `${name}${side}`);
    const sprite = this.atlas(DOUBLE, base.x + x, base.y + y, labels);
    adjustColor(sprite, PHILLY_COLOR);
    return this.place(sprite, zIndex);
  }

  perform(sprite, side, shoots) {
    const say = (time, name) => this.at(time, () => this.sound(`cutscene/${name}`, 1, 'week3'));
    if (shoots) {
      say(0.3, 'picoGasp');
      say(6.29, 'picoShoot');
      say(10.33, 'picoSpin');
      sprite.animation.play(`shoot${side}`, true);
    } else if (this.explodes) {
      say(3.7, 'picoCigarette2');
      say(8.75, 'picoExplode');
      sprite.animation.play(`explode${side}`, true);
      sprite.animation.onFinish = () => sprite.animation.play(`loop${side}`, true);
    } else {
      say(3.7, 'picoCigarette');
      sprite.animation.play(`cigarette${side}`, true);
    }
  }

  start() {
    const { play, playerShoots } = this;
    const { bf, dad, gf } = play;
    play.hudHidden = true;
    const front = bf.zIndex + 1;
    this.player = this.double('Player', bf, -402, -144, front);
    this.opponent = this.double('Opponent', dad, -333, -144.5, playerShoots ? front - 1 : front + 1);
    this.blood = new BloodPool(playerShoots ? dad.x - 30 : bf.x + 640, (playerShoots ? dad : bf).y + 460);
    this.blood.setAtlas(Assets.get(`atlas:${Paths.atlasFolder(BLOOD)}`));
    this.blood.animation.addFromAtlas('pool', 'poolAnim');
    this.blood.visible = false;
    adjustColor(this.blood, PHILLY_COLOR);
    this.place(this.blood, playerShoots ? front - 2 : front - 1);
    this.cigarette = new Sprite(playerShoots ? bf.x - 10 : bf.x - 350, bf.y + 260).setSheet(Assets.get(`frames:${Paths.image(CIGARETTE)}`));
    this.cigarette.animation.addByPrefix('spit', 'cigarette spit');
    this.cigarette.flipX = playerShoots;
    this.cigarette.visible = false;
    this.place(this.cigarette, dad.zIndex - (playerShoots ? 2 : 1));
    bf.visible = dad.visible = false;
    const [shooter, smoker] = (playerShoots ? [bf, dad] : [dad, bf]).map(({ focus }) => ({ ...focus }));
    this.perform(this.player, 'Player', playerShoots);
    this.perform(this.opponent, 'Opponent', !playerShoots);
    this.song = this.music(this.track, { looped: true });
    this.conductor = new Conductor();
    this.conductor.map([{ t: 0, bpm: 150 }]);
    this.conductor.onBeat = () => gf.animation.finished && gf.dance(true);
    this.look((shooter.x + smoker.x) / 2, (shooter.y + smoker.y) / 2);
    const follow = ({ x, y }) => Object.assign(play.followPoint, { x, y });
    this.at(4, () => follow(smoker));
    this.at(6.3, () => follow(shooter));
    this.at(8.75, () => {
      this.lockSkip();
      follow(smoker);
      if (this.explodes) this.act(gf, 'drop70');
    });
    this.at(11.2, () => {
      if (!this.explodes) return;
      this.blood.visible = true;
      this.blood.animation.play('pool', true);
    });
    this.at(11.5, () => {
      if (this.explodes) return;
      this.cigarette.visible = true;
      this.cigarette.animation.play('spit', true);
    });
    this.at(13, () => this.conclude());
  }

  step() {
    if (this.song?.playing) this.conductor.update(this.song.time);
  }

  conclude() {
    const { play } = this;
    if (!this.explodes) {
      this.end();
      return;
    }
    if (this.playerShoots) {
      play.opponentDead = true;
      this.end();
      return;
    }
    this.stopSound(this.song);
    this.opponent.visible = false;
    play.dad.visible = true;
    this.at(1, () => this.fade(1, 1));
    this.at(2, () => {
      this.failed = true;
      this.end();
    });
  }

  silence(duration) {
    this.fadeSound(this.song, duration);
    for (const sound of this.play.sounds) this.fadeSound(sound, duration);
    this.explodes = false;
  }

  clean() {
    const { play } = this;
    this.stopSound(this.song);
    if (this.failed) return;
    if (this.leaving) for (const sound of [...play.sounds]) this.stopSound(sound);
    this.remove(this.player);
    this.remove(this.cigarette);
    play.bf.visible = true;
    play.hudHidden = false;
    this.overlay.alpha = 0;
    if (play.opponentDead) return;
    this.remove(this.opponent, this.blood);
    play.dad.visible = true;
  }
}

const MAIN = 'sserafim:cutscene/cutsceneMain';
const RISING = { gf: 'sserafim:cutscene/gfGetUp', bf: 'sserafim:cutscene/bfGetUp' };
const FRAME = 1 / 24;
const RISE_SKIP = 23;

export class SserafimIntro extends SkippableCutscene {
  async load() {
    await Promise.all([
      Cutscene.loadAtlases(MAIN, ...Object.values(RISING)),
      Frames.auto(Paths.image('sserafim:cutscene/floor-cutscene')),
      SoundEffects.preload(['cutscene/startCutscene'], 'sserafim')
    ]);
  }

  get script() {
    return this.play.stage.script;
  }

  start() {
    const { play, script } = this;
    play.hudHidden = true;
    this.main = this.atlas(MAIN, -395, 10);
    this.main.setScroll(0.94);
    this.main.animation.play('scene');
    this.place(this.main, 25);
    this.rising = [['gf', 655, -104, 0.95, 25], ['bf', 1220, 531, 0.99, 305]].map(([name, x, y, scroll, zIndex]) => {
      const sprite = this.atlas(RISING[name], x, y, ['static', 'getup']);
      sprite.setScroll(scroll);
      sprite.visible = false;
      return this.place(sprite, zIndex);
    });
    script.showSet(true);
    this.look(660, -200);
    this.zoom(0.5);
    this.look(660, 300, 3, Ease.circOut);
    this.zoom(0.7, 3, Ease.circOut);
    play.camera.fade(0x000000, 3, true);
    const cover = play.stage.props.get('solidCover');
    const shade = (alpha, duration) => play.tweens.tween(script.dark, { alpha }, duration);
    this.at(20 * FRAME, () => (this.voice = this.sound('cutscene/startCutscene', 1, 'sserafim')));
    for (const [dim, light] of [[245, 251], [406, 411]]) {
      this.at(dim * FRAME, () => shade(0.2, 0.01));
      this.at(light * FRAME, () => shade(0, 0.8));
    }
    this.at(499 * FRAME, () => this.lockSkip());
    this.at(563 * FRAME, () => {
      play.camera.flash(0xffffff, 30 * FRAME);
      Haptics.menu(100);
      cover.alpha = 1;
      script.showSet(false);
      play.gf.visible = false;
      this.remove(this.main);
    });
    this.at(650 * FRAME, () => {
      this.look(1070, 470);
      this.zoom(0.7);
      this.zoom(0.55, 3, Ease.circOut);
      play.tweens.tween(cover, { alpha: 0 }, 3, { ease: Ease.sineOut });
      for (const sprite of this.rising) {
        sprite.visible = true;
        sprite.animation.play('static', true);
      }
    });
    this.at(710 * FRAME, () => this.rise(0));
    this.at(730 * FRAME, () => this.end());
  }

  rise(frame) {
    for (const sprite of this.rising) {
      sprite.visible = true;
      sprite.animation.play('getup', true, false, frame);
      sprite.animation.onFinish = () => {
        this.remove(sprite);
        this.play.gf.visible = true;
      };
    }
  }

  silence(duration) {
    this.fadeSound(this.voice, duration);
  }

  clean() {
    const { play } = this;
    this.overlay.alpha = 0;
    play.hudHidden = false;
    if (!this.leaving) return;
    this.stopSound(this.voice);
    this.remove(this.main);
    this.script.showSet(false);
    play.gf.visible = false;
    play.stage.props.get('solidCover').alpha = 0;
    play.camera.clearCover();
    this.zoom(0.55, 1, Ease.circOut);
    this.look(1070, 470, 1, Ease.circOut);
    this.rise(RISE_SKIP);
  }
}
