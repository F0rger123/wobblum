import test from 'node:test';
import assert from 'node:assert/strict';
import { ANY, start, reach, apply, solve, isWon, lanterns } from '../site/js/engine.js';
import { CAMPAIGN, DAILY } from '../site/js/levels.js';

const box = over => ({ w: 3, h: 3, rocks: [], gates: [{ side: 'R', at: 0, len: 1, c: 0 }], rafts: [{ c: 0, cells: [[0, 0]], x: 0, y: 0 }], ...over });

test('a raft leaves only through its own colour', () => {
  assert.equal(reach(box(), start(box()), 0).gate, 0);
  const other = box({ gates: [{ side: 'R', at: 0, len: 1, c: 1 }] });
  assert.equal(reach(other, start(other), 0).gate, -1);
});
test('a rainbow gate takes every colour', () => {
  const l = box({ gates: [{ side: 'R', at: 0, len: 1, c: ANY }] });
  assert.equal(reach(l, start(l), 0).gate, 0);
});
test('a raft wider than the gate cannot leave', () => {
  const l = box({ rafts: [{ c: 0, cells: [[0, 0], [0, 1]], x: 0, y: 0 }] });
  assert.equal(solve(l).status, 'impossible');
});
test('rails restrict direction', () => {
  const l = box({ rafts: [{ c: 0, cells: [[0, 0]], x: 0, y: 1, axis: 'h' }] });
  assert.equal(reach(l, start(l), 0).spots.length, 3);
  assert.equal(solve(l).status, 'impossible');
});
test('an anchor lifts after enough departures', () => {
  const l = box({ rafts: [{ c: 0, cells: [[0, 0]], x: 0, y: 0 }, { c: 0, cells: [[0, 0]], x: 0, y: 2, anchor: 1 }] });
  assert.equal(reach(l, start(l), 1).spots.length, 0);
  assert.ok(reach(l, apply(start(l), 0, 'out'), 1).spots.length > 0);
});
test('tide gates open on their own tide', () => {
  const l = box({ gates: [{ side: 'R', at: 0, len: 1, c: 0, tide: 1 }] });
  assert.equal(solve(l).status, 'impossible');
});
test('a locked gate opens after enough departures and stays open', () => {
  const l = box({ rafts: [{ c: 0, cells: [[0, 0]], x: 0, y: 0 }, { c: 1, cells: [[0, 0]], x: 0, y: 2 }], gates: [{ side: 'R', at: 0, len: 1, c: 0, lock: 1 }, { side: 'L', at: 2, len: 1, c: 1 }] });
  assert.equal(reach(l, start(l), 0).gate, -1);
  assert.equal(reach(l, apply(start(l), 1, 'out'), 0).gate, 0);
});
test('star thresholds', () => {
  assert.deepEqual([5, 7, 8].map(m => lanterns(m, 5)), [3, 2, 1]);
});
test('every shipped level is solvable at par, and the solution replays legally', () => {
  assert.equal(CAMPAIGN.length, 600);
  assert.equal(DAILY.length, 60);
  assert.ok(CAMPAIGN.slice(500).every(l => l.par >= 14) && DAILY.every(l => l.par >= 12), 'expert worlds and dailies are hard');
  for (const [n, l] of [...CAMPAIGN, ...DAILY].entries()) {
    const s = solve(l);
    assert.equal(s.status, 'solved', `level ${n}`);
    assert.equal(s.moves.length, l.par, `par ${n}`);
    let state = start(l);
    for (const m of s.moves) {
      const r = reach(l, state, m.i);
      assert.ok(m.to === 'out' ? r.gate >= 0 : r.spots.some(p => p.x === m.to.x && p.y === m.to.y));
      state = apply(state, m.i, m.to);
    }
    assert.ok(isWon(state));
  }
  assert.equal(new Set([...CAMPAIGN, ...DAILY].map(l => JSON.stringify(l))).size, 660);
});
test('every mouth is on the tray edge and has someone to feed it', () => {
  for (const l of [...CAMPAIGN, ...DAILY]) for (const g of l.gates) {
    const span = g.side === 'L' || g.side === 'R' ? l.h : l.w;
    assert.ok(g.len >= 1 && g.at >= 0 && g.at + g.len <= span);
    assert.ok(g.c === ANY || l.rafts.some(r => r.c === g.c));
  }
});
