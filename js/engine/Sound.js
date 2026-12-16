import { Assets, Paths } from './Assets.js';

const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;

export const context = new Context({ latencyHint: 'interactive' });

const master = context.createGain();
master.connect(context.destination);

export function connectElement(element) {
  context.createMediaElementSource(element).connect(master);
}

export class Sound {
  constructor(buffer, { volume = 1, looped = false } = {}) {
    this.buffer = buffer;
    this.looped = looped;
    this.playing = false;
    this.offset = 0;
    this.startedAt = 0;
    this.source = null;
    this.rate = 1;
    this.onComplete = null;
    this.gain = context.createGain();
    this.gain.connect(master);
    this.volumeValue = volume;
    this.gain.gain.value = volume;
  }

  get length() {
    return this.buffer ? this.buffer.duration * 1000 : 0;
  }

  get volume() {
    return this.volumeValue;
  }

  set volume(value) {
    this.volumeValue = Math.min(1, Math.max(0, value));
    this.gain.gain.value = this.volumeValue;
  }

  get pitch() {
    return this.rate;
  }

  set pitch(value) {
    if (this.playing) {
      this.offset = this.time;
      this.startedAt = Math.max(this.startedAt, context.currentTime);
    }
    this.rate = value;
    if (this.source) this.source.playbackRate.value = value;
  }

  get time() {
    if (!this.playing) return this.offset;
    const time = this.offset + Math.max(0, context.currentTime - this.startedAt) * 1000 * this.rate;
    return this.looped && this.length ? time % this.length : Math.min(time, this.length);
  }

  play(from = this.offset, at = context.currentTime) {
    this.halt();
    if (!this.buffer) return this;
    const source = context.createBufferSource();
    source.buffer = this.buffer;
    source.loop = this.looped;
    source.playbackRate.value = this.rate;
    source.connect(this.gain);
    source.onended = () => {
      if (this.source !== source) return;
      this.source = null;
      this.playing = false;
      this.offset = this.length;
      this.onComplete?.();
    };
    this.source = source;
    this.offset = from;
    this.startedAt = at;
    this.playing = true;
    source.start(at, from / 1000);
    return this;
  }

  connect(node) {
    this.gain.connect(node);
  }

  halt() {
    if (!this.source) return;
    const source = this.source;
    this.source = null;
    source.onended = null;
    try {
      source.stop();
    } catch {
      source.disconnect();
    }
    source.disconnect();
  }

  pause() {
    this.offset = this.time;
    this.halt();
    this.playing = false;
  }

  stop() {
    this.halt();
    this.playing = false;
    this.offset = 0;
  }

  destroy() {
    this.onComplete = null;
    this.stop();
    this.gain.disconnect();
    this.buffer = null;
  }
}

export const Music = {
  current: null,
  key: null,

  async play(key, { volume = 1, looped = true, restart = false, persist = false } = {}) {
    if (Music.key === key && Music.current?.playing && !restart) return Music.current;
    Music.key = key;
    const path = Paths.music(key);
    if (!path) return null;
    const buffer = await Assets.sound(path, persist);
    if (Music.key !== key) return null;
    Music.current?.destroy();
    Music.current = new Sound(buffer, { volume, looped });
    Music.current.play(0);
    return Music.current;
  },

  stop() {
    Music.current?.destroy();
    Music.current = null;
    Music.key = null;
  }
};

export const SoundEffects = {
  preload(keys, level, persist = false) {
    return Promise.all(keys.map((key) => {
      const path = Paths.sound(key, level);
      return path ? Assets.sound(path, persist) : null;
    }));
  },

  play(key, volume = 1, level = null) {
    const path = Paths.sound(key, level);
    const buffer = path && Assets.get(path);
    if (!buffer) return null;
    const sound = new Sound(buffer, { volume });
    sound.onComplete = () => sound.destroy();
    return sound.play(0);
  }
};

export const Volume = {
  level: 1,
  muted: false,

  apply() {
    master.gain.value = Volume.muted ? 0 : Volume.level ** 2;
  },

  change(amount) {
    Volume.muted = false;
    Volume.level = Math.round(Math.min(1, Math.max(0, Volume.level + amount)) * 10) / 10;
    Volume.apply();
  },

  toggle() {
    Volume.muted = !Volume.muted;
    Volume.apply();
  }
};
