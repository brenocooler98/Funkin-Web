import { writeFile } from 'node:fs/promises';

const REPO = 'FunkinCrew/Funkin.assets';
const ref = process.argv[2] ?? 'develop';
const headers = { accept: 'application/vnd.github+json' };

if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api(path) {
  const response = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { headers });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

const CUTSCENES = /^videos\/videos\/(\w+Cutscene(-censored)?|introSelect)\.(mkv|mp4)$/;
const ASSETS = /\.(png|xml|txt|json|ogg|mp3|ttf|otf|fnt|srt)$/;
const SKIPPED = /^(exclude|videos|art)\//;

const commit = (await api(`commits/${ref}`)).sha;
const tree = await api(`git/trees/${commit}?recursive=1`);
const entries = tree.tree
  .filter(({ type, path }) => type === 'blob' && (CUTSCENES.test(path) || (ASSETS.test(path) && !SKIPPED.test(path))))
  .map(({ path, size }) => [path, size])
  .sort(([a], [b]) => (a < b ? -1 : 1));
const files = Object.fromEntries(entries);

await writeFile(new URL('../data/manifest.json', import.meta.url), `${JSON.stringify({ commit, files }, null, 1)}\n`);
