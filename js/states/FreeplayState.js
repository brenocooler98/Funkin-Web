import { HEIGHT, LEVELS, WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { Assets, Paths } from '../engine/Assets.js';
import { BlueFade } from '../engine/BlueFade.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { translate } from '../engine/Matrix.js';
import { randomFloat, randomInt, smoothLerp, wrap } from '../engine/MathUtil.js';
import { MISSING_MESSAGE, Offline } from '../engine/Offline.js';
import { Music, Sound, SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { AtlasText, Text } from '../engine/Text.js';
import { Toast } from '../engine/Toast.js';
import { BackButton } from './BackButton.js';
import { MenuState, MENU_BPM } from './MenuState.js';
import { keyName } from './options/ControlsMenu.js';
import { AlbumRoll } from './freeplay/AlbumRoll.js';
import { BackingCard, CARD_SHEETS } from './freeplay/BackingCard.js';
import { Capsule, CAPSULE_SHEETS, iconPath } from './freeplay/Capsule.js';
import { DifficultyDots } from './freeplay/DifficultyDots.js';
import { FreeplayDJ } from './freeplay/FreeplayDJ.js';
import { LetterSort } from './freeplay/LetterSort.js';
import { PicoCard } from './freeplay/PicoCard.js';
import { clipped, DIGITS, EDGE, GRADIENT, imageShape, ROOT, sheetOf, styleSheet, WHITE_TINT } from './freeplay/shared.js';

const ORDER = ['easy', 'normal', 'hard', 'erect', 'nightmare'];
const PREVIEW_DELAY = 0.6;
const PREVIEW_VOLUME = 0.7;
const TICK = 1 / 24;
const DIFFICULTY_X = 90;
const LONG_PRESS = 500;
const LEAVE_TIME = 0.5;
const BACK_ALPHA = 0.3;
const HEADER_Y = 8;
const HEADER_STROKE = { stroke: true, borderSize: 2 };
const SWITCH_TIME = 0.8;
const RETURN_TIME = 0.96;
const DJ_AREA = { left: 10, right: 360, top: 230, bottom: 710 };
const CARDS = { pico: PicoCard };
const SHEETS = ['highscore', 'clearBox', ...CARD_SHEETS, ...CAPSULE_SHEETS];

const remembered = { song: null, difficulty: 'normal' };

export class FreeplayState extends MenuState {
  constructor(song = null, difficulty = null, { skipIntro = false, fromCharSelect = false } = {}) {
    super();
    this.skipIntro = skipIntro || fromCharSelect;
    this.fromCharSelect = fromCharSelect;
    if (song) remembered.song = song;
    if (difficulty) remembered.difficulty = difficulty;
  }

  async load() {
    const levels = await Promise.all(LEVELS.map(Registry.loadLevel));
    const players = await Registry.loadPlayers();
    this.player = players.get(Save.character) ?? players.get('bf');
    this.style = await Assets.json(Paths.data(`ui/freeplay/styles/${this.player.data.freeplayStyle}.json`), true);
    this.Card = CARDS[this.player.id] ?? BackingCard;
    const listed = levels.flatMap((level) => level.songs.map((id) => ({ id, level: level.id, label: level.capsule?.name ?? null })));
    const entries = await Promise.all(listed.map(async ({ id, ...entry }) => ({ ...entry, song: (await Registry.loadSong(id)).forPlayer(this.player) })));
    this.entries = entries.filter(({ song }) => song);
    const variants = this.entries.flatMap(({ song }) => song.difficulties.map(({ id }) => ({ song, id })));
    this.difficulties = ORDER.filter((id) => variants.some((entry) => entry.id === id));
    const icons = new Set(variants.map(({ song, id }) => iconPath(song.opponentOf(id))).filter(Boolean));
    const albums = new Set(variants.map(({ song, id }) => song.albumOf(id)).filter(Boolean));
    await Promise.all([
      ...SHEETS.map((name) => Frames.auto(`${ROOT}${name}.png`, true)),
      ...this.difficulties.map((id) => Frames.auto(`${ROOT}freeplay${id}.png`, true)),
      ...[...icons].map((path) => Frames.auto(path, true)),
      ...[this.style.bgAsset, this.style.selectorAsset, this.style.numbersAsset, this.style.capsuleAsset].map((asset) => Frames.auto(`preload/images/${asset}.png`, true)),
      Assets.image(GRADIENT, true),
      Assets.custom('font:YoureGone', () => Assets.font('YoureGone', 'fonts/YoureGone-Regular.otf').then(() => true), true),
      SoundEffects.preload(['fav', 'unfav'], null, true),
      AlbumRoll.load([...albums]),
      this.Card.load(),
      FreeplayDJ.load(this.player),
      LetterSort.load(),
      BackButton.load()
    ]);
  }

  create() {
    if (!this.difficulties.includes(remembered.difficulty)) remembered.difficulty = 'normal';
    this.card = new this.Card(this.tweens);
    this.dj = new FreeplayDJ(this.player);
    this.djShift = { x: 0 };
    this.rise = { amount: 0 };
    this.fade = new BlueFade();
    this.gradient = { y: HEIGHT };
    this.hint = new Text(592, 18, '', 32, { font: '5by7', color: '#5f5f5f', align: 'center' });
    this.hintShift = { y: 0 };
    this.hintTime = 0;
    this.switching = false;
    this.background = new Sprite();
    this.background.setSheet(styleSheet(this.style.bgAsset));
    this.background.setGraphicSize(0, HEIGHT + 1);
    this.background.updateHitbox();
    this.slide = { x: WIDTH };
    this.light = { value: 0 };
    this.dots = new DifficultyDots(this.difficulties, this.tweens);
    this.album = new AlbumRoll(this.tweens);
    this.letters = new LetterSort(400, 75, () => this.applyFilter());
    this.difficultySprites = new Map(this.difficulties.map((id) => [id, this.buildDifficulty(id)]));
    this.difficultyShift = { x: -300 - DIFFICULTY_X };
    this.selectors = [20, 325].map((x, index) => {
      const sprite = new Sprite(x, 70);
      sprite.setSheet(styleSheet(this.style.selectorAsset));
      sprite.animation.addByPrefix('shine', 'arrow pointer loop', { looped: true });
      sprite.animation.play('shine');
      sprite.updateHitbox();
      sprite.flipX = index === 1;
      return sprite;
    });
    this.selectorShift = { x: 0 };
    this.bar = { y: -64 };
    this.header = new Text(8, HEADER_Y, 'FREEPLAY', 48, HEADER_STROKE);
    this.ost = new Text(WIDTH - 8, HEADER_Y, 'OFFICIAL OST', 48, { ...HEADER_STROKE, align: 'right' });
    this.scoreShift = { x: 0 };
    this.highscore = new Sprite(WIDTH - 420, 70);
    this.highscore.setSheet(sheetOf('highscore'));
    this.highscore.animation.addByPrefix('highscore', 'highscore small instance 1');
    this.highscoreTimer = randomFloat(12, 50);
    this.clear = new Sprite(WIDTH - 115, 65);
    this.clear.setSheet(sheetOf('clearBox'));
    this.completion = new AtlasText(WIDTH - 95, 87, '0', 'freeplay-clear');
    this.scoreDigits = Array.from({ length: 7 }, (_, index) => {
      const sprite = new Sprite(WIDTH - 353 + index * 45, 120);
      sprite.setSheet(styleSheet(this.style.numbersAsset));
      DIGITS.forEach((name, digit) => sprite.animation.addByPrefix(String(digit), `${name} DIGITAL`));
      sprite.setScale(0.4);
      return sprite;
    });
    this.back = new BackButton(WIDTH, HEIGHT - 200, 0.7, BACK_ALPHA);
    this.tweens.tween(this.back, { x: WIDTH - 230 }, 0.5, { ease: Ease.expoOut });
    this.score = 0;
    this.completionValue = 0;
    this.shownScore = 0;
    this.shownCompletion = 0;
    this.chosen = false;
    this.introDone = false;
    this.infoVisible = false;
    this.preview = null;
    this.previewKey = null;
    this.previewTimer = 0;
    this.buildList();
    this.playMenuMusic();
    if (this.skipIntro) this.finishIntro(true);
    else this.playIntro();
    if (this.fromCharSelect) this.arrive();
  }

  buildDifficulty(id) {
    const sheet = sheetOf(`freeplay${id}`);
    const sprite = new Sprite(DIFFICULTY_X, 80);
    sprite.setSheet(sheet);
    if (sheet.frames.length > 1 && sprite.animation.addByPrefix('idle', 'idle0', { looped: true }) && Save.options.flashing) sprite.animation.play('idle');
    sprite.updateHitbox();
    sprite.visible = id === remembered.difficulty;
    return sprite;
  }

  get current() {
    return this.capsules[this.selected];
  }

  playIntro() {
    this.card.slideIn();
    this.tweens.tween(this.slide, { x: 0 }, 0.7, { ease: Ease.quintOut });
    this.tweens.tween(this.bar, { y: 0 }, 0.3, { ease: Ease.quartOut });
    this.hintShift.y = -100;
    this.tweens.tween(this.hintShift, { y: 0 }, 0.8, { ease: Ease.quartOut });
    this.dj.onIntroDone = () => this.finishIntro(false);
  }

  finishIntro(instant) {
    if (this.introDone || this.chosen) return;
    this.introDone = true;
    this.card.introDone();
    this.tweens.cancel(this.slide);
    this.slide.x = 0;
    this.bar.y = 0;
    if (instant) {
      this.dj.animation.play('idle', true);
      this.light.value = 1;
      this.difficultyShift.x = 0;
      this.album.showAll();
      for (const capsule of this.capsules) capsule.settle();
    } else {
      this.tweens.tween(this.light, { value: 1 }, 0.6, { ease: Ease.expoOut });
      this.tweens.tween(this.difficultyShift, { x: 0 }, 0.6, { ease: Ease.quartOut });
      this.album.playIntro();
    }
    this.dots.show();
    this.letters.visible = true;
    this.tweens.timer(TICK, () => {
      this.infoVisible = true;
      this.header.border = this.ost.border = '#ffffff';
      this.tweens.timer(TICK * 1.5, () => (this.header.border = this.ost.border = null));
    });
  }

  filtered() {
    const { filter } = this.letters;
    const { difficulty } = remembered;
    const entries = this.entries.filter(({ song }) => song.has(difficulty));
    if (filter === 'ALL') return entries;
    if (filter === 'fav') return entries.filter(({ song }) => Save.isFavorite(`${song.id}:${song.variationOf(difficulty)}`));
    const pattern = new RegExp(`^[${filter === '#' ? '0-9' : filter}]`, 'i');
    return entries.filter(({ song }) => pattern.test(song.name)).sort((a, b) => a.song.name.localeCompare(b.song.name));
  }

  closestSong(entries) {
    if (!remembered.song) return -1;
    const exact = entries.findIndex(({ song }) => song.id === remembered.song);
    if (exact >= 0) return exact;
    const origin = this.entries.findIndex(({ song }) => song.id === remembered.song);
    let best = -1;
    let distance = Infinity;
    entries.forEach((entry, index) => {
      const gap = Math.abs(this.entries.indexOf(entry) - origin);
      if (gap >= distance) return;
      best = index;
      distance = gap;
    });
    return best;
  }

  buildList() {
    const entries = this.filtered();
    this.capsules = [new Capsule(null, this.style), ...entries.map((entry) => new Capsule(entry, this.style))];
    for (const capsule of this.capsules) capsule.refresh(remembered.difficulty);
    this.selected = this.closestSong(entries) + 1;
    this.select(0);
    this.capsules.forEach((capsule, index) => {
      capsule.y = this.intendedY(index + 1) + 10;
      capsule.jumpIn();
    });
  }

  applyFilter() {
    this.dj.resetIdle();
    this.buildList();
  }

  intendedY(distance) {
    return distance * (this.capsules[0].height + 10) + 120;
  }

  select(change) {
    if (change) {
      SoundEffects.play('scrollMenu', 0.4);
      Haptics.menu(5);
    }
    this.selected = wrap(this.selected + change, this.capsules.length);
    this.capsules.forEach((capsule, index) => {
      const distance = index - this.selected + 1;
      capsule.select(index === this.selected);
      capsule.targetX = 270 + 60 * Math.sin(distance);
      capsule.targetY = this.intendedY(distance);
      if (distance < 0) capsule.targetY -= 150;
      else if (distance > 4) capsule.targetY += 10;
    });
    const { song } = this.current;
    remembered.song = song?.id ?? null;
    this.showSong(song);
    this.previewTimer = PREVIEW_DELAY;
  }

  showSong(song, previous = remembered.difficulty) {
    const { difficulty } = remembered;
    const record = song && Save.song(song.id, song.saveKey(difficulty));
    this.score = record?.score ?? 0;
    this.completionValue = Math.floor((record?.completion ?? 0) * 100);
    this.dots.refresh(difficulty, previous, song);
    if (this.album.setAlbum(song?.albumOf(difficulty) ?? null) && this.introDone) this.album.skipIntro();
    this.album.stars.rating = song?.ratingOf(difficulty) ?? 0;
  }

  changeDifficulty(change) {
    const previous = remembered.difficulty;
    const index = wrap(this.difficulties.indexOf(previous) + change, this.difficulties.length);
    remembered.difficulty = this.difficulties[index];
    SoundEffects.play('scrollMenu', 0.4);
    Haptics.menu(10);
    const exit = change > 0 ? -320 : 500;
    const enter = change > 0 ? 500 : -320;
    for (const [id, sprite] of this.difficultySprites) {
      this.tweens.cancel(sprite);
      sprite.x = DIFFICULTY_X;
      sprite.visible = id === previous || id === remembered.difficulty;
    }
    const old = this.difficultySprites.get(previous);
    const next = this.difficultySprites.get(remembered.difficulty);
    this.tweens.tween(old, { x: exit }, 0.2, { ease: Ease.circInOut, onComplete: () => (old.visible = false) });
    next.x = enter;
    this.tweens.tween(next, { x: DIFFICULTY_X }, 0.2, { ease: Ease.circInOut });
    this.pressSelector(this.selectors[change > 0 ? 1 : 0]);
    this.buildList();
    this.dots.refresh(remembered.difficulty, previous, this.current.song);
  }

  selectorTapped(index) {
    const { x, y, width, height } = this.selectors[index];
    return Input.taps.some((point) => point.x >= x - 20 && point.x <= x + width + 10 && point.y >= y - 5 && point.y <= y + height + 15);
  }

  pressSelector(sprite) {
    sprite.updateHitbox();
    sprite.offset.y -= 5;
    sprite.setScale(0.5);
    sprite.tint = WHITE_TINT;
    this.tweens.timer(TICK * 2, () => {
      sprite.setScale(1);
      sprite.tint = null;
      sprite.updateHitbox();
    });
  }

  async startPreview() {
    const { song } = this.current;
    const key = song ? song.preview(remembered.difficulty) : null;
    if (key === this.previewKey) return;
    const old = this.previewKey;
    this.previewKey = key;
    if (!key) {
      this.stopPreview(old);
      this.conductor.map([{ t: 0, bpm: MENU_BPM }]);
      Music.stop();
      this.playMenuMusic();
      return;
    }
    const buffer = await Assets.sound(key).catch(() => null);
    if (!buffer || this.previewKey !== key || this.closed) return;
    this.stopPreview(old);
    Music.stop();
    this.preview = new Sound(buffer, { volume: 0, looped: true });
    this.preview.play(0);
    this.conductor.map(song.metadata[song.variationOf(remembered.difficulty)].timeChanges);
  }

  stopPreview(key) {
    this.preview?.destroy();
    this.preview = null;
    if (key) Assets.release(key);
  }

  beatHit(beat) {
    if (this.introDone && !this.chosen) this.card.beatHit(beat, this.conductor.bpm);
  }

  refuse() {
    this.chosen = false;
    SoundEffects.play('cancelMenu', 0.7);
    Toast.show(MISSING_MESSAGE);
  }

  async selectRandom() {
    this.chosen = true;
    const { difficulty } = remembered;
    const playable = await Promise.all(this.capsules.map(({ song }) => (song ? Offline.canPlay([song], difficulty) : false)));
    const options = playable.flatMap((ready, index) => (ready ? [index] : []));
    if (!options.length) {
      this.refuse();
      return false;
    }
    this.select(options[randomInt(0, options.length - 1)]);
    return true;
  }

  async confirm() {
    if (!this.current.song) {
      if (this.capsules.length < 2) {
        SoundEffects.play('cancelMenu', 0.7);
        return;
      }
      if (!(await this.selectRandom())) return;
    }
    const { song } = this.current;
    this.chosen = true;
    if (!(await Offline.canPlay([song], remembered.difficulty))) {
      this.refuse();
      return;
    }
    SoundEffects.play('confirmMenu', 0.7);
    this.dj.confirm();
    for (const capsule of this.capsules) capsule.settle();
    this.current.confirm();
    this.card.confirm();
    this.dots.hide();
    this.card.lightUp(this.light);
    this.tweens.timer(0.5, () => Haptics.menu(60));
    const { PlayLauncher } = await import('../play/PlayLauncher.js');
    this.tweens.timer(this.style.startDelay, () => {
      this.tweens.tween(this.back, { alpha: 0 }, 0.2, { ease: Ease.quadOut });
      PlayLauncher.freeplay(song, remembered.difficulty);
    });
  }

  async leave() {
    this.chosen = true;
    SoundEffects.play('cancelMenu', 0.7);
    this.tweens.clear();
    this.back.playConfirm();
    this.tweens.tween(this.back, { alpha: 0 }, 0.3, { ease: Ease.quadOut, startDelay: 0.15 });
    this.infoVisible = true;
    this.card.disappear();
    this.dots.hide();
    const move = (target, values, duration) => this.tweens.tween(target, values, duration, { ease: Ease.expoIn });
    move(this.back, { x: WIDTH + 300 }, 0.45);
    move(this.slide, { x: WIDTH }, 0.4);
    move(this.album.shift, { x: 400 }, 0.4);
    move(this.djShift, { x: -900 }, 0.5);
    move(this.difficultyShift, { x: -390 }, 0.25);
    move(this.selectorShift, { x: -460 }, 0.26);
    move(this.letters.offset, { y: -175 }, 0.3);
    move(this.scoreShift, { x: 430 }, 0.3);
    move(this.bar, { y: -64 }, 0.2);
    move(this.hintShift, { y: -100 }, 0.2);
    for (const capsule of this.capsules) capsule.jumpOut();
    const { MainMenuState } = await import('./MainMenuState.js');
    this.tweens.timer(LEAVE_TIME, () => Game.switchState(new MainMenuState(), { instant: true }));
  }

  arrive() {
    this.chosen = true;
    this.rise.amount = 1;
    this.fade.value = 0;
    this.gradient.y = 0;
    this.tweens.tween(this.rise, { amount: 0 }, RETURN_TIME, { ease: Ease.expoOut, onComplete: () => (this.chosen = false) });
    this.tweens.tween(this.gradient, { y: HEIGHT }, 1.8, { ease: Ease.expoOut });
    this.tweens.tween(this.fade, { value: 1 }, SWITCH_TIME, { ease: Ease.quadIn });
  }

  openCharSelect() {
    this.chosen = true;
    SoundEffects.play('confirmMenu', 0.7);
    Haptics.menu(25);
    this.dj.toCharSelect();
    this.tweens.timer(this.player.data.freeplayDJ.charSelect?.transitionDelay ?? 0.25, () => this.switchCharacter());
  }

  switchCharacter() {
    this.switching = true;
    this.dots.hide();
    this.card.enterCharSelect();
    for (const capsule of this.capsules) capsule.settle();
    this.tweens.tween(this.back, { alpha: 0 }, 0.4, { ease: Ease.quadOut });
    this.tweens.tween(this.rise, { amount: 1 }, SWITCH_TIME, { ease: Ease.backIn });
    this.tweens.tween(this.gradient, { y: 0 }, SWITCH_TIME, { ease: Ease.backIn });
    this.tweens.tween(this.fade, { value: 0 }, SWITCH_TIME, { ease: Ease.quadIn });
    const music = this.preview ?? Music.current;
    if (music) this.tweens.tween(music, { volume: 0 }, 0.9);
    this.tweens.timer(0.9, async () => {
      const { CharSelectState } = await import('./CharSelectState.js');
      Music.stop();
      Game.switchState(new CharSelectState(), { instant: true });
    });
  }

  get djTapped() {
    const { left, right, top, bottom } = DJ_AREA;
    return Input.taps.some(({ x, y }) => x >= left && x <= right && y >= top && y <= bottom);
  }

  updateHint(elapsed) {
    this.hintTime += elapsed * 2;
    this.hint.alpha = 0.3 + (0.6 * (Math.sin(this.hintTime) + 1)) / 2;
    const key = Save.binds.freeplayCharSelect.find(Boolean);
    this.hint.text = Input.touch || !key ? 'Tap the DJ to change characters' : `Press [ ${keyName(key)} ] to change characters`;
  }

  lift(distance) {
    const { camera } = this;
    const shift = distance * this.rise.amount;
    return shift ? Object.create(camera, { matrix: { value: translate(camera.matrix, 0, shift) } }) : camera;
  }

  updateScore(elapsed) {
    this.shownScore = smoothLerp(this.shownScore, this.score, elapsed, 0.2, 0.01);
    if (Math.abs(this.shownScore - this.score) < 1) this.shownScore = this.score;
    this.shownCompletion = smoothLerp(this.shownCompletion, this.completionValue, elapsed, 0.5);
    this.completion.text = String(Math.round(this.shownCompletion));
    this.completion.x = WIDTH - 65 - this.completion.width / 2;
    String(Math.trunc(this.shownScore)).padStart(7, '0').slice(-7).split('').forEach((digit, index) => {
      const sprite = this.scoreDigits[index];
      if (sprite.animation.name === digit) return;
      sprite.animation.play(digit, true);
      sprite.updateHitbox();
      if (digit === '1') sprite.offset.x -= 15;
    });
  }

  update(elapsed) {
    if (this.preview && !this.switching) {
      this.conductor.update(this.preview.time);
      const volume = PREVIEW_VOLUME * this.dj.musicVolume;
      const step = elapsed * PREVIEW_VOLUME;
      this.preview.volume = this.preview.volume < volume ? Math.min(volume, this.preview.volume + step) : Math.max(volume, this.preview.volume - step);
    }
    super.update(elapsed);
    if (this.chosen) this.back.disable();
    else this.back.enabled = true;
    for (const member of [this.card, this.dj, this.letters, this.album, this.highscore, this.completion, this.back, ...this.selectors, ...this.difficultySprites.values(), ...this.scoreDigits, ...this.capsules]) member.update(elapsed);
    this.highscoreTimer -= elapsed;
    if (this.highscoreTimer <= 0) {
      this.highscore.animation.play('highscore', true);
      this.highscoreTimer = randomFloat(20, 60);
    }
    this.updateScore(elapsed);
    this.updateHint(elapsed);
    if (this.chosen) return;
    if (this.previewTimer > 0) {
      this.previewTimer -= elapsed;
      if (this.previewTimer <= 0) this.startPreview();
    }
    this.handleInput();
  }

  handleInput() {
    if (this.back.pressed) {
      this.leave();
      return;
    }
    if (!this.introDone) return;
    if (Input.presses.length || Input.wheel) this.dj.resetIdle();
    if (this.letters.handle()) return;
    if (Input.justPressed('freeplayCharSelect') || this.djTapped) {
      this.openCharSelect();
      return;
    }
    const held = Input.longPress(LONG_PRESS, (point) => this.current.overlaps(point));
    if ((held || Input.justPressed('freeplayFavorite')) && this.current.song) {
      Haptics.menu(20);
      this.current.toggleFavorite(this.tweens);
      return;
    }
    if (Input.justPressed('freeplayTop')) this.select(-this.selected);
    if (Input.justPressed('freeplayBottom')) this.select(this.capsules.length - 1 - this.selected);
    const vertical = Input.vertical();
    if (vertical) this.select(vertical);
    const horizontal = Input.horizontal() || Number(this.selectorTapped(1)) - Number(this.selectorTapped(0));
    if (horizontal) {
      this.changeDifficulty(horizontal);
      return;
    }
    const point = Input.taps[0];
    const tapped = point ? this.capsules.findIndex((capsule) => capsule.overlaps(point)) : -1;
    if (Input.justPressed('accept') || (tapped >= 0 && tapped === this.selected)) this.confirm();
    else if (tapped >= 0) this.select(tapped - this.selected);
  }

  drawShifted(members, shift, renderer, camera = this.camera) {
    for (const member of members) {
      const { x } = member;
      member.x = x + shift;
      member.draw(renderer, camera);
      member.x = x;
    }
  }

  drawBackground(renderer) {
    const camera = this.lift(-100);
    clipped(renderer, camera, imageShape(this.slide.x), () => {
      if (this.light.value > 0) {
        this.background.x = EDGE - 6 + this.slide.x;
        this.background.draw(renderer, camera);
      }
      if (this.light.value < 1) renderer.rect(camera.matrix, WIDTH * 2, HEIGHT, 0x000000, 1 - this.light.value);
    });
  }

  draw(renderer) {
    const { camera } = this;
    const lift = (distance) => this.lift(distance);
    renderer.fill(0x000000, 1);
    this.card.draw(renderer, camera, lift);
    this.drawShifted([this.dj], this.djShift.x, renderer, lift(-175));
    this.drawShifted(this.difficultySprites.values(), this.difficultyShift.x, renderer, lift(-270));
    this.dots.draw(renderer, camera);
    this.drawBackground(renderer);
    for (const capsule of this.capsules) capsule.draw(renderer, lift(-250));
    this.album.draw(renderer, lift(-175));
    if (this.infoVisible) this.drawShifted([this.highscore, ...this.scoreDigits, this.clear, this.completion], this.scoreShift.x, renderer, lift(-270));
    this.letters.draw(renderer, lift(-270));
    if (this.introDone) this.drawShifted(this.selectors, this.selectorShift.x, renderer, lift(-270));
    const top = lift(-300);
    renderer.rect(top.matrix, WIDTH, Math.max(0, 64 + this.bar.y), 0x000000);
    if (this.infoVisible) {
      for (const text of [this.header, this.ost]) {
        text.y = HEADER_Y + this.bar.y;
        text.draw(renderer, top);
      }
    }
    this.hint.y = 18 + this.hintShift.y;
    this.hint.draw(renderer, top);
    this.back.draw(renderer, camera);
    this.fade.draw(renderer);
    if (this.gradient.y < HEIGHT) {
      const gradient = Assets.get(GRADIENT);
      renderer.draw(gradient, 0, 0, gradient.width, gradient.height, [WIDTH / gradient.width, 0, 0, 1, 0, this.gradient.y]);
    }
    camera.drawCover(renderer);
  }

  destroy() {
    super.destroy();
    this.closed = true;
    this.dj.destroy();
    this.stopPreview(this.previewKey);
    this.previewKey = null;
  }
}
