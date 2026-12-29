// The solo modes and how they pick trays. Pure rules, shared with the tests.
export const MODES = {
  rush: { name: 'Beat the Clock', color: 'cherry', icon: 'clock', note: '40 seconds. Every slurp adds more.', how: 'Slurps and clean trays add time, a little less every five trays.', down: 40, slurp: 2, clear: 3, cap: 60, unit: 'jelly', units: 'jellies', from: 5, step: 0.7, top: 13 },
  sprint: { name: 'Speed Run', color: 'mango', icon: 'bolt', note: 'Five trays, one stopwatch.', how: 'Clear five trays as fast as you can. They get harder.', up: true, trays: 5, from: 6, step: 1.75, top: 13 },
  bite: { name: 'Last Bite', color: 'pink', icon: 'heart', note: 'One spare move, three hearts, no undo.', how: 'Clear each tray before the moves run out. No undo. Three hearts.', hearts: 3, spare: 1, unit: 'tray', units: 'trays', from: 5, step: 0.9, top: 20 },
  dark: { name: 'Lights Out', color: 'grape', icon: 'moon', note: 'One small lamp. Find the mouths.', how: 'Your finger is the lamp. Each slurp lights the tray for a moment.', down: 50, slurp: 3, clear: 4, cap: 70, dark: true, unit: 'jelly', units: 'jellies', from: 4, step: 0.5, top: 10 },
  zen: { name: 'Zen', color: 'lime', icon: 'leaf', note: 'Endless trays. No clock, no score.', how: '', zen: true, step: 0, top: 9 },
};

/** Tray number k of a run: near the difficulty wanted, never one seen in the same run. */
export function pick(levels, mode, k, seen = [], rand = Math.random) {
  const M = MODES[mode], want = M.zen ? 4 + Math.floor(rand() * 6) : Math.min(M.top, M.from + k * M.step);
  // Day and night trays can trap you, which is no fun against a clock. Early trays have no tricks.
  const plain = l => k > 1 || (l.gates.every(g => !g.lock) && l.rafts.every(r => !r.anchor && !r.axis));
  const fit = levels.map((l, n) => ({ n, far: Math.abs(l.par - want), ok: !seen.includes(n) && l.gates.every(g => g.tide === undefined) && plain(l) })).filter(l => l.ok).sort((a, b) => a.far - b.far || a.n - b.n);
  const near = fit.filter(l => l.far <= Math.max(0.6, fit[0].far));
  return near[Math.floor(rand() * near.length)].n;
}
/** Is this result better than the record? Speed Run counts down, the rest count up. */
export const better = (mode, score, best) => best === undefined || (MODES[mode].up ? score < best : score > best);
export const clockOf = ms => { const s = Math.max(0, ms) / 1000, m = Math.floor(s / 60); return m ? `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}` : s < 10 ? s.toFixed(1) : String(Math.floor(s)); };
export const lapOf = ms => { const s = ms / 1000; return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
/** Seconds a slurp adds. It shrinks every five trays, so every run ends. */
export const gain = (mode, k) => (MODES[mode].slurp ? Math.max(1, MODES[mode].slurp - Math.floor(k / 5)) : 0);
/** Seconds to beat for the time bonus on an ordinary level. */
export const bonusTime = par => 5 + Math.round(par * 2.5);
/** Moves allowed on a level or daily tray. The first five levels are for learning, so they have no limit. */
export const FREE = 5, UNDOS = 3, HINTS = 3;
export const moveLimit = par => par + Math.max(2, Math.ceil(par * 0.25));
/** Three more moves when you run out, and what they cost. */
export const MORE = { moves: 3, price: 30 };
