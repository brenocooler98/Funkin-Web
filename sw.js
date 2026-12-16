const CACHE = 'funkin-web-shell';
const ENTRY = ['./', 'app.webmanifest', 'css/style.css', 'data/manifest.json', 'icons/icon.svg', 'icons/icon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'js/main.js', 'wasm/engine.wasm'];
const IMPORTS = /(?:from\s*|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g;

const request = (url) => fetch(url, { cache: 'no-cache' });

async function precache() {
  const cache = await caches.open(CACHE);
  const seen = new Set();
  const visit = async (url) => {
    if (seen.has(url)) return;
    seen.add(url);
    const response = await request(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    const code = url.endsWith('.js') ? await response.clone().text() : '';
    await cache.put(url, response);
    await Promise.all([...code.matchAll(IMPORTS)].map((match) => visit(new URL(match[1], url).href)));
  };
  await Promise.all(ENTRY.map((path) => visit(new URL(path, registration.scope).href)));
}

async function respond(event) {
  const cache = await caches.open(CACHE);
  const page = event.request.mode === 'navigate';
  const key = page ? registration.scope : event.request.url.split(/[?#]/)[0];
  try {
    const response = await request(event.request.url);
    if (response.ok && !response.redirected) event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw error;
  }
}

addEventListener('install', (event) => {
  skipWaiting();
  event.waitUntil(precache());
});

addEventListener('activate', (event) => event.waitUntil(clients.claim()));

addEventListener('fetch', (event) => {
  const { url, method } = event.request;
  if (method !== 'GET' || !url.startsWith(registration.scope) || url.startsWith(`${registration.scope}assets/`)) return;
  event.respondWith(respond(event));
});
