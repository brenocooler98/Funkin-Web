import { ASSET_REPO, CACHE_NAME } from '../config.js';

const BUSY_DELAY = 8000;
const PREFETCH_ATTEMPTS = 6;

const store = new Map();
const pending = new Map();

let root = '';
let commit = '';
let files = new Map();
let local = false;
let cache = null;
let audioContext = null;
let soundExtension = 'ogg';

function encode(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function openCache() {
  if (local || !('caches' in globalThis)) return null;
  try {
    const name = `${CACHE_NAME}-${commit.slice(0, 12)}`;
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_NAME) && key !== name) await caches.delete(key);
    }
    return await caches.open(name);
  } catch {
    return null;
  }
}

async function request(url, attempts = 3) {
  for (let attempt = 1; ; attempt++) {
    let delay = 600 * attempt;
    try {
      const response = await fetch(url);
      if (response.ok) return response;
      if (response.status === 429) delay = BUSY_DELAY * attempt;
      if (response.status === 404 || attempt >= attempts) throw new Error(`${response.status} ${url}`);
    } catch (error) {
      if (attempt >= attempts) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

async function fetchFile(path) {
  const url = root + encode(path);
  const hit = cache ? await cache.match(url).catch(() => null) : null;
  if (hit) return hit;
  const response = await request(url);
  if (cache) cache.put(url, response.clone()).catch(() => {});
  return response;
}

function load(key, persist, loader) {
  const entry = store.get(key);
  if (entry) {
    entry.persist ||= persist;
    return Promise.resolve(entry.value);
  }
  const waiting = pending.get(key);
  if (waiting) {
    waiting.persist ||= persist;
    return waiting.promise;
  }
  const job = { persist };
  job.promise = loader()
    .then((value) => {
      store.set(key, { value, persist: job.persist });
      return value;
    })
    .finally(() => pending.delete(key));
  pending.set(key, job);
  return job.promise;
}

function fetchImage(path) {
  return fetchFile(path).then((response) => response.blob()).then((blob) => createImageBitmap(blob, { premultiplyAlpha: 'premultiply' }));
}

export const Assets = {
  async init(context) {
    audioContext = context;
    const manifest = await (await request('data/manifest.json')).json();
    commit = manifest.commit;
    files = new Map(Object.entries(manifest.files));
    const override = new URLSearchParams(location.search).get('assets');
    local = override === 'local';
    root = local ? 'assets/' : `https://raw.githubusercontent.com/${ASSET_REPO}/${commit}/`;
    const probe = document.createElement('audio');
    soundExtension = probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'mp3';
    cache = await openCache();
  },

  get cacheable() {
    return Boolean(cache);
  },

  size(path) {
    return files.get(path) ?? 0;
  },

  async saved() {
    if (!cache) return new Set();
    return new Set((await cache.keys()).map(({ url }) => decodeURIComponent(url.slice(root.length))));
  },

  evict(path) {
    return cache.delete(root + encode(path));
  },

  async prefetch(path) {
    const url = root + encode(path);
    if (await cache.match(url)) return;
    await cache.put(url, await request(url, PREFETCH_ATTEMPTS));
  },

  get soundExtension() {
    return soundExtension;
  },

  exists(path) {
    return files.has(path);
  },

  list(prefix) {
    return [...files.keys()].filter((path) => path.startsWith(prefix));
  },

  image(path, persist = false) {
    return load(path, persist, () => fetchImage(path));
  },

  text(path, persist = false) {
    return load(path, persist, async () => (await (await fetchFile(path)).text()).replace(/^﻿/, ''));
  },

  json(path, persist = false) {
    return load(`json:${path}`, persist, async () => {
      const text = await (await fetchFile(path)).text();
      return JSON.parse(text.replace(/^﻿/, ''));
    });
  },

  sound(path, persist = false) {
    return load(path, persist, async () => {
      const data = await (await fetchFile(path)).arrayBuffer();
      return audioContext.decodeAudioData(data);
    });
  },

  async bytes(path) {
    return (await fetchFile(path)).arrayBuffer();
  },

  custom(key, loader, persist = false) {
    return load(key, persist, loader);
  },

  async font(family, path, weight = 'normal') {
    const data = await (await fetchFile(path)).arrayBuffer();
    const face = new FontFace(family, data, { weight });
    await face.load();
    document.fonts.add(face);
  },

  get(key) {
    return store.get(key)?.value ?? null;
  },

  release(key) {
    const entry = store.get(key);
    if (entry && !entry.persist) store.delete(key);
  },

  purge() {
    for (const [key, entry] of store) {
      if (entry.persist) continue;
      if (entry.value instanceof ImageBitmap) entry.value.close();
      store.delete(key);
    }
  }
};

export const Paths = {
  split(key) {
    const index = key.indexOf(':');
    return index < 0 ? [null, key] : [key.slice(0, index), key.slice(index + 1)];
  },

  resolve(folder, key, extensions, level = null) {
    const [library, name] = Paths.split(key);
    const order = library ? [library === 'default' ? 'preload' : library] : [level, 'shared', 'preload'].filter(Boolean);
    for (const entry of order) {
      for (const extension of extensions) {
        const path = `${entry}/${folder}/${name}${extension}`;
        if (files.has(path)) return path;
      }
    }
    return null;
  },

  image(key, level) {
    return Paths.resolve('images', key, ['.png'], level);
  },

  atlasFolder(key, level) {
    return Paths.resolve('images', key, ['/Animation.json'], level)?.replace('/Animation.json', '') ?? null;
  },

  sound(key, level) {
    return Paths.resolve('sounds', key, [`.${soundExtension}`], level);
  },

  music(key) {
    const name = Paths.split(key)[1].split('/').pop();
    return Paths.resolve('music', key, [`/${name}.${soundExtension}`, `.${soundExtension}`]);
  },

  song(id, name) {
    const path = `songs/${id}/${name}.${soundExtension}`;
    return files.has(path) ? path : null;
  },

  data(path) {
    return `preload/data/${path}`;
  }
};
