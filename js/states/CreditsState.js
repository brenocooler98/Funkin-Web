import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from '../engine/Assets.js';
import { Game } from '../engine/Game.js';
import { Input } from '../engine/Input.js';
import { SoundEffects } from '../engine/Sound.js';
import { Sprite } from '../engine/Sprite.js';
import { Text } from '../engine/Text.js';
import { BackButton } from './BackButton.js';
import { MenuState } from './MenuState.js';

const BACKGROUND = 'preload/images/menuDesat.png';

const LINES = [
  ['Friday Night Funkin\'', 48],
  ['Created by The Funkin\' Crew Inc.', 28],
  ['', 28],
  ['ninjamuffin99', 32],
  ['PhantomArcade', 32],
  ['Kawai Sprite', 32],
  ['evilsk8r', 32],
  ['', 28],
  ['Play the original game', 28],
  ['funkin.me', 32],
  ['', 28],
  ['Funkin Web', 48],
  ['Unofficial fan engine by Breno', 28],
  ['', 28],
  ['Art, music and charts belong to The Funkin\' Crew Inc.', 22],
  ['and are loaded from their official repository', 22]
];

export class CreditsState extends MenuState {
  load() {
    return Promise.all([Assets.image(BACKGROUND, true), BackButton.load()]);
  }

  create() {
    const background = this.add(Sprite.from(BACKGROUND));
    background.setGraphicSize(WIDTH * 1.1);
    background.updateHitbox();
    background.screenCenter();
    background.color = 0x3a2a5c;
    let y = 0;
    this.lines = LINES.map(([line, size]) => {
      const text = this.add(new Text(WIDTH / 2, HEIGHT + y, line, size, { align: 'center', border: '#000000' }));
      y += size + 14;
      return text;
    });
    this.length = y;
    this.back = this.add(new BackButton());
    this.playMenuMusic();
  }

  async leave() {
    this.leaving = true;
    SoundEffects.play('cancelMenu', 0.7);
    const { MainMenuState } = await import('./MainMenuState.js');
    Game.switchState(new MainMenuState());
  }

  update(elapsed) {
    super.update(elapsed);
    const speed = Input.isHeld('accept') || Input.pointers.size ? 260 : 60;
    for (const line of this.lines) line.y -= speed * elapsed;
    if (this.lines[0].y < -this.length) this.lines.reduce((y, line) => {
      line.y = y;
      return y + line.size + 14;
    }, HEIGHT);
    if (!this.leaving && this.back.pressed) this.leave();
  }
}
