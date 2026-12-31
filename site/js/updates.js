// Self-updating, install help and reminders.
import { PUSH_URL } from './config.js';
import { app } from './native.js';
import { persist, save } from './store.js';

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canRemind = () => !!app || !!PUSH_URL && 'PushManager' in window && 'Notification' in window;

let reg = null, waiting = false, found;
const looked = new Promise(ok => { found = ok; });
/** Asks for a new release now. True if one is on its way. */
export async function checkNow() {
  await looked;
  if (waiting) return true;
  if (!reg) return false;
  await reg.update();
  return !!(reg.installing || reg.waiting);
}
/** Looks for a new release on launch, on return to the app, when back online, and every 5 minutes while open. */
export async function keepFresh({ onUpdated, canReload }) {
  if (!('serviceWorker' in navigator)) { found(); return; }
  let had = !!navigator.serviceWorker.controller;
  const settle = () => { if (waiting && canReload()) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!had) { had = true; return; }   // first install, page is already current
    waiting = true;
    settle();
  });
  setInterval(settle, 1000);
  // Only stamped releases have a runnable worker, so this fails quietly in local development.
  reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => null);
  found();
  const check = () => reg?.update().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.hidden) settle(); else check(); });
  addEventListener('online', check);
  setInterval(check, 5 * 60e3);
  try {
    const { version, news } = await (await fetch('version.json')).json();
    if (save.version && save.version !== version) onUpdated(news);
    save.version = version;
    persist();
    return version;
  } catch { return save.version; }
}

const bytes = b64 => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

export async function setReminders(on) {
  if (app) { save.push = on; persist(); app.remind(on); return; }
  reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (on) {
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications are blocked. Allow them in your phone settings.');
    if (!sub) {
      const key = (await (await fetch(`${PUSH_URL}/key`)).text()).trim();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    }
    // Only the address and preferred hour are sent. Progress stays on the phone.
    const hour = new Date(new Date().setHours(18, 0, 0, 0)).getUTCHours();
    const r = await fetch(`${PUSH_URL}/subscribe`, { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint, hour }) });
    if (!r.ok) throw new Error('Could not reach the reminder server. Try again later.');
  } else if (sub) {
    await fetch(`${PUSH_URL}/unsubscribe`, { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
    await sub.unsubscribe();
  }
  save.push = on;
  persist();
}
