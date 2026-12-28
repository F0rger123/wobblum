import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { validEndpoint, vapid } from '../push/worker.js';
import { localDB } from './local-db.js';
import { reminder } from '../site/js/reminder.js';

const apple = 'https://web.push.apple.com/abc';
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const env = { VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)), VAPID_PUBLIC: 'PUB', CONTACT: 'https://example.com', SITE_ORIGIN: 'https://game.example' };

test('only real push services are accepted', () => {
  assert.equal(validEndpoint(apple), apple);
  for (const bad of ['http://web.push.apple.com/a', 'https://evil.com/', 'https://web.push.apple.com.evil.com/', 'https://localhost/', 5, null]) assert.equal(validEndpoint(bad), null);
});
test('signature verifies and names the right audience', async () => {
  const token = (await vapid(apple, env)).match(/t=([^,]+)/)[1];
  const [h, b, s] = token.split('.');
  assert.equal(JSON.parse(Buffer.from(b, 'base64url')).aud, 'https://web.push.apple.com');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, Buffer.from(s, 'base64url'), Buffer.from(`${h}.${b}`)));
});
test('other sites cannot subscribe people', async () => {
  const r = await worker.fetch(new Request('https://w/subscribe', { method: 'POST', headers: { origin: 'https://evil.com' }, body: '{}' }), env);
  assert.equal(r.status, 403);
});
test('expired addresses are deleted after a send', async t => {
  const log = [];
  const DB = { prepare: sql => ({ bind: (...a) => ({ run: async () => log.push(sql.split(' ')[0]), all: async () => ({ results: [{ id: 'x', endpoint: apple }] }) }) }) };
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 410 }));
  await worker.scheduled({ scheduledTime: Date.now() }, { ...env, DB });
  assert.deepEqual(log, ['DELETE', 'UPDATE', 'DELETE']);
});
test('a room hello is delivered once, and junk is refused', async () => {
  const roomEnv = { ...env, DB: localDB() };
  const post = body => worker.fetch(new Request('https://w/room', { method: 'POST', headers: { origin: env.SITE_ORIGIN }, body: JSON.stringify(body) }), roomEnv);
  const take = async box => (await worker.fetch(new Request(`https://w/room/${box}`), roomEnv)).json();
  assert.equal((await post({ to: 'wobblum-BCDFG', from: 'wobblum-BCDFG-a1', sdp: 'v=0' })).status, 200);
  assert.equal((await post({ to: 'elsewhere', from: 'wobblum-BCDFG-a1', sdp: 'v=0' })).status, 400);
  assert.deepEqual(await take('wobblum-BCDFG'), [{ from: 'wobblum-BCDFG-a1', sdp: 'v=0' }]);
  assert.deepEqual(await take('wobblum-BCDFG'), []);
});
test('reminder text follows progress', () => {
  const now = new Date(2026, 5, 10, 18), base = { streak: 0, lastDaily: '', next: 8, lastPlayed: now - 36e5 };
  assert.match(reminder({ ...base, streak: 4, lastDaily: '2026-06-09' }, now).title, /4-day/);
  assert.match(reminder({ ...base, lastPlayed: now - 6 * 864e5 }, now).body, /Level 8/);
  assert.match(reminder({ ...base, streak: 1, lastDaily: '2026-06-10', lastGift: '2026-06-10' }, now).title, /One more/);
  assert.match(reminder({}, now).title, /gift/);
  assert.match(reminder({ lastGift: '2026-06-10' }, now).title, /Today/);
});
