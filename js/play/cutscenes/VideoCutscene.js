import { Save } from '../../data/Save.js';
import { Ease } from '../../engine/Ease.js';
import { Video } from '../../engine/Video.js';
import { Cutscene } from './Cutscene.js';

const CLOSE_TIME = 0.5;
const VIDEOS = {
  ugh: 'ughCutscene.mkv',
  guns: 'gunsCutscene.mkv',
  stress: 'stressCutscene.mkv',
  'stress-pico': 'stressPicoCutscene.mkv',
  darnell: 'darnellCutscene.mp4',
  '2hot': '2hotCutscene.mp4',
  blazin: 'blazinCutscene.mp4'
};
const CENSORED = ['stress', 'stress-pico', 'darnell'];

export function videoPath(name) {
  const file = VIDEOS[name];
  if (!file) return null;
  const censored = !Save.options.naughtyness && CENSORED.includes(name);
  return `videos/videos/${censored ? file.replace('.', '-censored.') : file}`;
}

export class VideoCutscene extends Cutscene {
  constructor(play, name, { ending = false } = {}) {
    super(play);
    this.name = name;
    this.ending = ending;
    this.restartable = true;
    this.showing = true;
    this.closing = false;
    this.video = null;
  }

  async load() {
    this.video = await Video.load(videoPath(this.name));
    return Boolean(this.video);
  }

  start() {
    this.play.hudHidden = true;
    this.video.play(() => this.close());
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    this.restartable = false;
    if (this.video) {
      this.video.playing = false;
      this.video.pause();
    }
    if (this.ending) {
      this.overlay.alpha = 1;
      this.end();
      return;
    }
    this.afterVideo();
  }

  afterVideo() {
    this.play.hudHidden = false;
    this.overlay.alpha = 1;
    this.fade(0, CLOSE_TIME, { ease: Ease.quadInOut, onComplete: () => this.end() });
  }

  skip() {
    this.close();
  }

  restart() {
    this.video?.restart();
  }

  pause() {
    this.video?.pause();
  }

  resume() {
    this.video?.resume();
  }

  paint(renderer) {
    if (this.closing || !this.showing) return;
    renderer.fill(0x000000, 1);
    this.video?.draw(renderer, this.camera);
  }

  destroy() {
    super.destroy();
    this.video?.destroy();
    this.video = null;
  }
}
