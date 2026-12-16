import { Paths, Assets } from '../engine/Assets.js';
import { Frames } from '../engine/Frames.js';
import { Input } from '../engine/Input.js';
import { smoothLerp } from '../engine/MathUtil.js';
import { Sound, SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { TweenManager } from '../engine/Tween.js';
import { deathStyle, pickQuote } from './Deaths.js';

const END = 'gameOverEnd';

const musicPath = (name, suffix) => Paths.music(`gameplay/gameover/${name}${suffix}`);

export class GameOver {
  constructor(play) {
    this.play = play;
    this.tweens = new TweenManager();
    this.style = deathStyle(play);
    this.ending = false;
    this.canConfirm = false;
    this.started = false;
    this.music = null;
    this.time = 0;
  }

  static load(style) {
    const sounds = [`gameplay/gameover/fnf_loss_sfx${style.sound}`, style.loopSound].filter(Boolean);
    return Promise.all([
      SoundEffects.preload(sounds, style.level),
      ...['gameOver', END].map((name) => Assets.sound(musicPath(name, style.music))),
      style.start ? Assets.sound(Paths.music(style.start)) : null,
      style.toss ? Frames.sparrow(Paths.image(style.toss.image)) : null
    ]);
  }

  async load() {
    if (!this.style.quote) return;
    this.quote = pickQuote(this.style.quote);
    SoundEffects.preload([this.quote], 'week7').catch(() => {});
  }

  create() {
    const { play } = this;
    const { bf, camera } = play;
    bf.locked = false;
    bf.isDead = true;
    bf.alpha = 1;
    play.tweens.cancel(bf);
    bf.x = bf.original.x;
    bf.y = bf.original.y;
    const death = bf.data.death ?? {};
    const offsets = death.cameraOffsets ?? [0, 0];
    this.target = {
      x: bf.focus.x - bf.cameraOffsets[0] - bf.stageCameraOffsets[0] + offsets[0],
      y: bf.focus.y - bf.cameraOffsets[1] - bf.stageCameraOffsets[1] + offsets[1]
    };
    play.followTween?.cancel();
    camera.follow(this.target, 0.02);
    this.zoom = play.stage.zoom * (death.cameraZoom ?? 1);
    bf.visible = true;
    if (this.style.offset) {
      this.target.x += this.style.offset[0];
      this.target.y += this.style.offset[1];
    }
    bf.playAnimation(`firstDeath${this.style.animation ?? ''}`, true);
    this.throwKnife();
    SoundEffects.play(`gameplay/gameover/fnf_loss_sfx${this.style.sound}`, 1, this.style.level);
    this.tweens.timer(0.5, () => (this.canConfirm = true));
  }

  throwKnife() {
    const { toss } = this.style;
    const { gf } = this.play;
    if (!toss || !gf) return;
    const knife = new Sprite(gf.original.x + toss.offset[0], gf.original.y + toss.offset[1]);
    knife.setSheet(Assets.get(`frames:${Paths.image(toss.image)}`));
    knife.animation.addByPrefix('throw', toss.prefix);
    knife.animation.onFinish = () => (this.knife = null);
    knife.animation.play('throw');
    if (toss.scale) {
      knife.x += gf.globalOffsets[0] * toss.scale;
      knife.y += gf.globalOffsets[1] * toss.scale;
      knife.setScale(toss.scale);
      knife.smooth = false;
    }
    this.knife = knife;
  }

  playMusic(path, volume, looped) {
    this.music?.destroy();
    this.music = new Sound(Assets.get(path), { volume, looped });
    this.music.play(0);
  }

  loop() {
    const { bf } = this.play;
    this.started = true;
    const path = this.quote && Paths.sound(this.quote, 'week7');
    const hasQuote = path && Assets.get(path);
    const track = musicPath('gameOver', this.style.music);
    if (this.style.start) {
      this.playMusic(Paths.music(this.style.start), 1, false);
      this.music.onComplete = () => !this.ending && this.playMusic(track, 1, true);
    } else {
      this.playMusic(track, hasQuote ? 0.2 : 1, true);
    }
    if (this.style.loopSound) {
      this.loopSound = new Sound(Assets.get(Paths.sound(this.style.loopSound, this.style.level)), { looped: true });
      this.loopSound.play(0);
    }
    bf.playAnimation(`deathLoop${this.style.animation ?? ''}`, true);
    if (!hasQuote) return;
    this.voice = SoundEffects.play(this.quote, 1, 'week7');
    this.voice.onComplete = () => {
      if (!this.ending && this.music) this.tweens.tween(this.music, { volume: 1 }, 4);
    };
  }

  get introDone() {
    const { animation } = this.play.bf;
    if (!animation.name.startsWith('firstDeath')) return false;
    if (this.style.time) return this.time >= this.style.time;
    return animation.finished || (this.style.frame != null && animation.frame >= this.style.frame);
  }

  confirm() {
    this.ending = true;
    this.voice?.destroy();
    this.loopSound?.destroy();
    this.playMusic(musicPath(END, this.style.music), 1, false);
    this.play.bf.playAnimation(`deathConfirm${this.style.animation ?? ''}`, true);
    this.tweens.timer(0.7, () => {
      this.play.camera.fade(0x000000, 2, false, () => {
        this.play.restart();
        this.play.camera.fade(0x000000, 1, true);
      });
    });
  }

  update(elapsed) {
    const { play } = this;
    const { bf, camera } = play;
    this.tweens.update(elapsed);
    this.time += elapsed;
    bf.update(elapsed);
    this.knife?.update(elapsed);
    camera.zoom = smoothLerp(camera.zoom, this.zoom, elapsed, 0.5);
    camera.update(elapsed);
    if (!this.ending && !this.started && this.introDone) this.loop();
    if (this.ending) return;
    if (Input.justPressed('back')) {
      this.ending = true;
      play.exit();
    } else if (this.canConfirm && (Input.justPressed('accept') || Input.taps.length)) {
      this.confirm();
    }
  }

  draw(renderer) {
    renderer.fill(0x000000, 1);
    this.knife?.draw(renderer, this.play.camera);
    this.play.bf.draw(renderer, this.play.camera);
    this.play.camera.drawCover(renderer);
  }

  destroy() {
    this.tweens.clear();
    this.music?.destroy();
    this.voice?.destroy();
    this.loopSound?.destroy();
  }
}
