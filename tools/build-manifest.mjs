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

const commit = (await api(`commits/${ref}`)).sha;
const tree = await api(`git/trees/${commit}?recursive=1`);
const files = tree.tree
  .filter((entry) => entry.type === 'blob')
  .map((entry) => entry.path)
  .filter((path) => /\.(png|xml|txt|json|ogg|mp3|ttf|otf)$/.test(path))
  .filter((path) => !/^(exclude|videos|art)\//.test(path))
  .sort();

await writeFile(new URL('../data/manifest.json', import.meta.url), `${JSON.stringify({ commit, files }, null, 1)}\n`);
