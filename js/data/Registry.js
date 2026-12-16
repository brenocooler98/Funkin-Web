import { DIFFICULTIES, LEVELS, PLAYERS, VARIATIONS } from '../config.js';
import { Assets, Paths } from '../engine/Assets.js';

const BASE_VARIATIONS = ['default', 'erect'];

const suffixOf = (variation) => (variation === 'default' ? '' : `-${variation}`);

export class Song {
  constructor(id, metadata, variations = BASE_VARIATIONS) {
    this.id = id;
    this.metadata = metadata;
    this.difficulties = [];
    for (const variation of variations) {
      if (!metadata[variation]) continue;
      for (const difficulty of metadata[variation].playData.difficulties) {
        if (DIFFICULTIES.includes(difficulty) && !this.has(difficulty)) this.difficulties.push({ id: difficulty, variation });
      }
    }
    this.difficulties.sort((a, b) => DIFFICULTIES.indexOf(a.id) - DIFFICULTIES.indexOf(b.id));
  }

  forPlayer(player) {
    const owned = VARIATIONS.filter((variation) => this.metadata[variation] && player.owns(this.metadata[variation].playData.characters.player));
    const song = new Song(this.id, this.metadata, owned);
    return song.difficulties.length ? song : null;
  }

  saveKey(difficulty) {
    const variation = this.variationOf(difficulty);
    return BASE_VARIATIONS.includes(variation) ? difficulty : `${difficulty}-${variation}`;
  }

  get name() {
    return this.metadata[this.difficulties[0]?.variation ?? 'default'].songName;
  }

  has(difficulty) {
    return this.difficulties.some((entry) => entry.id === difficulty);
  }

  variationOf(difficulty) {
    return this.difficulties.find((entry) => entry.id === difficulty)?.variation ?? 'default';
  }

  nameOf(difficulty) {
    return this.metadata[this.variationOf(difficulty)].songName;
  }

  bpmOf(difficulty) {
    return Math.round(this.metadata[this.variationOf(difficulty)].timeChanges[0].bpm);
  }

  ratingOf(difficulty) {
    return this.metadata[this.variationOf(difficulty)].playData.ratings?.[difficulty] ?? 0;
  }

  opponentOf(difficulty) {
    return this.metadata[this.variationOf(difficulty)].playData.characters.opponent;
  }

  albumOf(difficulty) {
    return this.metadata[this.variationOf(difficulty)].playData.album ?? null;
  }

  stickerPackOf(difficulty) {
    return this.metadata[this.variationOf(difficulty)].playData.stickerPack ?? null;
  }

  instrumental(variation) {
    const id = this.metadata[variation].playData.characters.instrumental;
    return Paths.song(this.id, id ? `Inst-${id}` : 'Inst');
  }

  voices(variation, list, character) {
    const suffix = suffixOf(variation);
    const explicit = (list ?? []).map((id) => Paths.song(this.id, `Voices-${id}${suffix}`));
    if (explicit.length && explicit.every(Boolean)) return explicit;
    for (const ending of suffix ? [suffix, ''] : ['']) {
      const parts = (character ?? '').split('-');
      while (parts.length) {
        const path = Paths.song(this.id, `Voices-${parts.join('-')}${ending}`);
        if (path) return [path];
        parts.pop();
      }
    }
    return [];
  }

  preview(difficulty) {
    return this.instrumental(this.variationOf(difficulty));
  }

  async chart(variation, difficulty) {
    const data = await Assets.json(Paths.data(`songs/${this.id}/${this.id}-chart${suffixOf(variation)}.json`));
    const notes = data.notes[difficulty] ?? [];
    return {
      scrollSpeed: data.scrollSpeed[difficulty] ?? data.scrollSpeed.default ?? 1,
      events: data.events.map((event) => ({ time: event.t, kind: event.e, value: event.v, done: false })).sort((a, b) => a.time - b.time),
      notes: notes.map((note) => ({ time: note.t, direction: note.d % 4, player: Math.floor(note.d / 4) === 0, length: note.l ?? 0, kind: note.k ?? '' })).sort((a, b) => a.time - b.time),
      extra: data.notes
    };
  }
}

export class Player {
  constructor(id, data, others) {
    this.id = id;
    this.data = data;
    this.others = others;
  }

  owns(character) {
    if (this.data.ownedChars.includes(character)) return true;
    return Boolean(this.data.showUnownedChars) && !this.others.some((data) => data.ownedChars.includes(character));
  }
}

const songs = new Map();
let players = null;
const levels = new Map();

export const Registry = {
  loadSong(id) {
    if (!songs.has(id)) {
      const request = (async () => {
        const metadata = { default: await Assets.json(Paths.data(`songs/${id}/${id}-metadata.json`), true) };
        for (const variation of VARIATIONS.slice(1)) {
          const path = Paths.data(`songs/${id}/${id}-metadata-${variation}.json`);
          if (Assets.exists(path)) metadata[variation] = await Assets.json(path, true);
        }
        return new Song(id, metadata);
      })();
      request.catch(() => songs.delete(id));
      songs.set(id, request);
    }
    return songs.get(id);
  },

  loadLevel(id) {
    if (!levels.has(id)) {
      const request = Assets.json(Paths.data(`levels/${id}.json`), true).then((data) => ({ id, ...data }));
      request.catch(() => levels.delete(id));
      levels.set(id, request);
    }
    return levels.get(id);
  },

  loadPlayers() {
    players ??= Promise.all(PLAYERS.map((id) => Assets.json(Paths.data(`players/${id}.json`), true))).then((list) => new Map(list.map((data, index) => [PLAYERS[index], new Player(PLAYERS[index], data, list.filter((entry) => entry !== data))])));
    players.catch(() => (players = null));
    return players;
  },

  async playerOf(character) {
    const list = [...(await Registry.loadPlayers()).values()];
    return list.find((player) => player.data.ownedChars.includes(character)) ?? list.find((player) => player.owns(character));
  },

  loadLevels() {
    return Promise.all(LEVELS.map(Registry.loadLevel));
  },

  character(id) {
    return Assets.json(Paths.data(`characters/${id}.json`));
  },

  stage(id) {
    return Assets.json(Paths.data(`stages/${id}.json`));
  },

  noteStyle(id) {
    return Assets.json(Paths.data(`notestyles/${id}.json`));
  }
};
