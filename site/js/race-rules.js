// Race rules with no page or network code, so tests can share them.
import { CAMPAIGN } from './levels.js';

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';   // no vowels, so codes never spell anything
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), v => LETTERS[v % LETTERS.length]).join('');
export const cleanCode = text => String(text).toUpperCase().replace(/[^A-Z]/g, '');
export const validCode = code => new RegExp(`^[${LETTERS}]{5}$`).test(code);

// Day and night trays are left out: they are the only ones you can get stuck on.
const fair = CAMPAIGN.map((_, n) => n).filter(n => !CAMPAIGN[n].gates.some(g => g.tide !== undefined));
export const ONLINE = fair.filter(n => CAMPAIGN[n].par >= 8 && CAMPAIGN[n].par <= 16);
export const SHARED = fair.filter(n => CAMPAIGN[n].w <= 5 && CAMPAIGN[n].h <= 6 && CAMPAIGN[n].par >= 7 && CAMPAIGN[n].par <= 13);
/** Team trays: jellies are shared out by color, the host taking the first color seen, the guest the second, and so on. */
export function ownersOf(level) {
  const seen = [];
  return level.rafts.map(r => { if (!seen.includes(r.c)) seen.push(r.c); return seen.indexOf(r.c) % 2; });
}
export const TEAM = fair.filter(n => { const o = ownersOf(CAMPAIGN[n]), guest = o.filter(Boolean).length; return CAMPAIGN[n].par >= 9 && CAMPAIGN[n].par <= 18 && Math.min(guest, o.length - guest) >= 3; });
export const MODES = ['race', 'party', 'team'];
/** Party pranks and what they cost in slurps. */
export const PRANKS = { goo: { name: 'Goo', cost: 1 }, ice: { name: 'Freeze', cost: 2 }, turn: { name: 'Flip', cost: 2 } };
export const SAYINGS = ['Your turn!', 'Nice!', 'Help!', 'Hurry!', 'Haha!'];
export const draw = (from, last) => { let n; do n = from[Math.floor(Math.random() * from.length)]; while (n === last); return n; };

/** Did the host win? Times are in ms, null when that side has not finished. */
export const hostWins = (host, guest) => guest === null || (host !== null && host <= guest);

const whole = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
/** A challenge travels in a link as tray.milliseconds. */
export function readChallenge(text) {
  const [, n, ms] = /^(\d{1,5})\.(\d{3,7})$/.exec(text) || [];
  return n && CAMPAIGN[n] && Number(ms) < 36e5 ? { n: Number(n), ms: Number(ms) } : null;
}
/** Checks a message from the other phone. Returns null for anything unexpected. `id` is its number in line, when it has one. */
export function readMessage(text) {
  if (typeof text !== 'string' || text.length > 400) return null;
  let m;
  try { m = JSON.parse(text); } catch { return null; }
  const out = check(m);
  if (out && m.id && whole(m.id, 1e9)) out.id = m.id;
  return out;
}
function check(m) {
  const score = s => Array.isArray(s) && s.length === 2 && s.every(v => whole(v, 9999));
  switch (m?.t) {
    case 'round': return whole(m.n, 1e5) && score(m.score) ? { t: 'round', v: whole(m.v, 99) ? m.v : 1, n: m.n, score: m.score, mode: MODES.includes(m.mode) ? m.mode : 'race' } : null;
    case 'gone': return whole(m.v, 99) ? { t: 'gone', v: m.v } : null;
    case 'done': return whole(m.ms, 36e5) ? { t: 'done', ms: m.ms } : null;
    case 'end': return typeof m.win === 'boolean' && score(m.score) ? { t: 'end', win: m.win, score: m.score, ms: whole(m.ms, 36e5) ? m.ms : 0 } : null;
    case 'prank': return Object.hasOwn(PRANKS, m.k) ? { t: 'prank', k: m.k } : null;
    case 'say': return whole(m.k, SAYINGS.length - 1) ? { t: 'say', k: m.k } : null;
    // Shared trays. Squares are numbered across then down; -1 means out through a mouth.
    case 'move': return whole(m.i, 19) && whole(m.to + 1, 99) ? { t: 'move', i: m.i, to: m.to } : null;
    case 'tray': return whole(m.i, 19) && whole(m.ack, 1e6) && Array.isArray(m.pos) && m.pos.length <= 20 && m.pos.every(v => whole(v + 1, 99)) ? { t: 'tray', i: m.i, ack: m.ack, pos: m.pos } : null;
    case 'ping': return whole(m.got, 1e9) ? { t: 'ping', got: m.got } : null;
    case 'hi': case 'bye': return { t: m.t };
    default: return null;
  }
}
