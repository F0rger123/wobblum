// The menu's plate of jellies: poke them, stretch them, let go.
import { Jelly } from './jelly.js';
import { save } from './store.js';

const W = 400, H = 280, FLOOR = 236;
export class Stage {
  constructor(canvas, onPoke, onSnap) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    const big = [[0, 0], [1, 0], [0, 1], [1, 1]];
    this.jellies = [
      new Jelly({ cells: [[0, 0], [0, 1]], c: 2, U: 78, x: 30, y: FLOOR - 152, face: [39, 52] }),
      new Jelly({ cells: [[0, 0], [1, 0]], c: 4, U: 70, x: 252, y: FLOOR - 67, face: [70, 36] }),
      new Jelly({ cells: big, c: 0, U: 88, x: 108, y: FLOOR - 172, face: [88, 84], bold: true }),
    ];
    this.home = this.jellies.map(j => [j.tx, j.ty]);
    this.hop = this.jellies.map((_, i) => ({ at: 1 + i * 1.7, t: -1 }));
    this.look = [0, 0];
    const at = e => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; };
    canvas.addEventListener('pointerdown', e => {
      const [x, y] = at(e);
      const j = this.jellies.slice().reverse().find(q => x > q.px - 8 && y > q.py - 8 && x < q.px + q.box[2] + 8 && y < q.py + q.box[3] + 8);
      if (!j) return;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      j.poke(x, y, 700); j.grab(x, y);
      this.held = { j, x, y, far: 0 };
      onPoke(this.jellies.indexOf(j));
    });
    canvas.addEventListener('pointermove', e => {
      const [x, y] = at(e);
      this.look = [Math.max(-1, Math.min(1, (x - 200) / 120)), Math.max(-1, Math.min(1, (y - 140) / 90))];
      const h = this.held;
      if (h) { h.far = Math.hypot(x - h.x, y - h.y); h.j.pull(x - h.x, y - h.y); }
    });
    const end = () => { const h = this.held; if (!h) return; this.held = null; h.j.release(); if (h.far > 18) onSnap(Math.min(1, h.far / 120)); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  }
  start() {
    if (this.raf) return;
    const dpr = Math.min(devicePixelRatio || 1, 3), w = this.c.clientWidth || W;
    this.c.width = Math.round(w * dpr); this.c.height = Math.round(w * dpr * H / W);
    let last = performance.now(), bank = 0;
    const loop = now => {
      this.raf = requestAnimationFrame(loop);
      bank = Math.min(bank + (now - last) / 1000, 0.05); last = now;
      for (; bank >= 1 / 120; bank -= 1 / 120) this.step(1 / 120, now / 1000);
      this.draw(now / 1000);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  step(dt, t) {
    const quiet = save.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.jellies.forEach((j, i) => {
      const h = this.hop[i];
      if (!quiet && !this.held) {
        h.at -= dt;
        if (h.at < 0 && h.t < 0) { h.t = 0; h.at = 3 + Math.random() * 3.5; }
      }
      if (h.t >= 0) {
        // Crouch, leap, land with a splat.
        h.t += dt;
        const q = h.t / 0.62, air = q > 0.25 ? Math.sin(Math.min(1, (q - 0.25) / 0.75) * Math.PI) : 0;
        j.squeeze = q < 0.25 ? 0.16 * Math.sin(q * 4 * Math.PI / 2) : -0.1 * air;
        j.to(this.home[i][0], this.home[i][1] - air * 34 + (q < 0.25 ? 6 * q * 4 : 0));
        if (q >= 1) { h.t = -1; j.squeeze = 0; j.av += 4; j.to(...this.home[i]); j.asleep = false; }
      }
      j.step(dt, quiet);
    });
  }
  draw(t) {
    const c = this.ctx, k = this.c.width / W;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    // Cake stand.
    const plate = (y, rx, ry, col) => { c.beginPath(); c.ellipse(200, y, rx, ry, 0, 0, 7); c.fillStyle = col; c.fill(); };
    c.fillStyle = '#e8d3ff'; c.beginPath(); c.moveTo(172, 246); c.lineTo(228, 246); c.lineTo(240, 280); c.lineTo(160, 280); c.fill();
    plate(244, 194, 21, '#c9a9ee'); plate(236, 194, 21, '#fff'); plate(235, 170, 15, '#f0e4ff');
    this.jellies.forEach((j, i) => {
      const lift = Math.max(0, this.home[i][1] - j.py);
      c.save(); c.globalAlpha = 0.28 * (1 - lift / 60); c.beginPath(); c.ellipse(j.px + j.cx, FLOOR + 1, j.rad * (1 - lift / 160), 10, 0, 0, 7); c.fillStyle = '#4b1f7a'; c.fill(); c.restore();
      j.draw(c, { t, shadow: false, look: this.look, mood: this.held?.j === j || this.hop[i].t >= 0.15 ? 'wow' : 'calm', topping: i === 2 ? save.topping || 'cherry' : '', skin: save.skin, face: save.face });
    });
  }
}
