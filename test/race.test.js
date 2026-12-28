import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN } from '../site/js/levels.js';
import { ONLINE, SHARED, cleanCode, draw, hostWins, newCode, readChallenge, readMessage, validCode } from '../site/js/race-rules.js';

test('room codes are valid and survive sloppy typing', () => {
  for (let k = 0; k < 200; k++) assert.ok(validCode(newCode()));
  assert.equal(cleanCode(' bc-dfg '), 'BCDFG');
  assert.ok(!validCode('AB'));
});
test('race trays can never trap a player', () => {
  assert.ok(ONLINE.length > 40 && SHARED.length > 30);
  for (const n of [...ONLINE, ...SHARED]) assert.ok(CAMPAIGN[n].gates.every(g => g.tide === undefined));
  for (let k = 0; k < 50; k++) assert.notEqual(draw(SHARED, SHARED[0]), SHARED[0]);
});
test('the faster finish wins the round', () => {
  assert.ok(hostWins(900, null)); assert.ok(hostWins(900, 950));
  assert.ok(!hostWins(null, 900)); assert.ok(!hostWins(950, 900));
});
test('challenge links are checked', () => {
  assert.deepEqual(readChallenge('12.34567'), { n: 12, ms: 34567 });
  for (const bad of ['', '99999.5000', '12', '-1.5000', '12.5000<b>', '12.9999999']) assert.equal(readChallenge(bad), null);
});
test('messages from the other phone are checked', () => {
  assert.deepEqual(readMessage('{"t":"gone","v":2,"x":"<b>"}'), { t: 'gone', v: 2 });
  for (const bad of ['', 'nope', 'null', '{"t":"gone","v":"2"}', '{"t":"round","n":-1,"score":[0,0]}', '{"t":"end","win":1,"score":[0,0]}', '{"t":"end","win":true,"score":[9,0]}', 'x'.repeat(300)]) assert.equal(readMessage(bad), null);
});
