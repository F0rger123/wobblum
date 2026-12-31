import { apply, isWon, lanterns as starsFor, start, tideOf } from './engine.js';
import { CAMPAIGN, DAILY } from './levels.js';
import { Board } from './board.js';
import { Stage } from './stage.js';
import { FLAVORS } from './jelly.js';
import { buzz, music, sound } from './feel.js';
import { HELPERS, setup, treat, useful } from './helpers.js';
import { app, linkTo, send } from './native.js';
import { HELPER_ART, dress, setupShop } from './shop.js';
import { ALL_DONE, PACK, nextReward } from './daily-rules.js';
import { FREE, HINTS, MORE, UNDOS, bonusTime, moveLimit } from './modes.js';
import { setupModes } from './arcade.js';
import { GIFTS, TOTAL, bump, claimGift, claimGoal, dayKey, dayNumber, giftReady, goalReady, goals, markDay, nextLevel, persist, save, streak, streakNews, untilMidnight } from './store.js';
import { setupRace } from './race.js';
import { canRemind, checkNow, isInstalled, isIOS, keepFresh, setReminders } from './updates.js';

const $ = id => document.getElementById(id);
const PER = 20;
const WORLDS = [
  ['First Wobble', 'Slide, squish, slurp.'],
  ['On a Stick', 'Skewered jellies slide one way only.'],
  ['Deep Freeze', 'Ice melts once enough jellies are gone.'],
  ['Sun and Moon', 'Mouths wake and doze after every slurp.'],
  ['Full Tray', 'No tricks. Just a proper squeeze.'],
  ['Ice Lollies', 'Sticks and ice together.'],
  ['Cold Nights', 'Ice, and mouths that nap.'],
  ['Midnight Skewers', 'Sticks, and mouths that nap.'],
  ['The Big Set', 'Bigger trays, tighter corners.'],
  ['Grand Wobble', 'Everything at once.'],
  ['Rainbow Mouth', 'One mouth that eats every color.'],
  ['Fruit Salad', 'Rainbow mouths and skewers.'],
  ['Frosted Rainbow', 'Rainbow mouths and ice.'],
  ['Moonbow', 'Rainbow mouths that nap.'],
  ['Wobble Royale', 'The lot, on the biggest trays.'],
  ['Lock and Slurp', 'Locked mouths open as jellies go.'],
  ['Key Lime Pie', 'Locks and skewers.'],
  ['Frozen Keys', 'Locks and ice.'],
  ['Rainbow Vault', 'Rainbow mouths behind locks.'],
  ['Sugar Maze', 'Sugar cubes everywhere.'],
  ['Skewer Party', 'Nearly everything is on a stick.'],
  ['Brain Freeze', 'More ice than jelly.'],
  ['Night Shift', 'Locks, and mouths that nap.'],
  ['Candy Heist', 'Locks, sticks, ice and rainbows.'],
  ['Wobble Legends', 'The biggest trays yet. Good luck.'],
  ['Sticky Situation', 'Expert. Fifteen moves at the very least.'],
  ['Skewer Maze', 'Expert. Everything is in the way.'],
  ['Permafrost', 'Expert. Ice, locks and no room.'],
  ['Insomnia', 'Expert. Sticks, and mouths that nap.'],
  ['Jelly Nightmare', 'Expert. Nobody said it was fair.'],
];
const LESSONS = {
  0: 'Drag a jelly to the mouth of the same color, then keep pulling to feed it.',
  1: 'One move is one jelly, however far it slides. Moving the same jelly again is free.',
  5: 'Moves are limited from here on. Think before you slide.',
  20: 'A jelly on a stick only slides along its stick.',
  40: 'Frozen jellies stay put until the number on the ice reaches zero. Every slurp takes one off.',
  60: 'Every slurp flips day and night. Sun mouths eat by day, moon mouths eat by night.',
  200: 'The rainbow mouth with a star eats any color. Jellies with no mouth of their own must go there.',
  300: 'A padlocked mouth opens once the number on it reaches zero. Every slurp takes one off, and it stays open.',
};
const nameOf = n => `${WORLDS[Math.floor(n / PER)][0]} ${n % PER + 1}`;
const icon = id => `<svg><use href="#i-${id}"/></svg>`;
const STAR = 'M12 2.5 14.9 8.8 21.7 9.6 16.7 14.3 18 21 12 17.7 6 21 7.3 14.3 2.3 9.6 9.1 8.8Z';
const star = lit => `<svg class="star ${lit ? 'lit' : ''}" viewBox="0 0 24 24"><path d="${STAR}"/></svg>`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/* ---- Wobble any element, as if it were set in gelatin ---- */
const still = () => save.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
function wobble(node, power = 1, delay = 0) {
  if (still()) return;
  const frames = Array.from({ length: 15 }, (_, k) => {
    const t = k / 14, s = Math.cos(t * 19) * Math.exp(-t * 4.2) * 0.2 * power;
    return { transform: `scale(${1 + s}, ${1 - s}) skewX(${Math.sin(t * 15) * Math.exp(-t * 4) * 7 * power}deg)` };
  });
  frames.push({ transform: 'none' });
  node.animate(frames, { duration: 720, delay });
}
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.jb, .round, .node, .chip, .item');
  if (b && !b.disabled) { wobble(b, b.classList.contains('big') ? 0.45 : 0.8); sound('ui'); buzz('ui'); }
});

/* ---- Toasts ---- */
let lastToast = '';
function toast(text) {
  if (text === lastToast) return;
  lastToast = text;
  const n = document.createElement('div');
  n.className = 'toast';
  n.textContent = text;
  $('toasts').replaceChildren(n);
  setTimeout(() => { n.classList.add('bye'); if (lastToast === text) lastToast = ''; }, 2600);
  setTimeout(() => n.remove(), 3000);
}
const hush = () => { $('toasts').replaceChildren(); lastToast = ''; };

/* ---- Sheets. Markup here is fixed text and numbers, never outside input. ---- */
const sheet = $('sheet');
function show(html, wire = {}) {
  sheet.innerHTML = html;
  for (const id in wire) sheet.querySelector(`#${id}`)?.addEventListener('click', wire[id]);
  hush();
  if (!sheet.open) sheet.showModal(); else sheet.scrollTop = 0;
}
sheet.addEventListener('click', e => { if (e.target === sheet && !sheet.dataset.stay) sheet.close(); });
sheet.addEventListener('close', () => { delete sheet.dataset.stay; if (!$('home').hidden) home(); });

function purse(from) {
  const nodes = document.querySelectorAll('[data-purse]'), to = save.sprinkles;
  if (from === undefined || still()) { nodes.forEach(n => { n.textContent = to; }); return; }
  const t0 = performance.now(); let shown = from, tick = 0;
  const run = now => {
    const q = Math.min(1, (now - t0) / 700), v = Math.round(from + (to - from) * q);
    nodes.forEach(n => { n.textContent = v; });
    if (v !== shown && now > tick) { shown = v; tick = now + 70; sound('coin', Math.floor(q * 6)); }
    if (q < 1) requestAnimationFrame(run);
  };
  requestAnimationFrame(run);
}

/* ---- Screens ---- */
let game = null;
function screen(id) {
  for (const s of ['home', 'map', 'game', 'duel']) $(s).hidden = s !== id;
  if (id === 'home') stage.start(); else stage.stop();
  if (id !== 'game') { game = null; board.stop(); document.documentElement.classList.remove('night'); }
  scrollTo(0, 0);
  hush();
}

/* ---- Main menu ---- */
$('logo').innerHTML = [...'Wobblum'].map((ch, i) => `<span aria-hidden="true" style="--l:${FLAVORS[[0, 1, 2, 4, 3, 5, 1][i]].fill}">${ch}</span>`).join('');
const jiggleLogo = from => [...$('logo').children].forEach((n, i) => wobble(n, 1.3, Math.abs(i - from) * 55));
$('logo').addEventListener('pointerdown', e => { const i = [...$('logo').children].indexOf(e.target); jiggleLogo(i < 0 ? 3 : i); sound('bump'); buzz('bump'); });
const stage = new Stage($('stage'), i => { sound('pick'); sound('tick', i); buzz('pick'); }, () => { sound('drop'); buzz('bump'); });

function home() {
  screen('home');
  purse();
  const news = streakNews(); if (news) toast(streakText(news));
  const next = nextLevel(), c = save.current;
  const mid = c && c.moves > 0 && (c.id.kind === 'level' || c.id.day === dayKey());
  $('play').innerHTML = mid ? `Continue<small>${c.id.kind === 'daily' ? "Today's tray" : nameOf(c.id.n)}</small>`
    : `Play<small>${next === null ? `All ${TOTAL} cleared` : nameOf(next)}</small>`;
  $('play').onclick = () => (mid ? open(c.id, c) : open({ kind: 'level', n: next ?? TOTAL - 1 }));
  const did = save.daily[dayKey()], s = streak(), hot = save.run.last === dayNumber();
  $('streak').classList.toggle('hot', hot); $('streak').innerHTML = `${icon('flame')}<b>${s}</b>${goalReady() ? '<i class="dot">!</i>' : ''}`;
  $('streak').setAttribute('aria-label', `${plural(s, 'day')} in a row. Streak and goals`);
  $('daily').innerHTML = `${icon('cal')}<span>Daily<small>${did ? `New in ${untilMidnight()}` : 'New today'}</small></span>${did ? '' : '<b class="dot">!</b>'}`;
  $('gift').innerHTML = `${icon('gift')}<span>Gift<small>${giftReady() ? 'Ready now' : `In ${untilMidnight()}`}</small></span>${giftReady() ? '<b class="dot">!</b>' : ''}`;
  $('install').hidden = !!app || isInstalled();
  $('install').textContent = isIOS() ? 'Put Wobblum on your iPhone' : 'Install Wobblum as an app';
}
$('daily').onclick = () => open({ kind: 'daily', day: dayKey() });
document.querySelectorAll('[data-home]').forEach(b => { b.onclick = home; });

/* ---- Level map ---- */
let world = 0;
const SPOTS = Array.from({ length: PER }, (_, k) => { const r = Math.floor(k / 4), q = k % 4; const x = r % 2 ? 3 - q : q; return [50 + x * 100, 54 + r * 101 + (x % 2 ? 10 : -6)]; });
const starsOf = n => (save.best[n] ? starsFor(save.best[n], CAMPAIGN[n].par) : 0);
function map(w = world) {
  world = w;
  if ($('map').hidden) screen('map');
  $('stars').textContent = CAMPAIGN.reduce((a, _, n) => a + starsOf(n), 0);
  $('worlds').innerHTML = WORLDS.map(([name], i) => `<button class="chip" data-w="${i}" aria-pressed="${i === w}">${i + 1}. ${name}</button>`).join('');
  const strip = $('worlds'), chip = strip.children[w];
  strip.scrollLeft = chip.offsetLeft - strip.offsetLeft - (strip.clientWidth - chip.clientWidth) / 2;
  const next = nextLevel(), done = SPOTS.filter((_, k) => save.best[w * PER + k]).length, d = SPOTS.map((p, k) => `${k ? 'L' : 'M'}${p[0]} ${p[1]}`).join('');
  $('world').innerHTML = `<h3>${WORLDS[w][0]}</h3><p>${WORLDS[w][1]}</p><div class="trail"><svg viewBox="0 0 400 520"><path d="${d}"/></svg>${SPOTS.map(([x, y], k) => {
    const n = w * PER + k, s = starsOf(n);
    return `<button class="node ${n === next ? 'next' : s ? '' : 'new'}" style="left:${x / 4}%;top:${y / 5.2}%;--l:${FLAVORS[(w + k) % 6].light}" data-n="${n}" aria-label="Level ${k + 1}${s ? `, ${s} of 3 stars` : ''}">${k + 1}${s ? `<u>${[1, 2, 3].map(q => star(q <= s)).join('')}</u>` : ''}</button>`;
  }).join('')}</div><div class="chest">${icon('gift')}<div><i style="width:${done * 5}%"></i></div><span>${save.chests.includes(w) ? 'Bonus won' : `${done}/20`}</span></div>`;
}
$('open-map').onclick = () => { screen('map'); map(Math.floor((nextLevel() ?? 0) / PER)); };
$('worlds').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) { map(Number(b.dataset.w)); wobble($('world'), 0.18); } });
$('world').addEventListener('click', e => { const b = e.target.closest('.node'); if (b) open({ kind: 'level', n: Number(b.dataset.n) }); });

/* ---- Puzzle ---- */
const worker = new Worker('js/solver-worker.js', { type: 'module' });
let asked = 0;
const waitingFor = new Map();
worker.onmessage = ({ data }) => { waitingFor.get(data.id)?.(data); waitingFor.delete(data.id); };
const think = () => new Promise(ok => { waitingFor.set(++asked, ok); worker.postMessage({ id: asked, level: game.level, state: game.state }); });

let steps = 0;
const PRAISE = ['', '', 'Yum!', 'Tasty!', 'Slurpy!', 'Scrumptious!', 'Jellicious!', 'WOBBLUM!'];
const board = new Board($('board'), {
  onPick: () => { buzz('pick'); sound('pick'); steps = 0; if (game) game.on = true; },
  onStep: () => { buzz('tick'); sound('tick', steps++); },
  onBump: () => { buzz('bump'); sound('bump'); },
  onStuck: i => {
    buzz('stuck'); sound('stuck');
    toast(`Frozen solid. ${plural(game.level.rafts[i].anchor - game.state.gone, 'more slurp')} to melt it.`);
  },
  onGone: (i, x, y) => {
    const n = Math.min(game.combo || 0, PRAISE.length - 1);
    buzz(n > 1 ? 'combo' : 'slurp'); sound('gulp', Math.max(0, game.state.gone - 1));
    if (n > 1) { sound('combo', n); board.say(PRAISE[n], x, y, 50 + n * 7); }
  },
  onUnlock: () => { sound('unlock'); buzz('thaw'); },
  onStick: i => { sound('stuck'); buzz('stuck'); toast(`This jelly is on a stick. It only slides ${game.level.rafts[i].axis === 'h' ? 'left and right' : 'up and down'}.`); },
  onNotMine: () => { sound('stuck'); buzz('stuck'); toast('That one is your friend\'s. Only they can move it.'); },
  onThaw: n => { buzz('thaw'); sound('thaw'); toast(n === 1 ? 'Thawed! That one can move.' : 'Thawed! Those can move.'); },
  onFlip: night => { sound(night ? 'night' : 'day'); document.documentElement.classList.toggle('night', night); tide(night); },
  onMove: play,
});

/** resume: a saved game. redo: helpers already used on this try, kept by Restart. */
function open(id, resume, redo) {
  let level = id.kind === 'daily' ? DAILY[dayNumber() % DAILY.length] : CAMPAIGN[id.n];
  // A saved game only fits the exact board it came from; levels may change between releases.
  const print = JSON.stringify(level);
  const from = $('game').hidden ? ($('map').hidden ? 'home' : 'map') : game?.from;
  screen('game');
  const ok = resume && resume.print === print, perks = (ok ? resume.perks : redo) || [], ready = setup(level, perks);
  game = ok ? { ...resume, perks, level: ready.level } : { id, level: ready.level, print, state: ready.state, moves: 0, past: [], last: null, perks, extra: 0, undos: UNDOS, hints: HINTS };
  // A puzzle saved before moves were limited gets a full set from where it stands.
  if (game.undos === undefined) Object.assign(game, { extra: game.moves, undos: UNDOS, hints: HINTS });
  if (game.clock === undefined) game.clock = id.kind === 'level' && save.timer && !save.quick[id.n] && !perks.length ? bonusTime(level.par) * 1000 : 0;
  level = ready.level;
  aimOff();
  game.from = from || 'home';
  if (id.kind === 'level') world = Math.floor(id.n / PER);
  $('title').textContent = id.kind === 'daily' ? "Today's tray" : id.title || nameOf(id.n);
  const arcade = id.kind === 'mode', bite = id.mode === 'bite';
  $('hint').hidden = id.kind === 'race' || (arcade && id.mode !== 'zen');
  $('aids').hidden = id.kind === 'race' || arcade;
  $('undo').hidden = $('reset').hidden = !!id.team || bite;
  $('run').hidden = !arcade || id.mode === 'zen';
  $('game').classList.toggle('racing', id.kind === 'race');
  $('game').classList.toggle('timed', arcade && id.mode !== 'zen');
  bonus();
  const tip = id.kind === 'level' && LESSONS[id.n];
  $('lesson').hidden = !tip;
  $('lesson').textContent = tip || '';
  board.locked = false;
  board.clearHint();
  board.load(level, game.state);
  const tidal = level.gates.some(g => g.tide !== undefined), night = tidal && tideOf(game.state) === 1;
  $('tide').hidden = !tidal;
  tide(night);
  document.documentElement.classList.toggle('night', night);
  status();
  keep();
  if (spent()) outOfMoves();
}
function tide(night) {
  $('tide').innerHTML = night ? '<svg viewBox="-16 -16 32 32"><path d="M4-12A12 12 0 1 0 12 5 10 10 0 0 1 4-12Z"/></svg>Night' : '<svg viewBox="-16 -16 32 32"><path d="M8 0A8 8 0 1 1-8 0 8 8 0 1 1 8 0ZM-2-15H2V-11H-2ZM-2 11H2V15H-2ZM-15-2H-11V2H-15ZM11-2H15V2H11Z"/></svg>Day';
}
function keep() {
  if (game.id.kind === 'race' || game.id.kind === 'mode') return;
  const { level, ...rest } = game;
  save.current = rest;
  save.lastPlayed = Date.now();
  persist();
}
/** Moves left, or null where moves are not limited. */
const movesLeft = () => (game.id.kind === 'daily' || (game.id.kind === 'level' && game.id.n >= FREE) ? Math.max(0, moveLimit(game.level.par) + game.extra - game.moves) : null);
// The jelly you just slid can still be fed for free, so the last one gets its chance.
const spent = () => movesLeft() === 0 && !isWon(game.state) && !(game.last !== null && game.level.rafts.length - game.state.gone === 1);
function outOfMoves() {
  const g = game;
  board.freeze();
  sound('goo'); buzz('goo');
  setTimeout(() => {
    if (game !== g || sheet.open) return;
    const left = g.level.rafts.length - g.state.gone;
    let on = false;
    const back = () => { on = true; board.locked = false; sheet.close(); };
    sheet.dataset.stay = '1';
    show(`<div class="won"><h2>Out of moves!</h2><p>${left === 1 ? 'Only one jelly was left.' : `${left} jellies were left.`} It can be done in ${g.level.par}.</p>
      <div class="acts"><button class="jb cherry big" id="again">Try again</button>
      ${g.undos && g.past.length ? `<button class="jb blue" id="back">Undo<small>${g.undos} left</small></button>` : ''}
      <button class="jb lime" id="more" ${save.sprinkles < MORE.price ? 'disabled' : ''}>${MORE.moves} more moves<small>${MORE.price} sprinkles</small></button>
      <button class="jb cream" id="out">Leave</button></div></div>`, {
      again: () => sheet.close(),
      back: () => { back(); undo(); },
      more: () => { if (save.sprinkles < MORE.price) return; save.sprinkles -= MORE.price; g.extra += MORE.moves; back(); sound('buy'); status(); keep(); },
      out: () => { on = true; save.current = null; persist(); sheet.close(); if (g.from === 'map') { screen('map'); map(world); } else home(); },
    });
    sheet.addEventListener('close', () => { if (game === g && !on) restart(); }, { once: true });
  }, 700);
}
/** The countdown on ordinary levels: beat it for a bonus, miss it and nothing is lost. */
function bonus() {
  const left = game.clock || 0;
  $('bonus').hidden = left <= 0;
  $('bonus').classList.toggle('low', left < 6000);
  $('bonus').innerHTML = `${icon('clock')}<b>${Math.ceil(left / 1000)}</b>`;
}
let beatAt = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(250, now - beatAt);
  beatAt = now;
  if (!game || document.hidden || sheet.open || board.locked) return;
  if (game.id.kind === 'mode') { modes.tick(dt); return; }
  if (!(game.clock > 0) || !game.on) return;
  game.clock -= dt;
  if (game.clock <= 0) { game.clock = 0; toast('Time bonus gone.'); }
  bonus();
}, 100);
function status() {
  const { level, state, moves } = game, left = level.rafts.length - state.gone;
  const can = movesLeft();
  $('tally').innerHTML = can === null ? `<b>${moves}</b> ${moves === 1 ? 'move' : 'moves'}, best is ${level.par}` : `<b>${can}</b> ${can === 1 ? 'move' : 'moves'} left, best ${level.par}`;
  $('tally').classList.toggle('few', can !== null && can <= 2);
  $('left').innerHTML = `<b>${left}</b> to go`;
  if (game.id.kind === 'race') race.progress(state.gone);
  const capped = game.id.kind === 'level' || game.id.kind === 'daily';
  $('undo-n').textContent = capped ? game.undos : ''; $('hint-n').textContent = capped ? game.hints : '';
  $('undo').disabled = !game.past.length || (capped && !game.undos);
  $('hint').disabled = capped && !game.hints;
  $('reset').disabled = !moves;
  if (game.id.kind !== 'race' && game.id.kind !== 'mode') aids();
}

function play(i, to) {
  if (game.id.team) { race.move(i, to); return; }
  // Sliding the same jelly again extends the previous move rather than costing another.
  const again = game.last === i;
  if (!again) { game.past.push({ state: game.state, moves: game.moves, last: game.last }); game.moves++; }
  game.state = apply(game.state, i, to);
  game.last = to === 'out' ? null : i;
  if (again && to !== 'out') {
    const was = game.past[game.past.length - 1], p = was.state.pos[i];
    if (p.x === to.x && p.y === to.y) { game.past.pop(); game.moves = was.moves; game.last = was.last; }
  }
  game.combo = to === 'out' ? (game.combo || 0) + 1 : 0;
  game.top = Math.max(game.top || 0, game.combo);
  sound(to === 'out' ? 'slurp' : 'drop', game.combo);
  board.sync(game.state);
  status();
  if (to === 'out') { wobble($('left').firstElementChild, 1.4); reach('slurp'); if (game.combo === 4) reach('combo'); }
  if (game.id.kind === 'mode') modes.moved(to === 'out', game.moves, isWon(game.state));
  if (isWon(game.state)) return win();
  keep();
  if (spent()) { outOfMoves(); return; }
  if (to === 'out') stranded();
}
/** Counts toward a daily goal, and says so when it is done. */
function reach(goal) { const g = bump(goal); if (g) { toast(`Goal done: ${g.text}. Collect it on the menu.`); sound('coin', 4); } }
async function stranded() {
  const { level, state } = game;
  if (!level.gates.some(g => g.tide !== undefined)) return;
  // Only day and night can trap you, so say so at once instead of letting you struggle.
  const r = await think();
  if (game?.state === state && r.status === 'impossible') { buzz('stuck'); toast('No mouth will be awake for what is left. Undo and try another order.'); }
}

function win() {
  board.locked = true;
  const before = save.sprinkles;
  markDay(); reach('clear'); reach('feast');
  if (game.id.kind === 'race') { race.cleared(); return; }
  if (game.id.kind === 'mode') { modes.cleared(); return; }
  const { id, level } = game, helped = game.perks.length > 0;
  // A helper caps the level at two stars.
  const moves = helped ? Math.max(game.moves, level.par + 1) : game.moves, lit = starsFor(moves, level.par);
  let earned = 0, chest = false, best = false;
  const quick = id.kind === 'level' && !helped && game.clock > 0;
  if (quick) { save.quick[id.n] = 1; earned += 5; }
  if (lit === 3) reach('stars');
  if (id.kind === 'daily') {
    if (!save.daily[id.day]) { earned = 30 + lit * 10; reach('daily'); }
    if (!save.daily[id.day] || moves < save.daily[id.day]) save.daily[id.day] = moves;
  } else {
    const had = starsOf(id.n), old = save.best[id.n];
    best = !!old && moves < old;
    if (!old || moves < old) save.best[id.n] = moves;
    earned += (old ? 0 : 5) + Math.max(0, lit - had) * 5;
    const w = Math.floor(id.n / PER);
    if (!save.chests.includes(w) && SPOTS.every((_, k) => save.best[w * PER + k])) { save.chests.push(w); chest = true; earned += 200; for (const k in save.helpers) save.helpers[k]++; }
  }
  const combo = earned && game.top > 1 ? game.top * 3 : 0;
  earned += combo;
  save.sprinkles += earned;
  save.current = null;
  save.lastPlayed = Date.now();
  persist();
  const over = moves - level.par, g = game, news = streakNews(), gain = save.sprinkles > before;
  setTimeout(() => { if (game === g) { buzz('win'); sound('win'); board.celebrate(); } }, 560);
  setTimeout(() => {
    if (game !== g) return;
    const next = id.kind === 'level' && id.n < TOTAL - 1 ? id.n + 1 : null;
    // Three stars on an early level of a world: offer the hard end of it, or of the next one.
    const far = lit === 3 && next !== null ? Math.floor(id.n / PER) * PER + (id.n % PER < 11 ? 12 : PER + 12) : TOTAL;
    sheet.dataset.stay = '1';
    show(`<div class="won"><h2>${['', 'All gone!', 'Delicious!', 'Licked clean!'][lit]}</h2>
      <div class="stars" role="img" aria-label="${lit} of 3 stars">${[1, 2, 3].map(q => star(q <= lit)).join('')}</div>
      <p>${helped ? 'A helper lent a hand. Go it alone for 3 stars.' : `${plural(moves, 'move')}. ${over ? `It can be done in ${level.par}.` : 'Nobody can do it in fewer.'}`}${best ? ' New best!' : ''}</p>
      ${quick ? `<p class="tag">${icon('clock')}Beat the countdown: +5</p>` : ''}${streakLine(news)}
      ${chest ? '<p><strong>World cleared. Bonus 200 sprinkles and one of every helper!</strong></p>' : ''}
      ${combo ? `<p>${game.top} slurps in a row: +${combo}</p>` : ''}
      ${gain ? `<span class="purse earn"><i></i><b data-purse>${before}</b></span>` : ''}
      <div class="acts">${next !== null ? '<button class="jb cherry big" id="go">Next</button>' : ''}
      ${far < TOTAL ? `<button class="jb grape" id="far">Too easy? Skip ahead<small>${nameOf(far)}</small></button>` : ''}
      ${over ? '<button class="jb mango" id="retry">Go for 3 stars</button>' : ''}<button class="jb cream" id="out">${id.kind === 'daily' ? 'Main menu' : 'Levels'}</button></div></div>`,
    {
      go: () => { sheet.close(); open({ kind: 'level', n: next }); },
      far: () => { save.skip = far; sheet.close(); open({ kind: 'level', n: far }); },
      retry: () => { sheet.close(); open(id); },
      out: () => sheet.close(),
    });
    if (gain) setTimeout(() => purse(before), 600);
    sheet.addEventListener('close', () => { if (game === g) { if (id.kind === 'daily') home(); else { screen('map'); map(world); } } }, { once: true });
  }, 1350);
}

$('quit').onclick = () => { if (game?.id.kind === 'race') { race.leave(); return; } if (game?.id.kind === 'mode') { modes.leave(); return; } if (game?.from === 'map') { screen('map'); map(world); } else home(); };
function undo() {
  if (board.locked || board.drag || !game.past.length) return;
  if (game.id.kind === 'level' || game.id.kind === 'daily') { if (!game.undos) return; game.undos--; }
  Object.assign(game, game.past.pop(), { combo: 0 });
  board.clearHint();
  board.sync(game.state);
  board.reveal();
  sound('undo'); status(); keep();
}
$('undo').onclick = undo;
/** A fresh try. Helpers already used stay used, and so do hints. */
function restart() { const { id, perks, hints } = game; open(id, null, perks); game.hints = hints; status(); keep(); }
$('reset').onclick = () => { if (!board.locked && !board.drag) restart(); };

/* ---- Helpers ---- */
$('aids').innerHTML = Object.entries(HELPERS).map(([id, h]) => `<button class="aidb ${id}" data-k="${id}" aria-label="${h.name}">${HELPER_ART[id]}<b></b></button>`).join('');
function aids() {
  for (const b of $('aids').children) { const n = save.helpers[b.dataset.k]; b.lastChild.textContent = n || '+'; b.classList.toggle('none', !n); b.classList.toggle('dim', !useful(b.dataset.k, game.level, game.state)); }
}
function aimOff() { board.aim = null; for (const b of $('aids').children) b.classList.remove('on'); }
$('aids').onclick = e => {
  const b = e.target.closest('.aidb'), k = b?.dataset.k;
  if (!k || board.locked || board.drag || board.leaving.length) return;
  wobble(b, 0.8);
  if (board.aim) { const same = b.classList.contains('on'); aimOff(); sound('undo'); if (same) return; }
  if (!save.helpers[k]) {
    const h = HELPERS[k];
    show(`<h2>${h.name}</h2><p>${h.note} You have none left.</p><p style="text-align:center"><span class="purse earn"><i></i><b data-purse>${save.sprinkles}</b></span></p><div class="acts"><button class="jb lime big" id="buy">Buy one<small>${h.price} sprinkles</small></button><button class="jb cream" id="done">Not now</button></div>`,
      { done: () => sheet.close(), buy: () => { if (shop.buyHelper(k)) { aids(); setTimeout(() => sheet.close(), 750); } } });
    return;
  }
  if (!useful(k, game.level, game.state)) { sound('stuck'); toast({ cocoa: 'No ice or sticks here to melt.', alarm: 'Every mouth here is already open.', rainbow: 'Every mouth is a rainbow already.' }[k]); return; }
  if (k === 'spoon') { b.classList.add('on'); board.clearHint(); sound('pick'); toast('Tap any jelly to scoop it up.'); board.aim = i => { aimOff(); help(k, i); }; } else help(k);
};
function help(k, i) {
  save.helpers[k]--;
  game.perks = [...game.perks, i === undefined ? { k } : { k, i }];
  // A helper cannot be undone, so nothing before it can be either.
  game.past = []; game.last = null; game.moves++; game.extra += 2;
  buzz('win');
  if (k === 'spoon') {
    sound('spoon');
    game.state = apply(game.state, i, 'out');
    board.scoop(i); board.sync(game.state);
  } else {
    sound('magic');
    game.level = treat(game.level, k);
    if (k === 'alarm') { $('tide').hidden = true; document.documentElement.classList.remove('night'); }
    board.swap(game.level);
    board.say({ cocoa: 'Melted!', alarm: 'Wakey!', rainbow: 'Rainbow!' }[k]);
  }
  status();
  if (isWon(game.state)) { win(); return; }
  keep();
  stranded();
}
$('hint').onclick = async () => {
  if (board.locked || board.drag) return;
  const { state } = game;
  $('hint').disabled = true;
  const r = await think();
  $('hint').disabled = !!game && ['level', 'daily'].includes(game.id.kind) && !game.hints;
  if (game?.state !== state || board.locked || board.drag) return;
  if (r.status === 'solved') { if (game.id.kind !== 'mode') { game.hints--; status(); keep(); } board.hint(r.move); toast(`${plural(r.left, 'move')} left. Try the glowing one.`); }
  else if (r.status === 'impossible') toast('No way out from here. Undo a few moves.');
  else toast('Too tangled to see an answer. Feed any jelly and ask again.');
};

/** Replaces the puzzle state from outside, for trays shared with a friend. */
function put(state) { game.state = state; board.sync(state); status(); if (isWon(state)) win(); }
/** Both phones should run the same version, so rooms look for a new one first. True means the page is about to reload into `query`. */
let renewing = false;
async function renew(query) {
  const late = new Promise(ok => setTimeout(ok, 3000, false));
  if (!await Promise.race([checkNow().catch(() => false), late])) return false;
  history.replaceState(null, '', `?${query}`);
  renewing = true;
  await new Promise(ok => setTimeout(ok, 12000));
  // The update never arrived, so carry on with this version.
  renewing = false;
  history.replaceState(null, '', location.pathname);
  return false;
}
const race = setupRace({ renew, show, sheet, toast, home, screen, board, wobble, put, state: () => game.state, invite, openTray: (n, title, team) => open({ kind: 'race', n, title, team }) });
const modes = setupModes({ show, sheet, home, board, wobble, purse, streakLine, countdown: race.countdown, stopCount: race.stopCount, openTray: open });
$('modes').onclick = modes.menu;
const shop = setupShop({ show, sheet, toastIn, purse, wobble });
$('open-style').onclick = () => shop.open();

/* ---- Inviting friends ---- */
function invite() {
  show(`<h2>Invite friends</h2><p>They play free in the browser, no account needed. A new friend starts with 100 sprinkles and extra helpers.</p>
    <img class="qr" src="icons/invite.svg" alt="QR code for the Wobblum link" width="200" height="200"><p class="fine" style="text-align:center">Together in person? They can point their camera at this.</p>
    <div class="acts"><button class="jb cherry big" id="send">Send the link</button><button class="jb blue" id="copy">Copy link</button><button class="jb cream" id="done">Done</button></div>`, {
    done: () => sheet.close(),
    send: e => send(e.currentTarget, 'Play Wobblum with me. It is a free jelly puzzle, no ads:', linkTo('hi')),
    copy: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(linkTo('hi')); b.textContent = 'Copied'; } catch { b.textContent = linkTo('hi'); } },
  });
}
$('invite').onclick = invite;
function welcome() {
  if (save.welcomed || save.lastPlayed) return;
  save.welcomed = true; save.sprinkles += 100;
  for (const k in save.helpers) save.helpers[k]++;
  persist(); home();
  show(`<div class="won"><h2>Your friend sent a gift</h2><p>Slide the jellies, feed them to the mouth of the same color, and listen to them go.</p><span class="purse earn"><i></i>+100</span><p>And one extra of every helper.</p><div class="acts"><button class="jb cherry big" id="go">Play</button></div></div>`,
    { go: () => { sheet.close(); open({ kind: 'level', n: nextLevel() ?? 0 }); } });
  sound('win'); buzz('win');
}

/* ---- Streak and goals ---- */
function streakText(n) {
  const kept = n.used ? `${plural(n.used, 'ice pack')} saved your streak. ` : '';
  return `${kept}${n.run.count === 1 ? 'Day 1 of a new streak!' : `${n.run.count} days in a row!`}${n.reward ? ` You got ${n.reward.text}.` : ''}`;
}
function streakLine(n) { return n ? `<p class="tag hot">${icon('flame')}${streakText(n)}</p>` : ''; }
function today() {
  const s = streak(), done = save.run.last === dayNumber(), next = nextReward({ ...save.run, count: s }), list = goals();
  // The last seven days, today at the end.
  const week = Array.from({ length: 7 }, (_, k) => { const ago = 6 - k, d = new Date(); d.setDate(d.getDate() - ago); const from = done ? 0 : 1; return `<div class="${ago >= from && ago < from + s ? 'on' : ''} ${ago ? '' : 'now'}">${icon('flame')}<small>${ago ? d.toLocaleDateString('en', { weekday: 'short' }) : 'Today'}</small></div>`; }).join('');
  show(`<h2>${s ? `${s}-day streak` : 'Start a streak'}</h2><p>${done ? 'Today counts. Come back tomorrow.' : s ? `Clear any tray in the next ${untilMidnight()} to keep it.` : 'Clear any tray today to light the first flame.'}</p>
    <div class="week">${week}</div>
    <p>Day ${next.day}: <strong>${next.text}</strong>. Best so far: ${save.run.best}.</p>
    <p class="tag">${icon('snow')}${plural(save.run.packs, 'ice pack')} of ${PACK.max}. Each one saves a missed day.</p>
    <h3>Today's goals</h3><p>Collect all three for ${ALL_DONE} more and a free helper. New ones in ${untilMidnight()}.</p>
    <div class="goals">${list.map(g => `<div class="goal"><span>${g.text}<span class="meter"><i style="width:${g.did / g.goal * 100}%"></i></span><small>${g.did} of ${g.goal}</small></span>${g.paid ? `<b class="tick">${icon('check')}</b>` : `<button class="jb ${g.did >= g.goal ? 'lime' : 'cream'}" data-goal="${g.id}" ${g.did >= g.goal ? '' : 'disabled'}><span class="cost"><i></i>${g.pay}</span></button>`}</div>`).join('')}</div>
    <div class="acts"><button class="jb cream" id="done">Done</button></div>`, { done: () => sheet.close() });
  sheet.querySelectorAll('[data-goal]').forEach(b => { b.onclick = () => {
    const before = save.sprinkles, got = claimGoal(b.dataset.goal);
    if (!got) return;
    sound('buy'); buzz('coin'); today();
    toastIn(got.helper ? `All three done! +${save.sprinkles - before} and a free ${HELPERS[got.helper].name.toLowerCase()}.` : `+${save.sprinkles - before} sprinkles`);
    if (got.helper) sound('win');
  }; });
}
$('streak').onclick = today;

/* ---- Daily gift ---- */
function gifts() {
  const ready = giftReady(), at = save.gift.count % 7, done = ready ? at : (at || 7);
  show(`<h2>Daily gift</h2><p>${ready ? 'Come back any day for the next one. Missing a day never resets it.' : `Next gift in ${untilMidnight()}.`}</p>
    <div class="gifts">${GIFTS.map((v, k) => `<div class="gift ${k < done ? 'had' : ready && k === at ? 'now' : ''}"><small>Day ${k + 1}</small><i></i>${k === 6 && !save.toppings.includes('crown') ? `${v} + crown` : v}</div>`).join('')}</div>
    <p style="text-align:center"><span class="purse earn"><i></i><b data-purse>${save.sprinkles}</b></span></p>
    <div class="acts">${ready ? '<button class="jb lime big" id="claim">Collect</button>' : '<button class="jb cream" id="done">Done</button>'}</div>`, {
    done: () => sheet.close(),
    claim: () => {
      const before = save.sprinkles, got = claimGift();
      if (!got) return;
      buzz('coin'); sound('gulp', got.day + 2);
      gifts();
      wobble(sheet.querySelectorAll('.gift')[got.day], 1.5);
      purse(before);
      toastIn(`Plus a free ${HELPERS[got.helper].name.toLowerCase()}.`);
      if (got.crown) setTimeout(() => sound('win'), 500);
    },
  });
}
$('gift').onclick = gifts;

/** Toasts sit behind an open sheet, so messages from inside one are shown in it. */
function toastIn(text) { toast(text); sheet.append($('toasts')); setTimeout(() => document.body.append($('toasts')), 3000); }
sheet.addEventListener('close', () => document.body.append($('toasts')));

/* ---- Settings and install ---- */
let version = '';
$('open-settings').onclick = () => {
  const row = (id, name, note, on) => `<label class="row"><span>${name}<small>${note}</small></span><input type="checkbox" switch id="${id}" ${on ? 'checked' : ''}></label>`;
  const cleared = Object.keys(save.best).length;
  show(`<h2>Settings</h2>
    <label class="row"><span>Sound<small>Squishes and slurps</small></span><input type="range" id="s-volume" min="0" max="1" step="0.05" value="${save.volume}"></label>
    ${row('s-music', 'Music', 'A soft tune in the background', save.music)}
    ${row('s-haptics', 'Haptics', 'Taps you can feel', save.haptics)}
    ${row('s-calm', 'Calm mode', 'Less wobble and splash', save.calm)}
    ${row('s-timer', 'Countdown', 'Beat it on a level for 5 extra sprinkles', save.timer)}
    ${canRemind() ? row('s-push', 'Reminders', 'One a day at most, around 6 pm', save.push) : ''}
    <p>${plural(cleared, 'level')} cleared. ${plural(Object.keys(save.daily).length, 'daily', 'dailies')} done.</p>
    <p class="fine">Version ${version || 'dev'}. New versions arrive by themselves, so you never need to download it again. Your progress stays on this device.</p>
    <div class="acts"><button class="jb blue" id="check">Check for updates</button><button class="jb cream" id="done">Done</button></div>`, {
    done: () => sheet.close(),
    check: async () => {
      try { toastIn(await checkNow() ? 'New version found. It loads when you close this.' : 'You have the newest version.'); } catch { toastIn('Could not check. Are you online?'); }
    },
  });
  const on = (id, fn) => { const n = sheet.querySelector(id); if (n) n.onchange = () => fn(n); };
  on('#s-volume', n => { save.volume = Number(n.value); persist(); sound('gulp', 4); music(); });
  on('#s-music', n => { save.music = n.checked; persist(); sound('ui'); music(); });
  on('#s-haptics', n => { save.haptics = n.checked; persist(); buzz('slurp'); });
  on('#s-timer', n => { save.timer = n.checked; persist(); });
  on('#s-calm', n => { save.calm = n.checked; persist(); });
  on('#s-push', async n => {
    n.disabled = true;
    try { await setReminders(n.checked); toastIn(n.checked ? 'Reminders on.' : 'Reminders off.'); }
    catch (err) { n.checked = false; toastIn(err.message); }
    n.disabled = false;
  });
};
let promptEvent = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptEvent = e; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').onclick = () => {
  if (promptEvent && !/Android/.test(navigator.userAgent)) { promptEvent.prompt(); promptEvent = null; return; }
  show(isIOS()
    ? `<h2>Add it to your iPhone</h2><ol><li>Tap the Share button in Safari.</li><li>Choose <strong>Add to Home Screen</strong>.</li><li>Tap <strong>Add</strong>, then open Wobblum from its icon.</li></ol><p class="fine">It opens full screen and plays offline. Progress in the installed app starts fresh.</p><div class="acts"><button class="jb cream" id="done">Got it</button></div>`
    : `<h2>Install Wobblum</h2>${/Android/.test(navigator.userAgent) ? '<p>Get the Android app. Your phone will ask you to allow installs from your browser.</p><div class="acts"><a class="jb cherry big" href="https://github.com/F0rger123/wobblum/releases/latest/download/wobblum.apk">Download the app</a></div><p>Or skip the download:</p>' : ''}<p>Open your browser menu and choose <strong>Install</strong> or <strong>Add to Home Screen</strong>.</p><div class="acts"><button class="jb cream" id="done">Got it</button></div>`,
  { done: () => sheet.close() });
};

/* ---- Launch ---- */
function route(url) {
  if (sheet.open) return;
  const q = new URL(url || './', location.href).searchParams;
  if (q.has('daily')) open({ kind: 'daily', day: dayKey() });
  else if (q.has('next')) open({ kind: 'level', n: nextLevel() ?? TOTAL - 1 });
  else if (q.has('beat')) race.dared(q.get('beat'));
  else if (q.has('race')) race.invited(q.get('race'));
  else if (q.has('make')) race.made(q.get('make'));
  else if (q.has('mode')) modes.dared(q.get('mode'));
  else if (q.has('hi')) welcome();
  else if (q.has('gift')) { home(); gifts(); }
}
window.wobblumDenied = () => { save.push = false; persist(); toast('Notifications are blocked. Allow them in your phone settings.'); };
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.open) route(e.data.open); });
navigator.storage?.persist?.();
dress();
home();
if (save.refund) { toast(`Faces have left the shop. Your ${save.refund} sprinkles are back.`); delete save.refund; }
persist();
setTimeout(() => jiggleLogo(0), 250);
route(location.href);
// An update that loaded while a puzzle was open in the background puts it straight back.
try { if (sessionStorage.getItem('back')) { sessionStorage.removeItem('back'); if (!location.search && save.current) open(save.current.id, save.current); } } catch { /* blocked storage */ }
if (location.search) history.replaceState(null, '', location.pathname);
// Yesterday's menu should not linger when the app is reopened today.
let openedOn = dayKey();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && openedOn !== dayKey()) { openedOn = dayKey(); if (!$('home').hidden && !sheet.open) home(); }
});
keepFresh({
  onUpdated: news => toast(`Updated. ${news}`),
  // Reload from the menus, or while the app is in the background with a puzzle that can be put back.
  // Races and timed runs are never interrupted.
  canReload: () => {
    if (renewing) return true;
    if (sheet.open) return false;
    if (!$('home').hidden || !$('map').hidden) return true;
    if (!document.hidden || !game || board.locked || board.drag || !['level', 'daily'].includes(game.id.kind)) return false;
    keep();
    try { sessionStorage.setItem('back', '1'); } catch { return false; }
    return true;
  },
}).then(v => { version = v; });
// The Android back button: close a sheet, else step back a screen, else let the app close.
window.wobblumBack = () => {
  if (sheet.open) { sheet.close(); return true; }
  if (!$('duel').hidden) { $('duel-quit').click(); return true; }
  if (!$('game').hidden) { $('quit').click(); return true; }
  if (!$('map').hidden) { home(); return true; }
  return false;
};
