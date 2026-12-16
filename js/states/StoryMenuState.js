import { WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { formatScore, smoothLerp, wrap } from '../engine/MathUtil.js';
import { MISSING_MESSAGE, Offline } from '../engine/Offline.js';
import { parseColor } from '../engine/Renderer.js';
import { SoundEffects } from '../engine/Sound.js';
import { Group, Sprite } from '../engine/Sprite.js';
import { Text } from '../engine/Text.js';
import { Bopper } from '../play/Bopper.js';
import { Toast } from '../engine/Toast.js';
import { BackButton } from './BackButton.js';
import { MenuState } from './MenuState.js';

const ARROWS = 'preload/images/storymenu/ui/arrows.png';
const DIFFICULTIES = ['easy', 'normal', 'hard'];
const BANNER_Y = 56;
const BANNER_HEIGHT = 400;

const difficultyPath = (id) => `preload/images/storymenu/difficulties/${id}.png`;

const remembered = { level: 'tutorial', difficulty: 'normal' };

const LINE_LIMIT = 22;

const trackName = (name) => (name.length > LINE_LIMIT ? name.replaceAll(' (', '\n(') : name);

export class StoryMenuState extends MenuState {
  constructor(level = null, difficulty = null) {
    super();
    if (level) remembered.level = level;
    if (DIFFICULTIES.includes(difficulty)) remembered.difficulty = difficulty;
  }

  async load() {
    this.levels = await Registry.loadLevels();
    const images = new Set();
    for (const level of this.levels) for (const prop of level.props) images.add(Paths.image(`default:${prop.assetPath}`));
    const songs = this.levels.flatMap((level) => level.songs.map(async (id) => [id, (await Registry.loadSong(id)).name]));
    const [names] = await Promise.all([
      Promise.all(songs),
      Frames.sparrow(ARROWS, true),
      BackButton.load(),
      ...DIFFICULTIES.map((id) => Assets.image(difficultyPath(id), true)),
      ...this.levels.map((level) => Assets.image(Paths.image(`default:${level.titleAsset}`), true)),
      ...[...images].map((path) => Frames.sparrow(path, true))
    ]);
    this.songNames = new Map(names);
  }

  create() {
    this.index = Math.max(0, this.levels.findIndex((level) => level.id === remembered.level));
    this.difficulty = DIFFICULTIES.indexOf(remembered.difficulty);
    this.titles = this.levels.map((level, index) => {
      const sprite = Sprite.from(Paths.image(`default:${level.titleAsset}`), 0, BANNER_Y + BANNER_HEIGHT + 10 + (index - this.index) * 130);
      sprite.screenCenter('X');
      return sprite;
    });
    this.banner = Sprite.solid(WIDTH, BANNER_HEIGHT, parseColor(this.levels[this.index].background), 0, BANNER_Y);
    this.cover = Sprite.solid(WIDTH, BANNER_Y, 0x000000);
    this.bannerColor = { r: 0, g: 0, b: 0 };
    this.props = new Group();
    this.scoreText = new Text(10, 10, '', 32);
    this.nameText = new Text(WIDTH - 10, 10, '', 32, { align: 'right' });
    this.nameText.alpha = 0.7;
    this.tracks = new Text(WIDTH * 0.15, BANNER_Y + BANNER_HEIGHT + 44, '', 32, { align: 'center', color: '#e55777', lineHeight: 1.05 });
    const arrow = (x, side) => {
      const sprite = new Sprite(x, 480);
      sprite.setSheet(Assets.get(`frames:${ARROWS}`));
      sprite.animation.addByPrefix('idle', `${side}Idle0`, { looped: true });
      sprite.animation.addByPrefix('press', `${side}Confirm0`);
      sprite.animation.play('idle');
      sprite.updateHitbox();
      sprite.animation.onFinish = () => sprite.animation.play('idle');
      return sprite;
    };
    this.left = arrow(WIDTH - 430, 'left');
    this.right = arrow(WIDTH - 12 - this.left.width, 'right');
    this.difficultySprite = new Sprite();
    this.back = new BackButton(WIDTH - 180, 570);
    this.shownScore = 0;
    this.chosen = false;
    this.changeLevel(0);
    this.changeDifficulty(0);
    this.playMenuMusic();
  }

  get level() {
    return this.levels[this.index];
  }

  changeLevel(change) {
    if (change) SoundEffects.play('scrollMenu', 0.4);
    this.index = wrap(this.index + change, this.levels.length);
    const { level } = this;
    remembered.level = level.id;
    this.titles.forEach((title, index) => (title.alpha = index === this.index ? 1 : 0.6));
    this.nameText.text = level.name;
    this.tracks.text = `TRACKS\n\n${level.songs.map((id) => trackName(this.songNames.get(id))).join('\n')}`;
    const color = parseColor(level.background);
    const target = { r: (color >> 16) & 255, g: (color >> 8) & 255, b: color & 255 };
    this.tweens.cancel(this.bannerColor);
    if (change) this.tweens.tween(this.bannerColor, target, 0.6, { ease: Ease.quartOut });
    else Object.assign(this.bannerColor, target);
    this.buildProps();
    this.updateScore();
  }

  buildProps() {
    this.props.clear();
    this.level.props.forEach((data, index) => {
      const prop = new Bopper(data.danceEvery ?? 1);
      prop.setSheet(Assets.get(`frames:${Paths.image(`default:${data.assetPath}`)}`));
      for (const animation of data.animations) {
        prop.animation.addData(animation, prop.sheet);
        prop.animationOffsets.set(animation.name, animation.offsets ?? [0, 0]);
      }
      prop.dance(true);
      prop.setScale(data.scale ?? 1);
      prop.updateHitbox();
      prop.x = data.offsets[0] + WIDTH * 0.25 * index;
      prop.y = data.offsets[1];
      prop.alpha = data.alpha ?? 1;
      prop.smooth = !data.isPixel;
      this.props.add(prop);
    });
  }

  changeDifficulty(change) {
    if (change) SoundEffects.play('scrollMenu', 0.4);
    this.difficulty = wrap(this.difficulty + change, DIFFICULTIES.length);
    remembered.difficulty = DIFFICULTIES[this.difficulty];
    const sprite = this.difficultySprite;
    sprite.setImage(difficultyPath(remembered.difficulty));
    const center = (this.left.x + this.left.width + this.right.x) / 2;
    sprite.x = center - sprite.width / 2;
    sprite.y = 465;
    sprite.alpha = 0;
    this.tweens.cancel(sprite);
    this.tweens.tween(sprite, { y: 480 + (this.left.height - sprite.height) / 2, alpha: 1 }, 0.07);
    this.updateScore();
  }

  updateScore() {
    this.score = Save.level(this.level.id, DIFFICULTIES[this.difficulty])?.score ?? 0;
  }

  stepHit(step) {
    for (const prop of this.props?.members ?? []) {
      if (prop.animation.name !== 'confirm') prop.stepHit(step);
    }
  }

  async confirm() {
    this.chosen = true;
    if (!(await Offline.canPlay(this.level.songs, remembered.difficulty))) {
      this.chosen = false;
      SoundEffects.play('cancelMenu', 0.7);
      Toast.show(MISSING_MESSAGE);
      return;
    }
    SoundEffects.play('confirmMenu', 0.7);
    for (const prop of this.props.members) if (prop.animation.has('confirm')) prop.playAnimation('confirm', true);
    const title = this.titles[this.index];
    this.tweens.tween({}, {}, 1, {
      onUpdate: (progress) => {
        if (Save.options.flashing) title.color = Math.floor(progress * 20) % 2 ? 0x33ffff : 0xffffff;
      },
      onComplete: async () => {
        const { PlayLauncher } = await import('../play/PlayLauncher.js');
        PlayLauncher.story(this.level, remembered.difficulty);
      }
    });
  }

  update(elapsed) {
    super.update(elapsed);
    this.titles.forEach((title, index) => {
      title.y = smoothLerp(title.y, BANNER_Y + BANNER_HEIGHT + 10 + (index - this.index) * 130, elapsed, 0.451);
    });
    this.props.update(elapsed);
    this.left.update(elapsed);
    this.right.update(elapsed);
    this.shownScore = Math.round(smoothLerp(this.shownScore, this.score, elapsed, 0.307));
    this.scoreText.text = `LEVEL SCORE: ${formatScore(this.shownScore)}`;
    const { r, g, b } = this.bannerColor;
    this.banner.color = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
    if (this.chosen) return;
    if (this.back.pressed) {
      this.leave();
      return;
    }
    const vertical = Input.vertical();
    if (vertical) this.changeLevel(vertical);
    const horizontal = Input.horizontal() || (Input.tapped(this.right) ? 1 : 0) - (Input.tapped(this.left) ? 1 : 0);
    if (horizontal) {
      (horizontal > 0 ? this.right : this.left).animation.play('press', true);
      this.changeDifficulty(horizontal);
    }
    const tapped = this.titles.findIndex((title) => title.y > 440 && Input.tapped(title));
    const bannerTapped = Input.taps.some((point) => point.y > BANNER_Y && point.y < BANNER_Y + BANNER_HEIGHT);
    if (tapped >= 0 && tapped !== this.index) this.changeLevel(tapped - this.index);
    else if (Input.justPressed('accept') || tapped >= 0 || bannerTapped) this.confirm();
  }

  async leave() {
    this.chosen = true;
    SoundEffects.play('cancelMenu', 0.7);
    const { MainMenuState } = await import('./MainMenuState.js');
    Game.switchState(new MainMenuState());
  }

  draw(renderer) {
    const { camera } = this;
    for (const title of this.titles) title.draw(renderer, camera);
    this.cover.draw(renderer, camera);
    this.banner.draw(renderer, camera);
    this.props.draw(renderer, camera);
    for (const member of [this.scoreText, this.nameText, this.tracks, this.left, this.right, this.difficultySprite, this.back]) member.draw(renderer, camera);
    camera.drawCover(renderer);
  }
}
