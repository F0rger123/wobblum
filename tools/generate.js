// Adds missing worlds to site/js/levels.js. Worlds already shipped are kept as they are. Every level kept here has been solved, and par is the fewest moves.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { ANY, solve } from '../site/js/engine.js';

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SHAPES = [
  [[0, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [0, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 2]], [[0, 0], [1, 0], [2, 0], [1, 1]],
];
function turn(cells, n) {
  for (; n > 0; n--) cells = cells.map(([x, y]) => [-y, x]);
  const mx = Math.min(...cells.map(c => c[0])), my = Math.min(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [x - mx, y - my]);
}

function candidate(r, t) {
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const [w, h] = t.size[int(0, t.size.length - 1)];
  const used = new Set(), rocks = [], rafts = [];
  for (let n = int(...t.rocks); n > 0; n--) {
    const x = int(0, w - 1), y = int(0, h - 1);
    if (!used.has(`${x},${y}`)) { used.add(`${x},${y}`); rocks.push([x, y]); }
  }
  const colours = [0, 1, 2, 3, 4, 5, 6].sort(() => r() - 0.5).slice(0, int(...t.colours));
  const target = int(...t.rafts);
  for (let tries = 0; rafts.length < target && tries < 200; tries++) {
    const cells = turn(SHAPES[int(t.small ? 0 : 1, SHAPES.length - 1)], int(0, 3));
    const x = int(0, w - 1), y = int(0, h - 1);
    if (!cells.every(([a, b]) => x + a < w && y + b < h && !used.has(`${x + a},${y + b}`))) continue;
    cells.forEach(([a, b]) => used.add(`${x + a},${y + b}`));
    rafts.push({ c: colours[rafts.length % colours.length], cells, x, y });
  }
  if (rafts.length < target) return null;
  const gates = [], edge = new Set();
  // Some colours lose their own mouth and share one rainbow mouth.
  const shared = t.rainbow ? colours.slice(0, int(...t.rainbow)) : [];
  for (const c of t.rainbow ? [ANY, ...colours.filter(k => !shared.includes(k))] : colours) {
    const mine = rafts.filter(f => (c === ANY ? shared.includes(f.c) : f.c === c));
    if (!mine.length) continue;
    let placed = false;
    for (let tries = 0; tries < 30 && !placed; tries++) {
      const side = 'LRTB'[int(0, 3)], horizontal = side === 'L' || side === 'R';
      const span = horizontal ? h : w;
      const len = Math.max(...mine.map(f => 1 + Math.max(...f.cells.map(k => k[horizontal ? 1 : 0]))));
      if (len > span) continue;
      const at = int(0, span - len);
      const lanes = Array.from({ length: len }, (_, k) => side + (at + k));
      if (lanes.some(k => edge.has(k))) continue;
      lanes.forEach(k => edge.add(k));
      const gate = { side, at, len, c };
      if (r() < t.tide) gate.tide = int(0, 1);
      if (t.locks && r() < t.locks) gate.lock = int(1, Math.min(5, rafts.length - 2));
      gates.push(gate);
      for (const f of mine) if (r() < t.rails) f.axis = horizontal ? 'h' : 'v';
      placed = true;
    }
    if (!placed) return null;
  }
  for (const f of rafts) if (r() < t.anchors) f.anchor = int(1, Math.min(4, rafts.length - 2));
  const locked = gates.filter(g => g.lock).length;
  if (t.locks && !t.loose && (!locked || locked === gates.length)) return null;
  if (!t.loose && t.rails && !rafts.some(f => f.axis)) return null;
  if (!t.loose && t.anchors && !rafts.some(f => f.anchor)) return null;
  if (!t.loose && t.tide && gates.filter(g => g.tide !== undefined).length < 2) return null;
  return { w, h, rocks, rafts, gates };
}

// One entry per world, plus the daily mix.
const none = { rails: 0, anchors: 0, tide: 0 };
const TIERS = [
  { ...none, want: 20, size: [[4, 5], [5, 5]], rafts: [3, 6], colours: [2, 4], rocks: [0, 1], small: true, extra: [0, 5] },
  { ...none, want: 20, size: [[5, 5], [5, 6]], rafts: [5, 8], colours: [3, 5], rocks: [0, 2], rails: 0.3, extra: [1, 9] },
  { ...none, want: 20, size: [[5, 5], [5, 6]], rafts: [5, 8], colours: [3, 5], rocks: [0, 2], anchors: 0.3, extra: [1, 12] },
  { ...none, want: 20, size: [[5, 5], [5, 6]], rafts: [5, 7], colours: [3, 5], rocks: [0, 1], tide: 0.6, extra: [1, 12] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [4, 6], rocks: [0, 3], extra: [2, 14] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [3, 5], rocks: [0, 2], rails: 0.25, anchors: 0.25, extra: [2, 14] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 8], colours: [3, 5], rocks: [0, 2], anchors: 0.25, tide: 0.5, extra: [1, 14] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 8], colours: [3, 5], rocks: [0, 2], rails: 0.25, tide: 0.5, extra: [1, 14] },
  { ...none, want: 20, size: [[6, 6], [6, 7]], rafts: [7, 10], colours: [4, 6], rocks: [0, 3], rails: 0.15, anchors: 0.15, extra: [3, 16] },
  { ...none, want: 20, size: [[6, 6], [6, 7]], rafts: [7, 9], colours: [4, 6], rocks: [0, 3], rails: 0.2, anchors: 0.2, tide: 0.45, extra: [1, 16] },
  { ...none, want: 60, size: [[5, 6], [6, 6]], rafts: [6, 8], colours: [4, 5], rocks: [0, 2], rails: 0.15, anchors: 0.12, tide: 0.3, loose: true, extra: [1, 12] },
  { ...none, want: 20, size: [[5, 5], [5, 6]], rafts: [5, 8], colours: [4, 6], rocks: [0, 3], rainbow: [2, 3], extra: [1, 14] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [4, 6], rocks: [0, 3], rainbow: [2, 3], rails: 0.2, extra: [2, 15] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [4, 6], rocks: [0, 3], rainbow: [2, 3], anchors: 0.25, extra: [2, 15] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 8], colours: [4, 6], rocks: [0, 2], rainbow: [2, 2], tide: 0.5, extra: [1, 15] },
  { ...none, want: 20, size: [[6, 6], [6, 7]], rafts: [7, 9], colours: [4, 7], rocks: [0, 3], rainbow: [2, 3], rails: 0.18, anchors: 0.18, tide: 0.4, extra: [1, 18] },
  { ...none, want: 20, size: [[5, 5], [5, 6]], rafts: [5, 8], colours: [3, 5], rocks: [0, 2], locks: 0.5, extra: [1, 14] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [4, 6], rocks: [0, 3], locks: 0.45, rails: 0.25, extra: [2, 16] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 9], colours: [4, 6], rocks: [0, 3], locks: 0.45, anchors: 0.22, extra: [2, 16] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [7, 9], colours: [4, 6], rocks: [0, 3], locks: 0.45, rainbow: [2, 3], extra: [2, 16] },
  { ...none, want: 20, size: [[6, 6], [6, 7]], rafts: [7, 9], colours: [4, 6], rocks: [5, 8], extra: [3, 18] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [7, 9], colours: [4, 6], rocks: [0, 3], rails: 0.5, extra: [2, 16] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [7, 9], colours: [4, 6], rocks: [0, 3], anchors: 0.45, extra: [2, 16] },
  { ...none, want: 20, size: [[5, 6], [6, 6]], rafts: [6, 8], colours: [4, 6], rocks: [0, 2], locks: 0.35, tide: 0.45, extra: [1, 16] },
  { ...none, want: 20, size: [[6, 6], [6, 7]], rafts: [7, 9], colours: [4, 7], rocks: [0, 3], locks: 0.3, rainbow: [2, 3], rails: 0.15, anchors: 0.15, extra: [2, 18] },
  { ...none, want: 20, size: [[6, 7], [7, 7]], rafts: [8, 10], colours: [5, 7], rocks: [1, 4], locks: 0.3, rails: 0.18, anchors: 0.18, extra: [3, 20] },
];
const DAILY_TIER = 10;

/** Runs in a worker: generate and solve random boards until time is up. */
function harvest({ tier, seed, seconds }) {
  const t = TIERS[tier];
  const r = rng(seed), pool = [], end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const level = candidate(r, t);
    if (!level) continue;
    const s = solve(level, undefined, { limit: 5000 });
    if (s.status !== 'solved') continue;
    const more = s.moves.length - level.rafts.length;
    if (more < t.extra[0] || more > t.extra[1]) continue;
    level.par = s.moves.length;
    pool.push({ level, score: more * 3 + level.par + Math.log2(1 + s.expanded) });
  }
  return pool;
}

/** Skewed pick: a gentle start, then mostly the hardest boards found. */
function pick(pool, want, name) {
  if (pool.length < want) throw new Error(`${name}: only ${pool.length} boards, need ${want}. Give it more seconds.`);
  pool.sort((a, b) => a.score - b.score);
  const picks = new Set();
  for (let k = want - 1; k >= 0; k--) {
    const q = 1 - (1 - k / (want - 1)) ** 2.2;
    let at = Math.max(k, Math.round(q * (pool.length - 1)));
    while (picks.has(at)) at--;
    picks.add(at);
  }
  const out = [...picks].sort((a, b) => a - b).map(p => pool[p].level);
  console.log(`${name}: pool ${pool.length}, par ${out.map(l => l.par).join(' ')}`);
  return out;
}

if (!isMainThread) {
  parentPort.postMessage(harvest(workerData));
} else {
  // Boards found so far are kept in tools/.pool.json, so running again adds to them.
  const store = new URL('./.pool.json', import.meta.url), file = new URL('../site/js/levels.js', import.meta.url);
  const pools = existsSync(store) ? JSON.parse(readFileSync(store, 'utf8')) : [];
  TIERS.forEach((_, n) => { pools[n] ||= []; });
  const old = existsSync(file) ? await import(file) : { CAMPAIGN: [], DAILY: [] };
  const worldOf = n => (n > DAILY_TIER ? n - 1 : n);
  const todo = TIERS.map((_, n) => n).filter(n => (n === DAILY_TIER ? !old.DAILY.length : old.CAMPAIGN.length < (worldOf(n) + 1) * 20));
  const end = Date.now() + Number(process.argv[2] || 45) * 1000, busy = TIERS.map(() => 0);
  let seed = Date.now() % 1e9;
  const lane = async () => {
    while (Date.now() < end) {
      // Work on whichever world is furthest from having twice the boards it needs.
      const need = n => (pools[n].length + busy[n] * 2) / (TIERS[n].want * 2);
      if (todo.every(n => pools[n].length >= TIERS[n].want * 2)) return;
      const tier = todo.reduce((a, b) => (need(b) < need(a) ? b : a));
      busy[tier]++;
      const found = await new Promise((ok, bad) =>
        new Worker(new URL(import.meta.url), { workerData: { tier, seconds: 5, seed: seed++ } }).once('message', ok).once('error', bad));
      busy[tier]--;
      pools[tier].push(...found);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() * 0.6)) }, lane));
  writeFileSync(store, JSON.stringify(pools));
  console.log('found', pools.map((p, n) => `${p.length}/${TIERS[n].want}`).join(' '));
  const campaign = [...old.CAMPAIGN];
  let daily = old.DAILY;
  for (const n of todo) {
    const set = pick(pools[n], TIERS[n].want, `set ${n + 1}`);
    // Step through the dailies so easy and hard days alternate.
    if (n === DAILY_TIER) daily = set.map((_, k) => set[(k * 23) % set.length]);
    else campaign.push(...set);
  }
  const lines = a => '[\n' + a.map(l => JSON.stringify(l)).join(',\n') + '\n]';
  writeFileSync(file, `// Generated by tools/generate.js. Do not edit by hand.\nexport const CAMPAIGN = ${lines(campaign)};\nexport const DAILY = ${lines(daily)};\n`);
}
