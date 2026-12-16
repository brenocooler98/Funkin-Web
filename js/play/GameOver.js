import { Save } from '../data/Save.js';
import { Paths, Assets } from '../engine/Assets.js';
import { Input } from '../engine/Input.js';
import { randomInt, smoothLerp } from '../engine/MathUtil.js';
import { Sound, SoundEffects } from '../engine/Sound.js';
import { TweenManager } from '../engine/Tween.js';

const CENSORED_QUOTES = [1, 3, 8, 13, 17, 21];

const suffixOf = (pixel) => (pixel ? '-pixel' : '');

export class GameOver {
  constructor(play) {
    this.play = play;
    this.tweens = new TweenManager();
    this.suffix = suffixOf(play.metadata.playData.noteStyle === 'pixel');
    this.ending = false;
    this.canConfirm = false;
    this.music = null;
  }

  static preload(pixel) {
    const suffix = suffixOf(pixel);
    return Promise.all([
      SoundEffects.preload([`gameplay/gameover/fnf_loss_sfx${suffix}`]),
      ...['gameOver', 'gameOverEnd'].map((name) => Assets.sound(Paths.music(`gameplay/gameover/${name}${suffix}`)))
    ]);
  }

  async load() {
    if (this.play.bf.id !== 'bf-holding-gf') return;
    let line = randomInt(1, 25);
    while (!Save.options.naughtyness && CENSORED_QUOTES.includes(line)) line = randomInt(1, 25);
    this.quote = `jeffGameover/jeffGameover-${line}`;
    SoundEffects.preload([this.quote], 'week7');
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
    bf.playAnimation('firstDeath', true);
    SoundEffects.play(`gameplay/gameover/fnf_loss_sfx${this.suffix}`);
    this.tweens.timer(0.5, () => (this.canConfirm = true));
  }

  startMusic(name, volume, looped) {
    this.music?.destroy();
    this.music = new Sound(Assets.get(Paths.music(`gameplay/gameover/${name}${this.suffix}`)), { volume, looped });
    this.music.play(0);
  }

  loop() {
    const { bf } = this.play;
    const quote = this.quote && Paths.sound(this.quote, 'week7');
    const hasQuote = quote && Assets.get(quote);
    this.startMusic('gameOver', hasQuote ? 0.2 : 1, true);
    bf.playAnimation('deathLoop');
    if (!hasQuote) return;
    this.voice = SoundEffects.play(this.quote, 1, 'week7');
    this.voice.onComplete = () => {
      if (!this.ending) this.tweens.tween(this.music, { volume: 1 }, 4);
    };
  }

  confirm() {
    this.ending = true;
    this.voice?.destroy();
    this.startMusic('gameOverEnd', 1, false);
    this.play.bf.playAnimation('deathConfirm', true);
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
    bf.update(elapsed);
    camera.zoom = smoothLerp(camera.zoom, this.zoom, elapsed, 0.5);
    camera.update(elapsed);
    if (!this.ending && !this.music && bf.animation.name === 'firstDeath' && bf.animation.finished) this.loop();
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
    this.play.bf.draw(renderer, this.play.camera);
    this.play.camera.drawCover(renderer);
  }

  destroy() {
    this.tweens.clear();
    this.music?.destroy();
    this.voice?.destroy();
  }
}
