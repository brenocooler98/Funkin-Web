import { HEIGHT, WIDTH } from '../config.js';
import { Registry } from '../data/Registry.js';
import { Save } from '../data/Save.js';
import { AnimateAtlas } from '../engine/AnimateAtlas.js';
import { Assets, Paths } from '../engine/Assets.js';
import { BlueFade } from '../engine/BlueFade.js';
import { Ease } from '../engine/Ease.js';
import { Frames } from '../engine/Frames.js';
import { Game } from '../engine/Game.js';
import { Haptics } from '../engine/Haptics.js';
import { Input } from '../engine/Input.js';
import { wrap } from '../engine/MathUtil.js';
import { Music, Sound, SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { Video } from '../engine/Video.js';
import { BackButton } from './BackButton.js';
import { FreeplayState } from './FreeplayState.js';
import { MenuState } from './MenuState.js';
import { ChillPartner, ChillPlayer, playerKey } from './charselect/Chill.js';
import { CURSOR_FILES, Cursors, cursorSize } from './charselect/Cursors.js';
import { Grid, LOCK } from './charselect/Grid.js';
import { Nametag, nametagPath } from './charselect/Nametag.js';
import { iconPath } from './freeplay/Capsule.js';
import { GRADIENT } from './freeplay/shared.js';

const MUSIC = 'stayFunky';
const MUSIC_BPM = 90;
const INTRO = 'videos/videos/introSelect.mp4';
const LOCKED = 'locked';
const STATIC = 'static loop';
const SOUNDS = ['CS_select', 'CS_confirm', 'CS_locked', 'CS_Lights', STATIC];
const IMAGES = ['charSelectBG', 'curtains', 'charLight', 'foregroundBlur', 'dipshitBlur', 'dipshitBacking', 'chooseDipshit', ...CURSOR_FILES];
const ATLASES = ['crowd', 'charSelectStage', 'barThing', 'charSelectSpeakers'].map((name) => `charSelect/${name}`);
const CURSOR_SPACING = 110;
const CURSOR_OFFSET = { x: -16, y: -48 };
const HOLD_TIME = 0.5;
const CONFIRM_TIME = 1.5;
const LEAVE_TIME = 0.8;
const PLAYER_AREA = { x: WIDTH * 0.65, y: HEIGHT * 0.2, width: 300, height: 500 };
const MOVES = { uiUp: [0, -1], uiDown: [0, 1], uiLeft: [-1, 0], uiRight: [1, 0] };

const inside = (point, { x, y, width, height }) => point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height;

export class CharSelectState extends MenuState {
  async load() {
    Assets.purge();
    this.players = await Registry.loadPlayers();
    this.slots = new Map([...this.players.values()].map((player) => [player.data.charSelect.position, player.id]));
    const ids = [...this.players.keys()];
    const partners = [...this.players.values()].map((player) => player.data.charSelect.gf.assetPath);
    await Promise.all([
      ...IMAGES.map((name) => Frames.auto(Paths.image(`charSelect/${name}`))),
      ...[...ATLASES, LOCK, ...partners, ...[...ids, LOCKED].map(playerKey)].map((key) => AnimateAtlas.load(Paths.atlasFolder(key))),
      ...[...ids, LOCKED].map((id) => Assets.image(nametagPath(id))),
      ...ids.map((id) => Frames.auto(iconPath(id), true)),
      Assets.image(GRADIENT, true),
      Assets.sound(Paths.music(MUSIC)),
      SoundEffects.preload(SOUNDS),
      BackButton.load()
    ]);
    this.intro = Save.seenCharSelect ? null : await Video.load(INTRO).catch(() => null);
    if (this.intro) Music.stop();
  }

  image(name, x, y, scroll = 1) {
    return this.add(new Sprite(x, y).setImage(Paths.image(`charSelect/${name}`)).setScroll(scroll));
  }

  animated(name, prefix, x, y) {
    const sprite = this.image(name, x, y, 0);
    sprite.animation.addByPrefix('idle', prefix, { looped: true });
    sprite.animation.play('idle');
    sprite.blend = 'add';
    return sprite;
  }

  scene(name, x, y, scroll = 1) {
    const sprite = new Sprite(x, y).setScroll(scroll);
    sprite.stageMatrix = true;
    sprite.setAtlas(Assets.get(`atlas:${Paths.atlasFolder(`charSelect/${name}`)}`));
    sprite.animation.addTimeline('loop', { looped: true });
    sprite.animation.play('loop');
    return this.add(sprite);
  }

  create() {
    this.character = this.players.has(Save.character) ? Save.character : 'bf';
    this.remembered = this.character;
    const slot = [...this.slots].find(([, id]) => id === this.character)[0];
    this.cursor = { x: (slot % 3) - 1, y: Math.floor(slot / 3) - 1 };
    this.held = Object.fromEntries(Object.keys(MOVES).map((name) => [name, 0]));
    this.confirmed = false;
    this.ready = false;
    this.following = false;
    this.leaving = false;
    this.wentBack = false;
    this.image('charSelectBG', -153, -140, 0.1);
    this.scene('crowd', 0, 0, 0.3);
    this.scene('charSelectStage', -2, 1);
    this.image('curtains', -212, -99, 1.4);
    this.bar = this.scene('barThing', 0, 0, 0);
    this.bar.blend = 'multiply';
    this.bar.scale.x = 2.5;
    this.image('charLight', 800, 250);
    this.image('charLight', 180, 240);
    this.partner = this.add(new ChillPartner());
    this.partner.switchTo(this.partnerOf(this.character));
    this.outgoing = this.add(new ChillPlayer(this.character));
    this.outgoing.visible = false;
    this.player = this.add(new ChillPlayer(this.character));
    this.scene('charSelectSpeakers', -10, 0, 1.8).setScale(1.05);
    this.image('foregroundBlur', -125, 170).blend = 'multiply';
    this.blur = this.animated('dipshitBlur', 'CHOOSE vertical offset instance 1', 419, -65);
    this.backing = this.animated('dipshitBacking', 'CHOOSE horizontal offset instance 1', 423, -17);
    this.choose = this.image('chooseDipshit', 426, -13, 0);
    this.nametag = this.add(new Nametag(this.character));
    this.cursors = new Cursors();
    this.cursors.snap(this.cursorTarget);
    this.grid = new Grid(this.slots);
    this.grid.select(this.slot);
    this.back = new BackButton(WIDTH, HEIGHT - 200);
    this.gradient = { y: 0 };
    this.fade = new BlueFade(0);
    this.focus = { x: WIDTH / 2, y: HEIGHT / 2 - 150 };
    this.static = new Sound(Assets.get(Paths.sound(STATIC)), { volume: 0.6, looped: true });
    if (this.intro) this.intro.play(() => this.finishIntro());
    else this.enter();
  }

  finishIntro() {
    this.intro.destroy();
    this.intro = null;
    this.enter();
  }

  partnerOf(character) {
    return this.players.get(character)?.data.charSelect.gf ?? null;
  }

  get slot() {
    return this.cursor.x + 1 + (this.cursor.y + 1) * 3;
  }

  get cursorTarget() {
    const { width, height } = cursorSize();
    return {
      x: CURSOR_SPACING * this.cursor.x + (WIDTH - width) / 2 + CURSOR_OFFSET.x,
      y: CURSOR_SPACING * this.cursor.y + (HEIGHT - height) / 2 + CURSOR_OFFSET.y
    };
  }

  get movers() {
    return [[this.bar, 80, 1.3], [this.backing, 210, 1.1], [this.choose, 200, 1], [this.blur, 220, 1.2], [this.nametag, 200, 1], [this.grid.shift, 300, 1]];
  }

  async enter() {
    const { tweens } = this;
    const ease = Ease.expoOut;
    for (const [target, distance, duration] of this.movers) {
      target.y += distance;
      tweens.tween(target, { y: target.y - distance }, duration, { ease });
    }
    tweens.tween(this.back, { x: WIDTH - 230 }, 0.5, { ease });
    tweens.tween(this.gradient, { y: -HEIGHT }, 1, { ease });
    tweens.tween(this.fade, { value: 1 }, 0.8, { ease: Ease.quadOut });
    tweens.tween(this.focus, { y: HEIGHT / 2 }, 1.5, { ease, onComplete: () => (this.following = true) });
    if (!Save.seenCharSelect) {
      Save.seenCharSelect = true;
      Save.flush();
      if (Save.options.flashing) this.camera.flash(0xffffff, 1);
      SoundEffects.play('CS_Lights');
    }
    Music.stop();
    this.conductor.map([{ t: 0, bpm: MUSIC_BPM }]);
    const music = await Music.play(MUSIC, { restart: true });
    this.ready = true;
    if (music) this.partner.listen(music);
  }

  beatHit(beat) {
    this.partner.beatHit(beat);
    this.player.beatHit();
  }

  stepHit() {
    if (!this.ready || this.confirmed || this.leaving) return;
    let moved = false;
    for (const [name, [x, y]] of Object.entries(MOVES)) {
      if (this.held[name] < HOLD_TIME) continue;
      moved = true;
      this.cursor.x = wrap(this.cursor.x + x + 1, 3) - 1;
      this.cursor.y = wrap(this.cursor.y + y + 1, 3) - 1;
    }
    if (moved) this.moved();
  }

  moveTo(x, y) {
    this.cursor.x = wrap(x + 1, 3) - 1;
    this.cursor.y = wrap(y + 1, 3) - 1;
    this.moved();
  }

  moved() {
    SoundEffects.play('CS_select', 0.7);
    Haptics.menu(5);
    this.cursors.resetDeny();
    this.grid.select(this.slot);
    this.change(this.slots.get(this.slot) ?? LOCKED);
  }

  change(character) {
    if (this.character === character) return;
    this.character = character;
    if (character === LOCKED) this.static.play(0);
    else this.static.stop();
    this.nametag.show(character);
    this.partner.visible = false;
    this.player.visible = false;
    this.outgoing.visible = true;
    this.outgoing.animation.play('slideout', true);
    this.outgoing.animation.onFrame = (_, frame) => frame > 0 && this.arrive();
    this.outgoing.onSlideOut = () => {
      this.arrive();
      this.outgoing.animation.onFrame = null;
      this.outgoing.switchTo(character);
      this.outgoing.visible = false;
    };
  }

  arrive() {
    if (this.player.visible) return;
    this.player.visible = true;
    this.player.switchTo(this.character);
    this.partner.switchTo(this.partnerOf(this.character));
  }

  accept() {
    if (this.character === LOCKED) {
      this.player.animation.play('cannot select Label', true);
      this.grid.current.click();
      SoundEffects.play('CS_locked');
      Haptics.menu(60);
      this.cursors.deny();
      return;
    }
    this.arrive();
    this.confirmed = true;
    this.cursors.confirm();
    this.grid.current.click();
    SoundEffects.play('CS_confirm');
    Haptics.menu(30);
    this.player.animation.play('select', true);
    this.partner.animation.play('confirm', true);
    this.tweenMusic({ pitch: 0.1 }, 1, Ease.quadInOut);
    this.tweenMusic({ volume: 0 }, CONFIRM_TIME, Ease.quadInOut);
    this.timer = this.tweens.timer(CONFIRM_TIME, () => this.leave());
  }

  tweenMusic(values, duration, ease, onComplete) {
    if (Music.current) this.tweens.tween(Music.current, values, duration, { ease, onComplete });
  }

  cancel() {
    this.confirmed = false;
    this.timer.cancel();
    this.cursors.unconfirm();
    this.grid.current.release();
    this.tweens.cancel(Music.current);
    this.player.animation.play('deselect', true);
    this.partner.animation.play('deselect', true);
    this.tweenMusic({ pitch: 1, volume: 1 }, 1, Ease.quartInOut, () => {
      if (!this.player.animation.name.startsWith('deselect')) return;
      this.player.animation.play('idle', true);
      this.partner.animation.play('idle', true);
    });
  }

  goBack() {
    this.wentBack = true;
    SoundEffects.play('cancelMenu');
    if (Input.touch) this.back.animation.play('confirm', true);
    this.tweenMusic({ volume: 0 }, 0.7, Ease.quadInOut);
    this.leave();
  }

  leave() {
    this.leaving = true;
    this.following = false;
    this.static.stop();
    const { tweens } = this;
    const ease = Ease.backIn;
    Save.character = this.wentBack ? this.remembered : this.character;
    Save.flush();
    for (const target of [this.gradient, this.fade, this.focus, ...this.movers.map(([mover]) => mover)]) tweens.cancel(target);
    tweens.tween(this.back, { alpha: 0 }, 0.2);
    tweens.tween(this.cursors, { alpha: 0 }, LEAVE_TIME, { ease: Ease.expoOut });
    for (const [target, distance] of this.movers) tweens.tween(target, { y: target.y + (target === this.nametag ? 80 : distance) }, LEAVE_TIME, { ease });
    tweens.tween(this.gradient, { y: -150 }, LEAVE_TIME, { ease });
    tweens.tween(this.fade, { value: 0 }, LEAVE_TIME, { ease: Ease.quadIn });
    tweens.tween(this.focus, { y: this.focus.y - 150 }, LEAVE_TIME, {
      ease,
      onComplete: () => {
        Music.stop();
        Game.switchState(new FreeplayState(null, null, { fromCharSelect: true }), { instant: true });
      }
    });
  }

  update(elapsed) {
    super.update(elapsed);
    if (this.intro) {
      if (Input.justPressed('accept') || Input.justPressed('back') || Input.taps.length) this.intro.finish();
      return;
    }
    if (this.following) this.camera.follow({ x: WIDTH / 2 + this.cursor.x * 10, y: HEIGHT / 2 + this.cursor.y * 10 }, 0.01);
    else {
      this.camera.target = null;
      this.camera.focusOn(this.focus);
    }
    this.back.update(elapsed);
    this.grid.update(elapsed);
    this.cursors.update(elapsed, this.cursorTarget);
    if (this.ready && !this.leaving) this.handleInput(elapsed);
  }

  handleInput(elapsed) {
    const tap = Input.taps[0];
    if (this.confirmed) {
      if (Input.justPressed('back') || tap) this.cancel();
      return;
    }
    if (this.back.pressed) {
      this.goBack();
      return;
    }
    for (const name of Object.keys(MOVES)) this.held[name] = Input.isHeld(name) ? this.held[name] + elapsed : 0;
    const x = Input.horizontal();
    const y = Input.vertical();
    if (x || y) this.moveTo(this.cursor.x + Math.sign(x), this.cursor.y + Math.sign(y));
    const tapped = tap ? this.grid.indexAt(tap) : -1;
    if (tapped >= 0 && tapped !== this.slot) this.moveTo((tapped % 3) - 1, Math.floor(tapped / 3) - 1);
    else if (Input.justPressed('accept') || tapped >= 0 || (tap && inside(tap, PLAYER_AREA))) this.accept();
  }

  draw(renderer) {
    renderer.fill(0x000000, 1);
    if (this.intro) {
      this.intro.draw(renderer, Game.hud);
      return;
    }
    this.group.draw(renderer, this.camera);
    const hud = Game.hud;
    this.cursors.draw(renderer, hud);
    this.grid.draw(renderer, hud);
    this.back.draw(renderer, hud);
    const gradient = Assets.get(GRADIENT);
    if (this.gradient.y > -HEIGHT) renderer.draw(gradient, 0, 0, gradient.width, gradient.height, [WIDTH / gradient.width, 0, 0, -1, 0, this.gradient.y + gradient.height]);
    this.fade.draw(renderer);
    this.camera.drawCover(renderer);
  }

  destroy() {
    super.destroy();
    this.static.destroy();
    this.intro?.destroy();
  }
}
