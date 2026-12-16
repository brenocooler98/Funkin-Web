import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Ease } from './Ease.js';
import { Input } from './Input.js';
import { Renderer } from './Renderer.js';
import { Volume } from './Sound.js';

const FADE_TIME = 0.35;

const MAX_PIXELS = 1920;

class GameManager {
  constructor() {
    this.state = null;
    this.loader = null;
    this.switching = false;
    this.fade = 0;
    this.fadeTarget = 0;
    this.fadeDone = null;
    this.lastTime = 0;
    this.tray = 0;
    this.error = null;
    this.frames = 0;
    this.framesTime = 0;
    this.fps = 0;
  }

  start(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    Input.attach(canvas);
    addEventListener('resize', () => this.resize());
    this.resize();
    requestAnimationFrame((time) => this.loop(time));
  }

  resize() {
    const ratio = Math.min(innerWidth / WIDTH, innerHeight / HEIGHT);
    const width = Math.floor(WIDTH * ratio);
    const height = Math.floor(HEIGHT * ratio);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    const limit = Save.options.lowQuality ? 854 : MAX_PIXELS;
    const pixels = Math.max(640, Math.min(limit, Math.round(width * (devicePixelRatio || 1))));
    this.renderer.resize(pixels, Math.round((pixels * HEIGHT) / WIDTH));
  }

  fadeTo(target) {
    return new Promise((resolve) => {
      this.fadeTarget = target;
      this.fadeDone = resolve;
    });
  }

  async switchState(next, { loader = null, instant = false } = {}) {
    if (this.switching) return;
    this.switching = true;
    if (!instant && this.state) await this.fadeTo(1);
    else this.fade = 1;
    const previous = this.state;
    this.state = null;
    previous?.closeSubstate();
    previous?.destroy();
    if (loader) {
      this.loader = loader;
      await loader.load();
      await this.fadeTo(0);
    }
    try {
      await next.load(loader);
    } catch (error) {
      this.loader = null;
      this.switching = false;
      this.error = error;
      this.onError?.(error);
      return;
    }
    if (loader) {
      await this.fadeTo(1);
      this.loader = null;
    }
    Input.flush();
    next.create();
    this.state = next;
    this.switching = false;
    this.fadeTo(0);
  }

  updateFade(elapsed) {
    if (this.fade === this.fadeTarget) {
      const done = this.fadeDone;
      this.fadeDone = null;
      done?.();
      return;
    }
    const step = elapsed / FADE_TIME;
    this.fade = this.fade < this.fadeTarget ? Math.min(this.fadeTarget, this.fade + step) : Math.max(this.fadeTarget, this.fade - step);
  }

  updateVolume(elapsed) {
    this.tray = Math.max(0, this.tray - elapsed);
    let changed = true;
    if (Input.justPressed('volumeUp')) Volume.change(0.1);
    else if (Input.justPressed('volumeDown')) Volume.change(-0.1);
    else if (Input.justPressed('mute')) Volume.toggle();
    else changed = false;
    if (!changed) return;
    this.tray = 1.4;
    Save.options.volume = Volume.level;
    Save.flush();
  }

  step(elapsed) {
    this.updateFade(elapsed);
    this.updateVolume(elapsed);
    this.loader?.update(elapsed);
    const state = this.state;
    if (state) {
      state.update(elapsed);
      if (state.substate?.ready) state.substate.update(elapsed);
    }
    Input.flush();
  }

  render() {
    const renderer = this.renderer;
    renderer.begin();
    this.loader?.draw(renderer);
    if (this.state) {
      this.state.draw(renderer);
      if (this.state.substate?.ready) this.state.substate.draw(renderer);
    }
    if (this.fade > 0) renderer.fill(0x000000, Ease.sineInOut(this.fade));
    if (this.tray > 0) this.drawTray();
    if (Save.options.showFps) this.drawFps();
  }

  drawTray() {
    const y = Math.min(0, -70 + this.tray * 240);
    this.renderer.rect([1, 0, 0, 1, 540, y], 200, 60, 0x000000, 0.8);
    for (let i = 0; i < 10; i++) {
      const active = !Volume.muted && i < Math.round(Volume.level * 10);
      this.renderer.rect([1, 0, 0, 1, 562 + i * 16, y + 46 - (i + 1) * 3.4], 12, (i + 1) * 3.4, 0xffffff, active ? 1 : 0.25);
    }
  }

  drawFps() {
    const target = this.renderer.apply([1, 0, 0, 1, 10, 6], 0.8, null, true);
    target.font = '14px "VCR", monospace';
    target.textAlign = 'left';
    target.textBaseline = 'top';
    target.fillStyle = '#ffffff';
    target.fillText(`FPS: ${this.fps}`, 0, 0);
  }

  loop(time) {
    requestAnimationFrame((next) => this.loop(next));
    const delta = (time - this.lastTime) / 1000;
    this.lastTime = time;
    this.frames++;
    this.framesTime += delta;
    if (this.framesTime >= 0.5) {
      this.fps = Math.round(this.frames / this.framesTime);
      this.frames = 0;
      this.framesTime = 0;
    }
    this.step(Math.min(Math.max(delta, 0), 0.1));
    this.render();
  }
}

export const Game = new GameManager();
