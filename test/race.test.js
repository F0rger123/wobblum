import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN } from '../site/js/levels.js';
import { ONLINE, SHARED, TEAM, ownersOf, cleanCode, draw, hostWins, newCode, readChallenge, readMessage, validCode } from '../site/js/race-rules.js';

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
test('team trays give both players enough to do', () => {
  assert.ok(TEAM.length > 40);
  for (const n of TEAM) { const o = ownersOf(CAMPAIGN[n]), guest = o.filter(Boolean).length; assert.ok(guest >= 3 && o.length - guest >= 3); }
});
test('shared-tray and prank messages are checked', () => {
  assert.deepEqual(readMessage('{"t":"move","i":3,"to":-1}'), { t: 'move', i: 3, to: -1 });
  assert.deepEqual(readMessage('{"t":"tray","i":0,"ack":2,"pos":[4,-1]}'), { t: 'tray', i: 0, ack: 2, pos: [4, -1] });
  assert.equal(readMessage('{"t":"round","n":5,"score":[0,0],"mode":"x"}').mode, 'race');
  for (const bad of ['{"t":"move","i":99,"to":1}', '{"t":"tray","i":0,"ack":0,"pos":[-2]}', '{"t":"prank","k":"toString"}', '{"t":"say","k":9}']) assert.equal(readMessage(bad), null);
});
test('a match can go on for as many rounds as players like', () => {
  assert.deepEqual(readMessage('{"t":"round","v":2,"n":5,"score":[41,37],"mode":"race"}'), { t: 'round', v: 2, n: 5, score: [41, 37], mode: 'race' });
  assert.deepEqual(readMessage('{"t":"end","win":true,"score":[42,37]}'), { t: 'end', win: true, score: [42, 37], ms: 0 });
  // The older version, which stopped at three wins, sends no version number.
  assert.equal(readMessage('{"t":"round","n":5,"score":[0,0]}').v, 1);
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
  for (const bad of ['', 'nope', 'null', '{"t":"gone","v":"2"}', '{"t":"round","n":-1,"score":[0,0]}', '{"t":"end","win":1,"score":[0,0]}', '{"t":"end","win":true,"score":[10000,0]}', 'x'.repeat(300)]) assert.equal(readMessage(bad), null);
});
test('numbered messages keep their number and beats are checked', () => {
  assert.deepEqual(readMessage('{"t":"gone","v":2,"id":7}'), { t: 'gone', v: 2, id: 7 });
  assert.deepEqual(readMessage('{"t":"gone","v":2,"id":-7}'), { t: 'gone', v: 2 });
  assert.deepEqual(readMessage('{"t":"ping","got":3}'), { t: 'ping', got: 3 });
  assert.equal(readMessage('{"t":"ping"}'), null);
});
