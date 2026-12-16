import { Assets } from './Assets.js';

function finish(image, frames) {
  return { image, frames };
}

const escapeAttributes = (text) => text.replace(/&(?!#?\w+;)/g, '&amp;').replace(/="<(?=[^"]*")/g, '="&lt;');

function parseSparrow(text) {
  const document = new DOMParser().parseFromString(escapeAttributes(text), 'text/xml');
  return [...document.getElementsByTagName('SubTexture')].map((node) => {
    const number = (name, fallback = 0) => (node.hasAttribute(name) ? parseFloat(node.getAttribute(name)) : fallback);
    const rotated = node.getAttribute('rotated') === 'true';
    const w = number('width');
    const h = number('height');
    const trimmed = node.hasAttribute('frameX');
    return {
      name: node.getAttribute('name'),
      x: number('x'),
      y: number('y'),
      w,
      h,
      rotated,
      offsetX: trimmed ? -number('frameX') : 0,
      offsetY: trimmed ? -number('frameY') : 0,
      width: trimmed ? number('frameWidth') : rotated ? h : w,
      height: trimmed ? number('frameHeight') : rotated ? w : h
    };
  });
}

function parsePacker(text) {
  return text
    .split(/\r?\n/)
    .filter((line) => line.includes('='))
    .map((line) => {
      const [name, values] = line.split('=');
      const [x, y, w, h] = values.trim().split(/\s+/).map(Number);
      return { name: name.trim(), x, y, w, h, rotated: false, offsetX: 0, offsetY: 0, width: w, height: h };
    });
}

export const Frames = {
  async sparrow(imagePath, persist = false) {
    if (!imagePath) return null;
    return Assets.custom(`frames:${imagePath}`, async () => {
      const [image, text] = await Promise.all([Assets.image(imagePath, persist), Assets.text(imagePath.replace(/\.png$/, '.xml'), persist)]);
      return finish(image, parseSparrow(text));
    }, persist);
  },

  async packer(imagePath, persist = false) {
    if (!imagePath) return null;
    return Assets.custom(`frames:${imagePath}`, async () => {
      const [image, text] = await Promise.all([Assets.image(imagePath, persist), Assets.text(imagePath.replace(/\.png$/, '.txt'), persist)]);
      return finish(image, parsePacker(text));
    }, persist);
  },

  async image(imagePath, persist = false) {
    if (!imagePath) return null;
    return Assets.custom(`frames:${imagePath}`, async () => Frames.grid(await Assets.image(imagePath, persist)), persist);
  },

  async auto(imagePath, persist = false) {
    if (!imagePath) return null;
    if (Assets.exists(imagePath.replace(/\.png$/, '.xml'))) return Frames.sparrow(imagePath, persist);
    return Frames.image(imagePath, persist);
  },

  grid(image, width = image.width, height = image.height) {
    const frames = [];
    for (let y = 0; y + height <= image.height; y += height) {
      for (let x = 0; x + width <= image.width; x += width) {
        frames.push({ name: String(frames.length), x, y, w: width, h: height, rotated: false, offsetX: 0, offsetY: 0, width, height });
      }
    }
    return finish(image, frames);
  },

  byPrefix(sheet, prefix) {
    return sheet.frames
      .map((frame, index) => ({ index, name: frame.name }))
      .filter((entry) => entry.name.startsWith(prefix))
      .map((entry) => ({ index: entry.index, order: parseInt(entry.name.slice(prefix.length), 10) || 0 }))
      .sort((a, b) => a.order - b.order)
      .map((entry) => entry.index);
  },

  byIndices(sheet, prefix, indices) {
    const lookup = new Map();
    sheet.frames.forEach((frame, index) => {
      if (!frame.name.startsWith(prefix)) return;
      const order = parseInt(frame.name.slice(prefix.length), 10);
      if (!Number.isNaN(order) && !lookup.has(order)) lookup.set(order, index);
    });
    return indices.filter((index) => lookup.has(index)).map((index) => lookup.get(index));
  }
};
