import { Assets, Paths } from '../../engine/Assets.js';
import { Conductor } from '../../engine/Conductor.js';
import { Ease } from '../../engine/Ease.js';
import { Frames } from '../../engine/Frames.js';
import { randomInt } from '../../engine/MathUtil.js';
import { SoundEffects } from '../../engine/Sound.js';
import { Sprite } from '../../engine/Sprite.js';
import { Cutscene } from './Cutscene.js';
import { VideoCutscene } from './VideoCutscene.js';

const MUSIC = 'weekend1:darnellCanCutscene';
const MUSIC_BPM = 168;
const CAN = 'weekend1:wked1_cutscene_1_can';
const SHOT_CAN = 'weekend1:spraycanAtlas';
const EXPLOSION = 'weekend1:SpraypaintExplosion';
const SHOTS = ['shot1', 'shot2', 'shot3', 'shot4'];
const SOUNDS = ['Darnell_Lighter', 'Gun_Prep', 'Kick_Can_UP', 'Kick_Can_FORWARD', 'cutscene/darnell_laugh', 'cutscene/nene_laugh', ...SHOTS];
const START = 2;

export class DarnellIntro extends VideoCutscene {
  async load() {
    const [loaded] = await Promise.all([
      super.load().catch(() => false),
      Assets.sound(Paths.music(MUSIC)),
      Assets.json(Paths.music(MUSIC).replace(/\.\w+$/, '-metadata.json')).then((data) => (this.timeChanges = data.timeChanges)).catch(() => {}),
      Frames.sparrow(Paths.image(CAN)),
      Frames.sparrow(Paths.image(EXPLOSION)),
      Cutscene.loadAtlases(SHOT_CAN),
      SoundEffects.preload(SOUNDS, 'weekend1')
    ]);
    this.hasVideo = loaded;
  }

  start() {
    if (this.hasVideo) super.start();
    else this.close();
  }

  pause() {
    if (!this.closing) super.pause();
  }

  resume() {
    if (!this.closing) super.resume();
  }

  afterVideo() {
    const { play } = this;
    const { bf, dad, gf, stage } = play;
    const pile = stage.props.get('spraycanPile');
    const pico = { ...bf.focus };
    const darnell = { ...dad.focus };
    const shot = (key, volume = 1) => this.sound(key, volume, 'weekend1');
    play.hudHidden = true;
    this.overlay.alpha = 1;
    this.conductor = new Conductor();
    this.conductor.map(this.timeChanges ?? [{ t: 0, bpm: MUSIC_BPM }]);
    this.conductor.onBeat = () => {
      if (dad.animation.finished && dad.animation.name !== 'lightCan') dad.dance(true);
      if (gf.animation.finished) gf.dance(true);
    };
    this.can = new Sprite(pile.x + 30, pile.y - 320).setSheet(Assets.get(`frames:${Paths.image(CAN)}`));
    this.can.animation.addByPrefix('forward', 'can kick quick0');
    this.can.animation.addByPrefix('up', 'can kicked up0');
    this.can.visible = false;
    this.place(this.can, pile.zIndex - 1);
    this.shotCan = this.atlas(SHOT_CAN, pile.x - 10, pile.y - 550, ['Can Shot']);
    this.shotCan.visible = false;
    this.place(this.shotCan, 300);
    this.act(bf, 'intro1');
    this.look(pico.x + 250, pico.y);
    this.zoom(1.3);
    this.at(0.7, () => {
      this.track = this.music(MUSIC, { looped: true });
      this.fade(0, 2, { startDelay: 0.3 });
    });
    this.at(START, () => {
      this.look(darnell.x + 100, darnell.y, 2.5, Ease.quadInOut);
      this.zoom(0.66, 2.5, Ease.quadInOut);
    });
    this.at(START + 3, () => {
      this.act(dad, 'lightCan');
      shot('Darnell_Lighter');
    });
    this.at(START + 4, () => {
      this.act(bf, 'cock');
      this.look(darnell.x + 180, darnell.y, 0.4, Ease.backOut);
      shot('Gun_Prep');
    });
    this.at(START + 4.4, () => {
      this.act(dad, 'kickCan');
      shot('Kick_Can_UP');
      this.can.visible = true;
      this.can.animation.play('up', true);
    });
    this.at(START + 4.9, () => {
      this.act(dad, 'kneeCan');
      shot('Kick_Can_FORWARD');
      this.can.animation.play('forward', true);
    });
    this.at(START + 5.1, () => {
      this.act(bf, 'intro2');
      shot(SHOTS[randomInt(0, SHOTS.length - 1)]);
      this.look(darnell.x + 100, darnell.y, 1, Ease.quadInOut);
      this.can.visible = false;
      this.shotCan.visible = true;
      this.shotCan.animation.onFrame = (_, frame) => frame === 3 && this.explode();
      this.shotCan.animation.onFinish = () => (this.shotCan.visible = false);
      this.shotCan.animation.play('Can Shot', true);
      this.at(1 / 24, () => stage.script.darken?.());
    });
    this.at(START + 5.9, () => {
      this.act(dad, 'laughCutscene');
      shot('cutscene/darnell_laugh', 0.6);
    });
    this.at(START + 6.2, () => {
      this.act(gf, 'laughCutscene');
      shot('cutscene/nene_laugh', 0.6);
    });
    this.at(START + 8, () => this.end());
  }

  explode() {
    this.blast = new Sprite(this.shotCan.x + 150, this.shotCan.y - 250).setSheet(Assets.get(`frames:${Paths.image(EXPLOSION)}`));
    this.blast.animation.addByPrefix('idle', 'Explosion 1 movie0');
    this.blast.animation.onFinish = () => (this.blast.visible = false);
    this.blast.animation.play('idle');
    this.place(this.blast, 5000);
  }

  step() {
    if (this.track?.playing) this.conductor.update(this.track.time);
  }

  skip() {
    if (!this.closing) super.skip();
    else this.end();
  }

  clean() {
    const { play } = this;
    this.stopSound(this.track);
    this.remove(this.can, this.shotCan, this.blast);
    play.hudHidden = false;
    this.fade(0, 0);
    this.overlay.alpha = 0;
    this.zoom(play.stage.zoom, 2, Ease.sineInOut);
    this.look(play.dad.focus.x + 180, play.dad.focus.y, 2, Ease.sineInOut);
    play.bf.locked = false;
  }
}

const HOT_BPM = 86.5;
const VIDEO_REVEAL = 6;

export class TwoHotOutro extends VideoCutscene {
  constructor(play) {
    super(play, '2hot', { ending: true });
    this.showing = false;
    this.restartable = false;
  }

  async load() {
    this.hasVideo = await super.load().catch(() => false);
  }

  start() {
    const { play } = this;
    const { bf, dad, gf } = play;
    play.hudHidden = true;
    if (this.hasVideo) super.start();
    bf.danceEvery = dad.danceEvery = 0;
    gf.hasDanced = false;
    gf.dance(true);
    this.conductor = new Conductor();
    this.conductor.map([{ t: 0, bpm: HOT_BPM }]);
    this.conductor.onBeat = () => gf.animation.finished && gf.dance(true);
    this.at(1, () => {
      this.look(1539, 833.5, 2, Ease.quadInOut);
      this.zoom(0.69, 2, Ease.quadInOut);
    });
    this.at(2, () => this.act(bf, 'intro1'));
    this.at(2.5, () => this.act(dad, 'pissed'));
    this.at(VIDEO_REVEAL, () => (this.hasVideo ? (this.showing = true) : this.close()));
  }

  step(elapsed) {
    this.conductor.update(this.conductor.songPosition + elapsed * 1000);
  }
}
