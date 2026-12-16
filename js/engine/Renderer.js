import { HEIGHT, WIDTH } from '../config.js';
import { IDENTITY, multiply } from './Matrix.js';

const COLOR_CACHE_LIMIT = 384;

const BLENDS = {
  add: 'lighter',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  hardlight: 'hard-light',
  difference: 'difference'
};

const ids = new WeakMap();
let nextId = 1;

function idOf(image) {
  let id = ids.get(image);
  if (!id) {
    id = nextId++;
    ids.set(image, id);
  }
  return id;
}

export const NEUTRAL = Object.freeze({ r: 1, g: 1, b: 1, a: 1, ro: 0, go: 0, bo: 0 });

export function colorToTransform(color) {
  if (color == null || color === 0xffffff) return null;
  return { r: ((color >> 16) & 255) / 255, g: ((color >> 8) & 255) / 255, b: (color & 255) / 255, a: 1, ro: 0, go: 0, bo: 0 };
}

export function parseColor(value) {
  if (value == null) return 0xffffff;
  if (typeof value === 'number') return value & 0xffffff;
  const hex = value.replace('#', '').replace('0x', '');
  return parseInt(hex.length === 8 ? hex.slice(2) : hex, 16) & 0xffffff;
}

export const cssColor = (color) => `#${(color & 0xffffff).toString(16).padStart(6, '0')}`;

export function combineColor(inner, outer) {
  if (!outer) return inner;
  if (!inner) return outer;
  return {
    r: inner.r * outer.r,
    g: inner.g * outer.g,
    b: inner.b * outer.b,
    a: inner.a * outer.a,
    ro: inner.ro * outer.r + outer.ro,
    go: inner.go * outer.g + outer.go,
    bo: inner.bo * outer.b + outer.bo
  };
}

const colored = new Map();

function quantize(color) {
  const channel = (multiplier, offset) => {
    const total = offset < 0 ? Math.max(0, multiplier + offset / 255) : multiplier;
    return Math.round(Math.min(1, total) * 32) * 8;
  };
  const positive = (offset) => Math.round(Math.min(255, Math.max(0, offset)) / 8) * 8;
  return [channel(color.r, color.ro), channel(color.g, color.go), channel(color.b, color.bo), positive(color.ro), positive(color.go), positive(color.bo)];
}

function colorRegion(image, sx, sy, sw, sh, color) {
  const [r, g, b, ro, go, bo] = quantize(color);
  if (r >= 256 && g >= 256 && b >= 256 && !ro && !go && !bo) return null;
  const key = `${idOf(image)}|${sx}|${sy}|${sw}|${sh}|${r}|${g}|${b}|${ro}|${go}|${bo}`;
  const hit = colored.get(key);
  if (hit) {
    colored.delete(key);
    colored.set(key, hit);
    return hit;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(sw));
  canvas.height = Math.max(1, Math.ceil(sh));
  const context = canvas.getContext('2d');
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  if (r < 256 || g < 256 || b < 256) {
    context.globalCompositeOperation = 'multiply';
    context.fillStyle = `rgb(${Math.min(r, 255)},${Math.min(g, 255)},${Math.min(b, 255)})`;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (ro || go || bo) {
    context.globalCompositeOperation = 'lighter';
    context.fillStyle = `rgb(${ro},${go},${bo})`;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.globalCompositeOperation = 'destination-in';
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  colored.set(key, canvas);
  if (colored.size > COLOR_CACHE_LIMIT) colored.delete(colored.keys().next().value);
  return canvas;
}

export const RASTER_LIMIT = 160;

export function paintRaster({ x, y, width, height }, pixelScale, paint) {
  const scale = Math.min(pixelScale, 4096 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const context = canvas.getContext('2d');
  context.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
  paint(context, scale);
  return { canvas, x, y, scale };
}

export function placeRaster({ x, y, scale }, matrix, pixelScale) {
  const placed = multiply(matrix, [1 / scale, 0, 0, 1 / scale, x, y]);
  if (matrix[1] || Math.abs(matrix[0] - 1) >= 0.001) return placed;
  placed[4] = Math.round(placed[4] * pixelScale) / pixelScale;
  placed[5] = Math.round(placed[5] * pixelScale) / pixelScale;
  return placed;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false });
    this.target = this.context;
    this.pixelScale = 1;
    this.base = IDENTITY;
    this.layers = [];
    this.rasters = new Map();
    this.depth = 0;
  }

  resize(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      this.layers.length = 0;
      this.rasters.clear();
    }
    this.pixelScale = width / WIDTH;
    this.base = [this.pixelScale, 0, 0, this.pixelScale, 0, 0];
  }

  begin() {
    this.target = this.context;
    this.depth = 0;
    this.fill(0x000000, 1);
  }

  fill(color, alpha) {
    if (alpha <= 0) return;
    const target = this.target;
    target.setTransform(...this.base);
    target.globalAlpha = Math.min(1, alpha);
    target.globalCompositeOperation = 'source-over';
    target.fillStyle = cssColor(color);
    target.fillRect(0, 0, WIDTH, HEIGHT);
  }

  apply(matrix, alpha, blend, smooth) {
    const target = this.target;
    const final = multiply(this.base, matrix);
    target.setTransform(final[0], final[1], final[2], final[3], final[4], final[5]);
    target.globalAlpha = Math.max(0, Math.min(1, alpha));
    target.globalCompositeOperation = BLENDS[blend] ?? 'source-over';
    target.imageSmoothingEnabled = smooth;
    return target;
  }

  draw(image, sx, sy, sw, sh, matrix, alpha = 1, blend = null, smooth = true, color = null) {
    if (!image || sw <= 0 || sh <= 0) return;
    const total = color ? alpha * color.a : alpha;
    if (total <= 0.002) return;
    const tinted = color ? colorRegion(image, sx, sy, sw, sh, color) : null;
    const target = this.apply(matrix, total, blend, smooth);
    if (tinted) target.drawImage(tinted, 0, 0, sw, sh, 0, 0, sw, sh);
    else target.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  }

  rect(matrix, width, height, color, alpha = 1, blend = null) {
    const target = this.apply(matrix, alpha, blend, true);
    target.fillStyle = cssColor(color);
    target.fillRect(0, 0, width, height);
  }

  pushLayer() {
    let layer = this.layers[this.depth];
    if (!layer) {
      const canvas = document.createElement('canvas');
      canvas.width = this.canvas.width;
      canvas.height = this.canvas.height;
      layer = { canvas, context: canvas.getContext('2d') };
      this.layers[this.depth] = layer;
    }
    this.depth++;
    layer.previous = this.target;
    layer.context.setTransform(1, 0, 0, 1, 0, 0);
    layer.context.globalCompositeOperation = 'source-over';
    layer.context.globalAlpha = 1;
    layer.context.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    this.target = layer.context;
    return layer;
  }

  popLayer(operation = 'source-over', alpha = 1) {
    this.depth--;
    const layer = this.layers[this.depth];
    this.target = layer.previous;
    this.target.setTransform(1, 0, 0, 1, 0, 0);
    this.target.globalCompositeOperation = operation;
    this.target.globalAlpha = alpha;
    this.target.drawImage(layer.canvas, 0, 0);
  }

  lines(color, width, alpha, points, dx, dy) {
    const target = this.apply(IDENTITY, alpha, null, true);
    target.strokeStyle = cssColor(color);
    target.lineWidth = width;
    target.beginPath();
    for (const { x, y } of points) {
      target.moveTo(x, y);
      target.lineTo(x + dx, y + dy);
    }
    target.stroke();
  }

  clip(matrix, points, callback) {
    const { target } = this;
    target.save();
    this.apply(matrix, 1, null, true);
    target.beginPath();
    points.forEach(([x, y], index) => (index ? target.lineTo(x, y) : target.moveTo(x, y)));
    target.clip();
    callback();
    target.restore();
  }

  raster(key, measure, matrix, alpha, blend, paint) {
    let raster = this.rasters.get(key);
    this.rasters.delete(key);
    raster ??= paintRaster(measure(), this.pixelScale, paint);
    this.rasters.set(key, raster);
    if (this.rasters.size > RASTER_LIMIT) this.rasters.delete(this.rasters.keys().next().value);
    const { canvas } = raster;
    this.draw(canvas, 0, 0, canvas.width, canvas.height, placeRaster(raster, matrix, this.pixelScale), alpha, blend);
  }

  drawVideo(element, matrix, alpha = 1) {
    this.apply(matrix, alpha, null, true).drawImage(element, 0, 0);
  }

  warm() {}

  collect() {}

  end() {}
}
