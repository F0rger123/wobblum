import test from 'node:test';
import assert from 'node:assert/strict';
import { ANY, reach, solve, start } from '../site/js/engine.js';
import { HELPERS, setup, treat, useful } from '../site/js/helpers.js';
import { CAMPAIGN } from '../site/js/levels.js';

test('helpers do what they say', () => {
  const l = { w: 3, h: 3, rocks: [], rafts: [{ c: 0, cells: [[0, 0]], x: 0, y: 0, axis: 'v' }, { c: 0, cells: [[0, 0]], x: 0, y: 2, anchor: 1 }], gates: [{ side: 'R', at: 0, len: 1, c: 0, lock: 1, tide: 1 }] };
  for (const k in HELPERS) assert.ok(useful(k, l, start(l)));
  const warm = treat(l, 'cocoa');
  assert.ok(!useful('cocoa', warm, start(warm)) && l.rafts[1].anchor === 1);
  assert.equal(reach(treat(warm, 'alarm'), start(l), 0).gate, 0);
  assert.equal(treat(l, 'rainbow').gates[0].c, ANY);
  const s = setup(l, [{ k: 'spoon', i: 0 }, { k: 'cocoa' }]);
  assert.deepEqual([s.state.pos[0], s.state.gone, s.level.rafts[1].anchor], [null, 1, undefined]);
});
test('tray helpers never make a level unsolvable', () => {
  for (let n = 0; n < CAMPAIGN.length; n += 9) for (const k of ['cocoa', 'alarm', 'rainbow']) {
    const r = solve(treat(CAMPAIGN[n], k), undefined, { limit: 60000, weight: 2 });
    assert.equal(r.status, 'solved', `level ${n} with ${k}`);
  }
});
