// Copies site/ to dist/ and stamps the release: node tools/stamp.js <version> [news]
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const [version = 'local', news = 'Fixes and polish'] = process.argv.slice(2);
rmSync('dist', { recursive: true, force: true });
cpSync('site', 'dist', { recursive: true });
writeFileSync('dist/version.json', JSON.stringify({ version, news: news.split('\n')[0].slice(0, 90) }));
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && f.name !== 'sw.js')
  .map(f => relative('dist', join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .sort();
const sw = readFileSync('dist/sw.js', 'utf8');
// Fold the shared modules in, because some browsers cannot import inside a service worker.
const inline = ['day', 'reminder'].map(n => readFileSync(`dist/js/${n}.js`, 'utf8').replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n');
const out = sw.replace("import { reminder } from './js/reminder.js';", () => inline)
  .replace("const VERSION = 'dev';", () => `const VERSION = ${JSON.stringify(version)};`)
  .replace('const FILES = [];', () => `const FILES = ${JSON.stringify(['./', ...files])};`);
if (/^(import|export) /m.test(out) || out.includes('const FILES = [];') || out.includes("VERSION = 'dev'")) throw new Error('sw.js placeholders not found');
writeFileSync('dist/sw.js', out);
console.log(`dist/ ready: ${version}, ${files.length} files`);
