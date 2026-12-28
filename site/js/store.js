// Progress lives on the device only.
import { dayKey } from './day.js';
export { dayKey };

const KEY = 'wobblum';
export const TOTAL = 300;
const fresh = {
  best: {}, daily: {}, volume: 0.8, haptics: true, calm: false, push: false, current: null, lastPlayed: 0, version: '',
  sprinkles: 0, toppings: [], topping: '', trays: ['plum'], tray: 'plum', gift: { count: 0, last: '' }, chests: [], racesWon: 0,
};
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first run or blocked storage */ }
export const save = { ...structuredClone(fresh), ...data };

export const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

export function streak() {
  const d = new Date();
  let n = 0;
  if (!save.daily[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (save.daily[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* Daily gifts. Missing a day never resets them; the next gift simply waits. */
export const GIFTS = [30, 45, 60, 80, 100, 130, 250];
export const giftReady = () => save.gift.last !== dayKey();
export function claimGift() {
  if (!giftReady()) return null;
  const day = save.gift.count % 7, amount = GIFTS[day], crown = day === 6 && !save.toppings.includes('crown');
  if (crown) save.toppings.push('crown');
  save.sprinkles += amount;
  save.gift = { count: save.gift.count + 1, last: dayKey() };
  persist();
  return { day, amount, crown };
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
  // The service worker cannot read localStorage, so leave it a summary for writing reminders.
  const next = Array.from({ length: TOTAL }, (_, n) => n).find(n => !save.best[n]);
  const note = { streak: streak(), lastDaily: Object.keys(save.daily).sort().pop() || '', lastGift: save.gift.last, next: next === undefined ? null : next + 1, lastPlayed: save.lastPlayed };
  globalThis.caches?.open('wobblum-notes').then(c => c.put('progress', new Response(JSON.stringify(note)))).catch(() => {});
}
