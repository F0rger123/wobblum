// Play streaks and daily goals. Pure rules, shared with the tests.

/** Paid once each. Every other seventh day pays 100. */
export const REWARDS = {
  3: { pay: 60, packs: 1, text: '60 sprinkles and an ice pack' },
  7: { pay: 150, item: ['toppings', 'flame'], text: '150 sprinkles and the Flame hat' },
  14: { pay: 300, helpers: 1, text: '300 sprinkles and one of every helper' },
  30: { pay: 500, item: ['trails', 'phoenix'], text: '500 sprinkles and the Phoenix trail' },
  60: { pay: 800, item: ['trays', 'aurora'], text: '800 sprinkles and the Aurora tray' },
  100: { pay: 1500, item: ['skins', 'diamond'], text: '1500 sprinkles and the Diamond finish' },
};
export const PACK = { price: 120, max: 3 };

/** Days in a row right now. Ice packs cover missed days, one each. */
export const alive = (run, today) => (run.count && today - run.last <= 1 + run.packs ? run.count : 0);

/** Counts today. Returns null if today already counts. */
export function advance(run, today) {
  const gap = today - run.last;
  if (run.count && gap <= 0) return null;
  const missed = run.count ? gap - 1 : 0, kept = missed <= run.packs, count = kept ? run.count + 1 : 1;
  const fresh = !run.claimed.includes(count), reward = REWARDS[count] ? (fresh ? REWARDS[count] : null) : count % 7 ? null : { pay: 100, text: '100 sprinkles' };
  return {
    run: { count, last: today, best: Math.max(run.best, count), packs: kept ? run.packs - missed : run.packs, claimed: REWARDS[count] && fresh ? [...run.claimed, count] : run.claimed },
    used: kept ? missed : 0, lost: kept ? 0 : run.count, reward,
  };
}
export const nextReward = run => {
  for (let n = run.count + 1; ; n++) if (REWARDS[n] ? !run.claimed.includes(n) : n % 7 === 0) return { day: n, text: REWARDS[n]?.text || '100 sprinkles' };
};

export const GOALS = {
  slurp: { text: 'Feed 25 jellies', goal: 25, pay: 25 },
  clear: { text: 'Clear 4 trays', goal: 4, pay: 25 },
  daily: { text: "Finish today's tray", goal: 1, pay: 20 },
  stars: { text: 'Earn 3 stars twice', goal: 2, pay: 30 },
  combo: { text: 'Slurp 4 in a row', goal: 1, pay: 25 },
  mode: { text: 'Finish a run in any mode', goal: 1, pay: 30 },
  rush: { text: 'Feed 15 in one Beat the Clock run', goal: 15, pay: 35 },
  feast: { text: 'Clear 10 trays', goal: 10, pay: 40 },
};
export const ALL_DONE = 50;
/** Three different goals a day, the same for everyone. */
export function goalsFor(day) {
  const ids = Object.keys(GOALS), out = [];
  for (let k = 0; out.length < 3; k++) { const id = ids[(day * 3 + k + Math.floor(day / 8)) % ids.length]; if (!out.includes(id) && !(id === 'feast' && out.includes('clear')) && !(id === 'clear' && out.includes('feast'))) out.push(id); }
  return out;
}
