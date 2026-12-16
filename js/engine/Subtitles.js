import { HEIGHT, WIDTH } from '../config.js';
import { Assets } from './Assets.js';
import { multiply } from './Matrix.js';
import { Text } from './Text.js';

const SIZE = 30;
const MARGIN = 42;
const LIMIT = WIDTH - 80;
const STAMP = /(\d+):(\d+):(\d+)[,.](\d+)\s*-->\s*(\d+):(\d+):(\d+)[,.](\d+)/;

const milliseconds = ([hours, minutes, seconds, rest]) => ((hours * 60 + minutes) * 60 + seconds) * 1000 + rest;

function parse(text) {
  return text.split(/\r?\n\r?\n/).flatMap((block) => {
    const lines = block.trim().split(/\r?\n/);
    const index = lines.findIndex((line) => STAMP.test(line));
    if (index < 0) return [];
    const numbers = lines[index].match(STAMP).slice(1).map(Number);
    return [{ start: milliseconds(numbers.slice(0, 4)), end: milliseconds(numbers.slice(4)), text: lines.slice(index + 1).join('\n').replace(/<[^>]+>/g, '') }];
  });
}

export class Subtitles {
  constructor(entries) {
    this.entries = entries;
    this.label = new Text(WIDTH / 2, 0, '', SIZE, { align: 'center' });
  }

  static async load(path) {
    return Assets.exists(path) ? new Subtitles(parse(await Assets.text(path))) : null;
  }

  draw(renderer, camera, time) {
    const lines = this.entries.filter(({ start, end }) => time >= start && time <= end).map(({ text }) => text);
    if (!lines.length) return;
    const { label } = this;
    label.text = lines.map((line) => label.wrap(line, LIMIT)).join('\n');
    const { width, height } = label;
    label.y = HEIGHT - height - MARGIN;
    renderer.rect(multiply(camera.matrix, [1, 0, 0, 1, (WIDTH - width) / 2 - 2, label.y]), width + 4, height, 0x000000, 0.5);
    label.draw(renderer, camera);
  }
}
