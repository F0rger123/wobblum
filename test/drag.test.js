import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN } from '../site/js/levels.js';
import { reach, start } from '../site/js/engine.js';
import { ONLINE } from '../site/js/race-rules.js';

globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.Path2D ??= class {};
globalThis.matchMedia ??= () => ({ matches: false });
const { Board } = await import('../site/js/board.js');

/** A board with no screen: one square is 100 units and the finger is given in those units. */
function boardFor(level) {
  const b = Object.create(Board.prototype), told = { moves: [], stick: 0 };
  Object.assign(b, {
    level, state: start(level), chill: 0, drops: [], leaving: [], told, lamp: [0, 0], host: { setPointerCapture() {} },
    jellies: level.rafts.map(() => ({ poke() {}, to() {}, px: 0, py: 0, cx: 0, cy: 0, rad: 50, cells: [[0, 0]] })),
    hooks: { onPick() {}, onStep() {}, onBump() {}, onStuck() {}, onStick() { told.stick++; }, onMove: (i, to) => told.moves.push(to) },
    point: e => [e.x, e.y],
  });
  return b;
}
function pull(level, i, dx, dy) {
  const b = boardFor(level), r = level.rafts[i], x = (r.x + r.cells[0][0] + .5) * 100, y = (r.y + r.cells[0][1] + .5) * 100;
  b.down({ pointerId: 1, x, y });
  for (let k = 1; k <= 12; k++) b.move({ pointerId: 1, x: x + dx * 100 * k / 12, y: y + dy * 100 * k / 12 });
  b.up({ pointerId: 1 });
  return b.told;
}

test('a jelly with room beside it always slides there, even when the finger drifts', () => {
  let tried = 0;
  const stuck = [];
  for (const n of ONLINE) {
    const level = CAMPAIGN[n], s = start(level);
    level.rafts.forEach((r, i) => {
      const { spots } = reach(level, s, i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!spots.some(p => p.x === r.x + dx && p.y === r.y + dy)) continue;
        for (const off of [0, .2, -.2, .45, -.45]) {
          tried++;
          const [to] = pull(level, i, dx || off, dy || off).moves;
          if (to !== 'out' && !(to?.x === r.x + dx && to?.y === r.y + dy)) stuck.push([n, i, dx, dy, off]);
        }
      }
    });
  }
  assert.ok(tried > 2000);
  assert.equal(stuck.length, 0, `${stuck.length} of ${tried} pulls went nowhere, such as ${JSON.stringify(stuck.slice(0, 3))}`);
});
test('pulling a jelly across its stick says why it will not go', () => {
  const n = ONLINE.find(k => CAMPAIGN[k].rafts.some(r => r.axis && !r.anchor)), level = CAMPAIGN[n], i = level.rafts.findIndex(r => r.axis && !r.anchor);
  const flat = level.rafts[i].axis === 'h';
  assert.equal(pull(level, i, flat ? 0 : 1, flat ? 1 : 0).stick, 1);
});
