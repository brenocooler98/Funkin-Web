const KEY = 'funkin-web-version';
const CACHE = 'funkin-web-shell';
const TIMEOUT = 2500;
const INTERVAL = 300000;
const RETRY = 1000;
const WORKERS = 8;
const FILES = 'link[rel=modulepreload], link[rel=preload], link[rel=stylesheet], link[rel=manifest], link[rel=icon]';

let latest = 0;

async function deployed() {
  try {
    const response = await fetch('./', { method: 'HEAD', cache: 'no-cache', signal: AbortSignal.timeout(TIMEOUT) });
    return (response.ok && Date.parse(response.headers.get('last-modified'))) || 0;
  } catch {
    return 0;
  }
}

function current() {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return Infinity;
  }
}

function remember() {
  try {
    localStorage.setItem(KEY, latest);
  } catch {
    return false;
  }
  return true;
}

export const Update = {
  async check() {
    const returning = globalThis.caches?.has(CACHE).catch(() => false);
    latest = await deployed();
    const known = current();
    if (latest <= known) return false;
    if (known || (await returning)) return true;
    remember();
    return false;
  },

  async install(onProgress) {
    const files = ['./', ...[...document.querySelectorAll(FILES)].map((link) => link.href)];
    const total = files.length;
    let done = 0;
    let failed = false;
    const work = async () => {
      while (files.length) {
        try {
          const response = await fetch(files.shift(), { cache: 'no-cache' });
          await response.arrayBuffer();
          failed ||= !response.ok;
        } catch {
          failed = true;
        }
        onProgress(++done / total);
      }
    };
    await Promise.all(Array.from({ length: WORKERS }, work));
    if (!failed) remember();
  },

  watch(isIdle) {
    let checked = performance.now();
    let waiting = false;
    const reload = () => {
      if (isIdle() && !document.hidden) location.reload();
      else setTimeout(reload, RETRY);
    };
    const check = async () => {
      if (waiting || document.hidden || performance.now() - checked < INTERVAL) return;
      checked = performance.now();
      const found = await deployed();
      if (found <= Math.max(latest, current())) return;
      waiting = true;
      reload();
    };
    document.addEventListener('visibilitychange', check);
    setInterval(check, INTERVAL / 5);
  }
};
