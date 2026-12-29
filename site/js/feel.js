// Touch and sound. Every sound is synthesised here, so there is nothing to download.
import { save } from './store.js';

const PATTERNS = { tick: 7, pick: 12, bump: 16, stuck: [18, 40, 18], slurp: [10, 24, 14, 24, 34], thaw: [8, 20, 8, 20, 22], win: [20, 50, 20, 50, 60], ui: 8, coin: [8, 30, 14], combo: [12, 18, 20, 18, 30], goo: [40, 30, 60] };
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
  room.buffer = ir; wet.gain.value = 0.2;
  out.connect(lim); out.connect(wet).connect(room).connect(lim); // A gentle rounding of the very top, so stacked sounds never crackle.
  const soft = ctx.createWaveShaper(); soft.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = (i / 1024 - 1) * 2, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); });
  const half = ctx.createGain(); half.gain.value = 0.5;
  lim.connect(half).connect(soft).connect(ctx.destination);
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

/** A soft low body under a sound, so it lands instead of just beeping. */
function thump(r, from, to, at, len, peak) {
  const t = r.ctx.currentTime + at, o = r.ctx.createOscillator();
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len * 0.7);
  o.connect(env(r, at, len, peak, 0.004)); o.start(t); o.stop(t + len + 0.02);
}
/** Instruments for the tunes a slurp plays. Sold in the shop. */
const tones = (r, at, list) => { const t = r.ctx.currentTime + at; for (const [type, f, vol, len, attack = 0.004] of list) { const o = r.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(env(r, at, len, vol, attack)); o.start(t); o.stop(t + len + 0.02); } };
export const VOICES = {
  drops: { name: 'Water drops', price: 300, play: (r, f, at, v) => { bloop(r, f, at, 0.16, v * 1.1, 2.4); bloop(r, f * 1.5, at + 0.06, 0.1, v * 0.4, 2.2); } },
  piano: { name: 'Toy piano', price: 400, play: (r, f, at, v) => tones(r, at, [['triangle', f, v, 0.7], ['sine', f * 2.01, v * 0.5, 0.4], ['square', f * 3, v * 0.05, 0.08], ['sine', f * 5.9, v * 0.12, 0.09]]) },
  meow: { name: 'Kitty', price: 700, play: (r, f, at, v) => meow(r, f, at, v) },
  synth: { name: 'Night drive', price: 950, play: (r, f, at, v) => tones(r, at, [['sawtooth', f * 0.995, v * 0.22, 0.42, 0.015], ['sawtooth', f * 1.006, v * 0.22, 0.42, 0.015], ['square', f / 2, v * 0.18, 0.35, 0.01], ['sine', f * 2, v * 0.3, 0.6, 0.02]]) },
  box: { name: 'Music box', price: 250, play: (r, f, at, v) => tones(r, at, [['sine', f * 2, v * 0.8, 1.1], ['sine', f * 6.27, v * 0.16, 0.25], ['sine', f * 4, v * 0.2, 0.6]]) },
  harp: { name: 'Harp', price: 350, play: (r, f, at, v) => tones(r, at, [['triangle', f, v * 1.1, 0.9], ['sine', f * 2, v * 0.4, 0.5], ['triangle', f * 3.01, v * 0.1, 0.16]]) },
  arcade: { name: 'Arcade', price: 450, play: (r, f, at, v) => { tones(r, at, [['square', f, v * 0.3, 0.09]]); tones(r, at + 0.07, [['square', f * 1.5, v * 0.3, 0.16]]); } },
  bells: { name: 'Glass bells', price: 600, play: (r, f, at, v) => tones(r, at, [['sine', f, v * 0.6, 1.4], ['sine', f * 2.76, v * 0.35, 0.9], ['sine', f * 5.4, v * 0.14, 0.4]]) },
  choir: { name: 'Jelly choir', price: 800, play: (r, f, at, v) => tones(r, at, [['triangle', f * 0.997, v * 0.7, 0.55, 0.05], ['triangle', f * 1.004, v * 0.7, 0.55, 0.05], ['sine', f * 2, v * 0.35, 0.45, 0.07], ['sine', f / 2, v * 0.4, 0.5, 0.04]]) },
};
/** A small voice that slides up, then down: "mew". */
function meow(r, f, at, v) {
  const t = r.ctx.currentTime + at, o = r.ctx.createOscillator(), b = r.ctx.createBiquadFilter();
  while (f > 900) f /= 2;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.8, t); o.frequency.exponentialRampToValueAtTime(f * 1.15, t + 0.09); o.frequency.exponentialRampToValueAtTime(f * 0.75, t + 0.32);
  b.type = 'bandpass'; b.Q.value = 3; b.frequency.setValueAtTime(700, t); b.frequency.exponentialRampToValueAtTime(2300, t + 0.1); b.frequency.exponentialRampToValueAtTime(800, t + 0.32);
  o.connect(b).connect(env(r, at, 0.34, v * 1.5, 0.03)); o.start(t); o.stop(t + 0.36);
}
const sing = (r, f, at, v = 0.2) => (VOICES[save.voice] ? VOICES[save.voice].play(r, f, at, v) : mallet(r, f, at, v));

export const SOUNDS = {
  // Dragging runs up and down a scale, one note per square.
  tick: (r, n) => { const k = n % 16, up = k < 8 ? k : 15 - k; bloop(r, note(up) * 0.5, 0, 0.08, 0.16, 1.4); mallet(r, note(up + 5), 0, 0.035); squish(r, 1100, 600, 0, 0.05, 0.05); },
  pick: r => { bloop(r, 210, 0, 0.14, 0.4, 2.1); squish(r, 700, 1900, 0, 0.1, 0.12); thump(r, 170, 110, 0, 0.08, 0.2); },
  drop: r => { thump(r, 165, 62, 0, 0.2, 0.55); boing(r, 170, 0.01, 0.34, 0.36); squish(r, 1500, 340, 0, 0.12, 0.2, 2.5); },
  bump: r => { thump(r, 130, 58, 0, 0.17, 0.45); boing(r, 125, 0, 0.26, 0.4, 0.24, 17); squish(r, 900, 260, 0, 0.13, 0.18, 3); },
  stuck: r => { mallet(r, 1250, 0, 0.12); mallet(r, 1130, 0.08, 0.1); squish(r, 5200, 3600, 0, 0.07, 0.05, 2); },
  // Each slurp in a row is pulled a little higher.
  slurp: (r, n) => { const up = 1 + Math.min(n, 8) * 0.07; squish(r, 420 * up, 3000 * up, 0, 0.38, 0.95, 5, 31); squish(r, 260, 1500 * up, 0.03, 0.34, 0.3, 9, 47); boing(r, 260 * up, 0.02, 0.36, 0.26, 0.3, 22); },
  // Then a deep swallow, a wet pop, and the next note of the tune.
  gulp: (r, n) => { thump(r, 210, 48, 0, 0.26, 0.75); bloop(r, note(n) * 0.75, 0, 0.2, 0.36, 1.9); squish(r, 2600, 420, 0, 0.1, 0.3, 1.6); sing(r, note(n + 5), 0.05, 0.22); sing(r, note(n + 7), 0.11, 0.1); },
  combo: (r, n) => { const k = Math.min(n, 8); for (let q = 0; q <= k; q++) sing(r, note(5 + q + Math.floor(k / 2)), 0.1 + q * 0.045, 0.13); squish(r, 3000, 9000, 0.1, 0.1 + k * 0.05, 0.07, 1); },
  thaw: r => { for (let k = 0; k < 9; k++) mallet(r, 1500 + Math.random() * 2200, k * 0.028, 0.07); squish(r, 6500, 2400, 0, 0.22, 0.16, 1.2); thump(r, 240, 90, 0.1, 0.16, 0.3); bloop(r, 300, 0.12, 0.2, 0.25, 2); },
  unlock: r => { mallet(r, 2100, 0, 0.1); squish(r, 3800, 3000, 0.05, 0.03, 0.25, 2); thump(r, 320, 160, 0.06, 0.08, 0.3); [5, 7, 9].forEach((n, k) => sing(r, note(n), 0.13 + k * 0.06, 0.16)); },
  night: r => [7, 5, 3].forEach((n, k) => sing(r, note(n), k * 0.09, 0.1)),
  day: r => [3, 5, 7].forEach((n, k) => sing(r, note(n), k * 0.09, 0.1)),
  undo: r => { bloop(r, 420, 0, 0.15, 0.22, 0.5); squish(r, 1700, 600, 0, 0.12, 0.1); },
  ui: r => { bloop(r, 330, 0, 0.09, 0.2, 1.7); thump(r, 200, 120, 0, 0.06, 0.18); squish(r, 900, 1800, 0, 0.05, 0.06); },
  coin: (r, n) => { mallet(r, note(9 + n % 6), 0, 0.12); mallet(r, note(12 + n % 6), 0.06, 0.14); },
  buy: r => { [7, 9, 12, 14].forEach((n, k) => mallet(r, note(n), k * 0.055, 0.15)); squish(r, 5000, 9000, 0.05, 0.3, 0.08, 1); thump(r, 180, 80, 0, 0.14, 0.4); },
  spoon: r => { mallet(r, 1760, 0, 0.16); mallet(r, 2640, 0.02, 0.08); squish(r, 500, 3400, 0.05, 0.2, 0.6, 4); thump(r, 230, 55, 0.2, 0.24, 0.7); bloop(r, 260, 0.2, 0.2, 0.35, 2.2); },
  magic: r => { for (let k = 0; k < 12; k++) sing(r, note(5 + k), k * 0.035, 0.09); squish(r, 1200, 9000, 0, 0.5, 0.1, 1.2); boing(r, 330, 0.4, 0.4, 0.2, 0.1, 9); },
  tock: (r, n) => { mallet(r, n % 2 ? 880 : 740, 0, 0.16 + n * 0.02); thump(r, 150, 80, 0, 0.09, 0.35); },
  goo: r => { thump(r, 150, 40, 0, 0.34, 0.75); squish(r, 2400, 200, 0, 0.36, 0.8, 1.4, 19); for (let k = 0; k < 5; k++) bloop(r, 180 + k * 40, 0.16 + k * 0.07, 0.1, 0.18, 2); },
  ice: r => { for (let k = 0; k < 12; k++) mallet(r, 3600 - k * 190, k * 0.022, 0.07); squish(r, 9000, 2600, 0, 0.45, 0.16, 0.9); },
  turn: r => { boing(r, 200, 0, 0.5, 0.4, 0.5, 6); squish(r, 400, 2200, 0, 0.4, 0.35, 3); },
  hello: r => { bloop(r, 420, 0, 0.1, 0.25, 1.5); bloop(r, 560, 0.09, 0.13, 0.25, 1.5); },
  win: r => {
    thump(r, 120, 45, 0, 0.4, 0.5);
    [0, 2, 4, 5, 7, 9, 10].forEach((n, k) => { sing(r, note(n + 5), k * 0.085, 0.2); bloop(r, note(n), k * 0.085, 0.14, 0.12); });
    thump(r, 160, 52, 0.68, 0.4, 0.5);
    for (const n of [5, 10, 12, 14]) sing(r, note(n), 0.68, 0.16);
    for (let k = 0; k < 8; k++) mallet(r, note(14 + (k * 3) % 7), 0.85 + k * 0.07, 0.045);
    boing(r, 196, 0.68, 0.7, 0.18, 0.08, 9);
  },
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
    music();
  } catch { /* audio is optional */ }
}

/* ---- Optional background tune: four soft chords, with a melody that is never quite the same ---- */
let beat = 0, due = 0, timer = 0;
export function music() {
  const on = save.music && save.volume && live && !document.hidden;
  if (!on) { clearInterval(timer); timer = 0; return; }
  if (timer) return;
  due = live.ctx.currentTime + 0.1;
  timer = setInterval(() => {
    while (due < live.ctx.currentTime + 0.35) {
      const at = due - live.ctx.currentTime, chord = [0, 3, 1, 4][Math.floor(beat / 16) % 4], q = beat % 16;
      if (q % 8 === 0) tones(live, at, [['sine', note(chord) / 2, 0.09, 1.5, 0.03]]);
      if (q % 4 === 2) tones(live, at, [['triangle', note(chord + 2), 0.022, 0.4, 0.02], ['triangle', note(chord + 4), 0.018, 0.4, 0.02]]);
      if (Math.random() < (q % 2 ? 0.18 : 0.5)) mallet(live, note(5 + chord + [0, 1, 2, 3, 4, 5][Math.floor(Math.random() * 6)]), at, 0.028);
      due += 0.27; beat++;
    }
  }, 120);
}
document.addEventListener('visibilitychange', music);
