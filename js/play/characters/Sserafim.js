import { AnimateAtlas } from '../../engine/AnimateAtlas.js';
import { Paths } from '../../engine/Assets.js';
import { rotate, translate } from '../../engine/Matrix.js';
import { Character } from '../Character.js';

const LIPS = {
  'sserafim-chaewon': { idle: [41, 3, -166], singUP: [38, 0, -168], singRIGHT: [39, 1, -165], singDOWN: [41, 3, -167], singLEFT: [40, 2, -165] },
  'sserafim-eunchae': { idle: [43, 6, -168], singUP: [45, 10, -166], singRIGHT: [42, 5, -166], singDOWN: [41, 3, -168], singLEFT: [43, 6, -169] },
  'sserafim-kazuha': { flip: true, idle: [5, 4, -13], singUP: [7, 2, -14], singRIGHT: [7, 2, -13], singDOWN: [4, 6, -12], singLEFT: [5, 4, -14] },
  'sserafim-sakura': {
    flip: true,
    keyword: 'mouth edit',
    idle: [7, 2, -14],
    singUP: [8, 1, -15],
    singRIGHT: [7, 2, -15],
    singDOWN: [6, 3, -15],
    singLEFT: [7, 2, -14],
    'singUP-joint': [10, -1, -14],
    'singRIGHT-joint': [6, 3, -15],
    'singDOWN-joint': [5, 5, -15],
    'singLEFT-joint': [7, 2, -16]
  },
  'sserafim-yunjin': { keyword: 'mouth yunjin', sheet: 'sserafim-lipsync-yunjin', idle: [8, 6, 23], singUP: [6, 8, 22], singRIGHT: [6, 8, 23], singDOWN: [8, 6, 23], singLEFT: [6, 8, 23] }
};

const KINDS = { 'sakura-joint': ['joint', 'joint'], 'sakura-bf1': ['bf1', 'bf2'], 'sakura-bf2': ['bf2', 'bf2'] };

export class SserafimSinger extends Character {
  constructor(id, data) {
    super(id, data);
    this.lips = LIPS[id];
    this.singer = false;
    this.mouth = this.lips.idle;
  }

  async loadExtras() {
    const atlas = await AnimateAtlas.load(Paths.atlasFolder(`sserafim:${this.lips.sheet ?? 'sserafim-lipsync'}`));
    if (!atlas) return;
    const { timeline } = atlas;
    const { bounds } = timeline;
    const sources = new Set([...this.animation.map.values()].map((animation) => animation.atlas));
    for (const source of sources) {
      source.attach(this.lips.keyword ?? 'mouth default', (renderer, matrix, alpha, smooth, tint) => {
        const [x, y, angle] = this.mouth;
        let next = translate(matrix, bounds.w / 2 - x, bounds.h / 2 - y);
        next = translate(rotate(next, angle), -bounds.w / 2, -bounds.h / 2);
        if (this.lips.flip) next = [-next[0], -next[1], next[2], next[3], next[4] + next[0] * bounds.w, next[5] + next[1] * bounds.w];
        const time = this.play?.conductor.songPosition ?? 0;
        const frame = this.singer ? Math.max(0, Math.min(timeline.frameCount - 1, Math.floor((time / 1000) * 24) - 1)) : 0;
        timeline.draw(renderer, frame, translate(next, -bounds.x, -bounds.y), alpha, null, smooth, tint);
      });
    }
  }

  attach(stage, play) {
    this.play = play;
  }

  playAnimation(name, ...options) {
    super.playAnimation(name, ...options);
    if (this.lips?.[name]) this.mouth = this.lips[name];
  }

  noteHit(note) {
    const kind = KINDS[note.kind];
    if (kind) this.sing(note.direction, false, kind[0]);
    else super.noteHit(note);
  }

  miss(note) {
    const kind = KINDS[note.kind];
    if (kind) this.sing(note.direction, true, kind[1]);
    else super.miss(note);
  }
}

export class SserafimGirlfriend extends Character {
  constructor(id, data) {
    super(id, data);
    this.beautiful = false;
  }

  attach() {
    this.beautiful = false;
  }

  songEvent(event) {
    if (event.kind === 'sserafimBeautiful') this.beautiful = Boolean(event.value?.beautiful);
  }

  playAnimation(name, ...options) {
    super.playAnimation(this.beautiful ? `${name}-beautiful` : name, ...options);
  }
}
