// Helpers: one-off abilities bought with sprinkles. Pure rules, shared with the tests.
import { ANY, apply, start } from './engine.js';

export const HELPERS = {
  spoon: { name: 'Spoon', price: 60, note: 'Scoop up any one jelly.' },
  cocoa: { name: 'Hot cocoa', price: 50, note: 'Melts all ice, slips off every stick.' },
  alarm: { name: 'Alarm clock', price: 50, note: 'Wakes every mouth, opens every lock.' },
  rainbow: { name: 'Rainbow drop', price: 90, note: 'Every mouth eats every color.' },
};

/** Would this helper change anything right now? */
export function useful(kind, level, state) {
  if (kind === 'cocoa') return level.rafts.some((r, i) => state.pos[i] && (r.axis || (r.anchor || 0) > state.gone));
  if (kind === 'alarm') return level.gates.some(g => g.tide !== undefined || (g.lock || 0) > state.gone);
  if (kind === 'rainbow') return level.gates.some(g => g.c !== ANY);
  return kind === 'spoon';
}

/** The same tray after a helper that changes the tray itself. */
export function treat(level, kind) {
  if (kind === 'cocoa') return { ...level, rafts: level.rafts.map(({ axis, anchor, ...r }) => r) };
  if (kind === 'alarm') return { ...level, gates: level.gates.map(({ tide, lock, ...g }) => g) };
  if (kind === 'rainbow') return { ...level, gates: level.gates.map(g => ({ ...g, c: ANY })) };
  return level;
}

/** Rebuilds a tray and its starting state from the helpers used on it: [{ k, i? }] */
export function setup(level, perks = []) {
  let state = start(level);
  for (const p of perks) {
    if (p.k === 'spoon') state = apply(state, p.i, 'out');
    else level = treat(level, p.k);
  }
  return { level, state };
}
