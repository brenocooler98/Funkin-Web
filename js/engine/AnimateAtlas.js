import { Assets } from './Assets.js';
import { IDENTITY, multiply, transformRect } from './Matrix.js';
import { combineColor, parseColor } from './Renderer.js';

const BLEND_NAMES = ['add', 'alpha', 'darken', 'difference', 'erase', 'hardlight', 'invert', 'layer', 'lighten', 'multiply', null, 'overlay', 'screen', 'shader', 'subtract'];

const isEmpty = (rect) => rect.w === 0 || rect.h === 0;

const mod = (value, length) => ((value % length) + length) % length;

function wrapRange(value, min, max) {
  const range = max - min + 1;
  return range <= 0 ? min : mod(value - min, range) + min;
}

function expand(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

function intersect(a, b) {
  if (isEmpty(b)) return a;
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= x || bottom <= y) return { x: 0, y: 0, w: 0, h: 0 };
  return { x, y, w: right - x, h: bottom - y };
}

function readMatrix(data) {
  const flat = data.MX;
  if (Array.isArray(flat)) return flat;
  const cube = data.M3D ?? data.Matrix3D;
  if (Array.isArray(cube)) return [cube[0], cube[1], cube[4], cube[5], cube[12], cube[13]];
  if (cube) return [cube.m00, cube.m01, cube.m10, cube.m11, cube.m30, cube.m31];
  return IDENTITY;
}

function readColor(data) {
  if (!data) return null;
  const mode = data.M ?? data.mode;
  const value = (short, long, fallback) => data[short] ?? data[long] ?? fallback;
  switch (mode) {
    case 'AD':
    case 'Advanced':
      return {
        r: value('RM', 'redMultiplier', 1),
        g: value('GM', 'greenMultiplier', 1),
        b: value('BM', 'blueMultiplier', 1),
        a: value('AM', 'alphaMultiplier', 1),
        ro: value('RO', 'redOffset', 0),
        go: value('GO', 'greenOffset', 0),
        bo: value('BO', 'blueOffset', 0)
      };
    case 'CA':
    case 'Alpha':
      return { r: 1, g: 1, b: 1, a: value('AM', 'alphaMultiplier', 1), ro: 0, go: 0, bo: 0 };
    case 'CBRT':
    case 'Brightness': {
      const brightness = value('BRT', 'brightness', 0);
      const multiplier = 1 - Math.abs(brightness);
      const offset = Math.max(0, brightness) * 255;
      return { r: multiplier, g: multiplier, b: multiplier, a: 1, ro: offset, go: offset, bo: offset };
    }
    case 'T':
    case 'Tint': {
      const tint = parseColor(value('TC', 'tintColor', '#FFFFFF'));
      const amount = value('TM', 'tintMultiplier', 0);
      const multiplier = 1 - amount;
      return {
        r: multiplier,
        g: multiplier,
        b: multiplier,
        a: 1,
        ro: ((tint >> 16) & 255) * amount,
        go: ((tint >> 8) & 255) * amount,
        bo: (tint & 255) * amount
      };
    }
    default:
      return null;
  }
}

function readElement(data) {
  const symbol = data.SI ?? data.SYMBOL_Instance;
  if (symbol) {
    const blend = symbol.B ?? symbol.blend;
    return {
      symbol: symbol.SN ?? symbol.SYMBOL_name,
      first: symbol.FF ?? symbol.firstFrame ?? 0,
      last: symbol.LF ?? symbol.lastFrame ?? -1,
      loop: symbol.LP ?? symbol.loop ?? 'LP',
      matrix: readMatrix(symbol),
      color: readColor(symbol.C ?? symbol.color),
      blend: blend == null ? null : BLEND_NAMES[blend]
    };
  }
  const sprite = data.ASI ?? data.ATLAS_SPRITE_instance;
  if (sprite) return { sprite: sprite.N ?? sprite.name, matrix: readMatrix(sprite) };
  return null;
}

class Layer {
  constructor(data, index, layers) {
    this.name = data.LN ?? data.Layer_name;
    const clippedBy = data.Clpb ?? data.Clipped_by;
    const type = data.LT ?? data.Layer_type;
    this.visible = true;
    this.clipper = type === 'Clp' || type === 'Clipper';
    this.mask = null;
    if (clippedBy != null) {
      for (let i = index - 1; i >= 0; i--) {
        if (layers[i].name === clippedBy && layers[i].clipper) {
          this.mask = layers[i];
          break;
        }
      }
      if (!this.mask) this.visible = false;
    } else if (this.clipper) {
      this.visible = false;
    }
    this.frames = [];
    this.lookup = [];
    if (type === 'Fld' || type === 'Folder') return;
    for (const entry of data.FR ?? data.Frames ?? []) {
      const blend = entry.B ?? entry.blend;
      const frame = {
        index: entry.I ?? entry.index,
        duration: entry.DU ?? entry.duration,
        label: (entry.N ?? entry.name ?? '').trimEnd(),
        blend: blend == null ? null : BLEND_NAMES[blend],
        elements: (entry.E ?? entry.elements ?? []).map(readElement).filter(Boolean)
      };
      this.frames.push(frame);
      for (let i = 0; i < frame.duration; i++) this.lookup.push(frame);
    }
  }

  frameAt(index) {
    return this.lookup[Math.max(index, 0)] ?? null;
  }
}

export class Timeline {
  constructor(atlas, data, name) {
    this.atlas = atlas;
    this.name = name;
    this.layers = [];
    (data.L ?? data.LAYERS).forEach((layer, index) => this.layers.push(new Layer(layer, index, this.layers)));
    this.frameCount = this.layers.reduce((count, layer) => Math.max(count, layer.lookup.length), 0);
    this.boundsCache = new Map();
    this.wholeBounds = null;
  }

  labelIndices(label) {
    for (const layer of this.layers) {
      const found = [];
      for (const frame of layer.frames) {
        if (frame.label !== label) continue;
        for (let i = 0; i < frame.duration; i++) found.push(frame.index + i);
      }
      if (found.length) return found;
    }
    return [];
  }

  symbolFrame(element, offset) {
    const last = this.frameCount - 1;
    const { first, last: end, loop } = element;
    if (loop === 'SF' || loop === 'singleframe') return first;
    const wraps = end > -1 && end < first;
    const length = (wraps ? last : end > -1 ? Math.min(end, last) : last) - first + 1;
    const total = wraps ? length + end + 1 : length;
    let index = first + offset;
    if (loop === 'PO' || loop === 'playonce') {
      index = Math.min(offset, total - 1);
    } else if (wraps) {
      index = mod(offset, total);
    } else {
      return end > -1 ? wrapRange(index, first, Math.min(end, last)) : wrapRange(index, 0, last);
    }
    if (index < length) return first + index;
    return wraps ? index - length : index - length - 1;
  }

  elementBounds(element, offset) {
    if (element.sprite != null) {
      const sprite = this.atlas.sprites.get(element.sprite);
      return transformRect({ x: 0, y: 0, w: sprite?.width ?? 0, h: sprite?.height ?? 0 }, element.matrix);
    }
    const timeline = this.atlas.symbol(element.symbol);
    if (!timeline) return { x: element.matrix[4], y: element.matrix[5], w: 0, h: 0 };
    return transformRect(timeline.boundsAt(timeline.symbolFrame(element, offset)), element.matrix);
  }

  frameBounds(layer, frame, index) {
    if (!frame.elements.length) return { x: 0, y: 0, w: 0, h: 0 };
    let bounds = this.elementBounds(frame.elements[0], index - frame.index);
    for (let i = 1; i < frame.elements.length; i++) bounds = expand(bounds, this.elementBounds(frame.elements[i], index - frame.index));
    if (layer.mask) {
      const mask = layer.mask.frameAt(index);
      if (mask) bounds = intersect(bounds, this.frameBounds(layer.mask, mask, index));
    }
    return bounds;
  }

  boundsAt(index) {
    const cached = this.boundsCache.get(index);
    if (cached) return cached;
    let bounds = null;
    for (const layer of this.layers) {
      if (!layer.visible) continue;
      const frame = layer.frameAt(index);
      if (!frame || !frame.elements.length) continue;
      const current = this.frameBounds(layer, frame, index);
      if (isEmpty(current)) continue;
      bounds = bounds ? expand(bounds, current) : current;
    }
    bounds ??= { x: 0, y: 0, w: 0, h: 0 };
    this.boundsCache.set(index, bounds);
    return bounds;
  }

  get bounds() {
    if (this.wholeBounds) return this.wholeBounds;
    let bounds = null;
    for (let i = 0; i < this.frameCount; i++) {
      const current = this.boundsAt(i);
      if (isEmpty(current)) continue;
      bounds = bounds ? expand(bounds, current) : current;
    }
    this.wholeBounds = bounds ?? { x: 0, y: 0, w: 0, h: 0 };
    return this.wholeBounds;
  }

  drawFrame(renderer, frame, index, matrix, alpha, blend, smooth, color) {
    const current = frame.blend ?? blend;
    for (const element of frame.elements) {
      const next = multiply(matrix, element.matrix);
      if (element.sprite != null) {
        const sprite = this.atlas.sprites.get(element.sprite);
        if (!sprite) continue;
        const final = sprite.rotated ? multiply(next, [0, -1, 1, 0, 0, sprite.w]) : next;
        renderer.draw(sprite.image, sprite.x, sprite.y, sprite.w, sprite.h, final, alpha, current, smooth, combineColor(element.paint, color));
        continue;
      }
      const timeline = this.atlas.symbol(element.symbol);
      if (!timeline) continue;
      const tint = combineColor(element.color, color);
      if (tint && tint.a <= 0) continue;
      const image = this.atlas.replacements.get(element.symbol);
      if (image) {
        const bounds = timeline.boundsAt(0);
        const placed = multiply(next, [bounds.w / image.width, 0, 0, bounds.h / image.height, bounds.x, bounds.y]);
        renderer.draw(image, 0, 0, image.width, image.height, placed, alpha, element.blend ?? current, smooth, tint);
        continue;
      }
      timeline.draw(renderer, timeline.symbolFrame(element, index - frame.index), next, alpha, element.blend ?? current, smooth, tint);
      this.atlas.attachments.get(element.symbol)?.(renderer, next, alpha, smooth, tint);
    }
  }

  draw(renderer, index, matrix, alpha = 1, blend = null, smooth = true, color = null) {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const layer = this.layers[i];
      if (!layer.visible) continue;
      const frame = layer.frameAt(index);
      if (!frame || !frame.elements.length) continue;
      if (!layer.mask) {
        this.drawFrame(renderer, frame, index, matrix, alpha, blend, smooth, color);
        continue;
      }
      const mask = layer.mask.frameAt(index);
      if (!mask) continue;
      renderer.pushLayer();
      this.drawFrame(renderer, frame, index, matrix, alpha, blend, smooth, color);
      renderer.pushLayer();
      this.drawFrame(renderer, mask, index, matrix, 1, null, smooth, null);
      renderer.popLayer('destination-in');
      renderer.popLayer();
    }
  }
}

export class AnimateAtlas {
  constructor(animation, sheets) {
    this.sprites = new Map();
    this.symbols = new Map();
    this.sources = new Map();
    this.replacements = new Map();
    this.attachments = new Map();
    for (const { image, data } of sheets) {
      for (const { SPRITE } of data.ATLAS.SPRITES) {
        const { name, x, y, w, h, rotated } = SPRITE;
        this.sprites.set(name, { image, x, y, w, h, rotated, width: rotated ? h : w, height: rotated ? w : h });
      }
    }
    const main = animation.AN ?? animation.ANIMATION;
    const library = animation.SD ?? animation.SYMBOL_DICTIONARY;
    for (const symbol of library?.S ?? library?.Symbols ?? []) {
      this.sources.set(symbol.SN ?? symbol.SYMBOL_name, symbol.TL ?? symbol.TIMELINE);
    }
    const stage = (main.STI ?? main.StageInstance)?.SI ?? (main.STI ?? main.StageInstance)?.SYMBOL_Instance;
    this.matrix = stage ? readMatrix(stage) : IDENTITY;
    this.frameRate = (animation.MD ?? animation.metadata)?.FRT ?? (animation.metadata ?? {}).framerate ?? 24;
    const name = main.SN ?? main.SYMBOL_name;
    this.timeline = new Timeline(this, main.TL ?? main.TIMELINE, name);
    this.symbols.set(name, this.timeline);
  }

  get images() {
    return new Set([...this.sprites.values()].map((sprite) => sprite.image));
  }

  symbol(name) {
    const existing = this.symbols.get(name);
    if (existing !== undefined) return existing;
    const source = this.sources.get(name) ?? this.sources.get(name.split('/').pop());
    const timeline = source ? new Timeline(this, source, name) : null;
    this.symbols.set(name, timeline);
    this.sources.delete(name);
    return timeline;
  }

  attach(keyword, draw) {
    for (const name of [...this.sources.keys(), ...this.symbols.keys()]) {
      if (name?.includes(keyword)) this.attachments.set(name, draw);
    }
  }

  paintLayer(layerName, paint) {
    this.painted ??= [...new Set([...this.symbols.keys(), ...this.sources.keys()])]
      .map((name) => this.symbol(name))
      .filter(Boolean)
      .flatMap((timeline) => timeline.layers.filter((layer) => layer.name === layerName))
      .flatMap((layer) => layer.frames[0]?.elements ?? []);
    for (const element of this.painted) element.paint = paint;
  }

  scaleSymbol(name, amount, offset) {
    const element = this.symbol(name)?.layers.flatMap((layer) => layer.frames).flatMap((frame) => frame.elements)[0];
    if (!element || element.scaled) return;
    const [a, b, c, d, x, y] = element.matrix;
    element.matrix = [a + amount, b, c, d + amount, x - offset, y - offset];
    element.scaled = true;
  }

  replaceSymbol(name, image) {
    if (image) this.replacements.set(name, image);
    else this.replacements.delete(name);
  }

  static load(folder, persist = false) {
    if (!folder) return Promise.resolve(null);
    return Assets.custom(`atlas:${folder}`, async () => {
      const maps = Assets.list(`${folder}/spritemap`).filter((path) => path.endsWith('.json'));
      const [animation, ...sheets] = await Promise.all([
        Assets.text(`${folder}/Animation.json`, persist).then(JSON.parse),
        ...maps.map(async (path) => {
          const [image, text] = await Promise.all([Assets.image(path.replace('.json', '.png'), persist), Assets.text(path, persist)]);
          return { image, data: JSON.parse(text) };
        })
      ]);
      return new AnimateAtlas(animation, sheets);
    }, persist);
  }
}
