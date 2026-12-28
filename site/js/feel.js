// Touch and sound. Every sound is synthesised here, so there is nothing to download.
import { save } from './store.js';

const PATTERNS = { tick: 7, pick: 12, bump: 16, stuck: [18, 40, 18], slurp: [10, 24, 14, 24, 34], thaw: [8, 20, 8, 20, 22], win: [20, 50, 20, 50, 60], ui: 8, coin: [8, 30, 14] };
let tap = null;

/**
 * Android has the Vibration API. Safari on iPhone does not, but some iOS versions give a real
 * tick when a native switch control flips, so we flip a hidden one. Where Apple has closed that
 * off nothing happens, which is harmless.
 */
function iosTick() {
  if (!tap) {
    tap = document.createElement('label');
    tap.className = 'haptic';
    tap.setAttribute('aria-hidden', 'true');
    tap.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(tap);
  }
  tap.click();
}
export function buzz(kind) {
  if (!save.haptics) return;
  const p = PATTERNS[kind];
  if (navigator.vibrate) { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate(p); return; }
  iosTick();
  if (Array.isArray(p)) for (let n = 2, at = 0; n < p.length; n += 2) { at += p[n - 1] + 40; setTimeout(iosTick, at); }
}

/** Output chain: dry plus a small bright room, into a limiter. */
export function rig(ctx) {
  const out = ctx.createGain(), lim = ctx.createDynamicsCompressor(), room = ctx.createConvolver(), wet = ctx.createGain();
  lim.threshold.value = -14; lim.ratio.value = 8; lim.attack.value = 0.002; lim.release.value = 0.12;
  const n = ctx.sampleRate * 0.55, ir = ctx.createBuffer(2, n, ctx.sampleRate), hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.5; }
  const h = hiss.getChannelData(0); for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;
  room.buffer = ir; wet.gain.value = 0.16;
  out.connect(lim); out.connect(wet).connect(room).connect(lim); lim.connect(ctx.destination);
  return { ctx, out, hiss };
}

const env = (r, at, len, peak, attack = 0.006) => {
  const g = r.ctx.createGain(), t = r.ctx.currentTime + at;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(r.out); return g;
};
/** A round, wet blip whose pitch springs upward: the basic jelly noise. */
function bloop(r, f, at = 0, len = 0.16, peak = 0.3, bend = 1.9) {
  const t = r.ctx.currentTime + at;
  for (const [mul, vol] of [[1, 1], [2.01, 0.22]]) {
    const o = r.ctx.createOscillator();
    o.frequency.setValueAtTime(f * mul, t); o.frequency.exponentialRampToValueAtTime(f * mul * bend, t + len * 0.55);
    o.connect(env(r, at, len, peak * vol)); o.start(t); o.stop(t + len + 0.02);
  }
}
/** A blip that wobbles as it dies away. */
function boing(r, f, at, len, peak, depth = 0.16, rate = 13) {
  const t = r.ctx.currentTime + at, o = r.ctx.createOscillator(), l = r.ctx.createOscillator(), d = r.ctx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f * 0.7, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
  l.frequency.value = rate; d.gain.setValueAtTime(f * depth, t); d.gain.exponentialRampToValueAtTime(f * 0.005, t + len);
  l.connect(d).connect(o.frequency); o.connect(env(r, at, len, peak));
  o.start(t); l.start(t); o.stop(t + len + 0.02); l.stop(t + len + 0.02);
}
/** Filtered noise sweep: squish going down, slurp going up. */
function squish(r, from, to, at, len, peak, q = 5, flutter = 0) {
  const t = r.ctx.currentTime + at, s = r.ctx.createBufferSource(), b = r.ctx.createBiquadFilter(), g = env(r, at, len, peak, 0.012);
  s.buffer = r.hiss; s.loop = true; b.type = 'bandpass'; b.Q.value = q;
  b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(to, t + len);
  if (flutter) {
    const v = r.ctx.createGain(), l = r.ctx.createOscillator(), d = r.ctx.createGain();
    v.gain.value = 0.6; l.frequency.value = flutter; d.gain.value = 0.4; l.connect(d).connect(v.gain); s.connect(b).connect(v).connect(g); l.start(t); l.stop(t + len);
  } else s.connect(b).connect(g);
  s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
}
function mallet(r, f, at, peak = 0.22) {
  const t = r.ctx.currentTime + at;
  for (const [mul, vol, len] of [[1, 1, 0.5], [3.93, 0.28, 0.12], [9.2, 0.08, 0.05]]) {
    const o = r.ctx.createOscillator(); o.frequency.value = f * mul; o.connect(env(r, at, len, peak * vol, 0.003)); o.start(t); o.stop(t + len + 0.02);
  }
}
const note = n => 261.63 * 2 ** ((Math.floor(n / 5) * 12 + [0, 2, 4, 7, 9][n % 5]) / 12);

export const SOUNDS = {
  tick: (r, n) => { bloop(r, 250 + (n % 5) * 22, 0, 0.07, 0.17, 1.5); squish(r, 1100, 600, 0, 0.05, 0.05); },
  pick: r => { bloop(r, 210, 0, 0.14, 0.42, 2.1); squish(r, 700, 1700, 0, 0.09, 0.1); },
  drop: r => { boing(r, 170, 0, 0.34, 0.5); squish(r, 1300, 380, 0, 0.12, 0.13); },
  bump: r => { boing(r, 125, 0, 0.26, 0.55, 0.24, 17); squish(r, 900, 260, 0, 0.13, 0.18, 3); },
  stuck: r => { mallet(r, 1250, 0, 0.12); mallet(r, 1130, 0.08, 0.1); squish(r, 5200, 3600, 0, 0.07, 0.05, 2); },
  slurp: r => { squish(r, 420, 2900, 0, 0.36, 0.95, 5, 31); boing(r, 260, 0.02, 0.34, 0.26, 0.3, 22); },
  // Each jelly eaten in a puzzle plays the next note up.
  gulp: (r, n) => { bloop(r, note(n) * 0.75, 0, 0.2, 0.42, 1.9); mallet(r, note(n + 5), 0.05, 0.2); squish(r, 2200, 500, 0, 0.09, 0.2, 2); },
  thaw: r => { for (let k = 0; k < 9; k++) mallet(r, 1500 + Math.random() * 2200, k * 0.028, 0.07); squish(r, 6500, 2400, 0, 0.22, 0.16, 1.2); bloop(r, 300, 0.12, 0.2, 0.25, 2); },
  night: r => [7, 5, 3].forEach((n, k) => mallet(r, note(n), k * 0.09, 0.1)),
  day: r => [3, 5, 7].forEach((n, k) => mallet(r, note(n), k * 0.09, 0.1)),
  undo: r => bloop(r, 420, 0, 0.15, 0.22, 0.5),
  ui: r => { bloop(r, 330, 0, 0.09, 0.2, 1.7); squish(r, 900, 1800, 0, 0.05, 0.06); },
  coin: (r, n) => { mallet(r, note(9 + n % 6), 0, 0.12); mallet(r, note(12 + n % 6), 0.06, 0.14); },
  win: r => { [0, 2, 4, 5, 7, 9, 10].forEach((n, k) => { mallet(r, note(n + 5), k * 0.085, 0.2); bloop(r, note(n), k * 0.085, 0.14, 0.14); }); for (const n of [10, 12, 14]) mallet(r, note(n), 0.68, 0.16); boing(r, 196, 0.68, 0.7, 0.2, 0.08, 9); },
};

export const LOUD = 2.4;
let live;
export function sound(kind, n = 0) {
  if (!save.volume) return;
  try {
    if (!live) live = rig(new (window.AudioContext || window.webkitAudioContext)());
    if (live.ctx.state !== 'running') live.ctx.resume();
    live.out.gain.value = save.volume * LOUD;
    SOUNDS[kind](live, n);
  } catch { /* audio is optional */ }
}
