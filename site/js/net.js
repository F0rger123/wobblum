// Joins two phones directly. Our own small server (push/) passes one hello each way using only
// the room code; after that the phones talk to each other. When the line drops, both sides go
// back to the server, say hello again and carry on, with nothing said in between lost.
import { ROOMS_URL } from './config.js';
import { readMessage } from './race-rules.js';

const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), v => (v % 36).toString(36)).join('');
const BEAT = 2000;        // how often each phone says it is still there
const QUIET = 6500;       // this long without a word means the line is dead
export const PATIENCE = 90e3;   // how long to wait for a friend to come back

/**
 * hooks: onReady() room is open, onJoin(), onMessage(m), onDrop() line lost and being mended, onBack() mended,
 * onLost(why) with why = 'missing' | 'expired' | 'offline' | 'blocked' | 'left'
 */
export function connect({ code, host, onReady, onJoin, onMessage, onLost, onDrop, onBack }) {
  const room = `wobblum-${code}`, name = `${room}-${random()}`, seatOf = from => from.slice(0, name.length);
  let me = host ? room : name, tries = 0, seat = '';
  let pc = null, channel = null, joined = false, up = false, over = false, opened = false, limit = 0, gap = 0, again = 0, redial = 0, asking = false;
  // Every message is numbered and kept until the other phone confirms it, so a dropped line loses and repeats nothing.
  let outbox = [], sent = 0, seen = 0, steady = false, heard = 0, ticked = 0, grace = 0;
  const lose = why => { if (over) return; stop(); onLost(why); };
  const signal = async (to, sdp) => {
    const res = await fetch(`${ROOMS_URL}/room`, { method: 'POST', body: JSON.stringify({ to, from: me, sdp }) });
    if (!res.ok) throw new Error('offline');
  };
  const raw = m => { try { if (channel?.readyState === 'open') channel.send(JSON.stringify(m)); } catch { /* the beat notices */ } };

  function hangUp() {
    const line = channel, old = pc;
    channel = pc = null;
    clearTimeout(gap); clearTimeout(redial);
    line?.close(); old?.close();
  }
  function stop() {
    over = true;
    clearTimeout(limit); clearInterval(again); clearInterval(beat);
    removeEventListener('pagehide', gone);
    hangUp();
  }
  function use(ch) {
    channel = ch;
    ch.onopen = () => {
      if (over || ch !== channel) return;
      const back = joined;
      joined = up = true; heard = ticked = Date.now(); grace = 0;
      clearTimeout(limit); clearTimeout(redial); clearInterval(again); again = 0;
      outbox.forEach(raw);
      raw({ t: 'ping', got: seen });
      if (back) onBack?.(); else onJoin();
    };
    ch.onmessage = e => {
      if (over || ch !== channel) return;
      heard = Date.now();
      const m = readMessage(e.data);
      if (!m) return;
      if (m.t === 'ping') { steady = true; outbox = outbox.filter(o => o.id > m.got); return; }
      if (m.id) { if (m.id <= seen) return; seen = m.id; }
      onMessage(m);
    };
    ch.onclose = () => { if (ch === channel) drop(); };
  }
  function peer() {
    const p = new RTCPeerConnection({ iceServers: ICE });
    p.onconnectionstatechange = () => {
      if (p !== pc || over) return;
      clearTimeout(gap);
      if (p.connectionState === 'failed') {
        if (up) drop();
        else if (joined && !host) redo();
        else if (host) hangUp();
        else lose('blocked');
      }
      // Phones on the older version send no beats, so give them a few seconds to heal.
      if (p.connectionState === 'disconnected' && up && !steady) gap = setTimeout(drop, 8000);
    };
    return p;
  }
  /** The line is dead but the match is not. */
  function drop() {
    if (over || !up) return;
    up = false;
    hangUp();
    if (!steady) { lose('left'); return; }   // the older version cannot come back
    onDrop?.();
    if (over) return;
    again ||= setInterval(look, 1500);
    if (!host) call();
  }
  /** Guest: throws away a hello that went nowhere and tries a new one. */
  function redo() {
    if (over || up) return;
    hangUp();
    redial = setTimeout(call, 1500);
  }
  const beat = setInterval(() => {
    const now = Date.now(), slept = now - ticked > BEAT * 2.5;
    ticked = now;
    if (!joined || !steady || over) return;
    if (now - heard > PATIENCE) { lose('left'); return; }
    if (!up) return;
    // Just woken up: whatever arrived meanwhile is still being delivered.
    if (slept) grace = now + 2500;
    raw({ t: 'ping', got: seen });
    if (now - heard > QUIET && now > grace) drop();
  }, BEAT);
  // Closing the game for good says goodbye, so the friend is not left waiting.
  const gone = e => { if (!e.persisted) raw({ t: 'bye' }); };
  addEventListener('pagehide', gone);

  /** Sends one complete description instead of a stream of candidates. */
  const gathered = p => new Promise(ok => {
    if (p.iceGatheringState === 'complete') { ok(); return; }
    p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') ok(); });
    setTimeout(ok, 2500);
  });

  async function call() {
    if (over || up) return;
    const first = !joined, p = pc = peer();
    // Each try has its own return address, so an answer to an old hello is never mistaken for this one's.
    if (!first) me = `${name}${++tries}`;
    use(p.createDataChannel('race'));
    try {
      await p.setLocalDescription(await p.createOffer());
      await gathered(p);
      if (p !== pc || over) return;
      // The host may be in Messages sending the link, so the hello waits for them for a minute.
      if (first) limit = setTimeout(() => lose('missing'), 60000);
      else redial = setTimeout(redo, 20000);
      await signal(room, p.localDescription.sdp);
    } catch { if (p === pc && !over) { if (first) lose('offline'); else redo(); } }
  }
  async function answer(from, sdp) {
    hangUp();
    const p = pc = peer();
    p.ondatachannel = e => { if (p === pc) { seat = seatOf(from); use(e.channel); } };
    await p.setRemoteDescription({ type: 'offer', sdp });
    await p.setLocalDescription(await p.createAnswer());
    await gathered(p);
    if (p !== pc || over) return;
    await signal(from, p.localDescription.sdp);
    // Free the seat if that phone never makes it.
    setTimeout(() => { if (!up && pc === p) hangUp(); }, 15000);
  }

  async function ready() {
    if (opened || over) return;
    opened = true;
    clearTimeout(limit);
    onReady?.();
    // A forgotten room would ask the server for hellos all night.
    if (host) limit = setTimeout(() => lose('expired'), 15 * 60e3);
    else await call().catch(() => lose('blocked'));
  }
  async function hear(m) {
    if (typeof m?.sdp !== 'string' || typeof m.from !== 'string') return;
    try {
      if (host) {
        if (!m.from.startsWith(`${room}-`) || !/^[\w-]{1,40}$/.test(m.from)) return;
        // Once someone has joined, only that phone may come back, and its newest hello counts.
        if (joined ? seatOf(m.from) === seat : !pc) await answer(m.from, m.sdp);
      } else if (m.from === room && pc?.signalingState === 'have-local-offer') {
        clearTimeout(limit); clearTimeout(redial);
        if (joined) redial = setTimeout(redo, 10000); else limit = setTimeout(() => lose('blocked'), 15000);
        await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      }
    } catch { if (host) hangUp(); else if (joined) redo(); else lose('blocked'); }
  }
  /** Short polls rather than an open line, because phones cut those in the background. */
  async function look() {
    if (asking || over || up) return;
    asking = true;
    try {
      const res = await fetch(`${ROOMS_URL}/room/${me}`);
      if (res.ok) {
        ready();
        let mail = await res.json();
        if (host && joined) mail = mail.filter(m => typeof m?.from === 'string' && seatOf(m.from) === seat).slice(-1);
        for (const m of mail) if (!over && !up) await hear(m);
      }
    } catch { /* try again on the next tick */ }
    asking = false;
  }
  look();
  again = setInterval(look, 1500);
  limit = setTimeout(() => lose('offline'), 9000);

  return {
    /** False while the line is down and being mended. */
    get up() { return up && !over; },
    send(m) {
      if (over) return;
      const full = { ...m, id: ++sent };
      outbox.push(full);
      if (!steady && outbox.length > 200) outbox.shift();   // the older version never confirms
      if (up) raw(full);
    },
    close() { if (!over) { raw({ t: 'bye' }); over = true; setTimeout(stop, 150); } },
  };
}
