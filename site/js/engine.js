// Pure game rules and solver. No DOM, so the page, the worker and the tests share it.
//
// Level: { w, h, rocks:[[x,y]], rafts:[{c, cells:[[x,y]], x, y, axis?, anchor?}],
//          gates:[{side:'L'|'R'|'T'|'B', at, len, c, tide?:0|1, lock?:n}], par }
// A gate with c = ANY (rainbow) takes every colour. A locked gate opens after `lock` departures and stays open.
// State: { pos:[{x,y}|null], gone }   null = departed

export const SIDES = { L: [-1, 0], R: [1, 0], T: [0, -1], B: [0, 1] };
export const ANY = 7;
const DIRS = Object.values(SIDES);

export const start = level => ({ pos: level.rafts.map(r => ({ x: r.x, y: r.y })), gone: 0 });
export const tideOf = state => state.gone % 2;
export const isOpen = (gate, state) => (gate.lock || 0) <= state.gone && (gate.tide === undefined || gate.tide === tideOf(state));
export const isAnchored = (level, state, i) => (level.rafts[i].anchor || 0) > state.gone;
export const isWon = state => state.pos.every(p => p === null);

/** Grid of blocked cells, ignoring raft `skip`. */
export function blockedGrid(level, state, skip) {
  const g = new Uint8Array(level.w * level.h);
  for (const [x, y] of level.rocks) g[y * level.w + x] = 1;
  level.rafts.forEach((r, i) => {
    const p = state.pos[i];
    if (i === skip || !p) return;
    for (const [cx, cy] of r.cells) g[(p.y + cy) * level.w + p.x + cx] = 1;
  });
  return g;
}

export function fits(level, grid, cells, x, y) {
  for (const [cx, cy] of cells) {
    const a = x + cx, b = y + cy;
    if (a < 0 || b < 0 || a >= level.w || b >= level.h || grid[b * level.w + a]) return false;
  }
  return true;
}

/** Index of an open gate the raft can leave through from (x,y), or -1. */
export function gateFrom(level, state, grid, i, x, y, onlySide) {
  const raft = level.rafts[i];
  for (let k = 0; k < level.gates.length; k++) {
    const g = level.gates[k];
    if ((g.c !== raft.c && g.c !== ANY) || !isOpen(g, state) || (onlySide && g.side !== onlySide)) continue;
    const horizontal = g.side === 'L' || g.side === 'R';
    if (raft.axis && raft.axis !== (horizontal ? 'h' : 'v')) continue;
    const [dx, dy] = SIDES[g.side];
    const clear = raft.cells.every(([cx, cy]) => {
      let a = x + cx, b = y + cy;
      const lane = horizontal ? b : a;
      if (lane < g.at || lane >= g.at + g.len) return false;
      while (a >= 0 && b >= 0 && a < level.w && b < level.h) {
        if (grid[b * level.w + a]) return false;
        a += dx; b += dy;
      }
      return true;
    });
    if (clear) return k;
  }
  return -1;
}

/** Everywhere raft i can slide in one move: { spots:[{x,y}], gate } */
export function reach(level, state, i) {
  const raft = level.rafts[i], p = state.pos[i];
  if (!p || isAnchored(level, state, i)) return { spots: [], gate: -1 };
  const grid = blockedGrid(level, state, i);
  const seen = new Uint8Array(level.w * level.h);
  const spots = [{ x: p.x, y: p.y }];
  seen[p.y * level.w + p.x] = 1;
  let gate = -1;
  for (let n = 0; n < spots.length; n++) {
    const s = spots[n];
    if (gate < 0) gate = gateFrom(level, state, grid, i, s.x, s.y);
    for (const [dx, dy] of DIRS) {
      if ((raft.axis === 'h' && dy) || (raft.axis === 'v' && dx)) continue;
      const x = s.x + dx, y = s.y + dy;
      if (x < 0 || y < 0 || x >= level.w || y >= level.h || seen[y * level.w + x]) continue;
      if (!fits(level, grid, raft.cells, x, y)) continue;
      seen[y * level.w + x] = 1;
      spots.push({ x, y });
    }
  }
  return { spots, gate };
}

/** Apply a move. `to` is {x,y} or 'out'. */
export function apply(state, i, to) {
  const pos = state.pos.slice();
  pos[i] = to === 'out' ? null : { x: to.x, y: to.y };
  return { pos, gone: state.gone + (to === 'out' ? 1 : 0) };
}

const keyOf = (level, s) =>
  String.fromCharCode(...s.pos.map(p => (p ? p.y * level.w + p.x : 200)));

/**
 * A* search. weight 1 gives the fewest moves; higher is faster but not always shortest.
 * Returns { status:'solved'|'impossible'|'unknown', moves:[{i,to}], expanded }.
 */
export function solve(level, from = start(level), { limit = 40000, weight = 1 } = {}) {
  const tidal = level.gates.some(g => g.tide !== undefined);
  const left = s => level.rafts.length - s.gone;
  const best = new Map([[keyOf(level, from), 0]]);
  const buckets = [];
  const push = n => (buckets[n.g + weight * left(n.s)] ||= []).push(n);
  push({ s: from, g: 0, prev: null, move: null });
  let expanded = 0;
  for (let f = 0; f < buckets.length; f++) {
    while (buckets[f] && buckets[f].length) {
      const node = buckets[f].pop();
      if (best.get(keyOf(level, node.s)) < node.g) continue;
      if (isWon(node.s)) {
        const moves = [];
        for (let n = node; n.prev; n = n.prev) moves.unshift(n.move);
        return { status: 'solved', moves, expanded };
      }
      if (++expanded > limit) return { status: 'unknown', moves: [], expanded };
      const next = [];
      let exit = false;
      for (let i = 0; i < level.rafts.length && !exit; i++) {
        if (!node.s.pos[i]) continue;
        const r = reach(level, node.s, i);
        if (r.gate >= 0) {
          // Without tides a departure only ever helps, so nothing else needs exploring.
          if (!tidal) { next.length = 0; exit = true; }
          next.push({ i, to: 'out' });
          if (exit) break;
        }
        for (let k = 1; k < r.spots.length; k++) next.push({ i, to: r.spots[k] });
      }
      for (const move of next) {
        const s = apply(node.s, move.i, move.to), g = node.g + 1, key = keyOf(level, s);
        if (best.has(key) && best.get(key) <= g) continue;
        best.set(key, g);
        const n = { s, g, prev: node, move };
        const nf = g + weight * left(s);
        if (nf < f) (buckets[f] ||= []).push(n); else push(n);
      }
    }
  }
  return { status: 'impossible', moves: [], expanded };
}

export function lanterns(moves, par) {
  if (moves <= par) return 3;
  return moves <= par + Math.max(2, Math.ceil(par * 0.4)) ? 2 : 1;
}
