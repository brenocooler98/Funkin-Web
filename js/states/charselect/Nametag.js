import { Assets, Paths } from '../../engine/Assets.js';

const SCALE = 0.77;
const TICK = 1 / 30;
const MOSAIC = [[10, 10], [73, 6], [10, 10], null, [27, 26], [10, 10]];

export const nametagPath = (character) => Paths.image(`charSelect/${character === 'bf' ? 'boyfriend' : character}Nametag`);

export class Nametag {
  constructor(character) {
    this.x = 1008;
    this.y = 100;
    this.time = Infinity;
    this.character = character;
    this.image = Assets.get(nametagPath(character));
    this.mosaics = new Map();
  }

  show(character) {
    this.character = character;
    this.image = Assets.get(nametagPath(character));
    this.time = 0;
  }

  update(elapsed) {
    this.time += elapsed;
  }

  mosaic(blocks) {
    const key = `${this.character}${blocks}`;
    if (!this.mosaics.has(key)) {
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = blocks;
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = false;
      context.drawImage(this.image, 0, 0, canvas.width, canvas.height);
      this.mosaics.set(key, canvas);
    }
    return this.mosaics.get(key);
  }

  draw(renderer, camera) {
    const { image } = this;
    if (!image) return;
    const width = image.width * SCALE;
    const height = image.height * SCALE;
    const blocks = MOSAIC[Math.floor(this.time / TICK)];
    const [a, b, c, d, tx, ty] = camera.matrix;
    const matrix = [a, b, c, d, tx + (this.x - width / 2) * a, ty + (this.y - height / 2) * d];
    if (!blocks) {
      renderer.draw(image, 0, 0, image.width, image.height, [a * SCALE, 0, 0, d * SCALE, matrix[4], matrix[5]]);
      return;
    }
    const canvas = this.mosaic(blocks);
    renderer.draw(canvas, 0, 0, canvas.width, canvas.height, [(a * width) / canvas.width, 0, 0, (d * height) / canvas.height, matrix[4], matrix[5]], 1, null, false);
  }
}
