// Playing with friends: challenge links, live rooms (race, party, team) and two players sharing one screen.
import { CAMPAIGN } from './levels.js';
import { apply, isWon, reach, start } from './engine.js';
import { Board } from './board.js';
import { buzz, sound } from './feel.js';
import { ROOMS_URL } from './config.js';
import { connect } from './net.js';
import { linkTo, send } from './native.js';
import { MODES, ONLINE, PRANKS, SAYINGS, SHARED, TEAM, cleanCode, draw, hostWins, newCode, ownersOf, readChallenge, validCode } from './race-rules.js';
import { dayKey, persist, save } from './store.js';

const $ = id => document.getElementById(id);
const DONE = '<button class="jb cream" id="done">Main menu</button>';
const PROBLEM = {
  missing: 'No one is waiting in that room. Check the code, or ask for a new one.',
  expired: 'Nobody joined for 15 minutes, so the room closed. Make a new one when your friend is ready.',
  offline: 'Could not reach the matchmaker. Check your internet and try again.',
  blocked: 'These two networks would not connect. Try both phones on the same Wi-Fi.',
  left: 'Your friend left, or could not get back online.',
  old: 'One of you has an older Wobblum. Close it and open it again on both phones, then make a new room.',
};

const STOP = 'Rounds keep coming. Tap the back arrow when you want to stop.';
const HOW = {
  race: STOP,
  party: 'Every slurp earns a drop. Spend drops on pranks to mess with your friend. ' + STOP,
  team: 'One tray, two phones. You move the bright jellies, your friend moves the veiled ones. ' + STOP,
};
const ASK = { race: 'Race me at Wobblum', party: 'Party race me at Wobblum, pranks included', team: 'Team up with me in Wobblum' };

/** ui: { renew(query), show, sheet, toast, home, screen, openTray(n, title, team), board, wobble, state(), put(state), invite } */
export function setupRace(ui) {
  const { show, sheet, board } = ui;
  let r = null;   // the online match
  let clock = 0;
  let solo = null;   // a timed run at a challenge

  /** 3, 2, 1, go. Everyone sees the tray while it counts, so nobody gets a head start. */
  function countdown(nodes, go) {
    let n = 3;
    clearTimeout(clock);
    const tick = () => {
      nodes.forEach(k => { k.textContent = n || 'Go!'; k.className = 'call'; void k.offsetWidth; k.classList.add('beat'); });
      sound(n ? 'pick' : 'gulp', 5); buzz(n ? 'pick' : 'slurp');
      if (n--) clock = setTimeout(tick, 450);
      else { go(); clock = setTimeout(() => nodes.forEach(k => { k.textContent = ''; }), 600); }
    };
    tick();
  }
  function stopCount() { clearTimeout(clock); }
  function reward(amount) { save.sprinkles += amount; persist(); }

  /* ---- Challenges: play a tray against the clock, then send it to a friend ---- */
  const timeOf = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor(ms % 1000 / 100)}`; };
  function challenge(n = draw(ONLINE, solo?.n), beat = null) {
    clearInterval(solo?.tick);
    const mine = solo = { n, beat, live: false, tick: 0 };
    if (sheet.open) sheet.close();
    ui.openTray(n, beat ? `Beat ${timeOf(beat)}` : 'Set a time');
    board.locked = true;
    $('tide').hidden = false; $('tide').textContent = '0:00';
    countdown([$('call')], () => {
      if (solo !== mine) return;
      board.locked = false; mine.live = true; mine.t0 = performance.now();
      mine.tick = setInterval(() => { $('tide').textContent = timeOf(performance.now() - mine.t0).slice(0, -2); }, 250);
    });
  }
  function timed() {
    const mine = solo, ms = Math.round(performance.now() - mine.t0), { n, beat } = mine, win = beat === null || ms <= beat;
    mine.live = false; clearInterval(mine.tick);
    $('tide').textContent = timeOf(ms).slice(0, -2);
    if (win) { sound('win'); buzz('win'); board.celebrate(); reward(beat === null ? 5 : 20); }
    setTimeout(() => {
      if (solo !== mine) return;
      mine.over = true;
      sheet.dataset.stay = '1';
      show(`<div class="won"><h2>${beat === null ? 'Time set!' : win ? 'You beat it!' : 'Not quite!'}</h2><p class="tallyup"><b>${timeOf(ms)}</b></p>
        <p>${beat === null ? 'Send the same tray to a friend and see if they can beat it.' : `Your friend took ${timeOf(beat)}.${win ? ' Send it back.' : ''}`}</p>
        <div class="acts">${win ? '<button class="jb cherry big" id="send">Send to a friend</button>' : ''}<button class="jb ${win ? 'mango' : 'cherry big'}" id="retry">Try again</button>${DONE}</div></div>`, {
        send: e => send(e.currentTarget, `I cleared this Wobblum tray in ${timeOf(ms)}. Beat that:`, linkTo(`beat=${n}.${ms}`)),
        retry: () => { mine.over = false; challenge(n, beat); },
        done: () => sheet.close(),
      });
    }, 1300);
  }
  function dared(n, beat) {
    show(`<h2>You have been challenged</h2><p>Your friend cleared this tray in <strong>${timeOf(beat)}</strong>. The clock starts after the countdown.</p>
      <div class="acts"><button class="jb cherry big" id="accept">Go for it</button>${DONE}</div>`, { accept: () => challenge(n, beat), done: () => sheet.close() });
  }
  sheet.addEventListener('close', () => { if (solo?.over) leave(); });

  /* ---- Online ---- */
  function pips(id, gone, total) { $(id).innerHTML = Array.from({ length: total }, (_, k) => `<i class="${k < gone ? 'on' : ''}"></i>`).join(''); }
  function bar() {
    if (r.mode === 'team') return;
    const total = CAMPAIGN[r.n].rafts.length;
    $('rival').hidden = false;
    $('score-me').textContent = r.score[0]; $('score-them').textContent = r.score[1];
    pips('pips-me', r.gone, total); pips('pips-them', r.theirGone, total);
  }
  function round(n) {
    Object.assign(r, { n, phase: 'play', mine: null, theirs: null, gone: 0, theirGone: 0, live: false, judging: false });
    if (sheet.open) sheet.close();
    const team = r.mode === 'team', first = !(r.score[0] + r.score[1]);
    ui.openTray(n, team ? `Tray ${r.score[0] + 1}` : `Round ${r.score[0] + r.score[1] + 1}`, team);
    board.locked = true;
    $('rival').hidden = team;
    r.tip = first ? HOW[r.mode] : ''; note();
    awake(true);
    if (team) {
      const owners = ownersOf(CAMPAIGN[n]), me = r.host ? 0 : 1;
      board.mine = i => owners[i] === me;
      r.sent = r.acked = 0;
      $('tide').hidden = false; $('tide').textContent = timeOf(r.spent || 0).slice(0, -2);
    }
    r.charge = 0; extras();
    bar();
    countdown([$('call')], () => {
      if (!r || r.phase !== 'play') return;
      board.locked = false; r.live = true; r.t0 = performance.now();
      clearInterval(r.tick);
      if (team) r.tick = setInterval(() => { if (r?.live) $('tide').textContent = timeOf((r.spent || 0) + performance.now() - r.t0).slice(0, -2); }, 250);
    });
  }
  /** Tells the player when the line is down. The tray stays playable and catches up by itself. */
  function note() {
    const text = r.link.up ? r.tip : 'Connection lost. Getting your friend back. You can keep playing.';
    $('lesson').hidden = !text; $('lesson').textContent = text;
  }
  /** A phone that dims and locks drops the line, so keep the screen on during a match. */
  let lamp = null, lit = false;
  async function awake(on) {
    lit = on;
    if (!on) { lamp?.release().catch(() => {}); lamp = null; return; }
    if (document.hidden || (lamp && !lamp.released)) return;
    const got = await navigator.wakeLock?.request('screen').catch(() => null);
    if (lit) lamp = got; else got?.release().catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (lit && !document.hidden) awake(true); });
  function deal() {
    // Nobody starts a round alone.
    if (!r.link.up) { r.due = deal; return; }
    const n = draw(r.mode === 'team' ? TEAM : ONLINE, r.n);
    r.link.send({ t: 'round', v: 2, n, mode: r.mode, score: [r.score[1], r.score[0]] });
    round(n);
  }
  /** Only the host decides, after a beat, so a photo finish is judged on time and not on lag. */
  function judge() {
    if (!r || r.judging) return;
    r.judging = true;
    const mine = r;
    setTimeout(() => {
      if (r !== mine || r.phase !== 'play') return;
      // The friend may have finished first while the line was down, so hear them out.
      if (!r.link.up) { r.judging = false; r.due = judge; return; }
      const win = hostWins(r.mine, r.theirs), score = [r.score[0] + (win ? 1 : 0), r.score[1] + (win ? 0 : 1)];
      r.link.send({ t: 'end', win: !win, score: [score[1], score[0]] });
      ended(win, score);
    }, 500);
  }
  function ended(win, score) {
    const team = r.mode === 'team';
    r.phase = 'rest'; r.live = false; r.score = score;
    clearTimeout(clock);
    board.calmDown(); board.freeze(); extras();
    bar();
    // Every round pays, and the first one of the day with a friend pays extra.
    const extra = save.friendDay === dayKey() ? 0 : 50, pay = (win ? 12 : 5) + extra;
    save.friendDay = dayKey();
    r.earned += pay; r.extra ||= extra;
    if (team && score[0] === 3 && (!save.teamBest || r.spent < save.teamBest)) { save.teamBest = r.spent; r.best = true; }
    reward(pay);
    ui.wobble($(win ? 'score-me' : 'score-them'), 2);
    $('call').className = 'call beat'; $('call').textContent = team ? 'Together!' : win ? 'Your round!' : 'Their round!';
    if (win) { sound('win'); buzz('win'); board.celebrate(); } else { sound('stuck'); buzz('stuck'); }
    clock = setTimeout(() => {
      if (!r) return;
      $('call').textContent = '';
      if (r.host) deal();
    }, 2300);
  }
  /** The tally, shown once someone stops. Rounds themselves never end the match. */
  function wrap(m, why) {
    const team = m.mode === 'team', [me, them] = m.score;
    if (!team && me > them) { save.racesWon = (save.racesWon || 0) + 1; persist(); }
    const title = team ? 'What a team!' : me > them ? 'You win!' : me < them ? 'So close!' : 'Dead even!';
    show(`<div class="won"><h2>${title}</h2>${why ? `<p>${PROBLEM[why]}</p>` : ''}
      <p class="tallyup">${team ? `<b>${me}</b> ${me === 1 ? 'tray' : 'trays'} in <b>${timeOf(m.spent)}</b>` : `<b>${me}</b> to <b>${them}</b>`}</p>
      ${team && me >= 3 ? `<p>${m.best ? 'Your best time yet for the first three trays.' : `Your best for the first three is ${timeOf(save.teamBest)}.`}</p>` : ''}
      <span class="purse earn"><i></i>+${m.earned}</span>${m.extra ? '<p>Includes 50 for playing with a friend today.</p>' : ''}
      <div class="acts"><button class="jb cherry big" id="more">Play with friends</button>${DONE}</div></div>`, { more: menu, done: () => sheet.close() });
  }
  function tidy() { clearInterval(r?.tick); r = null; awake(false); extras(); board.mine = null; if (board.level) board.calmDown(); }
  function leave() {
    clearTimeout(clock); clearInterval(solo?.tick); solo = null;
    const match = r;
    tidy();
    match?.link?.close();
    $('rival').hidden = true; $('call').textContent = '';
    ui.home();
    if (match?.earned) wrap(match);
  }
  function trouble(why) {
    clearTimeout(clock);
    const match = r;
    tidy();
    match?.link?.close();
    $('rival').hidden = true; $('call').textContent = '';
    ui.home();
    delete sheet.dataset.stay;
    if (match?.earned) { wrap(match, why); return; }
    show(`<h2>${why === 'left' ? 'Game over' : 'Could not connect'}</h2><p>${PROBLEM[why]}</p><div class="acts"><button class="jb cherry" id="retry">Back to friends</button>${DONE}</div>`, { retry: menu, done: () => sheet.close() });
  }
  const hear = m => {
    if (!r) return;
    if (m.t === 'bye') trouble('left');
    else if (m.t === 'hi') { if (r.host && r.phase === 'wait') { clearTimeout(r.greet); const mine = r; r.greet = setTimeout(() => { if (r === mine) deal(); }, 500); } }
    else if (m.t === 'say') { sound('hello'); buzz('pick'); if (board.level && !$('game').hidden) board.say(SAYINGS[m.k]); }
    else if (m.t === 'prank') { if (r.mode === 'party' && r.live) { board.prank(m.k); sound(m.k); buzz('goo'); } }
    else if (m.t === 'tray') { if (!r.host && r.mode === 'team' && r.phase === 'play') follow(m); }
    else if (m.t === 'move') { if (r.host && r.mode === 'team' && r.live) friendMoved(m); }
    else if (m.t === 'gone' && r.phase === 'play') { if (m.v > r.theirGone) sound('tick', m.v); r.theirGone = m.v; bar(); }
    else if (r.host) {
      if (m.t === 'done' && r.phase === 'play') { r.theirs = m.ms; judge(); }
    } else if (m.t === 'round') {
      if (m.v !== 2) { trouble('old'); return; }
      if (!CAMPAIGN[m.n]) { leave(); ui.toast('Your friend has a newer version. Reopen Wobblum to update.'); return; }
      r.score = m.score; r.mode = m.mode; round(m.n);
    } else if (m.t === 'end' && r.phase === 'play') { if (m.ms) r.spent = m.ms; ended(m.win, m.score); }
  };
  /* ---- Shared trays. The host's tray is the real one; the guest moves at once and is corrected if needed. ---- */
  const pack = state => state.pos.map(p => (p ? p.y * CAMPAIGN[r.n].w + p.x : -1));
  const spot = k => (k < 0 ? 'out' : { x: k % CAMPAIGN[r.n].w, y: Math.floor(k / CAMPAIGN[r.n].w) });
  const tell = i => r.link.send({ t: 'tray', i, ack: r.acked, pos: pack(ui.state()) });
  function move(i, to) {
    if (!r?.live) return;
    sound(to === 'out' ? 'slurp' : 'drop');
    ui.put(apply(ui.state(), i, to));
    if (r.host) tell(i); else { r.sent++; r.link.send({ t: 'move', i, to: to === 'out' ? -1 : to.y * CAMPAIGN[r.n].w + to.x }); }
  }
  function friendMoved({ i, to }) {
    const level = CAMPAIGN[r.n], state = ui.state(), go = spot(to);
    r.acked++;
    const can = level.rafts[i] && state.pos[i] && ownersOf(level)[i] === 1 && reach(level, state, i);
    if (can && (go === 'out' ? can.gate >= 0 : can.spots.some(s => s.x === go.x && s.y === go.y))) {
      if (go === 'out') board.away(i, state);
      sound(go === 'out' ? 'slurp' : 'drop');
      const next = apply(state, i, go);
      // Tell the guest first: clearing the tray moves straight on to the result.
      r.link.send({ t: 'tray', i, ack: r.acked, pos: pack(next) });
      ui.put(next);
    } else tell(i);
  }
  function follow(m) {
    // Older than a move still on its way, so the host's next message will settle it.
    if (m.ack < r.sent) return;
    const now = ui.state(), level = CAMPAIGN[r.n];
    if (m.pos.length !== level.rafts.length || pack(now).join() === m.pos.join()) return;
    const pos = m.pos.map(k => (k < 0 ? null : spot(k)));
    if (now.pos[m.i] && !pos[m.i]) { board.away(m.i, now); sound('slurp'); } else sound('drop');
    if (r.live) board.locked = false;
    ui.put({ pos, gone: pos.filter(p => !p).length });
  }

  /* ---- Pranks and quick words ---- */
  $('says').innerHTML = SAYINGS.map((s, k) => `<button data-k="${k}">${s}</button>`).join('');
  $('says').onclick = e => {
    const k = e.target.dataset.k, now = performance.now();
    if (k === undefined || !r || now - (r.spoke || -1e4) < 700) return;
    r.spoke = now; r.link.send({ t: 'say', k: Number(k) }); sound('hello'); ui.wobble(e.target, 1);
  };
  const ICONS = { goo: '<path d="M4 9c0-8 16-8 16 0v5c0 3-3 3-3 0 0-2-3-2-3 0v4c0 3-4 3-4 0v-3c0-2-3-2-3 0s-3 2-3-1Z"/>', ice: '<path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/>', turn: '<path d="M7 20V6L3 10M7 6l4 4M17 4v14l4-4M17 18l-4-4"/>' };
  $('pranks').innerHTML = `<span id="charge"></span>${Object.entries(PRANKS).map(([k, p]) => `<button data-k="${k}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg>${p.name}<small>${p.cost}</small></button>`).join('')}`;
  $('pranks').onclick = e => {
    const k = e.target.closest('button')?.dataset.k;
    if (!k || !r?.live) return;
    if (r.charge < PRANKS[k].cost) { sound('stuck'); buzz('stuck'); return; }
    r.charge -= PRANKS[k].cost; extras();
    r.link.send({ t: 'prank', k }); sound(k); buzz('goo');
    board.say({ goo: 'Splat!', ice: 'Brrr!', turn: 'Whoops!' }[k], undefined, undefined, 54);
  };
  function extras() {
    const on = !!r && r.phase !== 'wait';
    $('says').hidden = !on;
    $('pranks').hidden = !on || r.mode !== 'party';
    $('charge').innerHTML = [1, 2, 3, 4].map(k => `<i class="${k <= (r?.charge || 0) ? 'on' : ''}"></i>`).join('');
    $('charge').setAttribute('aria-label', `${r?.charge || 0} drops`);
    for (const b of $('pranks').querySelectorAll('button')) b.classList.toggle('dim', (r?.charge || 0) < PRANKS[b.dataset.k].cost);
  }

  function link(host, code, onReady, mode = 'race') {
    const greet = () => { clearTimeout(mine.greet); mine.greet = setTimeout(() => { if (r === mine && mine.phase === 'wait' && mine.link.up) trouble('old'); }, 4000); };
    const mine = r = { host, code, mode, spent: 0, earned: 0, extra: 0, best: false, greet: 0, charge: 0, phase: 'wait', score: [0, 0], n: -1 };
    mine.link = connect({
      code, host, onReady,
      onJoin: () => {
        if (r !== mine) return;
        sound('thaw'); buzz('win');
        // Phones on the version that stopped at three wins never say hi.
        if (host) greet();
        else mine.link.send({ t: 'hi' });
      },
      onMessage: m => { if (r === mine) hear(m); },
      onDrop: () => { if (r === mine && mine.phase !== 'wait') { note(); sound('stuck'); } },
      onBack: () => {
        if (r !== mine) return;
        if (mine.phase === 'wait') { if (host) greet(); return; }
        note(); sound('thaw'); buzz('pick'); ui.toast('Connected again.');
        const due = mine.due; mine.due = null; due?.();
      },
      onLost: why => { if (r === mine) trouble(why); },
    });
  }
  let asked = 0;
  async function make(mode) {
    const code = newCode(), ask = ++asked;
    show('<h2>Making a room</h2><p>One moment.</p>');
    if (await ui.renew(`make=${mode}`) || ask !== asked || !sheet.open) return;
    link(true, code, () => {
      if (r?.phase !== 'wait') return;
      show(`<h2>Room ready</h2><p>Send the link or read out the code, then come back to this screen. It starts when your friend joins.</p>
        <p class="code" aria-label="Room code ${[...code].join(' ')}">${code}</p>
        <div class="acts"><button class="jb cherry big" id="send">Send link</button><button class="jb cream" id="done">Cancel</button></div>`, {
        done: () => sheet.close(),
        send: e => send(e.currentTarget, `${ASK[mode]}. Room ${code}:`, linkTo(`race=${code}`)),
      });
    }, mode);
  }
  async function join(code) {
    const ask = ++asked;
    show(`<h2>Joining ${code}</h2><p>Finding your friend. They need Wobblum open on their room screen.</p><div class="acts"><button class="jb cream" id="done">Cancel</button></div>`, { done: () => sheet.close() });
    if (await ui.renew(`race=${code}`) || ask !== asked || !sheet.open) return;
    link(false, code);
  }
  function ask() {
    show(`<h2>Join a room</h2><p id="code-note">Type the 5 letters your friend sees.</p>
      <input id="code" class="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Room code">
      <div class="acts"><button class="jb blue big" id="enter">Join</button></div>`, { enter: () => tryCode() });
    const box = sheet.querySelector('#code');
    const tryCode = () => {
      const code = cleanCode(box.value);
      if (validCode(code)) join(code);
      else { sheet.querySelector('#code-note').textContent = 'Codes are 5 letters with no vowels. Check it and try again.'; ui.wobble(box, 1); sound('stuck'); }
    };
    box.onkeydown = e => { if (e.key === 'Enter') tryCode(); };
    box.focus();
  }
  function menu() {
    const card = (id, color, name, note) => `<button class="jb ${color} mode" id="${id}"><span>${name}<small>${note}</small></span></button>`;
    show(`<h2>Play with friends</h2>
      ${ROOMS_URL ? `<h3>Live, on two phones</h3><div class="modes">${card('team', 'lime', 'Team up', 'Solve one tray together')}${card('party', 'pink', 'Party race', 'Goo, freeze and flip them')}${card('race-live', 'cherry', 'Race', 'Same tray, fastest wins')}${card('ask', 'cream', 'Join', 'Type a room code')}</div>` : ''}
      <h3>Any time</h3><div class="modes">${card('dare', 'mango', 'Challenge', 'Set a time, send the link')}${card('share', 'blue', 'One phone', 'Two players, one screen')}</div>
      <div class="acts"><button class="jb grape" id="invite-too">Invite friends to Wobblum</button></div>
      ${ROOMS_URL ? `<p class="fine">${save.racesWon ? `Live races won: ${save.racesWon}. ` : ''}Live rooms connect the two phones directly, so play with people you know.</p>` : ''}`,
    { team: () => make('team'), party: () => make('party'), 'race-live': () => make('race'), ask, dare: () => challenge(), share: () => { sheet.close(); duel(); }, 'invite-too': ui.invite });
  }
  sheet.addEventListener('close', () => {
    if (!sheet.open) asked++;
    // Backing out of a waiting room closes it.
    if (r?.phase === 'wait' && !sheet.open) leave();
  });

  /* ---- Two players, one screen ---- */
  let d = null, sides = null;
  function duel() {
    ui.screen('duel');
    if (!sides) {
      sides = ['far', 'near'].map((id, k) => {
        const side = { k, pit: $(`pit-${id}`), call: $(`call-${id}`), won: $(`won-${id}`) };
        side.board = new Board(side.pit, {
          onPick: () => { sound('pick'); buzz('pick'); }, onStep: () => sound('tick', 2 + k * 2), onBump: () => { sound('bump'); buzz('bump'); },
          onStuck: () => { sound('stuck'); buzz('stuck'); }, onStick: () => { sound('stuck'); buzz('stuck'); }, onGone: () => { sound('gulp', side.state.gone); buzz('slurp'); }, onThaw: () => sound('thaw'), onFlip: () => {},
          onMove: (i, to) => {
            side.state = apply(side.state, i, to);
            sound(to === 'out' ? 'slurp' : 'drop');
            side.board.sync(side.state);
            if (isWon(side.state) && d?.live) point(k);
          },
        });
        side.board.flip = k === 0;
        return side;
      });
    }
    d = { score: [0, 0], n: -1, live: false };
    duelRound();
  }
  function duelRound() {
    d.n = draw(SHARED, d.n);
    d.live = false;
    const level = CAMPAIGN[d.n];
    for (const s of sides) { s.state = start(level); s.board.load(level, s.state); s.board.locked = true; s.won.textContent = d.score[s.k]; }
    countdown(sides.map(s => s.call), () => { if (d) { d.live = true; sides.forEach(s => { s.board.locked = false; }); } });
  }
  function point(k) {
    d.live = false;
    d.score[k]++;
    reward(5);
    clearTimeout(clock);
    sides.forEach(s => {
      s.board.freeze();
      s.won.textContent = d.score[s.k];
      s.call.className = 'call beat'; s.call.textContent = s.k === k ? 'Your round!' : 'Too slow!';
    });
    ui.wobble(sides[k].won, 2);
    setTimeout(() => { if (d) { sound('win'); buzz('win'); sides[k].board.celebrate(); } }, 450);
    clock = setTimeout(() => { if (d) duelRound(); }, 2600);
  }
  function endDuel() {
    clearTimeout(clock);
    const [pink, blue] = d?.score || [0, 0];
    d = null; sides?.forEach(s => { s.board.stop(); s.call.textContent = ''; });
    ui.home();
    if (!pink && !blue) return;
    show(`<div class="won"><h2>${pink === blue ? 'Dead even!' : blue > pink ? 'Blue side wins!' : 'Pink side wins!'}</h2><p class="tallyup"><b>${Math.max(pink, blue)}</b> to <b>${Math.min(pink, blue)}</b></p>
      <span class="purse earn"><i></i>+${(pink + blue) * 5}</span><div class="acts"><button class="jb cherry big" id="again">Play again</button>${DONE}</div></div>`,
    { again: () => { sheet.close(); duel(); }, done: () => sheet.close() });
  }
  $('duel-quit').onclick = endDuel;
  $('race').onclick = menu;

  return {
    /** The puzzle screen reports progress here while racing. */
    progress(gone) { if (r?.phase === 'play' && r.mode !== 'team' && gone !== r.gone) { if (gone > r.gone) { r.charge = Math.min(4, r.charge + 1); extras(); } r.gone = gone; r.link.send({ t: 'gone', v: gone }); bar(); } },
    cleared() {
      if (solo?.live) { timed(); return; }
      if (!r?.live) return;
      if (r.mode === 'team') {
        // Only the host calls it, once the last slurp has been seen.
        if (!r.host) return;
        const mine = r;
        r.live = false; r.spent += Math.round(performance.now() - r.t0);
        setTimeout(() => { if (r !== mine) return; const s = r.score[0] + 1; r.link.send({ t: 'end', win: true, score: [s, s], ms: r.spent }); ended(true, [s, s]); }, 900);
        return;
      }
      r.live = false; r.mine = Math.round(performance.now() - r.t0);
      r.link.send({ t: 'done', ms: r.mine });
      if (r.host) judge();
    },
    leave, move, countdown, stopCount,
    invited(text) { const code = cleanCode(text); if (ROOMS_URL && validCode(code)) join(code); else menu(); },
    made(mode) { if (ROOMS_URL && MODES.includes(mode)) make(mode); else menu(); },
    dared(text) { const c = readChallenge(text); if (c) dared(c.n, c.ms); else menu(); },
  };
}
