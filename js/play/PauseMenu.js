import { HEIGHT, WIDTH } from '../config.js';
import { Assets, Paths } from '../engine/Assets.js';
import { Camera } from '../engine/Camera.js';
import { Ease } from '../engine/Ease.js';
import { Input } from '../engine/Input.js';
import { titleCase, wrap } from '../engine/MathUtil.js';
import { Sound, SoundEffects } from '../engine/Sound.js';
import { AtlasText, Text } from '../engine/Text.js';
import { TweenManager } from '../engine/Tween.js';
import { deathStyle } from './Deaths.js';

export class PauseMenu {
  constructor(play) {
    this.play = play;
    this.camera = new Camera();
    this.tweens = new TweenManager();
    this.background = { alpha: 0 };
    this.selected = 0;
    this.closed = false;
  }

  async load() {}

  create() {
    const { play } = this;
    const { metadata } = play;
    this.lines = [metadata.songName, `Artist: ${metadata.artist}`, `Difficulty: ${titleCase(play.difficulty)}`, `${play.deaths} Blue Balls`, 'PRACTICE MODE'].map((line, index) => {
      const text = new Text(WIDTH - 20, 15 + index * 32, line, 32, { align: 'right' });
      text.alpha = 0;
      this.tweens.tween(text, { alpha: 1, y: text.y + 5 }, 1.8, { ease: Ease.quartOut, startDelay: 0.1 * (index + 1) });
      return text;
    });
    this.tweens.tween(this.background, { alpha: 0.6 }, 0.8, { ease: Ease.quartOut });
    this.showMain();
    this.startMusic();
  }

  async startMusic() {
    const pixel = this.play.metadata.playData.noteStyle === 'pixel';
    const path = Paths.music(pixel ? 'week6:breakfast-pixel' : (deathStyle(this.play).pause ?? 'breakfast')) ?? Paths.music('breakfast');
    if (!path) return;
    const buffer = await Assets.sound(path);
    if (this.closed) return;
    this.music = new Sound(buffer, { volume: 0, looped: true });
    this.music.play(Math.random() * this.music.length * 0.5);
  }

  showCutscene() {
    const { play } = this;
    const { cutscene } = play;
    const leave = (action) => () => {
      play.resume();
      action();
    };
    this.setEntries([
      { text: 'Resume', action: () => play.resume() },
      { text: `Skip ${cutscene.label}`, action: leave(() => cutscene.skip()) },
      cutscene.restartable ? { text: `Restart ${cutscene.label}`, action: leave(() => cutscene.restart()) } : null,
      { text: 'Exit to Menu', action: () => play.exit() }
    ].filter(Boolean));
  }

  showMain() {
    const { play } = this;
    if (play.cutscene) {
      this.showCutscene();
      return;
    }
    this.setEntries([
      { text: 'Resume', action: () => play.resume() },
      { text: 'Restart Song', action: () => play.restart() },
      { text: 'Change Difficulty', action: () => this.showDifficulties() },
      play.practice ? null : { text: 'Enable Practice Mode', action: () => this.enablePractice() },
      { text: 'Exit to Menu', action: () => play.exit() }
    ].filter(Boolean));
  }

  showDifficulties() {
    const available = this.play.song.difficulties;
    const entries = available.map(({ id }) => ({ text: titleCase(id), action: () => this.play.changeDifficulty(id) }));
    this.setEntries([...entries, { text: 'Back', action: () => this.showMain() }]);
  }

  enablePractice() {
    this.play.practice = true;
    this.play.practiceUsed = true;
    this.showMain();
  }

  setEntries(entries) {
    this.entries = entries.map((entry, index) => ({ ...entry, sprite: new AtlasText(0, 70 * index + 30, entry.text) }));
    this.selected = 0;
    this.select(0);
  }

  select(change) {
    if (change) SoundEffects.play('scrollMenu', 0.4);
    this.selected = wrap(this.selected + change, this.entries.length);
    this.entries.forEach(({ sprite }, index) => {
      const distance = index - this.selected;
      sprite.alpha = distance === 0 ? 1 : 0.6;
      this.tweens.cancel(sprite);
      this.tweens.tween(sprite, { x: distance * 26 + 90, y: distance * 156 + HEIGHT * 0.48 }, 0.33, { ease: Ease.quartOut });
    });
  }

  update(elapsed) {
    this.tweens.update(elapsed);
    if (this.music && this.music.volume < 0.75) this.music.volume = Math.min(0.75, this.music.volume + 0.15 * elapsed);
    this.lines[4].visible = this.play.practice;
    for (const entry of this.entries) entry.sprite.update(elapsed);
    const change = Input.vertical();
    if (change) this.select(change);
    if (Input.justPressed('accept')) {
      this.entries[this.selected].action();
      return;
    }
    if (Input.justPressed('back')) {
      this.play.resume();
      return;
    }
    const tapped = this.entries.findIndex((entry) => Input.tapped(entry.sprite));
    if (tapped < 0) return;
    if (tapped === this.selected) this.entries[tapped].action();
    else this.select(tapped - this.selected);
  }

  draw(renderer) {
    renderer.fill(0x000000, this.background.alpha);
    for (const line of this.lines) line.draw(renderer, this.camera);
    for (const entry of this.entries) entry.sprite.draw(renderer, this.camera);
  }

  destroy() {
    this.closed = true;
    this.music?.destroy();
    this.tweens.clear();
  }
}
