// The shop. Everything costs sprinkles, which are only ever earned by playing.
import { buzz, sound, VOICES } from './feel.js';
import { HELPERS } from './helpers.js';
import { Jelly, SKINS, SPLASHES, TOPPINGS, TRAYS } from './jelly.js';
import { dayKey, dayNumber, persist, save } from './store.js';

const KINDS = {
  topping: { title: 'Hats', set: TOPPINGS, own: 'toppings', bare: 'Bare' },
  skin: { title: 'Finishes', set: SKINS, own: 'skins', bare: 'Plain' },
  splash: { title: 'Splashes', set: SPLASHES, own: 'splashes', bare: 'Droplets' },
  voice: { title: 'Sounds', set: VOICES, own: 'voices', bare: 'Marimba' },
  tray: { title: 'Trays', set: TRAYS, own: 'trays' },
};
export const HELPER_ART = {
  spoon: '<svg viewBox="0 0 24 24"><path d="M9 9.5 3.5 21M13.5 2.8c3.4-1 6 1 5.6 4.3-.4 3-3.3 5.2-6.2 4.6C9.3 11 9.6 4 13.5 2.8Z"/></svg>',
  cocoa: '<svg viewBox="0 0 24 24"><path d="M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM16 11h2a2.5 2.5 0 0 1 0 5h-2M8 3c-1 1.5 1 2 0 3.500M12 3c-1 1.5 1 2 0 3.5"/></svg>',
  alarm: '<svg viewBox="0 0 24 24"><path d="M19 13a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM12 9v4l3 2M3 7l4-4M21 7l-4-4M7 19l-2 2M17 19l2 2"/></svg>',
  rainbow: '<svg viewBox="0 0 24 24"><path d="M2.5 18a9.5 9.5 0 0 1 19 0M6.5 18a5.5 5.5 0 0 1 11 0M10.5 18a1.5 1.5 0 0 1 3 0"/></svg>',
};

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
      `<button class="item aid" data-help="${id}"><i class="art ${id}">${HELPER_ART[id]}</i><span><b>${h.name}</b><small>${h.note}</small></span><span class="have">You have ${save.helpers[id]}<span class="cost"><i></i>${h.price}</span></span></button>`).join('')}</div>`;
  }
  function goods(kind) {
    const k = KINDS[kind], ids = [...(k.bare ? [''] : []), ...Object.keys(k.set)];
    return `<div class="shop">${ids.map(id => {
      const it = id ? k.set[id] : { name: k.bare }, on = save[kind] === id, own = !id || save[k.own].includes(id), sale = !own && onSale(kind, id);
      const art = kind === 'tray' ? `<i class="bed" style="background:${it.bed};border-color:${it.rim2 || it.rim}"></i>` : `<canvas data-id="${id}"></canvas>`;
      return `<button class="item" data-id="${id}" aria-pressed="${on}">${sale ? '<em class="sale">Deal</em>' : ''}${art}<span>${it.name}</span>${on ? '<span>Using</span>' : own ? '<span>Tap to use</span>' : it.gift ? '<span>Day 7 gift</span>' : `<span class="cost"><i></i>${sale ? `<s>${it.price}</s>` : ''}${priceOf(kind, id)}</span>`}</button>`;
    }).join('')}</div>`;
  }
  function paint(kind) {
    sheet.querySelectorAll('.shop canvas').forEach((cv, i) => {
      cv.width = cv.height = 252;
      const c = cv.getContext('2d'), id = cv.dataset.id; c.scale(2.1, 2.1);
      const body = (more, x = 18, y = 30, U = 84) => new Jelly({ cells: [[0, 0]], c: i % 7, U, x, y, face: [U / 2, U * 0.55] }).draw(c, { shadow: false, t: 1.3, ...more });
      if (kind === 'topping') body({ topping: id });
      else if (kind === 'skin') body({ skin: id });
      else {
        body({ mood: 'wow' }, 34, 40, 56);
        const col = ['#ff3f58', '#ffa41c', '#2ea8ff', '#a765ff', '#6fd63a'], S = SPLASHES[id], notes = SPLASHES.notes.art;
        const art = kind === 'voice' ? notes : S?.art;
        for (let q = 0; q < 8; q++) {
          const a = q / 8 * Math.PI * 2 + 0.4;
          c.save(); c.translate(62 + Math.cos(a) * 46, 66 + Math.sin(a) * 42); c.rotate(kind === 'voice' ? 0 : a); c.fillStyle = (S?.colors || col)[q % (S?.colors || col).length];
          if (art) c.fill(art[q % art.length], 'evenodd'); else { c.beginPath(); c.arc(0, 0, 4 + q % 3 * 2, 0, 7); c.fill(); } c.restore();
        }
      }
    });
  }
  function open(at = tab) {
    const stay = sheet.open && at === tab ? sheet.scrollTop : 0;
    tab = at;
    const d = deal(), it = d.kind && !save[KINDS[d.kind].own].includes(d.id) && KINDS[d.kind].set[d.id];
    show(`<div class="top" style="grid-template-columns:1fr auto"><h2>Shop</h2><span class="purse"><i></i><b data-purse>${save.sprinkles}</b></span></div>
      ${it ? `<button class="deal" id="deal"><span>Deal of the day<b>${it.name}</b></span><span class="cost"><i></i><s>${it.price}</s>${priceOf(d.kind, d.id)}</span></button>` : ''}
      <div class="tabs"><button class="chip" data-tab="helper" aria-pressed="${tab === 'helper'}">Helpers</button>${Object.entries(KINDS).map(([id, k]) => `<button class="chip" data-tab="${id}" aria-pressed="${tab === id}">${k.title}</button>`).join('')}</div>
      ${tab === 'helper' ? helpers() : goods(tab)}
      <div class="acts"><button class="jb cream" id="done">Done</button></div>`, { done: () => sheet.close(), deal: () => open(d.kind) });
    const chip = sheet.querySelector('.tabs [aria-pressed=true]');
    chip.parentNode.scrollLeft = chip.offsetLeft - 80;
    sheet.scrollTop = stay;
    if (tab !== 'helper') paint(tab);
    sheet.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => open(b.dataset.tab); });
    sheet.querySelectorAll('.aid').forEach(b => { b.onclick = () => { if (buyHelper(b.dataset.help)) { open(); wobble(sheet.querySelector(`[data-help=${b.dataset.help}] .art`), 1.5); } }; });
    sheet.querySelectorAll('.shop .item').forEach(b => { b.onclick = () => take(b.dataset.id); });
  }
  function buyHelper(id) {
    const { price } = HELPERS[id], before = save.sprinkles;
    if (before < price) { poor(price); return false; }
    save.sprinkles -= price; save.helpers[id]++; persist();
    sound('buy'); buzz('coin');
    setTimeout(() => purse(before));
    return true;
  }
  function take(id) {
    const kind = tab, k = KINDS[kind], own = save[k.own], before = save.sprinkles;
    if (id && !own.includes(id)) {
      if (k.set[id].gift) { toastIn('Collect the day 7 gift to get this one.'); return; }
      const price = priceOf(kind, id);
      if (before < price) { poor(price); return; }
      save.sprinkles -= price; own.push(id); save[kind] = id; persist();
      sound('buy'); buzz('win'); open(); purse(before);
    } else { save[kind] = id; persist(); sound('pick'); open(); }
    if (kind === 'voice') [0, 2, 4, 6].forEach((n, q) => setTimeout(() => sound('gulp', n), 380 + q * 170));
    wobble(sheet.querySelector(`.shop [data-id="${id}"]`), 1);
  }
  return { open, buyHelper };
}
