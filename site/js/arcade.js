// Solo modes: a run of trays with a clock, a stopwatch, hearts or a lamp.
import { CAMPAIGN } from './levels.js';
import { buzz, sound } from './feel.js';
import { MODES, better, clockOf, gain, lapOf, pick } from './modes.js';
import { linkTo, send } from './native.js';
import { bump, persist, save, streakNews } from './store.js';

const $ = id => document.getElementById(id);
const say = (mode, v) => (MODES[mode].up ? lapOf(v) : `${v} ${v === 1 ? MODES[mode].unit : MODES[mode].units}`);
const icon = id => `<svg><use href="#i-${id}"/></svg>`;

/** ui: { show, sheet, home, board, wobble, purse, openTray(id), streakLine, countdown, stopCount } */
export function setupModes(ui) {
  const { show, sheet, board } = ui;
  let run = null, later = 0;
  const M = () => MODES[run.mode];

  function menu() {
    show(`<h2>Modes</h2><div class="aids">${Object.entries(MODES).map(([id, m]) => `<button class="jb ${m.color} modeb" data-mode="${id}">${icon(m.icon)}<span>${m.name}<small>${m.note}</small></span>${save.modes[id] === undefined ? '' : `<em>Best<b>${m.up ? lapOf(save.modes[id]) : save.modes[id]}</b></em>`}</button>`).join('')}</div>
      <div class="acts"><button class="jb cream" id="done">Done</button></div>`, { done: () => sheet.close() });
    sheet.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => begin(b.dataset.mode); });
  }
  function begin(mode) {
    clearTimeout(later);
    const m = MODES[mode];
    run = { mode, k: 0, slurps: 0, time: (m.down || 0) * 1000, hearts: m.hearts || 0, seen: [], live: false, beep: 0 };
    if (sheet.open) sheet.close();
    tray();
    if (m.zen) { run.live = true; return; }
    board.locked = true;
    const mine = run;
    ui.countdown([$('call')], () => { if (run === mine) { board.locked = false; run.live = true; } });
  }
  function tray(same) {
    if (!same) { run.n = pick(CAMPAIGN, run.mode, run.k, run.seen); run.seen.push(run.n); }
    ui.openTray({ kind: 'mode', mode: run.mode, n: run.n, title: M().name });
    board.dark = !!M().dark;
    $('lesson').hidden = !!run.k || same || !M().how; $('lesson').textContent = M().how;
    bar();
  }
  function bar(moves = 0) {
    const m = M();
    $('run').hidden = !!m.zen;
    $('run').classList.toggle('low', !!m.down && run.time < 10000);
    $('run-main').innerHTML = m.hearts ? [1, 2, 3].map(k => `<svg class="heart ${k <= run.hearts ? 'on' : ''}"><use href="#i-heart"/></svg>`).join('') : `${icon('clock')}<b>${clockOf(run.time)}</b>`;
    $('fuse').style.width = `${m.down ? Math.min(100, run.time / m.cap / 10) : m.trays ? run.k / m.trays * 100 : Math.max(0, 1 - moves / limit()) * 100}%`;
    $('run-score').textContent = m.trays ? `${run.k}/${m.trays}` : m.hearts ? `${Math.max(0, limit() - moves)} moves` : run.slurps;
    if (m.hearts) $('left').innerHTML = `Tray <b>${run.k + 1}</b>`;
  }
  const limit = () => CAMPAIGN[run.n].par + (M().spare || 0);

  /** Called ten times a second while a tray is in play. */
  function tick(dt) {
    if (!run?.live || M().zen || M().hearts) return;
    run.time += M().up ? dt : -dt;
    if (M().down && run.time < 5000 && Math.ceil(run.time / 1000) !== run.beep) { run.beep = Math.ceil(run.time / 1000); if (run.beep > 0) { sound('tock', 5 - run.beep); buzz('tick'); } }
    bar();
    if (M().down && run.time <= 0) { run.time = 0; bar(); over('Time!'); }
  }
  function add(seconds) {
    if (!seconds) return;
    run.time = Math.min(M().cap * 1000, run.time + seconds * 1000);
    ui.wobble($('run-main'), 1.2);
    $('plus').textContent = `+${seconds}`; $('plus').className = ''; void $('plus').offsetWidth; $('plus').className = 'go';
  }
  function moved(out, moves, won) {
    if (!run) return;
    if (out) { run.slurps++; add(gain(run.mode, run.k)); }
    bar(moves);
    if (!M().hearts || won || moves < limit()) return;
    // Out of moves: lose a heart and try the same tray again.
    run.hearts--; run.live = false; board.freeze(); bar(moves);
    sound('goo'); buzz('goo'); ui.wobble($('run-main'), 2);
    if (!run.hearts) { over('No hearts!'); return; }
    call('Too many!');
    const mine = run;
    later = setTimeout(() => { if (run === mine) { call(''); tray(true); run.live = true; } }, 1300);
  }
  function call(text) { $('call').className = text ? 'call beat' : 'call'; $('call').textContent = text; }
  function cleared() {
    run.live = false; run.k++;
    add(M().clear); bar();
    const mine = run;
    sound('combo', 7); buzz('win'); board.celebrate();
    if (M().zen) { save.sprinkles += 3; persist(); }
    if (M().trays && run.k >= M().trays) { over('Done!'); return; }
    later = setTimeout(() => { if (run === mine) { tray(); run.live = true; } }, 1250);
  }
  function over(word) {
    const mine = run, m = M(), mode = run.mode;
    run.live = false; run.done = true;
    board.freeze(); call(word); sound(word === 'Done!' ? 'win' : 'turn'); buzz('win');
    const score = m.up ? Math.round(run.time) : m.hearts ? run.k : run.slurps, old = save.modes[mode], best = (m.up || score > 0) && better(mode, score, old), before = save.sprinkles;
    const pay = (m.up ? 30 : m.hearts ? run.k * 6 : Math.round(run.slurps * 1.2)) + (best && old !== undefined ? 25 : 0);
    if (best) save.modes[mode] = score;
    save.sprinkles += pay;
    bump('mode'); if (mode === 'rush') bump('rush', run.slurps, true);
    persist();
    later = setTimeout(() => {
      if (run !== mine) return;
      call('');
      if (best) { sound('win'); buzz('win'); }
      sheet.dataset.stay = '1';
      show(`<div class="won"><h2>${best ? 'New record!' : m.name}</h2><p class="tallyup"><b>${say(mode, score)}</b></p>
        <p>${best ? (old === undefined ? 'Your first score here. Now beat it.' : `Your old best was ${say(mode, old)}.`) : old === undefined ? 'Have another go.' : `Your best is ${say(mode, old)}.`}</p>${ui.streakLine(streakNews())}
        ${pay ? `<span class="purse earn"><i></i><b data-purse>${before}</b></span>` : ''}
        <div class="acts"><button class="jb cherry big" id="again">Play again</button>${score ? '<button class="jb lime" id="brag">Dare a friend</button>' : ''}<button class="jb cream" id="done">Main menu</button></div></div>`, {
        again: () => { mine.done = false; begin(mode); },
        brag: e => send(e.currentTarget, `${m.up ? `I ran five Wobblum trays in ${say(mode, score)}` : `I got ${say(mode, score)} in Wobblum's ${m.name}`}. Beat that:`, linkTo(`mode=${mode}`)),
        done: () => sheet.close(),
      });
      if (pay) setTimeout(() => ui.purse(before), 500);
    }, 1500);
  }
  function leave() { clearTimeout(later); ui.stopCount(); run = null; call(''); $('run').hidden = true; ui.home(); }
  sheet.addEventListener('close', () => { if (run?.done) leave(); });

  return { menu, begin, tick, moved, cleared, leave, dared: id => (Object.hasOwn(MODES, id) ? begin(id) : menu()) };
}
