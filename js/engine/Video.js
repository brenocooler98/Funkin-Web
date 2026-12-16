import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Assets } from './Assets.js';
import { readSubtitles } from './Matroska.js';
import { multiply } from './Matrix.js';
import { connectElement } from './Sound.js';
import { Subtitles } from './Subtitles.js';

const READY_LIMIT = 15000;
const TYPES = { mp4: 'video/mp4', mkv: 'video/x-matroska' };

function ready(element) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      element.onloadeddata = element.onerror = null;
      resolve(element.videoWidth > 0);
    };
    const timer = setTimeout(done, READY_LIMIT);
    element.onloadeddata = done;
    element.onerror = done;
  });
}

export class Video {
  constructor(element, url, subtitles) {
    this.element = element;
    this.url = url;
    this.subtitles = subtitles;
    this.onEnd = null;
    this.playing = false;
    element.onended = () => this.finish();
  }

  static async load(path) {
    if (!Assets.exists(path)) return null;
    const data = await Assets.bytes(path);
    const extension = path.split('.').pop();
    const url = URL.createObjectURL(new Blob([data], { type: TYPES[extension] }));
    const element = document.createElement('video');
    element.playsInline = true;
    element.preload = 'auto';
    element.src = url;
    element.load();
    if (!(await ready(element))) {
      URL.revokeObjectURL(url);
      return null;
    }
    const subtitles = extension === 'mkv' ? new Subtitles(readSubtitles(data)) : null;
    connectElement(element);
    return new Video(element, url, subtitles);
  }

  play(onEnd = this.onEnd) {
    this.onEnd = onEnd;
    this.playing = true;
    this.element.onerror = () => this.finish();
    this.element.play().catch((error) => error.name !== 'AbortError' && this.finish());
  }

  finish() {
    if (!this.playing) return;
    this.playing = false;
    this.element.pause();
    this.onEnd?.();
  }

  pause() {
    this.element.pause();
  }

  resume() {
    if (this.playing) this.play();
  }

  restart() {
    this.element.currentTime = 0;
  }

  draw(renderer, camera) {
    const { videoWidth, videoHeight, currentTime, readyState } = this.element;
    if (readyState >= 2) {
      const scale = Math.min(WIDTH / videoWidth, HEIGHT / videoHeight);
      renderer.drawVideo(this.element, multiply(camera.matrix, [scale, 0, 0, scale, (WIDTH - videoWidth * scale) / 2, (HEIGHT - videoHeight * scale) / 2]));
    }
    if (Save.options.subtitles) this.subtitles?.draw(renderer, camera, currentTime * 1000);
  }

  destroy() {
    this.playing = false;
    this.element.pause();
    this.element.removeAttribute('src');
    this.element.load();
    URL.revokeObjectURL(this.url);
  }
}
