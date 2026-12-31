// Draws a puzzle on canvas and turns drags and arrow keys into moves.
import { ANY, SIDES, blockedGrid, fits, gateFrom, isAnchored, isOpen, reach } from './engine.js';
import { FLAVORS, Jelly, SPLASHES, TRAILS, TRAYS, paintTray } from './jelly.js';
import { save } from './store.js';

const U = 100, M = 60;
const SUN = new Path2D('M8 0A8 8 0 1 1-8 0 8 8 0 1 1 8 0ZM-2-15H2V-11H-2ZM-2 11H2V15H-2ZM-15-2H-11V2H-15ZM11-2H15V2H11Z');
const MOON = new Path2D('M4-12A12 12 0 1 0 12 5 10 10 0 0 1 4-12Z');
const calm = () => save.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
const round = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

export class Board {
  /** hooks: onMove(i, to), onStep(), onBump(), onStuck(i), onPick(i), onGone(i), onThaw(n), onFlip(night), onNotMine(i), onStick(i) */
  constructor(host, hooks) {
    this.host = host;
    this.hooks = hooks;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx = this.canvas.getContext('2d');
    this.keys = document.createElement('div');
    this.keys.className = 'keys';
    host.append(this.canvas, this.keys);
    this.focus = -1;
    this.drops = [];
    this.keys.addEventListener('click', e => { const i = Number(e.target.dataset.i ?? -1); if (this.aim && i >= 0) this.aim(i); });
    host.addEventListener('pointerdown', e => this.down(e));
    host.addEventListener('pointermove', e => this.move(e));
    host.addEventListener('pointerup', e => this.up(e));
    host.addEventListener('pointercancel', e => this.up(e));
    host.addEventListener('keydown', e => this.key(e));
    host.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    new ResizeObserver(() => this.fit()).observe(host);
  }

  load(level, state) {
    this.level = level;
    this.drag = this.ghost = null;
    this.hinted = -1;
    this.drops = [];
    this.leaving = [];
    this.words = [];
    this.quake = this.goo = this.chill = 0;
    this.aim = this.mine = null;
    this.dark = false; this.flare = 1;
    this.lamp = [level.w * U / 2, level.h * U / 2]; this.lampTo = [...this.lamp];
    if (this.turning) this.turn(0);
    this.gates = level.gates.map(() => ({ b: 0, v: 0, shut: 0 }));
    this.jellies = level.rafts.map((r, i) => {
      const p = state.pos[i] || r;
      return new Jelly({ cells: r.cells, c: r.c, x: p.x * U, y: p.y * U });
    });
    this.keys.replaceChildren(...level.rafts.map((_, i) => {
      const b = document.createElement('button');
      b.dataset.i = i;
      b.onfocus = () => { this.focus = b.matches(':focus-visible') ? i : -1; };
      b.onblur = () => { this.focus = -1; };
      return b;
    }));
    this.shown = null;
    this.sync(state, true);
    this.fit();
    // The tray lands: everything drops in and wobbles.
    this.born = performance.now();
    this.jellies.forEach((j, i) => { if (state.pos[i]) { j.av = 3.2 * (i % 2 ? 1 : -1); j.asleep = false; } });
    this.start();
  }

  fit() {
    if (!this.level) return;
    const { w, h } = this.level, W = w * U + 2 * M, H = h * U + 2 * M;
    const s = Math.min(this.host.clientWidth / W, this.host.clientHeight / H, 1.05);
    if (s <= 0) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    this.canvas.style.width = `${W * s}px`; this.canvas.style.height = `${H * s}px`;
    this.canvas.width = Math.round(W * s * dpr); this.canvas.height = Math.round(H * s * dpr);
    this.k = this.canvas.width / W;
    this.drawTray();
  }

  /** The tray never changes during a puzzle, so it is painted once. */
  drawTray() {
    const cv = this.tray = document.createElement('canvas');
    cv.width = this.canvas.width; cv.height = this.canvas.height;
    const c = cv.getContext('2d');
    c.scale(this.k, this.k);
    paintTray(c, TRAYS[save.tray] || TRAYS.plum, this.level.w, this.level.h, this.level.rocks, U, M);
  }

  sync(state, instant) {
    this.state = state;
    this.level.rafts.forEach((r, i) => {
      const p = state.pos[i], j = this.jellies[i], b = this.keys.children[i];
      b.disabled = !p;
      const held = isAnchored(this.level, state, i);
      b.setAttribute('aria-label', `${FLAVORS[r.c].name} jelly${p ? `, column ${p.x + 1}, row ${p.y + 1}` : ', gone'}${held ? `, frozen for ${r.anchor - state.gone} more` : ''}${r.axis ? (r.axis === 'h' ? ', slides sideways only' : ', slides up and down only') : ''}`);
      if (!p) { if (!this.leaving.some(l => l.i === i)) j.hidden = true; return; }
      if (j.hidden || this.leaving.some(l => l.i === i)) {
        // Brought back by undo.
        this.leaving = this.leaving.filter(l => l.i !== i);
        j.hidden = false; j.squeeze = 0; j.to(p.x * U, p.y * U); j.settle(); j.av = 6; j.asleep = false;
      }
      j.pressX = j.pressY = 0;
      if (this.drag?.i === i) return;
      j.follow = 26;
      j.to(p.x * U, p.y * U);
      if (instant) j.settle();
    });
    if (this.drag) {
      // Someone else moved a jelly while this one was in hand.
      const d = this.drag;
      d.grid = blockedGrid(this.level, state, d.i);
      if (!state.pos[d.i] || !this.free(d, d.x, d.y)) { this.drag = null; const p = state.pos[d.i]; if (p) this.jellies[d.i].to(p.x * U, p.y * U); }
    }
    if (instant || !this.leaving.length) this.reveal(instant);
  }

  /** Gates wake or doze and ice melts only after the last jelly has been slurped. */
  reveal(instant) {
    const s = this.state, night = s.gone % 2;
    const tidal = this.level.gates.some(g => g.tide !== undefined);
    if (!instant && tidal && this.shown && this.shown.gone % 2 !== night) this.hooks.onFlip(!!night);
    let thawed = 0;
    this.level.rafts.forEach((r, i) => {
      const j = this.jellies[i], cold = !!s.pos[i] && isAnchored(this.level, s, i);
      if (j.frozen && !cold && s.pos[i] && !instant) {
        thawed++;
        for (const [x, y] of r.cells) this.splash(j.px + (x + .5) * U, j.py + (y + .5) * U, ['#e8fbff', '#a9e6ff'], 9, 420, true);
        j.frozen = false; j.asleep = false; j.av = 9;
      }
      j.frozen = cold;
      j.count = (r.anchor || 0) - s.gone;
    });
    const was = this.shown?.gone ?? s.gone;
    this.level.gates.forEach((g, k) => { if (!instant && g.lock > was && g.lock <= s.gone) { const [x, y] = this.mouthAt(g); this.splash(x, y, ['#ffcf2e', '#fff6dc'], 14, 440, true); this.gates[k].v = 14; this.hooks.onUnlock?.(); } });
    this.shown = s;
    if (thawed) this.hooks.onThaw(thawed);
    if (instant) this.gates.forEach((g, k) => { g.shut = isOpen(this.level.gates[k], s) ? 0 : 1; });
  }

  /** A helper changed the tray itself: same jellies and mouths, new rules. */
  swap(level) {
    const old = this.level;
    this.level = level;
    this.clearHint();
    old.rafts.forEach((r, i) => { const j = this.jellies[i]; if (!j.hidden && r.axis && !level.rafts[i].axis) { this.splash(j.px + j.cx, j.py + j.cy, ['#f3cf94', '#7a4a1e'], 10, 380, true); j.av = 8; j.asleep = false; } });
    old.gates.forEach((g, k) => { if (JSON.stringify(g) !== JSON.stringify(level.gates[k])) { this.gates[k].v = 16; const [x, y] = this.mouthAt(g); this.splash(x, y, ['#ff3f58', '#ffcf2e', '#6fd63a', '#2ea8ff'], 14, 460); } });
    this.sync(this.state);
  }
  mouthAt(g) {
    const [dx, dy] = SIDES[g.side], mid = (g.at + g.len / 2) * U;
    return [dx ? (dx > 0 ? this.level.w * U + 26 : -26) : mid, dy ? (dy > 0 ? this.level.h * U + 26 : -26) : mid];
  }
  /** Lifts one jelly straight off the tray. */
  scoop(i) {
    const j = this.jellies[i], F = FLAVORS[j.c];
    j.hidden = true; j.frozen = false;
    for (const [x, y] of j.cells) this.splash(j.px + (x + .5) * U, j.py + (y + .5) * U, [F.fill, F.light], 14, 560);
    for (const o of this.jellies) if (!o.hidden) o.poke(j.px + j.cx, j.py + j.cy, 420);
    this.quake = 1;
  }
  /** The other player's jelly leaves: slide it out through its mouth. */
  away(i, before) {
    const r = reach(this.level, before, i), grid = blockedGrid(this.level, before, i);
    const from = r.spots.find(s => gateFrom(this.level, before, grid, i, s.x, s.y) === r.gate);
    if (r.gate >= 0 && from) this.leave(i, r.gate, from);
  }
  /** Big springy words. */
  say(text, x = this.level.w * U / 2, y = this.level.h * U / 2, size = 64) {
    const half = text.length * size * 0.3, W = this.level.w * U;
    this.words.push({ text, x: half * 2 > W + 80 ? W / 2 : Math.max(half - 40, Math.min(W - half + 40, x)), y: Math.max(size / 2, Math.min(this.level.h * U - size / 2, y)), size, t: 0, tilt: (Math.random() - .5) * .22 });
    if (this.words.length > 4) this.words.shift();
  }

  /* ---- Party pranks, played on this tray by the other phone ---- */
  prank(kind) {
    if (kind === 'goo') {
      this.goo = 4.5;
      const { w, h } = this.level;
      this.blobs = Array.from({ length: 7 }, (_, k) => ({ x: (0.12 + 0.76 * ((k * 0.39 + Math.random() * 0.2) % 1)) * w * U, y: (0.1 + 0.13 * k) * h * U, r: (0.75 + Math.random() * 0.5) * U, c: FLAVORS[k % 6] }));
    } else {
      this.drag = null; this.sync(this.state);
      if (kind === 'ice') this.chill = 2.6; else this.turn(5);
    }
    this.quake = 1;
  }
  turn(seconds) { this.turning = seconds; this.flip = seconds > 0; this.host.classList.toggle('turned', this.flip); }
  calmDown() { this.goo = Math.min(this.goo, 0.4); this.chill = 0; if (this.turning) this.turn(0); }

  splash(x, y, colors, n, power, shard) {
    const S = !shard && SPLASHES[save.splash];
    if (S?.colors) colors = S.colors;
    if (calm()) n = Math.ceil(n / 4);
    for (let i = 0; i < n && this.drops.length < 260; i++) {
      const a = Math.random() * 7, v = power * (0.3 + Math.random());
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 10, life: 1, fade: 1.3 + Math.random(), c: colors[i % colors.length], shard, spin: a, art: S && S.art[i % S.art.length] });
    }
  }

  /** Drops a little of the chosen trail as a jelly is dragged. */
  trace(d) {
    const T = TRAILS[save.trail], x = d.x * U, y = d.y * U;
    if (!T || calm() || this.drops.length > 200) return;
    d.tx ??= x; d.ty ??= y;
    const far = Math.hypot(x - d.tx, y - d.ty);
    if (far < (T.ribbon ? 10 : 24)) return;
    d.tx = x; d.ty = y; d.nth = (d.nth || 0) + 1;
    const cells = this.jellies[d.i].cells;
    for (const [cx, cy] of T.ribbon ? [cells[0]] : [cells[d.nth % cells.length], cells[(d.nth * 3 + 1) % cells.length]]) {
      const at = T.ribbon ? T.colors.map((c, k) => [c, (k - 2.5) * 13]) : [[T.colors[(d.nth + cx) % T.colors.length], 0]];
      for (const [c, off] of at) this.drops.push({ x: x + (cx + .5) * U + (T.ribbon ? off : (Math.random() - .5) * 60), y: y + (cy + .5) * U + (T.ribbon ? off : (Math.random() - .5) * 60), vx: 0, vy: 0, rise: T.rise, r: T.ribbon ? 11 : T.size * (.7 + Math.random() * .6), life: 1, fade: T.ribbon ? 2.4 : 1.5, c, spin: T.still ? 0 : Math.random() * 7, still: T.still, plain: T.ribbon, low: true, art: T.art && T.art[d.nth % T.art.length] });
    }
  }

  leave(i, gate, from) {
    const j = this.jellies[i], side = this.level.gates[gate].side;
    const w = Math.max(...j.cells.map(c => c[0])) + 1, h = Math.max(...j.cells.map(c => c[1])) + 1;
    j.pressX = j.pressY = 0;
    j.follow = 60;
    const gap = { L: from.x + w, R: this.level.w - from.x, T: from.y + h, B: this.level.h - from.y }[side];
    this.leaving.push({ i, gate, side, from, t: 0, far: gap * U + 30, span: calm() ? 0.22 : 0.4 });
  }

  /** Stops play, putting back anything still in hand. */
  freeze() { this.drag = null; this.locked = true; this.sync(this.state); }

  hint(move) {
    this.clearHint();
    this.hinted = move.i;
    const r = this.level.rafts[move.i];
    if (move.to !== 'out') this.ghost = new Jelly({ cells: r.cells, c: r.c, x: move.to.x * U, y: move.to.y * U });
    else this.hintGate = reach(this.level, this.state, move.i).gate;
  }
  clearHint() { this.hinted = -1; this.ghost = null; this.hintGate = -1; }

  /* ---- Input ---- */
  point(e) {
    const b = this.canvas.getBoundingClientRect(), s = (this.level.w * U + 2 * M) / b.width;
    // A flipped board is drawn upside down for the player across the table.
    return this.flip ? [(b.right - e.clientX) * s - M, (b.bottom - e.clientY) * s - M] : [(e.clientX - b.left) * s - M, (e.clientY - b.top) * s - M];
  }
  at(x, y) {
    let best = -1, near = 0.22 * U;
    this.level.rafts.forEach((r, i) => {
      const p = this.state.pos[i];
      if (!p) return;
      for (const [cx, cy] of r.cells) {
        const dx = Math.max((p.x + cx) * U - x, 0, x - (p.x + cx + 1) * U), dy = Math.max((p.y + cy) * U - y, 0, y - (p.y + cy + 1) * U), d = Math.hypot(dx, dy);
        if (d < near) { near = d; best = i; }
      }
    });
    return best;
  }

  down(e) {
    if (this.level) this.lampTo = this.point(e);
    if (this.drag || this.locked || !this.level) return;
    const [x, y] = this.point(e), i = this.at(x, y);
    if (i < 0) return;
    if (this.aim) { this.aim(i); return; }
    if (this.chill > 0) return;
    const p = this.state.pos[i], j = this.jellies[i];
    if (this.mine && !this.mine(i)) { j.shake = 1; this.hooks.onNotMine?.(i); return; }
    if (isAnchored(this.level, this.state, i)) { j.shake = 1; this.hooks.onStuck(i); return; }
    try { this.host.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.drag = { i, id: e.pointerId, sx: x, sy: y, from: p, x: p.x, y: p.y, cell: `${p.x},${p.y}`, grid: blockedGrid(this.level, this.state, i), hit: false };
    j.follow = 60;
    j.poke(x, y, 440);
    this.clearHint();
    this.hooks.onPick(i);
  }

  free(d, x, y) {
    const cells = this.level.rafts[d.i].cells, e = 1e-6;
    for (const a of new Set([Math.floor(x + e), Math.ceil(x - e)]))
      for (const b of new Set([Math.floor(y + e), Math.ceil(y - e)]))
        if (!fits(this.level, d.grid, cells, a, b)) return false;
    return true;
  }

  move(e) {
    const d = this.drag;
    if (this.level && (!d || e.pointerId === d.id)) this.lampTo = this.point(e);
    if (!d || e.pointerId !== d.id) return;
    const raft = this.level.rafts[d.i], [wx, wy] = this.point(e), j = this.jellies[d.i];
    const tx = raft.axis === 'v' ? d.from.x : d.from.x + (wx - d.sx) / U;
    const ty = raft.axis === 'h' ? d.from.y : d.from.y + (wy - d.sy) / U;
    const toward = (v, t) => (Math.abs(t - v) <= 0.1 ? t : v + Math.sign(t - v) * 0.1);
    // Small steps with corner forgiveness: a nearly lined-up jelly slips into the lane.
    const step = (axis, target) => {
      const other = axis === 'x' ? 'y' : 'x', v = toward(d[axis], target);
      if (v === d[axis]) return false;
      const ok = (a, b) => (axis === 'x' ? this.free(d, a, b) : this.free(d, b, a));
      if (ok(v, d[other])) { d[axis] = v; return true; }
      // Lining up costs a little ground the other way, so it must win back more than it gives up.
      // Without that check the two directions undo each other and the jelly sticks to the spot.
      const lane = Math.round(d[other]), aim = axis === 'x' ? ty : tx;
      if (lane !== d[other]) {
        let far = d[axis];
        for (let next = toward(far, target); next !== far && ok(next, lane); next = toward(far, target)) far = next;
        if (Math.abs(far - d[axis]) > Math.abs(lane - aim) - Math.abs(d[other] - aim) + 1e-6) { d[other] = lane; d[axis] = far; return true; }
      }
      const edge = Math.round(d[axis]);
      if (edge !== d[axis] && Math.sign(edge - d[axis]) === Math.sign(target - d[axis]) && ok(edge, d[other])) d[axis] = edge;
      return false;
    };
    for (let n = 0; n < 160; n++) {
      const xFirst = Math.abs(tx - d.x) >= Math.abs(ty - d.y);
      const a = xFirst ? step('x', tx) : step('y', ty), b = xFirst ? step('y', ty) : step('x', tx);
      if (!a && !b) break;
    }
    if (raft.axis && !d.told) {
      const gx = Math.abs(wx - d.sx), gy = Math.abs(wy - d.sy);
      if (raft.axis === 'v' ? gx > 60 && gx > gy : gy > 60 && gy > gx) { d.told = true; j.shake = 1; this.hooks.onStick?.(d.i); }
    }
    const cx = Math.round(d.x), cy = Math.round(d.y);
    // Pulling at least a third of a cell past the edge, in front of an open gate, gets slurped.
    const pull = [['L', d.x - tx], ['R', tx - d.x], ['T', d.y - ty], ['B', ty - d.y]].sort((a, b) => b[1] - a[1])[0];
    if (pull[1] > 0.33 && this.free(d, cx, cy)) {
      const k = gateFrom(this.level, this.state, d.grid, d.i, cx, cy, pull[0]);
      if (k >= 0) {
        this.drag = null;
        this.leave(d.i, k, { x: cx, y: cy });
        this.hooks.onMove(d.i, 'out');
        return;
      }
    }
    j.to(d.x * U, d.y * U);
    this.trace(d);
    // Pushing on something solid squashes the jelly and prods whatever it is leaning on.
    const px = Math.max(-1, Math.min(1, (tx - d.x) * 1.2)), py = Math.max(-1, Math.min(1, (ty - d.y) * 1.2));
    j.pressX = px; j.pressY = py; j.asleep = false;
    const hard = Math.max(Math.abs(px), Math.abs(py));
    if (hard > 0.3 && !d.hit) {
      d.hit = true;
      const hx = j.px + j.cx + Math.sign(px) * (Math.abs(px) > Math.abs(py) ? j.rad : 0), hy = j.py + j.cy + Math.sign(py) * (Math.abs(py) >= Math.abs(px) ? j.rad : 0);
      this.jellies.forEach((o, n) => { if (n !== d.i && !o.hidden && Math.hypot(o.px + o.cx - hx, o.py + o.cy - hy) < o.rad + U * .7) o.poke(hx, hy, 360); });
      this.hooks.onBump();
    } else if (hard < 0.12) d.hit = false;
    if (`${cx},${cy}` !== d.cell) { d.cell = `${cx},${cy}`; this.hooks.onStep(); }
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const to = { x: Math.round(d.x), y: Math.round(d.y) }, j = this.jellies[d.i];
    j.pressX = j.pressY = 0; j.follow = 26; j.asleep = false;
    j.to(to.x * U, to.y * U);
    if (to.x !== d.from.x || to.y !== d.from.y) this.hooks.onMove(d.i, to);
  }

  key(e) {
    const side = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'T', ArrowDown: 'B' }[e.key];
    const i = Number(e.target.dataset?.i ?? -1);
    if (!side || i < 0 || this.locked || this.drag || this.chill > 0) return;
    e.preventDefault();
    const p = this.state.pos[i];
    if (!p) return;
    if (this.mine && !this.mine(i)) { this.jellies[i].shake = 1; this.hooks.onNotMine?.(i); return; }
    if (isAnchored(this.level, this.state, i)) { this.jellies[i].shake = 1; this.hooks.onStuck(i); return; }
    const [dx, dy] = SIDES[side], to = { x: p.x + dx, y: p.y + dy }, raft = this.level.rafts[i];
    if (raft.axis && raft.axis !== (dx ? 'h' : 'v')) { this.jellies[i].shake = 1; this.hooks.onStick?.(i); return; }
    this.clearHint();
    if (reach(this.level, this.state, i).spots.some(s => s.x === to.x && s.y === to.y)) { this.hooks.onStep(); this.hooks.onMove(i, to); return; }
    const k = gateFrom(this.level, this.state, blockedGrid(this.level, this.state, i), i, p.x, p.y, side);
    if (k >= 0) { this.leave(i, k, p); this.hooks.onMove(i, 'out'); } else { this.jellies[i].av = dx ? -5 : 5; this.jellies[i].asleep = false; this.hooks.onBump(); }
  }

  /* ---- Animation ---- */
  start() {
    if (this.raf) return;
    let last = performance.now(), bank = 0;
    const loop = now => {
      this.raf = requestAnimationFrame(loop);
      // The last jelly goes down in slow motion.
      const slow = this.leaving.length && this.state.gone === this.level.rafts.length && !calm() ? 0.5 : 1;
      bank = Math.min(bank + (now - last) / 1000 * slow, 0.05);
      last = now;
      for (; bank >= 1 / 120; bank -= 1 / 120) this.step(1 / 120);
      this.draw(now / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  step(dt) {
    const quiet = calm();
    for (const l of this.leaving) {
      l.t += dt;
      const q = Math.min(1, l.t / l.span), j = this.jellies[l.i], [dx, dy] = SIDES[l.side], go = l.far * q * q;
      j.to(l.from.x * U + dx * go, l.from.y * U + dy * go);
      j.squeeze = (dx ? 0.2 : -0.2) * q;
      if (q === 1) this.gulp(l);
    }
    if (this.leaving.some(l => l.t >= l.span)) {
      this.leaving = this.leaving.filter(l => l.t < l.span);
      if (!this.leaving.length) this.reveal();
    }
    for (const j of this.jellies) if (!j.hidden) { j.step(dt, quiet); if (j.shake) j.shake = Math.max(0, j.shake - dt * 3.5); }
    this.gates.forEach((g, k) => {
      g.v += (-520 * g.b - 9 * g.v) * dt; g.b += g.v * dt;
      const want = this.shown && isOpen(this.level.gates[k], this.shown) ? 0 : 1;
      g.shut += (want - g.shut) * (1 - Math.exp(-dt * 14));
    });
    this.quake = Math.max(0, this.quake - dt * 3.2);
    this.goo = Math.max(0, this.goo - dt); this.chill = Math.max(0, this.chill - dt);
    if (this.turning) { this.turning -= dt; if (this.turning <= 0) { this.drag = null; this.sync(this.state); this.turn(0); } }
    this.flare = Math.max(0, this.flare - dt * 0.9);
    if (this.focus >= 0 && this.jellies[this.focus]) { const j = this.jellies[this.focus]; this.lampTo = [j.px + j.cx, j.py + j.cy]; }
    if (this.dark) for (const k of [0, 1]) this.lamp[k] += (this.lampTo[k] - this.lamp[k]) * (1 - Math.exp(-dt * 16));
    for (const w of this.words) w.t += dt;
    this.words = this.words.filter(w => w.t < 1.15);
    for (const p of this.drops) { p.x += p.vx * dt; p.y += p.vy * dt; const f = Math.exp(-dt * 4.5); p.vx *= f; p.vy *= f; if (p.rise) p.y -= p.rise * dt; p.life -= dt * p.fade; if (!p.still) p.spin += dt * 5; }
    this.drops = this.drops.filter(p => p.life > 0);
  }

  gulp(l) {
    const g = this.level.gates[l.gate], F = FLAVORS[this.jellies[l.i].c], [x, y] = this.mouthAt(g);
    this.jellies[l.i].hidden = true;
    this.jellies[l.i].squeeze = 0;
    this.gates[l.gate].v = 15;
    this.quake = Math.max(this.quake, 0.45);
    this.flare = 1;
    this.splash(x, y, [F.fill, F.light, F.fill], 20, 520);
    for (const j of this.jellies) if (!j.hidden && !j.frozen) j.poke(x, y, 190);
    this.hooks.onGone(l.i, x, y);
  }

  celebrate() {
    const { w, h } = this.level;
    for (let k = 0; k < 7; k++) setTimeout(() => this.splash(Math.random() * w * U, Math.random() * h * U, [FLAVORS[k].fill, FLAVORS[k].light], 16, 560), k * 90);
  }

  draw(t) {
    const c = this.ctx, { w, h } = this.level, W = w * U, H = h * U;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const jolt = calm() ? 0 : this.quake * this.quake * 9 * this.k, qx = Math.sin(t * 71) * jolt, qy = Math.cos(t * 83) * jolt;
    c.drawImage(this.tray, qx, qy);
    c.setTransform(this.k, 0, 0, this.k, M * this.k + qx, M * this.k + qy);
    if (this.ghost) { c.save(); c.globalAlpha = 0.35 + Math.sin(t * 6) * 0.12; this.ghost.draw(c, { t, shadow: false }); c.restore(); }
    this.drawDrops(c, true);
    const order = this.jellies.map((_, i) => i).filter(i => !this.jellies[i].hidden && !this.leaving.some(l => l.i === i));
    if (this.drag) { order.splice(order.indexOf(this.drag.i), 1); order.push(this.drag.i); }
    for (const l of this.leaving) {
      // Hidden once it is under the gate's lips.
      c.save(); c.beginPath(); c.rect(l.side === 'L' ? -M + 22 : -8, l.side === 'T' ? -M + 22 : -8, W + 16 + (l.side === 'L' || l.side === 'R' ? M - 30 : 0), H + 16 + (l.side === 'T' || l.side === 'B' ? M - 30 : 0)); c.clip();
      this.drawJelly(c, l.i, t); c.restore();
    }
    for (const i of order) this.drawJelly(c, i, t);
    this.level.gates.forEach((g, k) => this.drawGate(c, g, this.gates[k], W, H, t));
    this.drawDrops(c, false);
    if (this.dark) this.drawDark(c, W, H, t);
    if (this.goo) this.drawGoo(c);
    if (this.chill) {
      c.save(); c.globalAlpha = Math.min(0.62, this.chill * 2); round(c, -8, -8, W + 16, H + 16, 34); c.fillStyle = '#c4f0ff'; c.fill(); c.clip();
      c.globalAlpha = Math.min(1, this.chill * 2); c.strokeStyle = '#fff'; c.lineWidth = 8; c.lineCap = 'round';
      for (let q = 0; q < 9; q++) { const a = ((q * 0.37) % 1) * W, b = ((q * 0.61) % 1) * H; c.beginPath(); for (let s = 0; s < 3; s++) { const e = s * Math.PI / 3 + q; c.moveTo(a - Math.cos(e) * 34, b - Math.sin(e) * 34); c.lineTo(a + Math.cos(e) * 34, b + Math.sin(e) * 34); } c.stroke(); }
      c.restore();
    }
    for (const w of this.words) {
      const pop = calm() ? 1 : 1 + Math.cos(w.t * 21) * Math.exp(-w.t * 7) * -0.9;
      c.save(); c.translate(w.x, w.y - w.t * 46); c.rotate((this.flip && this.turning ? Math.PI : 0) + w.tilt); c.scale(pop, pop); c.globalAlpha = Math.min(1, (1.15 - w.t) * 4);
      c.font = `900 ${w.size}px ${this.font ||= getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.lineWidth = w.size * 0.28; c.strokeStyle = '#2b1a3d'; c.strokeText(w.text, 0, 4); c.fillStyle = '#ffcf2e'; c.fillText(w.text, 0, 0); c.restore();
    }
  }

  drawDrops(c, low) {
    for (const p of this.drops) {
      if (!!p.low !== low) continue;
      c.globalAlpha = Math.min(1, p.life * 2); c.fillStyle = p.c;
      const r = p.r * (0.4 + p.life * 0.6);
      if (p.art) { c.save(); c.translate(p.x, p.y); c.rotate(p.spin * 0.4); c.scale(r / 7, r / 7); c.fill(p.art, 'evenodd'); c.restore(); }
      else if (p.shard) { c.save(); c.translate(p.x, p.y); c.rotate(p.spin); c.fillRect(-r * .8, -r * .5, r * 1.6, r); c.restore(); }
      else { c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); if (p.plain) continue; c.fillStyle = 'rgb(255 255 255 / .7)'; c.beginPath(); c.arc(p.x - r * .3, p.y - r * .35, r * .28, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  /** Lights Out: only the ground around the finger can be seen, until a slurp flares. */
  drawDark(c, W, H, t) {
    const [x, y] = this.lamp, r = U * (1.75 + (calm() ? 0 : Math.sin(t * 9) * 0.03)), k = 0.97 * (1 - Math.min(1, this.flare * 1.6));
    const g = c.createRadialGradient(x, y, r * 0.35, x, y, r);
    g.addColorStop(0, 'rgb(16 6 34 / 0)'); g.addColorStop(0.7, 'rgb(16 6 34 / .55)'); g.addColorStop(1, 'rgb(16 6 34 / 1)');
    c.save(); round(c, -M + 4, -M + 2, W + 2 * M - 8, H + 2 * M - 12, 46); c.globalAlpha = k; c.fillStyle = g; c.fill(); c.restore();
  }

  drawGoo(c) {
    const fade = Math.min(1, this.goo * 2.2), run = 4.5 - this.goo;
    c.save(); round(c, -8, -8, this.level.w * U + 16, this.level.h * U + 16, 34); c.clip(); c.globalAlpha = fade;
    for (const b of this.blobs) {
      const r = b.r * Math.min(1, run * 9), y = b.y + run * 14;
      c.fillStyle = b.c.deep; c.beginPath();
      for (let k = 0; k <= 22; k++) { const a = k / 22 * Math.PI * 2, q = r * (1 + 0.13 * Math.sin(a * 5 + b.x)); c.lineTo(b.x + Math.cos(a) * q, y + 7 + Math.sin(a) * q); } c.fill();
      c.fillStyle = b.c.fill; c.beginPath();
      for (let k = 0; k <= 22; k++) { const a = k / 22 * Math.PI * 2, q = r * (1 + 0.13 * Math.sin(a * 5 + b.x)); c.lineTo(b.x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill();
      round(c, b.x - 13, y, 26, r + run * 30, 13); c.fill();
      c.fillStyle = 'rgb(255 255 255 / .75)'; c.beginPath(); c.ellipse(b.x - r * .4, y - r * .45, r * .24, r * .13, -0.6, 0, 7); c.fill();
    }
    c.restore();
  }

  drawJelly(c, i, t) {
    const j = this.jellies[i], r = this.level.rafts[i];
    c.save();
    if (j.shake) c.translate(Math.sin(j.shake * 26) * 7 * j.shake, 0);
    let stick, heads;
    if (r.axis) {
      const [fx, fy] = j.midCell, flat = r.axis === 'h', lane = flat ? fy : fx;
      const mine = r.cells.filter(q => (flat ? q[1] : q[0]) === lane).map(q => (flat ? q[0] : q[1]));
      const lo = Math.min(...mine) * U - 9, hi = (Math.max(...mine) + 1) * U + 9, mid = (lane + 0.8) * U;
      stick = () => { c.beginPath(); if (flat) { c.moveTo(j.px + lo, j.py + mid); c.lineTo(j.px + hi, j.py + mid); } else { c.moveTo(j.px + mid, j.py + lo); c.lineTo(j.px + mid, j.py + hi); } c.lineCap = 'round'; c.lineWidth = 13; c.strokeStyle = '#7a4a1e'; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#f3cf94'; c.stroke(); };
      stick();
      // An arrowhead at each end shows the only way it can go.
      heads = () => {
        c.beginPath();
        for (const [end, back] of [[lo + 21, 17], [hi - 21, -17]]) for (const side of [-15, 15]) {
          if (flat) { c.moveTo(j.px + end, j.py + mid); c.lineTo(j.px + end + back, j.py + mid + side); } else { c.moveTo(j.px + mid, j.py + end); c.lineTo(j.px + mid + side, j.py + end + back); }
        }
        c.lineCap = 'round'; c.lineWidth = 15; c.strokeStyle = '#7a4a1e'; c.stroke(); c.lineWidth = 7; c.strokeStyle = '#fff6dc'; c.stroke();
      };
    }
    if (this.focus === i) { j.path(c); c.lineWidth = 16; c.strokeStyle = '#fff'; c.stroke(); }
    j.draw(c, { t, topping: save.topping, skin: save.skin, glow: this.hinted === i || this.aim ? 0.18 + Math.sin(t * 7) * 0.18 : 0 });
    if (stick) { c.save(); c.globalAlpha = 0.75; stick(); c.restore(); heads(); }
    if (j.frozen) this.drawIce(c, j);
    if (this.mine && !this.mine(i)) {
      // The other player's jelly: veiled, with a dashed edge.
      c.save(); j.path(c); c.fillStyle = 'rgb(43 26 61 / .34)'; c.fill(); c.setLineDash([14, 12]); c.lineWidth = 7; c.strokeStyle = j.frozen ? '#2b1a3d' : '#fff'; c.stroke(); c.restore();
    }
    c.restore();
  }

  drawIce(c, j) {
    c.save();
    j.path(c); c.fillStyle = 'rgb(196 240 255 / .4)'; c.fill();
    c.lineWidth = 7; c.strokeStyle = '#eafcff'; c.stroke(); c.clip();
    c.strokeStyle = 'rgb(255 255 255 / .85)'; c.lineCap = 'round';
    for (const [x, y] of j.cells) {
      const a = j.px + x * U, b = j.py + y * U;
      c.lineWidth = 9; c.beginPath(); c.moveTo(a + 66, b + 92); c.lineTo(a + 92, b + 62); c.stroke();
      c.lineWidth = 4; c.beginPath(); c.moveTo(a + 52, b + 92); c.lineTo(a + 60, b + 84); c.moveTo(a + 8, b + 72); c.lineTo(a + 24, b + 80); c.lineTo(a + 28, b + 94); c.stroke();
    }
    c.restore();
    const x = j.px + (j.midCell[0] + 0.79) * U, y = j.py + (j.midCell[1] + 0.22) * U;
    c.beginPath(); c.arc(x, y, 20, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 5; c.strokeStyle = '#1b7fb8'; c.stroke();
    c.fillStyle = '#0c4a70'; c.font = `900 27px ${getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(j.count, x, y + 2);
  }

  rainbow(c, hw) {
    const f = c.createLinearGradient(-hw, 0, hw, 0);
    [0, 1, 4, 2, 3, 5].forEach((n, k) => { f.addColorStop(k / 6, FLAVORS[n].fill); f.addColorStop((k + 1) / 6, FLAVORS[n].fill); });
    return f;
  }

  drawGate(c, g, s, W, H, t) {
    const F = FLAVORS[g.c], L = g.len * U, a = g.at * U, shut = s.shut;
    const [x, y, rot, spin] = { L: [0, a, Math.PI / 2, -Math.PI / 2], T: [a + L, 0, Math.PI, Math.PI], R: [W, a + L, -Math.PI / 2, Math.PI / 2], B: [a, H, 0, 0] }[g.side];
    c.save(); c.translate(x, y); c.rotate(rot);
    // Local frame: x runs along the rim, +y points out of the tray.
    c.translate(L / 2, 26); c.scale(1 + s.b * 0.3 - shut * 0.02, 1 - s.b * 0.5 - shut * 0.1);
    const hw = L / 2 - 4;
    round(c, -hw, -26, hw * 2, 52, 22); c.fillStyle = F.deep; c.fill();
    round(c, -hw, -28, hw * 2, 46, 20); c.fillStyle = g.c === ANY ? this.rainbow(c, hw) : F.fill; c.fill();
    if (this.gates[this.hintGate] === s && shut < 0.5) { c.fillStyle = `rgb(255 255 255 / ${0.25 + Math.sin(t * 7) * 0.2})`; c.fill(); }
    c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = 'rgb(255 255 255 / .65)';
    c.beginPath(); c.moveTo(-hw + 18, -19); c.lineTo(hw - 18, -19); c.stroke();
    // A padlock shares the rim with the color mark, so both stay readable.
    const left = (g.lock || 0) - (this.shown?.gone || 0), room = L > U ? 34 : 25;
    c.globalAlpha = 1 - shut * (left > 0 ? 0.2 : 0.45);
    c.save(); c.translate(left > 0 ? -room : 0, 0); c.rotate(spin); c.scale(0.92, 0.92);
    if (g.c === ANY) { c.beginPath(); c.arc(0, 0, 27, 0, 7); c.fillStyle = F.fill; c.fill(); }
    c.fillStyle = F.ink; c.fill(F.mark, 'evenodd'); c.restore();
    c.strokeStyle = F.ink; c.lineWidth = 7; c.lineJoin = 'round';
    const bob = calm() ? 0 : Math.sin(t * 4) * 2.5;
    if (L > U && shut < 0.5 && left <= 0) for (const q of [-1, 1]) { const m = q * Math.min(hw - 40, 58); c.beginPath(); c.moveTo(m - 11, -5 + bob); c.lineTo(m, 6 + bob); c.lineTo(m + 11, -5 + bob); c.stroke(); }
    c.globalAlpha = 1;
    if (left > 0) {
      // Padlock showing how many more slurps it needs.
      c.save(); c.translate(room - 3, 0); c.rotate(spin); c.scale(0.86, 0.86); c.lineWidth = 8; c.strokeStyle = '#2b1a3d'; c.beginPath(); c.arc(0, -13, 13, Math.PI, 0); c.lineTo(13, -4); c.moveTo(-13, -13); c.lineTo(-13, -4); c.stroke();
      round(c, -23, -9, 46, 36, 10); c.fillStyle = '#ffcf2e'; c.fill(); c.lineWidth = 5; c.stroke();
      c.fillStyle = '#2b1a3d'; c.font = `900 28px ${this.font ||= getComputedStyle(document.body).fontFamily}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(left, 0, 11); c.restore();
    }
    if (g.tide !== undefined) {
      if (shut > 0.02) {
        // Asleep: a striped shutter covers the way in.
        c.save(); c.globalAlpha = shut; round(c, -hw - 2, -38, hw * 2 + 4, 22, 11); c.fillStyle = '#fff6dc'; c.fill(); c.clip();
        c.strokeStyle = '#2b1a3d'; c.lineWidth = 9; for (let q = -hw - 20; q < hw + 30; q += 26) { c.beginPath(); c.moveTo(q, -12); c.lineTo(q + 26, -42); c.stroke(); } c.restore();
      }
      for (const q of L > U ? [-1, 1] : [1]) {
        const tight = left > 0 && L === U;
        c.save(); c.translate(q * (tight ? hw - 2 : hw - 17), tight ? -20 : 5); c.rotate(spin); if (tight) c.scale(0.75, 0.75); c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fillStyle = g.tide ? '#2b1a3d' : '#fff6dc'; c.fill();
        c.scale(0.85, 0.85); c.fillStyle = g.tide ? '#ffe08a' : '#e07800'; c.fill(g.tide ? MOON : SUN); c.restore();
      }
    }
    c.restore();
  }
}
