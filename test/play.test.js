import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN } from '../site/js/levels.js';
import { MODES, better, bonusTime, clockOf, gain, lapOf, moveLimit, pick } from '../site/js/modes.js';
import { GOALS, REWARDS, advance, alive, goalsFor, nextReward } from '../site/js/daily-rules.js';

test('every mode finds a fresh, fair tray for a long run', () => {
  for (const mode in MODES) {
    const seen = [];
    for (let k = 0; k < 40; k++) {
      const n = pick(CAMPAIGN, mode, k, seen);
      assert.ok(!seen.includes(n)); seen.push(n);
      assert.ok(CAMPAIGN[n].gates.every(g => g.tide === undefined), 'no tray that can trap you');
      if (!k) assert.ok(CAMPAIGN[n].rafts.every(r => !r.anchor && !r.axis), 'the first tray has no tricks');
    }
  }
  assert.ok(better('sprint', 10, 20) && better('rush', 20, 10) && better('bite', 1) && !better('rush', 5, 5));
  assert.deepEqual([gain('rush', 0), gain('rush', 5), gain('rush', 60), gain('bite', 3), lapOf(13040), lapOf(61500)], [2, 1, 1, 0, '13.0s', '1:01.5']);
  assert.deepEqual([clockOf(9449), clockOf(61000), clockOf(-5)], ['9.4', '1:01', '0.0']);
});
test('levels allow a few spare moves, and never fewer than par needs', () => {
  assert.deepEqual([3, 8, 12, 24].map(moveLimit), [5, 10, 15, 30]);
  assert.deepEqual([4, 12].map(bonusTime), [15, 35]);
});
test('streaks count days, spend ice packs and pay each reward once', () => {
  let run = { count: 0, last: 0, best: 0, packs: 1, claimed: [] };
  for (let d = 100; d < 107; d++) { const r = advance(run, d); assert.equal(!!r.reward, d === 102 || d === 106); run = r.run; }
  assert.equal(run.count, 7);
  assert.equal(advance(run, 106), null);
  assert.equal(advance(run, 90), null);
  assert.deepEqual([alive(run, 107), alive(run, 108), alive(run, 109)], [7, 7, 0]);
  const saved = advance(run, 108);
  assert.deepEqual([saved.run.count, saved.run.packs, saved.used], [8, 0, 1]);
  const lost = advance(saved.run, 111);
  assert.deepEqual([lost.run.count, lost.lost, lost.run.best], [1, 8, 8]);
  let again = lost.run;
  for (let d = 112; d < 118; d++) { const r = advance(again, d); assert.ok(!r.reward); again = r.run; }
  assert.equal(nextReward(again).day, 14);
  assert.ok(Object.keys(REWARDS).length >= 5);
});
test('three different goals every day', () => {
  const all = new Set();
  for (let d = 0; d < 60; d++) { const g = goalsFor(d); g.forEach(id => { assert.ok(GOALS[id]); all.add(id); }); assert.equal(new Set(g).size, 3); }
  assert.equal(all.size, Object.keys(GOALS).length);
});
test('shop goods are complete and sets only use real items', async () => {
  globalThis.Path2D ??= class {};
  const J = await import('../site/js/jelly.js');
  const kinds = { topping: J.TOPPINGS, skin: J.SKINS, face: J.FACES, trail: J.TRAILS, splash: J.SPLASHES, tray: J.TRAYS, page: J.PAGES };
  const own = { toppings: 'topping', skins: 'skin', trails: 'trail', trays: 'tray' };
  for (const set of Object.values(kinds)) for (const it of Object.values(set)) assert.ok(it.name && (it.price > 0 || it.from || it === J.TRAYS.plum), it.name);
  for (const s of Object.values(J.SETS)) for (const [k, id] of Object.entries(s.wear)) if (kinds[k]) assert.ok(kinds[k][id]?.price > 0, `${s.name}: ${id}`);
  for (const r of Object.values(REWARDS)) if (r.item) assert.ok(kinds[own[r.item[0]]][r.item[1]].from);
  assert.equal(J.setPrice('space', () => true, () => 100), 0);
});
