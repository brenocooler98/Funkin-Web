import { HEIGHT, WIDTH } from '../config.js';
import { Save } from '../data/Save.js';
import { Camera } from './Camera.js';
import { Ease } from './Ease.js';
import { Display } from './Display.js';
import { Input } from './Input.js';
import { Effects } from './Effects.js';
import { GpuRenderer } from './GpuRenderer.js';
import { Renderer } from './Renderer.js';
import { Volume } from './Sound.js';
import { Stickers } from './Stickers.js';
import { Text } from './Text.js';
import { Toast } from './Toast.js';

const FADE_TIME = 0.35;

const MAX_PIXELS = 1920;

function createRenderer(canvas) {
  const choice = new URLSearchParams(location.search).get('renderer');
  const gpu = choice === 'canvas' ? null : GpuRenderer.create(canvas, choice === 'gpu');
  Effects.enabled = Boolean(gpu);
  return gpu ?? new Renderer(canvas);
}

class GameManager {
  constructor() {
    this.hud = new Camera();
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
    this.renderer = createRenderer(canvas);
    this.debugText = new Text(12, 9, '', 14, { lineHeight: 18 / 14 });
    Input.attach(canvas);
    addEventListener('resize', () => this.resize());
    this.resize();
    requestAnimationFrame((time) => this.loop(time));
  }

  resize() {
    Display.update();
    const ratio = Math.min(Display.width / WIDTH, Display.height / HEIGHT);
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

  async switchState(next, { loader = null, instant = false, covered = false } = {}) {
    if (this.switching) return;
    this.switching = true;
    if (covered) this.fade = this.fadeTarget = 0;
    else if (!instant && this.state) await this.fadeTo(1);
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
      Stickers.clear();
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
    this.renderer.collect();
    this.renderer.warm(next.images);
    this.state = next;
    this.switching = false;
    this.fadeTo(0);
  }

  async switchWithStickers(next, pack) {
    if (this.switching || Stickers.busy) return;
    const covered = await Stickers.cover(pack);
    await this.switchState(next, { covered });
    if (covered) Stickers.reveal();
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

  updateShortcuts() {
    if (Input.captured) return;
    if (Input.justPressed('fullscreen')) Display.toggleFullscreen();
    if (!Input.justPressed('debugDisplay')) return;
    const modes = ['Off', 'Simple', 'Advanced'];
    Save.options.debugDisplay = modes[(modes.indexOf(Save.options.debugDisplay) + 1) % modes.length];
    Save.flush();
  }

  updateVolume(elapsed) {
    this.tray = Math.max(0, this.tray - elapsed);
    if (Input.captured) return;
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
    this.updateShortcuts();
    this.loader?.update(elapsed);
    Stickers.update(elapsed);
    Toast.update(elapsed);
    if (Stickers.busy) Input.flush();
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
    Stickers.draw(this.renderer);
    Toast.draw(this.renderer);
    if (this.tray > 0) this.drawTray();
    if (Save.options.debugDisplay !== 'Off') this.drawDebug();
    renderer.end();
  }

  drawTray() {
    const y = Math.min(0, -70 + this.tray * 240);
    this.renderer.rect([1, 0, 0, 1, 540, y], 200, 60, 0x000000, 0.8);
    for (let i = 0; i < 10; i++) {
      const active = !Volume.muted && i < Math.round(Volume.level * 10);
      this.renderer.rect([1, 0, 0, 1, 562 + i * 16, y + 46 - (i + 1) * 3.4], 12, (i + 1) * 3.4, 0xffffff, active ? 1 : 0.25);
    }
  }

  drawDebug() {
    const lines = [`FPS: ${this.fps}`];
    if (Save.options.debugDisplay === 'Advanced') {
      const memory = performance.memory?.usedJSHeapSize;
      if (memory) lines.push(`RAM: ${Math.round(memory / 1048576)}MB`);
      lines.push(`Renderer: ${this.renderer instanceof GpuRenderer ? 'Rust + WebGL' : 'Canvas'}`, `Resolution: ${this.canvas.width}x${this.canvas.height}`, `State: ${this.state?.constructor.name ?? 'Loading'}`);
      const conductor = this.state?.conductor;
      if (conductor) lines.push(`BPM: ${Math.round(conductor.bpm)}`, `Beat: ${conductor.currentBeat}`);
    }
    const width = Math.max(...lines.map((line) => line.length)) * 9 + 16;
    this.renderer.rect([1, 0, 0, 1, 4, 4], width, lines.length * 18 + 8, 0x000000, Save.options.debugDisplayBackground / 100);
    this.debugText.text = lines.join('\n');
    this.debugText.draw(this.renderer, this.hud);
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
