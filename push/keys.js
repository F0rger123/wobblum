// Makes the key pair. The private half goes to push/.dev.vars (ignored by git) and is never printed.
import { existsSync, writeFileSync } from 'node:fs';
const file = new URL('./.dev.vars', import.meta.url);
if (existsSync(file)) throw new Error('push/.dev.vars already exists. New keys would cut off everyone subscribed.');
const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
writeFileSync(file, `VAPID_PRIVATE='${JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))}'\n`);
console.log(`VAPID_PUBLIC = "${Buffer.from(raw).toString('base64url')}"`);
