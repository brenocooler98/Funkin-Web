import { Frames } from './Frames.js';

export class AnimationController {
  constructor(sprite) {
    this.sprite = sprite;
    this.map = new Map();
    this.current = null;
    this.frame = 0;
    this.time = 0;
    this.finished = true;
    this.paused = false;
    this.reversed = false;
    this.onFinish = null;
    this.onFrame = null;
  }

  has(name) {
    return this.map.has(name);
  }

  get names() {
    return [...this.map.keys()];
  }

  get name() {
    return this.current?.name ?? '';
  }

  register(name, source, frames, options = {}) {
    if (!frames.length) return false;
    this.map.set(name, {
      name,
      sheet: source.sheet ?? null,
      timeline: source.timeline ?? null,
      atlas: source.atlas ?? null,
      frames,
      frameRate: options.frameRate ?? 24,
      looped: options.looped ?? false,
      flipX: options.flipX ?? false,
      flipY: options.flipY ?? false
    });
    return true;
  }

  add(name, frames, options, sheet = this.sprite.sheet) {
    return this.register(name, { sheet }, frames, options);
  }

  addByPrefix(name, prefix, options, sheet = this.sprite.sheet) {
    return this.register(name, { sheet }, Frames.byPrefix(sheet, prefix), options);
  }

  addByIndices(name, prefix, indices, options, sheet = this.sprite.sheet) {
    return this.register(name, { sheet }, Frames.byIndices(sheet, prefix, indices), options);
  }

  addFromAtlas(name, prefix, options = {}, atlas = this.sprite.atlas) {
    const bySymbol = options.animType === 'symbol';
    const timeline = bySymbol ? atlas.symbol(prefix) : atlas.timeline;
    if (!timeline) return false;
    const all = bySymbol ? Array.from({ length: timeline.frameCount }, (_, index) => index) : timeline.labelIndices(prefix);
    const indices = options.frameIndices?.length ? options.frameIndices.filter((index) => index < all.length).map((index) => all[index]) : all;
    return this.register(name, { timeline, atlas }, indices, options);
  }

  addTimeline(name, options = {}, atlas = this.sprite.atlas) {
    const { timeline } = atlas;
    return this.register(name, { timeline, atlas }, Array.from({ length: timeline.frameCount }, (_, index) => index), options);
  }

  addData(data, source) {
    const options = { ...data, looped: data.looped ?? false };
    if (source.timeline) return this.addFromAtlas(data.name, data.prefix, options, source);
    if (data.prefix == null || data.prefix === '') return data.frameIndices?.length ? this.add(data.name, data.frameIndices, options, source) : this.addByPrefix(data.name, '', options, source);
    if (data.frameIndices?.length) return this.addByIndices(data.name, data.prefix, data.frameIndices, options, source);
    return this.addByPrefix(data.name, data.prefix, options, source);
  }

  play(name, force = false, reversed = false, startFrame = 0) {
    const next = this.map.get(name);
    if (!next) return false;
    if (!force && this.current === next && !this.finished && !this.paused && this.reversed === reversed) return true;
    this.current = next;
    this.reversed = reversed;
    this.paused = false;
    this.time = 0;
    this.frame = reversed ? next.frames.length - 1 - startFrame : startFrame;
    this.finished = next.frameRate <= 0;
    this.sprite.refreshFrame();
    this.onFrame?.(name, this.frame);
    return true;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    this.paused = false;
  }

  finish() {
    if (!this.current) return;
    this.frame = this.reversed ? 0 : this.current.frames.length - 1;
    this.finished = true;
    this.sprite.refreshFrame();
  }

  get frameIndex() {
    return this.current ? this.current.frames[this.frame] : 0;
  }

  update(elapsed) {
    const animation = this.current;
    if (!animation || this.finished || this.paused) return;
    const delay = 1 / animation.frameRate;
    this.time += elapsed;
    while (this.time > delay && !this.finished && this.current === animation) {
      this.time -= delay;
      const last = animation.frames.length - 1;
      const atEnd = this.reversed ? this.frame <= 0 : this.frame >= last;
      if (atEnd) {
        if (animation.looped) {
          this.frame = this.reversed ? last : 0;
        } else {
          this.finished = true;
          this.onFinish?.(animation.name);
          return;
        }
      } else {
        this.frame += this.reversed ? -1 : 1;
      }
      this.sprite.refreshFrame();
      this.onFrame?.(animation.name, this.frame);
    }
  }
}
