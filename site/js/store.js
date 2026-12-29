// Progress lives on the device only.
import { dayKey } from './day.js';
import { app } from './native.js';
import { reminder } from './reminder.js';
export { dayKey };

const KEY = 'wobblum';
export const TOTAL = 500;
const fresh = {
  best: {}, daily: {}, volume: 0.8, haptics: true, calm: false, push: false, current: null, lastPlayed: 0, version: '',
  sprinkles: 0, toppings: [], topping: '', trays: ['plum'], tray: 'plum', gift: { count: 0, last: '' }, chests: [], racesWon: 0,
  skins: [], skin: '', splashes: [], splash: '', voices: [], voice: '', music: false,
  helpers: { spoon: 2, cocoa: 2, alarm: 2, rainbow: 2 }, deal: null, welcomed: false, friendDay: '', teamBest: 0,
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
  const helper = ['spoon', 'cocoa', 'alarm', 'rainbow'][save.gift.count % 4];
  save.helpers[helper]++;
  save.gift = { count: save.gift.count + 1, last: dayKey() };
  persist();
  return { day, amount, crown, helper };
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ }
  // The service worker cannot read localStorage, so leave it a summary for writing reminders.
  const next = Array.from({ length: TOTAL }, (_, n) => n).find(n => !save.best[n]);
  const note = { streak: streak(), lastDaily: Object.keys(save.daily).sort().pop() || '', lastGift: save.gift.last, next: next === undefined ? null : next + 1, lastPlayed: save.lastPlayed };
  if (app) {
    // The Android app shows its own reminder, so hand it the words for the next one.
    const at = new Date();
    if (at.getHours() >= 18) at.setDate(at.getDate() + 1);
    at.setHours(18, 0, 0, 0);
    app.note(JSON.stringify(reminder(note, at)));
  }
  globalThis.caches?.open('wobblum-notes').then(c => c.put('progress', new Response(JSON.stringify(note)))).catch(() => {});
}
