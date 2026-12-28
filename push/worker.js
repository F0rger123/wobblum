// Reminder server for Cloudflare Workers. It stores only a push address and an hour,
// and sends empty pushes. The phone writes its own message from progress it keeps locally.
const HOSTS = [/^web\.push\.apple\.com$/, /\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];

const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const text = s => new TextEncoder().encode(s);

export function validEndpoint(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.port && !u.username && value.length < 1000 && HOSTS.some(h => h.test(u.hostname)) ? u.href : null;
  } catch { return null; }
}

const idOf = async endpoint => b64(await crypto.subtle.digest('SHA-256', text(endpoint)));

/** Signed proof of sender that push services require (VAPID). */
export async function vapid(endpoint, env, now = Date.now()) {
  const jwk = JSON.parse(env.VAPID_PRIVATE);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = o => b64(text(JSON.stringify(o)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: env.CONTACT })}`;
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(body));
  return `vapid t=${body}.${b64(sig)}, k=${env.VAPID_PUBLIC}`;
}

export default {
  async fetch(req, env) {
    const headers = { 'access-control-allow-origin': env.SITE_ORIGIN, vary: 'origin' };
    const reply = (body, status = 200) => new Response(body, { status, headers });
    const { pathname } = new URL(req.url);
    if (req.method === 'GET' && pathname === '/key') return reply(env.VAPID_PUBLIC);
    if (req.method !== 'POST') return reply('Not found', 404);
    if (req.headers.get('origin') !== env.SITE_ORIGIN) return reply('Forbidden', 403);
    let data;
    try { data = await req.json(); } catch { return reply('Bad request', 400); }
    const endpoint = validEndpoint(data?.endpoint);
    if (!endpoint) return reply('Bad request', 400);
    const id = await idOf(endpoint);
    if (pathname === '/unsubscribe') {
      await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(id).run();
      return reply('ok');
    }
    if (pathname === '/subscribe') {
      if (!Number.isInteger(data.hour) || data.hour < 0 || data.hour > 23) return reply('Bad request', 400);
      await env.DB.prepare('INSERT INTO subs (id, endpoint, hour) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET hour = excluded.hour').bind(id, endpoint, data.hour).run();
      return reply('ok');
    }
    return reply('Not found', 404);
  },

  /** Every ten minutes. Free Workers allow 50 outgoing requests per run, so each run takes 40. */
  async scheduled(event, env) {
    const at = new Date(event.scheduledTime), day = at.toISOString().slice(0, 10);
    const { results } = await env.DB.prepare('SELECT id, endpoint FROM subs WHERE hour = ? AND sent <> ? LIMIT 40').bind(at.getUTCHours(), day).all();
    await Promise.all(results.map(async s => {
      // Mark first: a missed reminder is better than two.
      await env.DB.prepare('UPDATE subs SET sent = ? WHERE id = ?').bind(day, s.id).run();
      const r = await fetch(s.endpoint, { method: 'POST', headers: { authorization: await vapid(s.endpoint, env), ttl: '14400', urgency: 'normal' } }).catch(() => null);
      if (r && (r.status === 404 || r.status === 410)) await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(s.id).run();
    }));
  },
};
