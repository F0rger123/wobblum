// Progress lives on the device only.
import { dayKey } from './day.js';
import { ALL_DONE, GOALS, PACK, advance, alive, goalsFor } from './daily-rules.js';
import { app } from './native.js';
import { reminder } from './reminder.js';
export { dayKey };

const KEY = 'wobblum';
export const TOTAL = 600;
const fresh = {
  best: {}, daily: {}, volume: 0.8, haptics: true, calm: false, push: false, current: null, lastPlayed: 0, version: '',
  sprinkles: 0, toppings: [], topping: '', trays: ['plum'], tray: 'plum', gift: { count: 0, last: '' }, chests: [], racesWon: 0,
  skins: [], skin: '', splashes: [], splash: '', voices: [], voice: '', music: false,
  helpers: { spoon: 2, cocoa: 2, alarm: 2, rainbow: 2 }, deal: null, welcomed: false, friendDay: '', teamBest: 0,
  trails: [], trail: '', pages: [], page: '', modes: {}, quick: {}, timer: true, run: null, goals: null, skip: 0, rules: 0,
};
let data = {};
try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first run or blocked storage */ }
export const save = { ...structuredClone(fresh), ...data };

// Mode scores from before the clocks got faster cannot be matched now, so records start again.
if (save.rules < 2) { save.modesBefore = save.modes; save.modes = {}; save.rules = 2; }
// Faces left the shop, so whatever was spent on them comes back.
if (save.faces) {
  const paid = { kawaii: 220, sleepy: 260, grumpy: 300, stache: 380, vampire: 500, love: 550, star: 600, robot: 900, cyclops: 1000 };
  save.refund = save.faces.reduce((a, id) => a + (paid[id] || 0), 0);
  save.sprinkles += save.refund;
  delete save.faces; delete save.face;
}
/** First level not cleared yet, looking from wherever the player skipped to. Null when all are done. */
export function nextLevel() {
  for (let k = 0; k < TOTAL; k++) { const n = (save.skip + k) % TOTAL; if (!save.best[n]) return n; }
  return null;
}

export const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

/* Play streaks. Clearing any tray counts for the day. */
if (!save.run) {
  // Before streaks had their own record they were counted from daily trays.
  const d = new Date();
  let count = 0;
  if (!save.daily[dayKey(d)]) d.setDate(d.getDate() - 1);
  const last = dayNumber(d);
  while (save.daily[dayKey(d)]) { count++; d.setDate(d.getDate() - 1); }
  save.run = { count, last: count ? last : 0, best: count, packs: 1, claimed: [] };
}
export const streak = () => alive(save.run, dayNumber());
let news = null;
/** Call when any tray is cleared. Pays whatever the streak has earned. */
export function markDay() {
  const r = advance(save.run, dayNumber());
  if (!r) return;
  save.run = r.run;
  if (r.reward) {
    save.sprinkles += r.reward.pay;
    save.run.packs = Math.min(PACK.max, save.run.packs + (r.reward.packs || 0));
    if (r.reward.item) { const [kind, id] = r.reward.item; if (!save[kind].includes(id)) save[kind].push(id); }
    if (r.reward.helpers) for (const k in save.helpers) save.helpers[k]++;
  }
  news = r;
  persist();
}
/** What the streak just did, once. */
export function streakNews() { const n = news; news = null; return n; }

/* Three goals a day. Progress is kept until midnight. */
export function goals() {
  if (save.goals?.day !== dayNumber()) save.goals = { day: dayNumber(), did: {}, paid: [], chest: false };
  return goalsFor(save.goals.day).map(id => ({ id, ...GOALS[id], did: Math.min(GOALS[id].goal, save.goals.did[id] || 0), paid: save.goals.paid.includes(id) }));
}
export const goalReady = () => goals().some(g => g.did >= g.goal && !g.paid);
/** Returns the goal if this finished it. */
export function bump(id, by = 1, most = false) {
  const g = goals().find(q => q.id === id);
  if (!g || g.did >= g.goal) return null;
  save.goals.did[id] = most ? Math.max(save.goals.did[id] || 0, by) : (save.goals.did[id] || 0) + by;
  return save.goals.did[id] >= g.goal ? g : null;
}
export function claimGoal(id) {
  const g = goals().find(q => q.id === id);
  if (!g || g.paid || g.did < g.goal) return null;
  save.goals.paid.push(id); save.sprinkles += g.pay;
  let helper = null;
  if (save.goals.paid.length === 3 && !save.goals.chest) { save.goals.chest = true; save.sprinkles += ALL_DONE; helper = ['spoon', 'cocoa', 'alarm', 'rainbow'][save.goals.day % 4]; save.helpers[helper]++; }
  persist();
  return { helper };
}
/** Hours and minutes until the next local midnight. */
export function untilMidnight() { const n = new Date(), m = Math.max(1, Math.ceil((new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n) / 6e4)); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; }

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
  const next = nextLevel();
  const note = { streak: streak(), lastDay: save.run.count ? dayKey(new Date(Date.now() - (dayNumber() - save.run.last) * 864e5)) : '', lastDaily: Object.keys(save.daily).sort().pop() || '', lastGift: save.gift.last, next: next === null ? null : next + 1, lastPlayed: save.lastPlayed };
  if (app) {
    // The Android app shows its own reminder, so hand it the words for the next one.
    const at = new Date();
    if (at.getHours() >= 18) at.setDate(at.getDate() + 1);
    at.setHours(18, 0, 0, 0);
    app.note(JSON.stringify(reminder(note, at)));
  }
  globalThis.caches?.open('wobblum-notes').then(c => c.put('progress', new Response(JSON.stringify(note)))).catch(() => {});
}
