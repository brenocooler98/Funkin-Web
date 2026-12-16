import { Assets } from './Assets.js';

const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

async function parse(path) {
  const [image, text] = await Promise.all([Assets.image(`${path}.png`, true), Assets.text(`${path}.fnt`, true)]);
  const page = new DOMParser().parseFromString(text, 'text/xml');
  const glyphs = new Map([...page.getElementsByTagName('char')].map((node) => {
    const read = (name) => Number(node.getAttribute(name));
    return [String.fromCodePoint(read('id')), { x: read('x'), y: read('y'), width: read('width'), height: read('height'), left: read('xoffset'), top: read('yoffset'), advance: read('xadvance') }];
  }));
  const shadow = document.createElement('canvas');
  shadow.width = image.width;
  shadow.height = image.height;
  const context = shadow.getContext('2d');
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillRect(0, 0, shadow.width, shadow.height);
  return { image, shadow, glyphs, lineHeight: Number(page.getElementsByTagName('common')[0].getAttribute('lineHeight')) };
}

export class BitmapText {
  constructor(x, y, path, spacing = 0) {
    this.x = x;
    this.y = y;
    this.path = path;
    this.spacing = spacing;
    this.text = '';
    this.font = Assets.get(`bitmap:${path}`);
  }

  static load(path) {
    return Assets.custom(`bitmap:${path}`, () => parse(path), true);
  }

  get width() {
    return [...this.text].reduce((width, letter) => width + (this.font.glyphs.get(letter)?.advance ?? 0) + this.spacing, 0);
  }

  paint(target) {
    const write = (image, left, top) => {
      let x = left;
      for (const letter of this.text) {
        const glyph = this.font.glyphs.get(letter);
        if (!glyph) continue;
        if (glyph.width) target.drawImage(image, glyph.x, glyph.y, glyph.width, glyph.height, x + glyph.left, top + glyph.top, glyph.width, glyph.height);
        x += glyph.advance + this.spacing;
      }
    };
    for (const [x, y] of RING) write(this.font.shadow, x, y);
    write(this.font.image, 0, 0);
  }

  draw(renderer, camera) {
    if (!this.text) return;
    const [scaleX, , , scaleY, x, y] = camera.matrix;
    const bounds = () => ({ x: -3, y: -3, width: this.width + 6, height: this.font.lineHeight + 6 });
    renderer.raster(`bitmap|${this.path}|${this.text}`, bounds, [scaleX, 0, 0, scaleY, x + this.x * scaleX, y + this.y * scaleY], 1, null, (target) => this.paint(target));
  }
}
