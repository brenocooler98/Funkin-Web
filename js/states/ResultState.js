import { HEIGHT, WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { chance, titleCase } from '../engine/MathUtil.js';
import { Music, SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { State } from '../engine/State.js';
import { AtlasText, Text } from '../engine/Text.js';

const ROOT = 'shared/images/resultScreen/';
const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const MUSIC_KEYS = { shit: 'SHIT', good: 'GOOD', great: 'GREAT', excellent: 'EXCELLENT', perfect: 'PERFECT', perfectGold: 'PERFECT_GOLD' };
const DATA_KEYS = { shit: 'loss', good: 'good', great: 'great', excellent: 'excellent', perfect: 'perfect', perfectGold: 'perfectGold' };
const SCRIPTED = {
  BFShitResults: 'shared:resultScreen/results-bf/resultsSHIT',
  BFBedPerfectResults: 'shared:resultScreen/results-bf/resultsPERFECT/bed',
  PicoPerfectResults: 'shared:resultScreen/results-pico/resultsPERFECT',
  PicoGreatResults: 'shared:resultScreen/results-pico/resultsGREAT',
  PicoGoodResults: 'shared:resultScreen/results-pico/resultsGOOD'
};
const FLASHES = { PicoGreatResults: [['white', 10], ['black', 15]], PicoGoodResults: [['white small', 10], ['blacksmall', 15]] };
const FLASH_OFFSET = 500;

const goodIntro = () => (chance(5) ? 'intro fat gf' : chance(20) ? 'intro cass' : 'intro');
const BANNERS = { shit: 'LOSS', good: 'GOOD', great: 'GREAT', excellent: 'EXCELLENT', perfect: 'PERFECT', perfectGold: 'PERFECT' };
const SHEETS = ['soundSystem', 'results', 'ratingsPopin', 'scorePopin', 'highscoreNew', 'tallieNumber', 'score-digital-numbers'];
const SEQUENCE_TIME = 2.6;

const sheetOf = (name) => Assets.get(`frames:${ROOT}${name}.png`);

class Counter {
  constructor(x, y, value, color = 0xffffff) {
    this.x = x;
    this.y = y;
    this.value = value;
    this.shown = 0;
    this.color = color;
    this.visible = false;
  }

  update() {}

  draw(renderer, camera) {
    if (!this.visible) return;
    String(Math.round(this.shown)).split('').forEach((digit, index) => {
      const sprite = new Sprite(this.x + index * 43, this.y);
      sprite.setSheet(sheetOf('tallieNumber'));
      sprite.animation.addByPrefix('digit', `${digit} small`);
      sprite.animation.play('digit');
      sprite.color = this.color;
      sprite.draw(renderer, camera);
    });
  }
}

export class ResultState extends State {
  constructor(params) {
    super();
    this.params = params;
    this.result = params.result;
  }

  async load() {
    Assets.purge();
    Music.stop();
    const { song, difficulty } = this.params;
    const { player: character } = song.metadata[song.variationOf(difficulty)].playData.characters;
    const { data: player } = await Registry.playerOf(character);
    const music = player.results.music?.[MUSIC_KEYS[this.result.rank]] ?? 'resultsNORMAL';
    this.music = music;
    const entries = player.results[DATA_KEYS[this.result.rank]].filter((entry) => !entry.filter || entry.filter === 'both' || entry.filter === (Save.options.naughtyness ? 'naughty' : 'safe'));
    this.entries = entries.map((entry) => ({ ...entry, path: entry.assetPath ?? SCRIPTED[entry.scriptClass] }));
    await Promise.all([
      ...SHEETS.map((name) => Frames.sparrow(`${ROOT}${name}.png`)),
      Assets.image(`${ROOT}topBarBlack.png`),
      Assets.image(`${ROOT}rankText/rankText${BANNERS[this.result.rank]}.png`),
      Assets.image(`${ROOT}rankText/rankScroll${BANNERS[this.result.rank]}.png`),
      ...this.entries.map((entry) => (entry.renderType === 'sparrow' ? Frames.sparrow(Paths.image(entry.path)) : AnimateAtlas.load(Paths.atlasFolder(entry.path)))),
      Assets.sound(Paths.music(music)),
      Paths.music(`${music}/${music}-intro`) ? Assets.sound(Paths.music(`${music}/${music}-intro`)) : null
    ]);
  }

  popin(name, x, y, prefix, delay, zIndex) {
    const sprite = new Sprite(x, y);
    sprite.setSheet(sheetOf(name));
    sprite.animation.addByPrefix('idle', prefix);
    sprite.visible = false;
    sprite.zIndex = zIndex;
    this.add(sprite);
    this.tweens.timer(delay, () => {
      sprite.visible = true;
      sprite.animation.play('idle', true);
    });
    return sprite;
  }

  create() {
    const { tallies, score } = this.result;
    this.banner = Assets.get(`${ROOT}rankText/rankScroll${BANNERS[this.result.rank]}.png`);
    this.scrolling = 0;
    this.revealed = false;
    this.leaving = false;
    this.popin('soundSystem', -15, -180, 'sound system', 8 / 24, 1100);
    this.topBar = this.add(Sprite.from(`${ROOT}topBarBlack.png`, 0, -148));
    this.topBar.zIndex = 1010;
    this.tweens.tween(this.topBar, { y: 0 }, 7 / 24, { ease: Ease.quartOut, startDelay: 3 / 24 });
    this.popin('results', WIDTH - 1480, -10, 'results instance 1', 6 / 24, 1200);
    this.popin('ratingsPopin', -135, 135, 'Categories', 21 / 24, 1200);
    this.popin('scorePopin', -180, 515, 'tally score', 36 / 24, 1200);
    this.title = this.add(new Text(560, 122, `${titleCase(this.params.difficulty)} - ${this.params.title}`, 34, { border: '#000000', borderSize: 3 }));
    this.title.angle = -4.4;
    this.title.zIndex = 1020;
    this.title.alpha = 0;
    this.tweens.tween(this.title, { alpha: 1 }, 0.3, { startDelay: 10 / 24 });
    const row = 50;
    const counters = [
      new Counter(375, row * 3, tallies.hit),
      new Counter(375, row * 4, tallies.maxCombo),
      new Counter(230, 267, tallies.sick, 0x89e59e),
      new Counter(210, 319, tallies.good, 0x89c9e5),
      new Counter(190, 371, tallies.bad, 0xe6cf8a),
      new Counter(220, 423, tallies.shit, 0xe68c8a),
      new Counter(260, 475, tallies.missed, 0xc68ae6)
    ];
    counters.forEach((counter, index) => {
      this.add(counter).zIndex = 1200;
      this.tweens.timer(0.3 * index + 1.2, () => {
        counter.visible = true;
        this.tweens.tween(counter, { shown: counter.value }, 0.5, { ease: Ease.quartOut });
      });
    });
    this.digits = String(Math.max(0, Math.trunc(score))).padStart(10, ' ').split('').map((digit, index) => {
      const sprite = this.add(new Sprite(70 + index * 65, 610));
      sprite.setSheet(sheetOf('score-digital-numbers'));
      sprite.animation.addByPrefix('digit', digit === ' ' ? 'DISABLED' : `${DIGITS[digit]} DIGITAL`);
      sprite.animation.play('digit');
      sprite.updateHitbox();
      sprite.visible = false;
      sprite.zIndex = 1200;
      this.tweens.timer(37 / 24 + index / 24, () => {
        sprite.visible = true;
        sprite.animation.play('digit', true);
      });
      return sprite;
    });
    this.percent = this.add(new AtlasText(840, 300, '0%'));
    this.percent.zIndex = 1300;
    this.percent.visible = false;
    const counter = { value: 0 };
    this.tweens.timer(37 / 24, () => {
      this.percent.visible = true;
      this.tweens.tween(counter, { value: Math.floor(this.result.completion * 100) }, SEQUENCE_TIME - 37 / 24, {
        ease: Ease.quartOut,
        onUpdate: () => (this.percent.text = `${Math.floor(counter.value)}%`)
      });
    });
    this.tweens.timer(SEQUENCE_TIME, () => this.reveal());
    this.hint = this.add(new Text(WIDTH - 20, HEIGHT - 30, Input.touch ? 'Tap to continue' : 'Press ENTER', 20, { align: 'right', border: '#000000' }));
    this.hint.zIndex = 1300;
    this.hint.visible = false;
    this.group.sort();
  }

  reveal() {
    if (this.revealed) return;
    this.revealed = true;
    this.percent.visible = false;
    this.hint.visible = true;
    if (Save.options.flashing) this.camera.flash(0xffffff, 14 / 24);
    this.playMusic();
    if (this.result.newHighscore) {
      const sprite = this.popin('highscoreNew', 44, 557, 'highscoreAnim0', 0.1, 1200);
      sprite.animation.map.get('idle').looped = true;
    }
    const label = Sprite.from(`${ROOT}rankText/rankText${BANNERS[this.result.rank]}.png`, WIDTH - 44, 100);
    this.rankLabel = label;
    for (const entry of this.entries) this.tweens.timer(entry.delay ?? 0, () => this.addAnimation(entry));
  }

  async playMusic() {
    const name = this.music;
    const intro = await Music.play(`${name}/${name}-intro`, { looped: false });
    if (intro) intro.onComplete = () => !this.leaving && Music.play(name, { restart: true });
    else Music.play(name, {});
  }

  addAnimation(entry) {
    const sprite = new Sprite(entry.offsets?.[0] ?? 0, entry.offsets?.[1] ?? 0);
    let loopFrame = entry.loopFrame ?? null;
    if (entry.renderType === 'sparrow') {
      sprite.setSheet(Assets.get(`frames:${Paths.image(entry.path)}`));
      sprite.animation.addByPrefix('idle', '');
    } else {
      const atlas = Assets.get(`atlas:${Paths.atlasFolder(entry.path)}`);
      sprite.atlas = atlas;
      const { timeline } = atlas;
      if (FLASHES[entry.scriptClass]) {
        sprite.refreshFrame();
        for (const [name, amount] of FLASHES[entry.scriptClass]) atlas.scaleSymbol(name, amount, FLASH_OFFSET);
      }
      if (entry.scriptClass === 'PicoGoodResults') {
        this.addPicoGood(sprite, entry);
        return;
      }
      const start = entry.startFrameLabel ? (timeline.labelIndices(entry.startFrameLabel)[0] ?? 0) : 0;
      let end = timeline.frameCount;
      if (entry.startFrameLabel) {
        const labels = timeline.layers.flatMap((layer) => layer.frames).filter((frame) => frame.label && frame.index > start && frame.label !== entry.loopFrameLabel).map((frame) => frame.index);
        if (labels.length) end = Math.min(...labels);
      }
      const frames = Array.from({ length: end - start }, (_, index) => start + index);
      if (entry.loopFrameLabel) loopFrame = (timeline.labelIndices(entry.loopFrameLabel)[0] ?? start) - start;
      sprite.animation.register('idle', { timeline, atlas }, frames, { frameRate: atlas.frameRate });
    }
    sprite.animation.play('idle');
    sprite.setScale(entry.scale ?? 1);
    if (entry.renderType === 'sparrow') sprite.updateHitbox();
    sprite.zIndex = entry.zIndex ?? 500;
    sprite.animation.onFinish = () => {
      if (loopFrame != null) sprite.animation.play('idle', true, false, Math.max(0, Math.min(loopFrame, sprite.animation.current.frames.length - 1)));
    };
    this.add(sprite);
    this.group.sort();
  }

  addPicoGood(sprite, entry) {
    const intro = goodIntro();
    sprite.animation.addFromAtlas('intro', intro);
    sprite.animation.addFromAtlas('loop', 'loop', { looped: true });
    sprite.animation.onFinish = () => sprite.animation.play('loop', true);
    sprite.animation.play('intro');
    sprite.setScale(entry.scale ?? 1);
    sprite.zIndex = entry.zIndex ?? 500;
    this.add(sprite);
    this.group.sort();
  }

  async leave() {
    this.leaving = true;
    Music.stop();
    SoundEffects.play('confirmMenu', 0.5);
    const { PlayLauncher } = await import('../play/PlayLauncher.js');
    PlayLauncher.leave(this.params);
  }

  update(elapsed) {
    super.update(elapsed);
    this.scrolling += elapsed * 60;
    if (this.leaving) return;
    if (!Input.justPressed('accept') && !Input.justPressed('back') && !Input.taps.length) return;
    if (this.revealed) this.leave();
    else this.reveal();
  }

  draw(renderer) {
    renderer.fill(0xfecc5c, 1);
    if (this.revealed) this.drawBanner(renderer);
    this.group.draw(renderer, this.camera);
    this.rankLabel?.draw(renderer, this.camera);
    this.camera.drawCover(renderer);
  }

  drawBanner(renderer) {
    const { width, height } = this.banner;
    for (let rowIndex = 0; rowIndex < 12; rowIndex++) {
      const direction = rowIndex % 2 ? 1 : -1;
      const step = width + 10;
      const shift = (((this.scrolling * direction) % step) + step) % step;
      const y = 50 + (135 * rowIndex) / 2 + 10;
      for (let x = shift - step; x < WIDTH; x += step) renderer.draw(this.banner, 0, 0, width, height, [1, 0, 0, 1, x, y]);
    }
  }
}
