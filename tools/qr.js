// Draws site/icons/invite.svg: a version 3-M QR code (29x29) for the invite link. Usage: node tools/qr.js
import { writeFileSync } from 'node:fs';
const text = 'https://f0rger123.github.io/wobblum/?hi', N = 29, DATA = 44, EC = 26;
const bytes = [...Buffer.from(text)];
if (bytes.length > 42) throw new Error('Link too long for this size');
const bits = [];
const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8)); put(0, Math.min(4, DATA * 8 - bits.length));
while (bits.length % 8) bits.push(0);
const words = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));
for (let k = 0; words.length < DATA; k++) words.push(k % 2 ? 17 : 236);
// Error correction over GF(256)
const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 285; }
const mul = (a, b) => (a && b ? exp[(log[a] + log[b]) % 255] : 0);
let gen = [1]; for (let i = 0; i < EC; i++) { const g = Array(gen.length + 1).fill(0); gen.forEach((c, k) => { g[k] ^= c; g[k + 1] ^= mul(c, exp[i]); }); gen = g; }
const rem = [...words, ...Array(EC).fill(0)];
for (let i = 0; i < DATA; i++) { const c = rem[i]; gen.forEach((g, k) => { rem[i + k] ^= mul(g, c); }); }
const stream = [...words, ...rem.slice(DATA)].flatMap(w => [7, 6, 5, 4, 3, 2, 1, 0].map(i => w >> i & 1));

const m = Array.from({ length: N }, () => Array(N).fill(null));
const square = (r, c, size, on) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (m[r + y]?.[c + x] !== undefined) m[r + y][c + x] = on(Math.max(Math.abs(y - (size >> 1)), Math.abs(x - (size >> 1)))); };
for (const [r, c] of [[-1, -1], [-1, N - 8], [N - 8, -1]]) square(r, c, 9, d => +(d !== 4 && d !== 2));
square(20, 20, 5, d => +(d !== 1));
for (let i = 8; i < N - 8; i++) m[6][i] = m[i][6] = +(i % 2 === 0);
// Format: level M, mask 0
let f = 0, fmt = 0; { let d = 0 << 10; for (let i = 14; i >= 10; i--) if (d >> i & 1) d ^= 1335 << (i - 10); f = d; fmt = f ^ 21522; }
for (let i = 0; i < 15; i++) {
  const b = fmt >> i & 1;
  if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[N - 15 + i][8] = b;
  if (i < 8) m[8][N - 1 - i] = b; else if (i < 9) m[8][15 - i] = b; else m[8][14 - i] = b;
}
m[N - 8][8] = 1;
let k = 0, up = true;
for (let c = N - 1; c > 0; c -= 2) { if (c === 6) c--; for (let q = 0; q < N; q++) { const r = up ? N - 1 - q : q; for (const x of [c, c - 1]) if (m[r][x] === null) m[r][x] = (stream[k++] || 0) ^ +((r + x) % 2 === 0); } up = !up; }
let d = ''; m.forEach((row, y) => row.forEach((v, x) => { if (v) d += `M${x + 4} ${y + 4}h1v1h-1z`; }));
writeFileSync(new URL('../site/icons/invite.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 37 37" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h37v37H0z"/><path fill="#2b1a3d" d="${d}"/></svg>\n`);
if (process.argv[2]) console.log(m.map(r => r.join('')).join('\n'));
