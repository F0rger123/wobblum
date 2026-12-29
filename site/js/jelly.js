// Soft-body jellies: a ring of springy points around each shape, drawn to look like set gelatin.
// Units: one board cell is U (100) world units.

const P = d => new Path2D(d);
// Every flavour has its own mark, so colour is never the only clue.
export const FLAVORS = [
  { name: 'cherry', fill: '#ff3f58', light: '#ff93a0', deep: '#b80f33', ink: '#5c0419', mark: P('M17 0A17 17 0 1 1-17 0 17 17 0 1 1 17 0Z') },
  { name: 'mango', fill: '#ffa41c', light: '#ffd57f', deep: '#cf6500', ink: '#5e2b00', mark: P('M-19-6H-6V-19H6V-6H19V6H6V19H-6V6H-19Z') },
  { name: 'berry blue', fill: '#2ea8ff', light: '#9bdcff', deep: '#0a62c4', ink: '#04285c', mark: P('M0-21 21 0 0 21-21 0Z') },
  { name: 'grape', fill: '#a765ff', light: '#d9b8ff', deep: '#6424c4', ink: '#2b0866', mark: P('M-18-16H18V-5H-18ZM-18 5H18V16H-18Z') },
  { name: 'lime', fill: '#6fd63a', light: '#c8f79a', deep: '#2f930f', ink: '#113f02', mark: P('M0-20 20 16H-20Z') },
  { name: 'bubblegum', fill: '#ff7cc8', light: '#ffc9ea', deep: '#d03593', ink: '#5e0a3d', mark: P('M-19-10-10-19 0-9 10-19 19-10 9 0 19 10 10 19 0 9-10 19-19 10-9 0Z') },
  { name: 'coconut', fill: '#f5ecff', light: '#ffffff', deep: '#b9a5d6', ink: '#43305f', mark: P('M-18-18H18V18H-18ZM-8-8V8H8V-8Z') },
  // Only ever a mouth: the one that eats everything.
  { name: 'rainbow', fill: '#fff6dc', light: '#ffffff', deep: '#8a5fd6', ink: '#2b1a3d', mark: P('M0-23 6.5-8 22-7 10 3 14 19 0 10-14 19-10 3-22-7-6.5-8Z') },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Rounded outline of a cell shape, as evenly spaced points. */
function outline(cells, U, gap, radius) {
  const has = (x, y) => cells.some(c => c[0] === x && c[1] === y);
  const next = new Map();
  const add = (a, b) => next.set(a.join(), b);
  for (const [x, y] of cells) {
    if (!has(x, y - 1)) add([x, y], [x + 1, y]);
    if (!has(x + 1, y)) add([x + 1, y], [x + 1, y + 1]);
    if (!has(x, y + 1)) add([x + 1, y + 1], [x, y + 1]);
    if (!has(x - 1, y)) add([x, y + 1], [x, y]);
  }
  const first = [...next.keys()][0], loop = [];
  for (let k = first; ;) { const p = k.split(',').map(Number); loop.push(p); k = next.get(k).join(); if (k === first) break; }
  const dir = (a, b) => [b[0] - a[0], b[1] - a[1]], n = loop.length, corners = [];
  for (let i = 0; i < n; i++) {
    const a = dir(loop[(i + n - 1) % n], loop[i]), b = dir(loop[i], loop[(i + 1) % n]);
    if (a[0] === b[0] && a[1] === b[1]) continue;
    // Step inward along both edges' normals.
    corners.push({ x: loop[i][0] * U + gap * (-a[1] - b[1]), y: loop[i][1] * U + gap * (a[0] + b[0]), a, b, r: a[0] * b[1] - a[1] * b[0] > 0 ? radius : radius * 0.5 });
  }
  const pts = [];
  corners.forEach((c, i) => {
    const d = corners[(i + 1) % corners.length];
    const s = [c.x - c.a[0] * c.r, c.y - c.a[1] * c.r], e = [c.x + c.b[0] * c.r, c.y + c.b[1] * c.r];
    for (let k = 0; k < 4; k++) {
      const t = k / 4, u = 1 - t;
      pts.push([u * u * s[0] + 2 * u * t * c.x + t * t * e[0], u * u * s[1] + 2 * u * t * c.y + t * t * e[1]]);
    }
    const f = [d.x - d.a[0] * d.r, d.y - d.a[1] * d.r], len = Math.hypot(f[0] - e[0], f[1] - e[1]);
    const m = Math.max(1, Math.round(len / (U * 0.15)));
    for (let k = 0; k < m; k++) pts.push([e[0] + (f[0] - e[0]) * k / m, e[1] + (f[1] - e[1]) * k / m]);
  });
  return pts;
}

export class Jelly {
  constructor({ cells, c, x = 0, y = 0, U = 100, face, bold = false }) {
    Object.assign(this, { cells, c, U, bold });
    this.rest = outline(cells, U, U * 0.045, U * 0.31);
    this.n = this.rest.length;
    const xs = this.rest.map(p => p[0]), ys = this.rest.map(p => p[1]);
    this.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    this.cx = cells.reduce((a, p) => a + p[0] + 0.5, 0) / cells.length * U;
    this.cy = cells.reduce((a, p) => a + p[1] + 0.5, 0) / cells.length * U;
    this.rad = Math.max(this.box[2] - this.box[0], this.box[3] - this.box[1]) / 2;
    // The face sits on the cell nearest the middle.
    const f = cells.slice().sort((a, b) => Math.hypot((a[0] + .5) * U - this.cx, (a[1] + .5) * U - this.cy) - Math.hypot((b[0] + .5) * U - this.cx, (b[1] + .5) * U - this.cy))[0];
    this.faceCell = f;
    // Square jellies wear one big face across the top.
    const square = !bold && cells.length === 4 && [0, 1].every(a => [0, 1].every(b => cells.some(q => q[0] === a && q[1] === b)));
    this.big = bold ? 1.5 : square ? 1.35 : 1;
    this.plain = square ? [[0, 0], [1, 0]] : [f];
    if (square) face = [U, U * 0.66];
    this.face = face || [(f[0] + 0.5) * U, (f[1] + 0.5) * U];
    this.px = this.tx = x; this.py = this.ty = y;
    this.vx = this.vy = 0;
    this.follow = 26;
    this.a = this.av = this.sh = this.sv = 0;     // whole-body stretch and lean
    this.pressX = this.pressY = 0;                // being pushed against something
    this.qx = this.qy = this.qvx = this.qvy = 0;  // fruit pieces lag behind the jelly
    this.X = new Float32Array(this.n); this.Y = new Float32Array(this.n);
    this.VX = new Float32Array(this.n); this.VY = new Float32Array(this.n);
    this.DX = new Float32Array(this.n); this.DY = new Float32Array(this.n);
    this.seed = Math.random() * 9;
    this.frozen = false;
    this.asleep = false;
    this.settle();
  }

  settle() {
    this.px = this.tx; this.py = this.ty;
    this.rest.forEach((p, i) => { this.X[i] = this.px + p[0]; this.Y[i] = this.py + p[1]; this.VX[i] = this.VY[i] = 0; });
    this.a = this.av = this.sh = this.sv = this.vx = this.vy = 0;
  }

  to(x, y) { if (x !== this.tx || y !== this.ty) { this.tx = x; this.ty = y; this.asleep = false; } }

  /** Prod the surface near a world point. */
  poke(x, y, power) {
    if (this.frozen) return;
    this.asleep = false;
    const reach = this.U * 0.9;
    for (let i = 0; i < this.n; i++) {
      const dx = this.X[i] - x, dy = this.Y[i] - y, d = Math.hypot(dx, dy) || 1;
      const f = power * Math.exp(-(d * d) / (reach * reach));
      this.VX[i] += dx / d * f; this.VY[i] += dy / d * f;
    }
    const lx = x - this.px - this.cx, ly = y - this.py - this.cy;
    this.av += (Math.abs(ly) > Math.abs(lx) ? 1 : -1) * power * 0.006;
    this.sv += clamp(lx * ly / (this.rad * this.rad), -1, 1) * power * 0.004;
  }

  /** Pinch the surface at a world point; pull() drags it, release() lets it spring back. */
  grab(x, y) {
    const w = this.U * 0.62;
    this.pinch = { w: Float32Array.from(this.X, (v, i) => Math.exp(-((v - x) ** 2 + (this.Y[i] - y) ** 2) / (w * w))), dx: 0, dy: 0 };
  }
  pull(dx, dy) {
    if (!this.pinch) return;
    const d = Math.hypot(dx, dy) || 1, m = this.rad * 1.5, s = m * (1 - Math.exp(-d / m)) / d;
    this.pinch.dx = dx * s; this.pinch.dy = dy * s; this.asleep = false;
  }
  release() { this.pinch = null; this.asleep = false; }

  step(dt, calm) {
    if (this.asleep) return;
    const f = 1 - Math.exp(-dt * this.follow);
    const nx = this.px + (this.tx - this.px) * f, ny = this.py + (this.ty - this.py) * f;
    this.vx = (nx - this.px) / dt; this.vy = (ny - this.py) / dt;
    this.px = nx; this.py = ny;
    if (this.frozen) { this.rest.forEach((p, i) => { this.X[i] = nx + p[0]; this.Y[i] = ny + p[1]; }); return; }

    const U = this.U, fast = calm ? 0.25 : 1, damp = calm ? 0.8 : 0.2;
    const sx = this.vx / U, sy = this.vy / U, speed = Math.hypot(sx, sy);
    const wantA = clamp((Math.abs(sx) - Math.abs(sy)) * 0.012 * fast, -0.14, 0.14) - 0.12 * Math.abs(this.pressX) + 0.12 * Math.abs(this.pressY) + (this.squeeze || 0);
    const wantS = clamp((sx + sy) * -0.0055 * fast, -0.08, 0.08);
    const w = 21;
    this.av += (w * w * (wantA - this.a) - 2 * damp * w * this.av) * dt; this.a = clamp(this.a + this.av * dt, -0.3, 0.3);
    this.sv += (w * w * 0.8 * (wantS - this.sh) - 2 * damp * w * this.sv) * dt; this.sh = clamp(this.sh + this.sv * dt, -0.2, 0.2);

    const ax = 1 + this.a, ay = 1 - this.a * 0.85, n = this.n, { X, Y, VX, VY, DX, DY } = this;
    const ox = this.px + this.cx + this.pressX * U * 0.07, oy = this.py + this.cy + this.pressY * U * 0.07;
    for (let i = 0; i < n; i++) {
      const lx = this.rest[i][0] - this.cx, ly = this.rest[i][1] - this.cy;
      let gx = ox + lx * ax + ly * this.sh, gy = oy + ly * ay + lx * this.sh * 0.5;
      if (this.pinch) { gx += this.pinch.dx * this.pinch.w[i]; gy += this.pinch.dy * this.pinch.w[i]; }
      DX[i] = X[i] - gx; DY[i] = Y[i] - gy;
    }
    // Leading edge is stiff, trailing edge drags: that is what makes it read as jelly.
    const c = calm ? 26 : 7.5, link = 1500, hx = speed ? sx / speed : 0, hy = speed ? sy / speed : 0, bias = Math.min(1, speed / 5) * 0.6;
    const cap = U * (this.pinch ? 0.75 : 0.17);
    let energy = Math.abs(this.av) + Math.abs(this.sv) + speed * 0.1;
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const front = ((this.rest[i][0] - this.cx) * hx + (this.rest[i][1] - this.cy) * hy) / this.rad;
      const k = 560 * (1 + bias * front);
      VX[i] += (-k * DX[i] + link * ((DX[a] + DX[b]) / 2 - DX[i]) - c * VX[i]) * dt;
      VY[i] += (-k * DY[i] + link * ((DY[a] + DY[b]) / 2 - DY[i]) - c * VY[i]) * dt;
      const gx = X[i] - DX[i], gy = Y[i] - DY[i];
      X[i] += VX[i] * dt; Y[i] += VY[i] * dt;
      if (Math.abs(X[i] - gx) > cap) { X[i] = gx + Math.sign(X[i] - gx) * cap; VX[i] *= 0.5; }
      if (Math.abs(Y[i] - gy) > cap) { Y[i] = gy + Math.sign(Y[i] - gy) * cap; VY[i] *= 0.5; }
      energy = Math.max(energy, (Math.abs(VX[i]) + Math.abs(VY[i])) * 0.01);
    }
    this.qvx += (-210 * this.qx - 6 * this.qvx - this.vx * 26) * dt; this.qx = clamp(this.qx + this.qvx * dt, -U * .12, U * .12);
    this.qvy += (-210 * this.qy - 6 * this.qvy - this.vy * 26) * dt; this.qy = clamp(this.qy + this.qvy * dt, -U * .12, U * .12);
    if (energy < 0.012 && !this.pinch && Math.abs(this.a - wantA) < 0.002) this.asleep = true;
  }

  path(ctx) {
    const { X, Y, n } = this;
    ctx.beginPath();
    ctx.moveTo((X[n - 1] + X[0]) / 2, (Y[n - 1] + Y[0]) / 2);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; ctx.quadraticCurveTo(X[i], Y[i], (X[i] + X[j]) / 2, (Y[i] + Y[j]) / 2); }
    ctx.closePath();
  }

  /** Where a point of the resting shape is now. */
  warp(x, y) {
    const lx = x - this.cx, ly = y - this.cy;
    let ex = 0, ey = 0;
    if (this.pinch) {
      const w = Math.exp(-0.9) * 0.55; ex = this.pinch.dx * w; ey = this.pinch.dy * w;
    }
    return [this.px + this.cx + lx * (1 + this.a) + ly * this.sh + this.qx + ex, this.py + this.cy + ly * (1 - this.a * 0.85) + lx * this.sh * 0.5 + this.qy + ey];
  }

  draw(ctx, { t = 0, topping, skin, mood = 'calm', look = [0, 0], glow = 0, shadow = true } = {}) {
    const F = FLAVORS[this.c], U = this.U, x = this.px, y = this.py, [l, top, r, bot] = this.box;
    if (shadow) {
      ctx.save(); ctx.translate(0, U * 0.1); this.path(ctx); ctx.fillStyle = 'rgb(10 2 24 / .42)'; ctx.fill(); ctx.restore();
    }
    // Body: light pours in from the top left and pools at the bottom right, as in real gelatin.
    const g = ctx.createLinearGradient(x + l, y + top, x + l + (r - l) * 0.35, y + bot);
    g.addColorStop(0, F.fill); g.addColorStop(0.55, F.fill); g.addColorStop(1, F.light);
    this.path(ctx); ctx.fillStyle = g; ctx.fill();
    ctx.save(); ctx.clip();
    const pool = ctx.createRadialGradient(x + r - U * .3, y + bot - U * .2, 0, x + r - U * .3, y + bot - U * .2, this.rad * 1.5);
    pool.addColorStop(0, F.light); pool.addColorStop(1, `${F.light}00`);
    ctx.globalAlpha = 0.75; ctx.fillStyle = pool; ctx.fillRect(x + l - U, y + top - U, r - l + 2 * U, bot - top + 2 * U);
    ctx.globalAlpha = 1;
    const rim = (dx, dy, color, width) => { ctx.save(); ctx.translate(dx, dy); this.path(ctx); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); ctx.restore(); };
    rim(0, 0, `${F.deep}88`, U * 0.09);
    rim(-U * .02, -U * 0.05, `${F.deep}aa`, U * 0.08);
    rim(U * .02, U * 0.075, 'rgb(255 255 255 / .42)', U * 0.055);
    // Trapped bubbles.
    ctx.fillStyle = 'rgb(255 255 255 / .34)';
    this.cells.forEach(([cx, cy], i) => {
      for (let k = 0; k < 3; k++) {
        const h = Math.sin((i * 7 + k * 3 + this.seed) * 12.9898) * 43758.5; const u = h - Math.floor(h), v = (u * 17.3) % 1;
        const [bx, by] = this.warp((cx + 0.2 + u * 0.6) * U, (cy + 0.2 + v * 0.6) * U);
        ctx.beginPath(); ctx.arc(bx, by, U * (0.018 + v * 0.022), 0, 7); ctx.fill();
      }
    });
    if (skin && SKINS[skin]) { ctx.save(); SKINS[skin].draw(ctx, this, F, t); ctx.restore(); }
    if (glow) { ctx.fillStyle = `rgb(255 255 255 / ${glow})`; ctx.fillRect(x + l - U, y + top - U, r - l + 2 * U, bot - top + 2 * U); }
    ctx.restore();

    // Fruit marks sit in every cell except the face.
    ctx.fillStyle = F.ink;
    for (const [cx, cy] of this.bold ? [] : this.cells) {
      if (this.plain.some(q => q[0] === cx && q[1] === cy)) continue;
      const [mx, my] = this.warp((cx + 0.5) * U, (cy + 0.5) * U);
      ctx.save(); ctx.translate(mx, my); ctx.scale(U / 100, U / 100); ctx.globalAlpha = 0.72; ctx.fill(F.mark, 'evenodd'); ctx.restore();
    }
    this.drawFace(ctx, F, t, mood, look, topping);
    // Wet highlights.
    ctx.strokeStyle = 'rgb(255 255 255 / .92)'; ctx.fillStyle = 'rgb(255 255 255 / .92)'; ctx.lineCap = 'round'; ctx.lineWidth = U * 0.075;
    for (const [cx, cy] of this.cells) {
      if (this.cells.some(c => (c[0] === cx && c[1] === cy - 1) || (c[0] === cx - 1 && c[1] === cy))) continue;
      const a = this.warp((cx + 0.17) * U, (cy + 0.33) * U), b = this.warp((cx + 0.33) * U, (cy + 0.17) * U), m = this.warp((cx + 0.19) * U, (cy + 0.19) * U), d = this.warp((cx + 0.47) * U, (cy + 0.155) * U);
      ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...m, ...b); ctx.stroke();
      ctx.beginPath(); ctx.arc(...d, U * 0.034, 0, 7); ctx.fill();
    }
  }

  drawFace(ctx, F, t, mood, look, topping) {
    const [fx, fy] = this.warp(...this.face), s = (this.U / 100) * this.big, one = !this.bold;
    ctx.save(); ctx.translate(fx, fy); ctx.scale(s, s); ctx.rotate(this.sh * 0.6);
    const e = one ? -9 : -6, blink = mood !== 'wow' && Math.sin(t * 0.9 + this.seed * 5) > 0.985;
    ctx.fillStyle = ctx.strokeStyle = F.ink; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
    for (const k of [-1, 1]) {
      const ex = k * 16, wow = mood === 'wow' ? 1.25 : 1;
      if (mood === 'cold' || blink) { ctx.beginPath(); ctx.arc(ex, e - 2, 6, 0.3, 2.85); ctx.stroke(); continue; }
      ctx.beginPath(); ctx.ellipse(ex + look[0] * 3, e + look[1] * 3, 7 * wow, 9 * wow, 0, 0, 7); ctx.fill();
      ctx.save(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + look[0] * 4 - 2, e + look[1] * 4 - 3.5, 3 * wow, 0, 7); ctx.fill(); ctx.restore();
    }
    // Cheeks and mouth. One-cell jellies carry their fruit mark as a chin badge.
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = F.deep;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * 28, e + 11, 6, 4, 0, 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = 4;
    if (mood === 'wow') { ctx.beginPath(); ctx.ellipse(0, e + 13, 5, 7, 0, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(0, e + 7, 6, 0.35, 2.8); ctx.stroke(); }
    if (one && this.cells.length === 1) { ctx.save(); ctx.translate(0, 27); ctx.scale(0.62, 0.62); ctx.globalAlpha = 0.85; ctx.fill(F.mark, 'evenodd'); ctx.restore(); }
    if (topping && TOPPINGS[topping]) { ctx.translate(0, one ? -25 : -34); if (one) ctx.scale(0.72, 0.72); TOPPINGS[topping].draw(ctx); }
    ctx.restore();
  }
}

const shape = (ctx, d, fill, stroke = '#2b1a3d', w = 3.5) => { const p = P(d); ctx.fillStyle = fill; ctx.fill(p); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(p); } };
/** Hats, bought with sprinkles. Origin is the top of the head. */
export const TOPPINGS = {
  cherry: { name: 'Cherry', price: 60, draw: c => { shape(c, 'M2-12Q6-30 18-36', 'transparent', '#3f7d1c', 4); shape(c, 'M14 0A13 13 0 1 1-12 0 13 13 0 1 1 14 0Z', '#e3123a'); shape(c, 'M-6-5A4 4 0 1 1-6-4Z', '#ffc2cc', null); } },
  sprout: { name: 'Sprout', price: 80, draw: c => { shape(c, 'M0 6Q-2-8 0-16', 'transparent', '#2c7a1a', 5); shape(c, 'M0-14Q-26-14-26-34-2-34 0-14Z', '#7ddb46'); shape(c, 'M0-14Q24-12 27-30 4-34 0-14Z', '#a6ee6a'); } },
  cream: { name: 'Whipped cream', price: 120, draw: c => { shape(c, 'M-26 6Q-34-8-18-12-20-26-4-26 0-40 8-30 20-24 14-12 34-8 26 6 0 14-26 6Z', '#fffaf0'); shape(c, 'M-16-4Q0 4 18-6M-8-17Q2-12 10-18', 'transparent', '#dccdb4', 3); } },
  bow: { name: 'Bow', price: 160, draw: c => { shape(c, 'M0-6Q-28-28-30-6-28 14 0-4 28 14 30-6 28-28 0-6Z', '#ff5fae'); shape(c, 'M7-5A7 7 0 1 1-7-5 7 7 0 1 1 7-5Z', '#ffc1e2'); } },
  party: { name: 'Party hat', price: 220, draw: c => { shape(c, 'M-20 6 0-40 20 6Q0 14-20 6Z', '#35c4ff'); shape(c, 'M-14-8 10-18M-18 2 15-7', 'transparent', '#fff', 5); shape(c, 'M8-42A8 8 0 1 1-8-42 8 8 0 1 1 8-42Z', '#ffd23f'); } },
  shades: { name: 'Shades', price: 300, draw: c => { shape(c, 'M-34 14H34L30 32Q18 40 6 30L2 22H-2L-6 30Q-18 40-30 32Z', '#2b1a3d', '#2b1a3d', 3); shape(c, 'M-26 18-18 18-26 28ZM10 18 18 18 10 28Z', '#8a78a8', null); } },
  chef: { name: 'Chef hat', price: 400, draw: c => { shape(c, 'M-20 6V-10Q-36-14-28-28-18-40-8-32 2-46 14-33 32-36 30-20 28-10 20-10V6Z', '#fff'); shape(c, 'M-20-2H20', 'transparent', '#c9bad9', 3); } },
  bunny: { name: 'Bunny ears', price: 450, draw: c => { shape(c, 'M-6 4Q-28-14-24-40-20-52-11-40-3-24-2 4ZM6 4Q28-14 24-40 20-52 11-40 3-24 2 4Z', '#fff'); shape(c, 'M-10-8Q-20-20-18-36M10-8Q20-20 18-36', 'transparent', '#ffa3cf', 5); } },
  halo: { name: 'Halo', price: 500, draw: c => { shape(c, 'M26-22A26 9 0 1 1-26-22 26 9 0 1 1 26-22Z', 'transparent', '#2b1a3d', 11); shape(c, 'M26-22A26 9 0 1 1-26-22 26 9 0 1 1 26-22Z', 'transparent', '#ffdf5e', 6); } },
  pirate: { name: 'Pirate hat', price: 600, draw: c => { shape(c, 'M-38 4Q-30-12-20-14-14-40 0-40 14-40 20-14 30-12 38 4 0-10-38 4Z', '#3a3a4a'); shape(c, 'M6-24A6 6 0 1 1-6-24 6 6 0 1 1 6-24Z', '#fff', null); shape(c, 'M-10-12 10-18M-10-18 10-12', 'transparent', '#fff', 3.5); } },
  phones: { name: 'Headphones', price: 700, draw: c => { shape(c, 'M-34 24Q-38-14 0-15 38-14 34 24', 'transparent', '#2b1a3d', 8); shape(c, 'M-42 14H-29V36H-42ZM29 14H42V36H29Z', '#ff3f58'); } },
  propeller: { name: 'Propeller cap', price: 800, draw: c => { shape(c, 'M-24 5Q-24-22 0-22 24-22 24 5Q0 11-24 5Z', '#ffd23f'); shape(c, 'M-8 7Q-10-14 0-22 10-14 8 7Z', '#ff3f58'); shape(c, 'M0-22V-32', 'transparent', '#2b1a3d', 4); shape(c, 'M0-32Q-16-42-28-32-14-26 0-32 16-42 28-32 14-26 0-32Z', '#35c4ff', '#2b1a3d', 3); } },
  wizard: { name: 'Wizard hat', price: 850, draw: c => { shape(c, 'M-34 4Q0-10 34 4 0 16-34 4Z', '#6b3fd6'); shape(c, 'M-20 0Q-8-22 6-50L10-32Q14-14 20 0 0 6-20 0Z', '#8d5bff'); shape(c, 'M-2-16 1-9 8-8 3-4 4 3-2-1-8 3-7-4-12-8-5-9Z', '#ffdf5e', null); } },
  donut: { name: 'Donut', price: 900, draw: c => { shape(c, 'M32-8A32 15 0 1 1-32-8 32 15 0 1 1 32-8Z', '#ffd9a0'); shape(c, 'M30-13Q30-1 20-4 12 4 2-2-8 5-16-3-30-1-30-13-22-26 0-26 22-26 30-13Z', '#ff8fd0', null); shape(c, 'M10-13A10 4 0 1 1-10-13 10 4 0 1 1 10-13Z', '#5b3a80', null); shape(c, 'M-22-14-17-17M16-8 21-10M-4-21 2-22M20-18 24-15', 'transparent', '#fff', 3.5); } },
  frog: { name: 'Frog hat', price: 950, draw: c => { shape(c, 'M-30 8Q-32-20 0-20 32-20 30 8 0-2-30 8Z', '#6fd63a'); for (const k of [-1, 1]) { c.save(); c.translate(k * 17, -22); shape(c, 'M10 0A10 10 0 1 1-10 0 10 10 0 1 1 10 0Z', '#a9f07a'); shape(c, 'M5 0A5 5 0 1 1-5 0 5 5 0 1 1 5 0Z', '#2b1a3d', null); c.restore(); } } },
  unicorn: { name: 'Unicorn horn', price: 1000, draw: c => { shape(c, 'M-11 3 2-46 13 3Q1 9-11 3Z', '#ffe9fb'); shape(c, 'M-8-6 11-13M-5-18 7-25', 'transparent', '#c986ff', 4); shape(c, 'M-30 8Q-28-10-13-8-14 4-30 8Z', '#8fe3ff'); } },
  crown: { name: 'Crown', price: 0, gift: true, draw: c => { shape(c, 'M-26 6-30-24-13-10 0-32 13-10 30-24 26 6Z', '#ffcf2e'); shape(c, 'M5-6A5 5 0 1 1-5-6 5 5 0 1 1 5-6Z', '#ff3f58', '#2b1a3d', 2.5); } },
};
const chance = n => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h); };
/** Finishes sit inside the jelly, faint enough that its color and mark stay clear. */
export const SKINS = {
  glitter: { name: 'Glitter', price: 200, draw(c, j, F, t) {
    c.fillStyle = '#fff';
    j.cells.forEach(([x, y], i) => { for (let k = 0; k < 9; k++) {
      const s = i * 31 + k * 7 + j.seed, [a, b] = j.warp((x + chance(s)) * j.U, (y + chance(s + 3)) * j.U), r = j.U * (0.02 + 0.05 * Math.max(0, Math.sin(t * 2.4 + s * 9)));
      c.beginPath(); c.moveTo(a, b - r); c.quadraticCurveTo(a, b, a + r, b); c.quadraticCurveTo(a, b, a, b + r); c.quadraticCurveTo(a, b, a - r, b); c.quadraticCurveTo(a, b, a, b - r); c.fill();
    } });
  } },
  soda: { name: 'Soda pop', price: 300, draw(c, j, F, t) {
    c.strokeStyle = 'rgb(255 255 255 / .75)'; c.lineWidth = j.U * 0.018;
    j.cells.forEach(([x, y], i) => { for (let k = 0; k < 5; k++) {
      const s = i * 17 + k * 5 + j.seed, up = (chance(s) + t * (0.18 + chance(s + 1) * 0.2)) % 1, [a, b] = j.warp((x + 0.12 + chance(s + 2) * 0.76 + Math.sin(t * 3 + s) * 0.02) * j.U, (y + 1 - up) * j.U);
      c.globalAlpha = Math.sin(up * Math.PI); c.beginPath(); c.arc(a, b, j.U * (0.025 + chance(s + 4) * 0.04), 0, 7); c.stroke();
    } });
  } },
  candy: { name: 'Candy stripe', price: 400, draw(c, j) {
    c.strokeStyle = 'rgb(255 255 255 / .3)'; c.lineWidth = j.U * 0.13;
    const [l, top, r, b] = j.box;
    for (let q = l - (b - top); q < r; q += j.U * 0.34) { c.beginPath(); c.moveTo(...j.warp(q, b)); c.lineTo(...j.warp(q + b - top, top)); c.stroke(); }
  } },
  marble: { name: 'Marble', price: 550, draw(c, j, F) {
    c.lineCap = 'round';
    for (const [x, y] of j.cells) for (const [col, w, o] of [[`${F.deep}66`, 0.07, 0], ['rgb(255 255 255 / .55)', 0.045, 0.1]]) {
      c.strokeStyle = col; c.lineWidth = j.U * w; c.beginPath();
      c.moveTo(...j.warp((x - 0.05) * j.U, (y + 0.3 + o) * j.U)); c.bezierCurveTo(...j.warp((x + 0.35) * j.U, (y - 0.1 + o) * j.U), ...j.warp((x + 0.6) * j.U, (y + 0.9 + o) * j.U), ...j.warp((x + 1.05) * j.U, (y + 0.55 + o) * j.U)); c.stroke();
    }
  } },
  galaxy: { name: 'Galaxy', price: 900, draw(c, j, F, t) {
    const [l, top, r, b] = j.box, g = c.createLinearGradient(j.px + l, j.py + top, j.px + r, j.py + b);
    g.addColorStop(0, `${F.ink}00`); g.addColorStop(0.5, `${F.ink}88`); g.addColorStop(1, `${F.ink}00`);
    c.fillStyle = g; c.fillRect(j.px + l - j.U, j.py + top - j.U, r - l + 2 * j.U, b - top + 2 * j.U);
    j.cells.forEach(([x, y], i) => { for (let k = 0; k < 12; k++) {
      const s = i * 41 + k * 3 + j.seed, [a, d] = j.warp((x + chance(s)) * j.U, (y + chance(s + 5)) * j.U);
      c.globalAlpha = 0.45 + 0.5 * Math.sin(t * 3 + s * 5); c.fillStyle = k % 4 ? '#fff' : '#ffe98a'; c.beginPath(); c.arc(a, d, j.U * (0.012 + chance(s + 8) * 0.018), 0, 7); c.fill();
    } });
  } },
};
/** What flies out when a mouth slurps. Drawn 20 units across. */
export const SPLASHES = {
  hearts: { name: 'Hearts', price: 180, art: [P('M0 9C-14-2-8-11 0-5 8-11 14-2 0 9Z')] },
  stars: { name: 'Stars', price: 260, art: [P('M0-11 3-4 11-3 5 2 7 10 0 5-7 10-5 2-11-3-3-4Z')] },
  confetti: { name: 'Confetti', price: 340, art: [P('M-8-3H8V3H-8Z'), P('M0-7 7 6H-7Z'), P('M-5-5H5V5H-5Z')], colors: ['#ff3f58', '#ffa41c', '#2ea8ff', '#a765ff', '#6fd63a', '#ffcf2e'] },
  notes: { name: 'Music notes', price: 420, art: [P('M-2 6A4 3.4 0 1 1-6 3L-3 3V-10L8-13V3A4 3.4 0 1 1 4 0H5V-7L0-6V6Z')] },
  donuts: { name: 'Donuts', price: 650, art: [P('M10 0A10 10 0 1 1-10 0 10 10 0 1 1 10 0ZM-4 0A4 4 0 1 0 4 0 4 4 0 1 0-4 0Z')], colors: ['#ff8fd0', '#ffd9a0', '#a9663a', '#fff6dc'] },
};
export const TRAYS = {
  plum: { name: 'Plum', price: 0, rim: '#5b3a80', rim2: '#7d57a8', bed: '#2b1a3d', dip: '#3a2552' },
  cocoa: { name: 'Cocoa', price: 150, rim: '#8a4b2c', rim2: '#b06a42', bed: '#3a1a10', dip: '#4d261a' },
  lagoon: { name: 'Lagoon', price: 150, rim: '#0f7f8c', rim2: '#2bacb5', bed: '#06343f', dip: '#0d4753' },
  licorice: { name: 'Licorice', price: 250, rim: '#3d3d4c', rim2: '#5e5e72', bed: '#15151d', dip: '#22222d' },
  rose: { name: 'Rose', price: 350, rim: '#b93b6c', rim2: '#e0668f', bed: '#4a0f2b', dip: '#61193b' },
  mint: { name: 'Mint', price: 450, rim: '#3aa57a', rim2: '#6fd0a5', bed: '#0d3b2c', dip: '#154d3b' },
  midnight: { name: 'Midnight', price: 550, rim: '#2f3f9e', rim2: '#5a6ce0', bed: '#0e1440', dip: '#182054' },
  peach: { name: 'Peach', price: 700, rim: '#ff8f6b', rim2: '#ffc0a3', bed: '#5a2015', dip: '#702c1f' },
  neon: { name: 'Neon', price: 900, rim: '#17171f', rim2: '#3dff9e', bed: '#08080c', dip: '#14141f' },
  gold: { name: 'Gold', price: 1200, rim: '#d99a00', rim2: '#ffe07a', bed: '#3d2600', dip: '#523500' },
};
