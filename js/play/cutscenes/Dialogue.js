import { Save } from '../../data/Save.js';
import { Assets, Paths } from '../../engine/Assets.js';
import { WIDTH } from '../../config.js';
import { stepped } from '../../engine/Ease.js';
import { Frames } from '../../engine/Frames.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Text } from '../../engine/Text.js';
import { Cutscene } from './Cutscene.js';

const LEVEL = 'week6';
const FONT = 'Pixel Arial 11 Bold';
const TEXT_SIZE = 32;
const TYPE_DELAY = 0.05;
const ORIGIN = { x: WIDTH / 2, y: 360 };

const dataPath = (folder, id) => Paths.data(`dialogue/${folder}/${id}.json`);

const readColor = (value) => ({ color: parseInt(value.slice(3), 16), alpha: parseInt(value.slice(1, 3), 16) / 255 });

function animated(data, x, y) {
  const sprite = new Sprite(x, y).setSheet(Assets.get(`frames:${Paths.image(data.assetPath, LEVEL)}`));
  for (const animation of data.animations) sprite.animation.addData(animation, sprite.sheet);
  sprite.smooth = !data.isPixel;
  return sprite;
}

class Box {
  constructor(data) {
    this.data = data;
    this.x = ORIGIN.x + data.offsets[0];
    this.y = ORIGIN.y + data.offsets[1];
    this.sprite = animated(data, this.x, this.y);
    this.sprite.setScale(data.scale);
    this.sprite.updateHitbox();
    const { offsets, color, shadowColor, shadowWidth } = data.text;
    this.text = new Text(this.x + offsets[0], this.y + offsets[1], '', TEXT_SIZE, { font: FONT, color, shadow: shadowWidth ? shadowColor : null });
    this.sprite.animation.onFinish = (name) => {
      if (name === 'sentenceEnd') this.play('idle');
      if (name === 'click') this.play('speaking');
    };
  }

  play(name) {
    const { animation } = this.sprite;
    animation.play(animation.has(name) ? name : 'idle');
  }
}

export class Dialogue extends Cutscene {
  constructor(play, id, { censored = false } = {}) {
    super(play);
    this.id = censored && !Save.options.naughtyness ? `${id}-censored` : id;
    this.label = 'Dialogue';
    this.restartable = true;
    this.running = false;
    this.alpha = 1;
    this.backdrop = { color: 0, alpha: 0 };
  }

  async load() {
    this.data = await Assets.json(dataPath('conversations', this.id));
    const ids = (key) => [...new Set(this.data.dialogue.map((entry) => entry[key]))];
    const read = async (folder, key) => new Map(await Promise.all(ids(key).map(async (id) => {
      const data = await Assets.json(dataPath(folder, id));
      await Frames.sparrow(Paths.image(data.assetPath, LEVEL));
      return [id, data];
    })));
    const { asset } = this.data.music;
    [this.speakers, this.boxes] = await Promise.all([
      read('speakers', 'speaker'),
      read('boxes', 'box'),
      asset ? Assets.sound(Paths.music(`${LEVEL}:${asset}`)) : null,
      Assets.custom(`font:${FONT}`, () => Assets.font(FONT, 'fonts/pixel.otf').then(() => true), true),
      SoundEffects.preload(['pixelText', 'textboxClick'], LEVEL)
    ]);
  }

  start() {
    this.talk();
  }

  talk() {
    const { type, color, fadeTime } = this.data.backdrop;
    this.running = true;
    this.alpha = 1;
    this.entry = 0;
    this.line = 0;
    this.speaker = this.speakerId = this.box = this.boxId = null;
    this.startMusic();
    if (type === 'solid') {
      const target = readColor(color);
      this.backdrop = { color: target.color, alpha: 0 };
      this.tweens.tween(this.backdrop, { alpha: target.alpha }, fadeTime, { ease: stepped(10) });
    }
    this.open();
  }

  startMusic() {
    const { asset, fadeTime, looped } = this.data.music;
    if (!asset) return;
    this.track = this.music(`${LEVEL}:${asset}`, { volume: 0, looped });
    this.tweens.tween(this.track, { volume: 1 }, fadeTime);
  }

  stopMusic() {
    if (!this.track) return;
    this.tweens.cancel(this.track);
    this.stopSound(this.track);
    this.track = null;
  }

  get current() {
    return this.data.dialogue[this.entry];
  }

  open() {
    const { box, boxAnimation } = this.current;
    if (this.boxId !== box) {
      this.boxId = box;
      this.box = new Box(this.boxes.get(box));
    }
    this.box.play(boxAnimation);
    this.state = 'opening';
  }

  showSpeaker() {
    const { speaker, speakerAnimation } = this.current;
    if (this.speakerId !== speaker) {
      this.speakerId = speaker;
      const data = this.speakers.get(speaker);
      this.speaker = animated(data, 0, 0);
      this.speaker.screenCenter();
      this.speaker.home = { x: this.speaker.x + data.offsets[0], y: this.speaker.y + data.offsets[1] };
      this.speaker.data = data;
      this.speaker.setScale(data.scale);
      this.speaker.updateHitbox();
      this.speakerChanged(speaker);
    }
    const { home, data } = this.speaker;
    const [x, y] = data.animations.find(({ name }) => name === speakerAnimation)?.offsets ?? [0, 0];
    Object.assign(this.speaker, { x: home.x + x, y: home.y + y });
    this.speaker.animation.play(speakerAnimation);
  }

  speakerChanged(id) {
    if (this.id !== 'senpai-pico') return;
    if (id === 'senpai-bwuh') this.stopMusic();
    else if (id === 'senpai' && !this.track) this.startMusic();
  }

  type(prefix) {
    const { text } = this.box;
    this.full = text.wrap(prefix + this.current.text[this.line], this.box.data.text.width - 4);
    this.typed = prefix.length;
    this.typeTime = 0;
    this.state = 'speaking';
  }

  complete() {
    this.typed = this.full.length;
    this.box.text.text = this.full;
    this.box.play('sentenceEnd');
    this.state = 'idle';
  }

  advance() {
    if (!this.running) return;
    if (this.state === 'speaking') {
      this.complete();
      return;
    }
    if (this.state !== 'idle') return;
    this.sound('textboxClick', 0.6, LEVEL);
    this.line++;
    if (this.line < this.current.text.length) {
      this.box.play('speaking');
      this.type(this.full.replaceAll('\n', ' '));
      return;
    }
    this.line = 0;
    if (this.entry + 1 >= this.data.dialogue.length) {
      this.leave();
      return;
    }
    this.entry++;
    this.open();
  }

  leave() {
    if (this.state === 'ending') return;
    const { fadeTime = 0 } = this.data.outro;
    this.state = 'ending';
    this.box.text.text = '';
    this.box.play('exit');
    if (this.track) {
      this.tweens.cancel(this.track);
      this.tweens.tween(this.track, { volume: 0 }, fadeTime);
    }
    this.tweens.tween(this, { alpha: 0 }, fadeTime, { ease: stepped(8), onComplete: () => this.end() });
  }

  skip() {
    if (this.running) this.leave();
    else this.end();
  }

  restart() {
    this.tweens.clear();
    this.stopMusic();
    this.overlay.alpha = 0;
    this.talk();
  }

  clean() {
    this.stopMusic();
    this.running = false;
    this.overlay.alpha = 0;
  }

  step(elapsed) {
    if (!this.running) return;
    this.box.sprite.update(elapsed);
    this.speaker?.update(elapsed);
    const { animation } = this.box.sprite;
    if (this.state === 'opening' && (animation.finished || animation.name !== 'enter')) {
      this.showSpeaker();
      this.box.text.text = '';
      this.type('');
    }
    if (this.state !== 'speaking') return;
    this.typeTime += elapsed;
    while (this.typeTime >= TYPE_DELAY && this.typed < this.full.length) {
      this.typeTime -= TYPE_DELAY;
      this.typed++;
      this.sound('pixelText', 0.6, LEVEL);
    }
    this.box.text.text = this.full.slice(0, this.typed);
    if (this.typed >= this.full.length) this.complete();
  }

  paint(renderer) {
    if (!this.running) return;
    renderer.fill(this.backdrop.color, this.backdrop.alpha * this.alpha);
    for (const member of [this.speaker, this.box.sprite, this.box.text]) {
      if (!member) continue;
      member.alpha = this.alpha;
      member.draw(renderer, this.camera);
    }
  }
}

export class SenpaiIntro extends Dialogue {
  start() {
    this.overlay.alpha = 1;
    this.fade(0, 2, { startDelay: 0.25, ease: stepped(12), onComplete: () => this.talk() });
  }
}

export class RosesIntro extends Dialogue {
  async load() {
    await Promise.all([super.load(), SoundEffects.preload(['ANGRY_TEXT_BOX'])]);
  }

  start() {
    this.sound('ANGRY_TEXT_BOX');
    this.talk();
  }
}

const CRAZY = 'weeb/senpaiCrazy';
const RED = 0xff1b31;

export class ThornsIntro extends Dialogue {
  async load() {
    await Promise.all([super.load(), Frames.sparrow(Paths.image(CRAZY, LEVEL)), SoundEffects.preload(['Senpai_Dies'], LEVEL)]);
  }

  start() {
    const senpai = new Sprite().setSheet(Assets.get(`frames:${Paths.image(CRAZY, LEVEL)}`));
    senpai.animation.addByPrefix('idle', 'Senpai Pre Explosion instance 1');
    senpai.animation.play('idle');
    senpai.animation.pause();
    senpai.setScale(6);
    senpai.smooth = false;
    senpai.updateHitbox();
    senpai.screenCenter();
    senpai.x += senpai.width / 5;
    senpai.alpha = 0;
    this.senpai = senpai;
    this.red = true;
    this.play.hudHidden = true;
    this.overlay = { color: 0xffffff, alpha: 0 };
    for (let index = 1; index <= 7; index++) this.at(0.3 * index, () => (senpai.alpha = Math.min(1, index * 0.15)));
    this.at(2.1, () => {
      senpai.animation.play('idle', true);
      const voice = this.sound('Senpai_Dies', 1, LEVEL);
      const length = voice ? voice.length / 1000 : 0;
      this.at(3.2, () => this.fade(1, 1.4, { ease: stepped(8) }));
      this.at(4.6, () => {
        this.senpai = null;
        this.red = false;
        this.overlay.color = 0x000000;
        this.white = 1;
        this.tweens.tween(this, { white: 0 }, 0.8, { ease: stepped(8) });
      });
      this.at(Math.max(length, 5.5), () => {
        this.fade(0, 1.4, { ease: stepped(6) });
        this.at(1.6, () => this.talk());
      });
    });
  }

  skip() {
    if (!this.running) this.play.hudHidden = false;
    this.senpai = null;
    this.red = false;
    super.skip();
  }

  restart() {
    this.senpai = null;
    this.red = false;
    super.restart();
  }

  talk() {
    this.play.hudHidden = false;
    super.talk();
  }

  step(elapsed) {
    this.senpai?.update(elapsed);
    super.step(elapsed);
  }

  paint(renderer) {
    if (this.red) renderer.fill(RED, 1);
    this.senpai?.draw(renderer, this.camera);
    super.paint(renderer);
  }

  draw(renderer) {
    super.draw(renderer);
    if (this.white > 0) renderer.fill(0xffffff, this.white);
  }
}
