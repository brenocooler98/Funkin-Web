import { Ease } from './Ease.js';

export class TweenManager {
  constructor() {
    this.items = [];
  }

  tween(target, values, duration, options = {}) {
    const item = {
      target,
      values,
      duration,
      time: -(options.startDelay ?? 0),
      ease: options.ease ?? Ease.linear,
      onUpdate: options.onUpdate,
      onComplete: options.onComplete,
      start: null,
      active: true,
      cancel() {
        this.active = false;
      }
    };
    this.items.push(item);
    return item;
  }

  timer(duration, onComplete) {
    return this.tween(null, {}, duration, { onComplete });
  }

  num(from, to, duration, options, callback) {
    const holder = { value: from };
    return this.tween(holder, { value: to }, duration, { ...options, onUpdate: () => callback(holder.value) });
  }

  curve(target, points, duration, options = {}) {
    const [from, control, to] = points;
    target.progress = 0;
    return this.tween(target, { progress: 1 }, duration, {
      ...options,
      onUpdate: () => {
        const t = target.progress;
        const r = 1 - t;
        target.x = r * r * from[0] + 2 * r * t * control[0] + t * t * to[0];
        target.y = r * r * from[1] + 2 * r * t * control[1] + t * t * to[1];
        options.onUpdate?.(t);
      }
    });
  }

  cancel(target) {
    for (const item of this.items) {
      if (item.target === target) item.active = false;
    }
  }

  clear() {
    for (const item of this.items) item.active = false;
    this.items.length = 0;
  }

  update(elapsed) {
    const current = this.items.slice();
    for (const item of current) {
      if (!item.active) continue;
      item.time += elapsed;
      if (item.time < 0) continue;
      if (!item.start) {
        item.start = {};
        for (const key in item.values) item.start[key] = item.target[key];
      }
      const progress = item.duration > 0 ? Math.min(item.time / item.duration, 1) : 1;
      const eased = item.ease(progress);
      for (const key in item.values) {
        item.target[key] = item.start[key] + (item.values[key] - item.start[key]) * eased;
      }
      item.onUpdate?.(progress);
      if (progress >= 1 && item.active) {
        item.active = false;
        item.onComplete?.();
      }
    }
    this.items = this.items.filter((item) => item.active);
  }
}
