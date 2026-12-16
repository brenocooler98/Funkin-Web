import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const IMPORTS = /^import\s[^'"]*['"](\.{1,2}\/[^'"]+)['"]/gm;
const START = '<!-- modules -->';
const END = '<!-- /modules -->';

const seen = new Set();

async function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const code = await readFile(path.join(ROOT, file), 'utf8');
  for (const [, target] of code.matchAll(IMPORTS)) await visit(path.posix.join(path.posix.dirname(file), target));
}

await visit('js/main.js');
const links = [...seen].map((file) => `<link rel="modulepreload" href="${file}">`).join('\n');
const page = path.join(ROOT, 'index.html');
const html = await readFile(page, 'utf8');
const before = html.slice(0, html.indexOf(START) + START.length);
const after = html.slice(html.indexOf(END));
await writeFile(page, `${before}\n${links}\n${after}`);
process.stdout.write(`${seen.size} modules\n`);
