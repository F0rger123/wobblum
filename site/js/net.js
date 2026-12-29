// Joins two phones directly. Our own small server (push/) passes one hello each way using only
// the room code; after that the phones talk to each other.
import { ROOMS_URL } from './config.js';
import { readMessage } from './race-rules.js';

const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
const random = () => Math.random().toString(36).slice(2, 12);

/** hooks: onReady() room is open, onJoin(), onMessage(m), onLost(why) with why = 'missing' | 'expired' | 'offline' | 'blocked' | 'left' */
export function connect({ code, host, onReady, onJoin, onMessage, onLost }) {
  const room = `wobblum-${code}`, me = host ? room : `${room}-${random()}`;
  let pc = null, channel = null, joined = false, over = false, opened = false, limit = 0, gap = 0, again = 0, asking = false;
  const lose = why => { if (over) return; stop(); onLost(why); };
  const signal = async (to, sdp) => {
    const res = await fetch(`${ROOMS_URL}/room`, { method: 'POST', body: JSON.stringify({ to, from: me, sdp }) });
    if (!res.ok) throw new Error('offline');
  };

  function stop() {
    over = true;
    clearTimeout(limit); clearTimeout(gap); clearInterval(again);
    channel?.close(); pc?.close();
  }
  function use(ch) {
    channel = ch;
    ch.onopen = () => { joined = true; clearTimeout(limit); clearInterval(again); onJoin(); };
    ch.onmessage = e => { const m = readMessage(e.data); if (m && !over) onMessage(m); };
    ch.onclose = () => { if (joined) lose('left'); };
  }
  function peer() {
    const p = new RTCPeerConnection({ iceServers: ICE });
    p.onconnectionstatechange = () => {
      if (p !== pc || over) return;
      clearTimeout(gap);
      if (p.connectionState === 'failed') { if (joined || !host) lose(joined ? 'left' : 'blocked'); else pc = null; }
      // Brief drops, such as a glance at a message, get a few seconds to heal.
      if (p.connectionState === 'disconnected' && joined) gap = setTimeout(() => lose('left'), 8000);
    };
    return p;
  }
  /** Sends one complete description instead of a stream of candidates. */
  const gathered = p => new Promise(ok => {
    if (p.iceGatheringState === 'complete') { ok(); return; }
    p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') ok(); });
    setTimeout(ok, 2500);
  });

  async function call() {
    pc = peer();
    use(pc.createDataChannel('race'));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    // The host may be in Messages sending the link, so the hello waits for them for a minute.
    limit = setTimeout(() => lose('missing'), 60000);
    await signal(room, pc.localDescription.sdp).catch(() => lose('offline'));
  }
  async function answer(from, sdp) {
    const p = pc = peer();
    p.ondatachannel = e => use(e.channel);
    await p.setRemoteDescription({ type: 'offer', sdp });
    await p.setLocalDescription(await p.createAnswer());
    await gathered(p);
    await signal(from, p.localDescription.sdp);
    // Free the seat if that phone never makes it.
    setTimeout(() => { if (!joined && pc === p) { p.close(); pc = null; } }, 15000);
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
      if (host) { if (!pc && m.from.startsWith(`${room}-`) && /^[\w-]{1,40}$/.test(m.from)) await answer(m.from, m.sdp); }
      else if (m.from === room && pc?.signalingState === 'have-local-offer') {
        clearTimeout(limit);
        limit = setTimeout(() => lose('blocked'), 15000);
        await pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
      }
    } catch { if (host) { pc?.close(); pc = null; } else lose('blocked'); }
  }
  /** Short polls rather than an open line, because phones cut those in the background. */
  async function look() {
    if (asking || over || joined) return;
    asking = true;
    try {
      const res = await fetch(`${ROOMS_URL}/room/${me}`);
      if (res.ok) { ready(); for (const m of await res.json()) if (!over && !joined) await hear(m); }
    } catch { /* try again on the next tick */ }
    asking = false;
  }
  look();
  again = setInterval(look, 1500);
  limit = setTimeout(() => lose('offline'), 9000);

  return {
    get joined() { return joined && !over; },
    send(m) { if (channel?.readyState === 'open') channel.send(JSON.stringify(m)); },
    close() { if (!over) { this.send({ t: 'bye' }); over = true; setTimeout(stop, 150); } },
  };
}
