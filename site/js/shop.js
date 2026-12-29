// The shop. Everything costs sprinkles, which are only ever earned by playing.
import { buzz, sound, VOICES } from './feel.js';
import { HELPERS } from './helpers.js';
import { PACK } from './daily-rules.js';
import { FACES, Jelly, PAGES, SETS, SKINS, SPLASHES, TOPPINGS, TRAILS, TRAYS, paintTray, setPrice } from './jelly.js';
import { dayKey, dayNumber, persist, save, untilMidnight } from './store.js';

const KINDS = {
  topping: { title: 'Hats', set: TOPPINGS, own: 'toppings', bare: 'Bare' },
  skin: { title: 'Finishes', set: SKINS, own: 'skins', bare: 'Plain' },
  face: { title: 'Faces', set: FACES, own: 'faces', bare: 'Classic' },
  trail: { title: 'Trails', set: TRAILS, own: 'trails', bare: 'None' },
  splash: { title: 'Splashes', set: SPLASHES, own: 'splashes', bare: 'Droplets' },
  voice: { title: 'Sounds', set: VOICES, own: 'voices', bare: 'Marimba' },
  tray: { title: 'Trays', set: TRAYS, own: 'trays' },
  page: { title: 'Backdrops', set: PAGES, own: 'pages', bare: 'Sunny' },
};
export const HELPER_ART = {
  spoon: '<svg viewBox="0 0 24 24"><path d="M9 9.5 3.5 21M13.5 2.8c3.4-1 6 1 5.6 4.3-.4 3-3.3 5.2-6.2 4.6C9.3 11 9.6 4 13.5 2.8Z"/></svg>',
  cocoa: '<svg viewBox="0 0 24 24"><path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM16 11h2a2.5 2.5 0 0 1 0 5h-2M8 3c-1 1.5 1 2 0 3.500M12 3c-1 1.5 1 2 0 3.5"/></svg>',
  alarm: '<svg viewBox="0 0 24 24"><path d="M19 13a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 9v4l3 2M3 7l4-4M21 7l-4-4M7 19l-2 2M17 19l2 2"/></svg>',
  rainbow: '<svg viewBox="0 0 24 24"><path d="M2.5 18a9.5 9.5 0 0 1 19 0M6.5 18a5.5 5.5 0 0 1 11 0M10.5 18a1.5 1.5 0 0 1 3 0"/></svg>',
};

/** Colors the page behind everything. */
export function dress() {
  const P = PAGES[save.page], s = document.documentElement;
  s.dataset.look = P?.look || '';
  for (const [k, v] of [['--day', P?.page], ['--day-2', P?.page2]]) if (v) s.style.setProperty(k, v); else s.style.removeProperty(k);
  document.querySelector('meta[name=theme-color]').content = P?.page || '#ffc93c';
}

/** One discount a day, on something not owned yet. It stays put once chosen. */
function deal() {
  if (save.deal?.day !== dayKey()) {
    const all = Object.entries(KINDS).flatMap(([kind, k]) => Object.keys(k.set).filter(id => k.set[id].price && !save[k.own].includes(id)).map(id => [kind, id]));
    save.deal = all.length ? { day: dayKey(), kind: all[dayNumber() * 7 % all.length][0], id: all[dayNumber() * 7 % all.length][1] } : { day: dayKey() };
    persist();
  }
  return save.deal;
}
const onSale = (kind, id) => { const d = deal(); return d.kind === kind && d.id === id; };
const priceOf = (kind, id) => { const p = KINDS[kind].set[id].price; return onSale(kind, id) ? Math.round(p * 0.6 / 5) * 5 : p; };

/** ui: { show, sheet, toastIn, purse, wobble } */
export function setupShop({ show, sheet, toastIn, purse, wobble }) {
  let tab = 'helper';
  const poor = price => { sound('stuck'); buzz('stuck'); toastIn(`${price - save.sprinkles} more sprinkles to go. Clear levels to earn them.`); };

  function helpers() {
    return `<p>Use them on any level or daily tray. A level cleared with help earns up to 2 stars.</p><div class="aids">${Object.entries(HELPERS).map(([id, h]) =>
      `<button class="item aid" data-help="${id}"><i class="art ${id}">${HELPER_ART[id]}</i><span><b>${h.name}</b><small>${h.note}</small></span><span class="have">You have ${save.helpers[id]}<span class="cost"><i></i>${h.price}</span></span></button>`).join('')}<button class="item aid" data-pack><i class="art pack"><svg><use href="#i-snow"/></svg></i><span><b>Ice pack</b><small>Saves your streak if you miss a day.</small></span><span class="have">You have ${save.run.packs} of ${PACK.max}<span class="cost"><i></i>${PACK.price}</span></span></button></div>`;
  }
  function goods(kind) {
    const k = KINDS[kind], cost = id => (k.set[id].from ? 1e9 : k.set[id].price), ids = [...(k.bare ? [''] : []), ...Object.keys(k.set).sort((a, b) => cost(a) - cost(b))];
    return `<div class="shop">${ids.map(id => {
      const it = id ? k.set[id] : { name: k.bare }, on = save[kind] === id, own = !id || save[k.own].includes(id), sale = !own && onSale(kind, id);
      return `<button class="item" data-id="${id}" aria-pressed="${on}">${sale ? '<em class="sale">Deal</em>' : ''}<canvas data-id="${id}"></canvas><span>${it.name}</span>${on ? '<span>Using</span>' : own ? '<span>Tap to use</span>' : it.from ? `<span class="from">${it.from}</span>` : `<span class="cost"><i></i>${sale ? `<s>${it.price}</s>` : ''}${priceOf(kind, id)}</span>`}</button>`;
    }).join('')}</div>`;
  }
  const owned = (kind, id) => save[KINDS[kind].own].includes(id);
  const worn = id => Object.entries(SETS[id].wear).every(([kind, it]) => save[kind] === it);
  function sets() {
    return `<p>Whole outfits, 30% off everything in them you do not own yet.</p><div class="shop sets">${Object.entries(SETS).map(([id, s]) => {
      const price = setPrice(id, owned, priceOf), names = Object.entries(s.wear).map(([kind, it]) => KINDS[kind].set[it].name).join(', ');
      return `<button class="item" data-id="${id}" aria-pressed="${worn(id)}"><canvas data-id="${id}"></canvas><span class="about"><b>${s.name}</b><small>${names}</small>${worn(id) ? '<span>Using</span>' : price ? `<span class="cost"><i></i>${price}</span>` : '<span>Tap to wear</span>'}</span></button>`;
    }).join('')}</div>`;
  }
  /* Previews. Finishes, faces, trails and sets move, so those are redrawn while the shop is open. */
  let timer = 0;
  function paint(kind) {
    clearInterval(timer);
    const shots = [...sheet.querySelectorAll('.shop canvas')].map((cv, i) => {
      cv.width = cv.height = 252;
      const c = cv.getContext('2d'), id = cv.dataset.id, w = kind === 'set' ? SETS[id].wear : { [kind]: id };
      const small = ['splash', 'voice', 'trail'].includes(kind);
      const j = new Jelly({ cells: [[0, 0]], c: kind === 'set' ? [3, 5, 1, 2, 0, 4][i % 6] : i % 7, U: small ? 56 : 84, x: small ? (kind === 'trail' ? 56 : 34) : 18, y: small ? (kind === 'trail' ? 26 : 40) : 30, face: small ? [28, 31] : [42, 46] });
      return t => {
        c.setTransform(2.1, 0, 0, 2.1, 0, 0); c.clearRect(0, 0, 120, 120);
        if (w.page || kind === 'page') {
          const P = PAGES[w.page] || { page: '#ffc93c', page2: '#ffb81f' };
          c.save(); c.beginPath(); c.roundRect(4, 4, 112, 112, 20); c.fillStyle = P.page; c.fill(); c.clip(); c.fillStyle = P.page2;
          for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { c.beginPath(); c.arc(x * 24 + (y % 2) * 12, y * 22, 7, 0, 7); c.fill(); }
          c.restore();
        }
        if (kind === 'tray') { c.save(); c.scale(0.355, 0.355); c.translate(8, 60); paintTray(c, TRAYS[id], 2, 1); c.restore(); return; }
        const T = TRAILS[w.trail], S = SPLASHES[w.splash];
        if (T?.ribbon && kind !== 'set') T.colors.forEach((col, q) => {
          const g = c.createLinearGradient(4, 0, 60, 0); g.addColorStop(0, `${col}00`); g.addColorStop(1, col);
          c.strokeStyle = g; c.lineWidth = 6; c.beginPath(); c.moveTo(4, 62 + q * 5.5 + Math.sin(t * 3) * 6); c.quadraticCurveTo(30, 84 + q * 5.5, 66, 40 + q * 5.5); c.stroke();
        });
        else if (T && kind !== 'set') for (let q = 0; q < 12; q++) {
          const life = (q / 12 + t * 0.7) % 1;
          c.save(); c.globalAlpha = 1 - life; c.translate(64 - life * 56 + Math.sin(q * 5) * 9, 66 + life * 30 - T.rise * life * 0.22 + Math.cos(q * 7) * 12);
          c.fillStyle = T.colors[q % T.colors.length]; if (T.colors[0] === '#ffffff') { c.strokeStyle = '#2ea8ff'; c.lineWidth = 1.5; } c.scale(0.62, 0.62);
          if (T.art) c.fill(T.art[q % T.art.length], 'evenodd'); else { c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); if (T.colors[0] === '#ffffff') c.stroke(); } c.restore();
        }
        j.draw(c, { shadow: false, t, topping: w.topping, skin: w.skin, face: w.face, mood: small ? 'wow' : 'calm' });
        if (kind === 'splash' || kind === 'voice') {
          const col = ['#ff3f58', '#ffa41c', '#2ea8ff', '#a765ff', '#6fd63a'], art = kind === 'voice' ? SPLASHES.notes.art : S?.art;
          for (let q = 0; q < 8; q++) {
            const a = q / 8 * Math.PI * 2 + 0.4;
            c.save(); c.translate(62 + Math.cos(a) * 46, 66 + Math.sin(a) * 42); c.rotate(kind === 'voice' ? 0 : a); c.fillStyle = (S?.colors || col)[q % (S?.colors || col).length];
            if (S?.colors?.includes('#ffffff') || S?.colors?.includes('#fff6dc')) { c.strokeStyle = '#2b1a3d'; c.lineWidth = 2; if (art) c.stroke(art[q % art.length]); }
            if (art) c.fill(art[q % art.length], 'evenodd'); else { c.beginPath(); c.arc(0, 0, 4 + q % 3 * 2, 0, 7); c.fill(); } c.restore();
          }
        }
      };
    });
    const all = t => shots.forEach(f => f(t));
    all(1.3);
    if (!['skin', 'face', 'trail', 'set'].includes(kind) || save.calm || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now() - 1300;
    timer = setInterval(() => { if (!sheet.open || !sheet.querySelector('.shop canvas')) { clearInterval(timer); return; } if (!document.hidden) all((performance.now() - t0) / 1000); }, 70);
  }
  function open(at = tab) {
    const stay = sheet.open && at === tab ? sheet.scrollTop : 0;
    tab = at;
    const d = deal(), it = d.kind && !save[KINDS[d.kind].own].includes(d.id) && KINDS[d.kind].set[d.id];
    show(`<div class="top" style="grid-template-columns:1fr auto"><h2>Shop</h2><span class="purse"><i></i><b data-purse>${save.sprinkles}</b></span></div>
      ${it ? `<button class="deal" id="deal"><span>Deal of the day, ${untilMidnight()} left<b>${it.name}</b></span><span class="cost"><i></i><s>${it.price}</s>${priceOf(d.kind, d.id)}</span></button>` : ''}
      <div class="tabs"><button class="chip" data-tab="helper" aria-pressed="${tab === 'helper'}">Helpers</button><button class="chip" data-tab="set" aria-pressed="${tab === 'set'}">Sets</button>${Object.entries(KINDS).map(([id, k]) => `<button class="chip" data-tab="${id}" aria-pressed="${tab === id}">${k.title}</button>`).join('')}</div>
      ${tab === 'helper' ? helpers() : tab === 'set' ? sets() : goods(tab)}
      <div class="acts"><button class="jb cream" id="done">Done</button></div>`, { done: () => sheet.close(), deal: () => open(d.kind) });
    const chip = sheet.querySelector('.tabs [aria-pressed=true]');
    chip.parentNode.scrollLeft = chip.offsetLeft - 80;
    sheet.scrollTop = stay;
    if (tab !== 'helper') paint(tab);
    sheet.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => open(b.dataset.tab); });
    sheet.querySelectorAll('.aid[data-help]').forEach(b => { b.onclick = () => { if (buyHelper(b.dataset.help)) { open(); wobble(sheet.querySelector(`[data-help=${b.dataset.help}] .art`), 1.5); } }; });
    const pack = sheet.querySelector('[data-pack]');
    if (pack) pack.onclick = () => {
      const before = save.sprinkles;
      if (save.run.packs >= PACK.max) { sound('stuck'); toastIn('That is all the ice packs you can carry.'); return; }
      if (before < PACK.price) { poor(PACK.price); return; }
      save.sprinkles -= PACK.price; save.run.packs++; persist(); sound('buy'); buzz('coin'); open(); purse(before);
    };
    sheet.querySelectorAll('.shop .item').forEach(b => { b.onclick = () => (tab === 'set' ? takeSet(b.dataset.id) : take(b.dataset.id)); });
  }
  function buyHelper(id) {
    const { price } = HELPERS[id], before = save.sprinkles;
    if (before < price) { poor(price); return false; }
    save.sprinkles -= price; save.helpers[id]++; persist();
    sound('buy'); buzz('coin');
    setTimeout(() => purse(before));
    return true;
  }
  function takeSet(id) {
    const price = setPrice(id, owned, priceOf), before = save.sprinkles, { wear } = SETS[id];
    if (before < price) { poor(price); return; }
    save.sprinkles -= price;
    for (const kind in wear) { if (!owned(kind, wear[kind])) save[KINDS[kind].own].push(wear[kind]); save[kind] = wear[kind]; }
    persist(); dress(); open();
    if (price) { sound('buy'); buzz('win'); purse(before); } else sound('pick');
    wobble(sheet.querySelector(`.shop [data-id="${id}"]`), 0.6);
  }
  function take(id) {
    const kind = tab, k = KINDS[kind], own = save[k.own], before = save.sprinkles;
    if (id && !own.includes(id)) {
      if (k.set[id].from) { sound('stuck'); toastIn(`Not for sale. You earn it: ${k.set[id].from}.`); return; }
      const price = priceOf(kind, id);
      if (before < price) { poor(price); return; }
      save.sprinkles -= price; own.push(id); save[kind] = id; persist();
      sound('buy'); buzz('win'); open(); purse(before);
    } else { save[kind] = id; persist(); sound('pick'); open(); }
    dress();
    if (kind === 'voice') [0, 2, 4, 6].forEach((n, q) => setTimeout(() => sound('gulp', n), 380 + q * 170));
    wobble(sheet.querySelector(`.shop [data-id="${id}"]`), 1);
  }
  return { open, buyHelper };
}
