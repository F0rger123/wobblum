// Races: challenge links, live rooms between two phones, or two players sharing one screen.
import { CAMPAIGN } from './levels.js';
import { apply, isWon, start } from './engine.js';
import { Board } from './board.js';
import { buzz, sound } from './feel.js';
import { ROOMS_URL } from './config.js';
import { connect } from './net.js';
import { GOAL, ONLINE, SHARED, cleanCode, draw, hostWins, newCode, readChallenge, validCode } from './race-rules.js';
import { persist, save } from './store.js';

const $ = id => document.getElementById(id);
const DONE = '<button class="jb cream" id="done">Main menu</button>';
const PROBLEM = {
  missing: 'No one is waiting in that room. Check the code, or ask for a new one.',
  expired: 'Nobody joined for 15 minutes, so the room closed. Make a new one when your friend is ready.',
  offline: 'Could not reach the matchmaker. Check your internet and try again.',
  blocked: 'These two networks would not connect. Try both phones on the same Wi-Fi.',
  left: 'Your friend left, or the connection dropped.',
};

/** ui: { show, sheet, toast, home, screen, openTray(n, title), board, wobble } */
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
      if (n--) clock = setTimeout(tick, 700);
      else { go(); clock = setTimeout(() => nodes.forEach(k => { k.textContent = ''; }), 600); }
    };
    tick();
  }
  function reward(amount) { save.sprinkles += amount; persist(); }

  /* ---- Challenges: play a tray against the clock, then send it to a friend ---- */
  const timeOf = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.${Math.floor(ms % 1000 / 100)}`; };
  const linkTo = query => `${location.origin}${location.pathname}?${query}`;
  async function send(button, text, url) {
    try {
      if (navigator.share) await navigator.share({ title: 'Wobblum', text, url });
      else { await navigator.clipboard.writeText(`${text} ${url}`); button.textContent = 'Link copied'; }
    } catch { /* closed the share sheet */ }
  }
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
    const total = CAMPAIGN[r.n].rafts.length;
    $('rival').hidden = false;
    $('score-me').textContent = r.score[0]; $('score-them').textContent = r.score[1];
    pips('pips-me', r.gone, total); pips('pips-them', r.theirGone, total);
  }
  function round(n) {
    Object.assign(r, { n, phase: 'play', mine: null, theirs: null, gone: 0, theirGone: 0, live: false, judging: false });
    if (sheet.open) sheet.close();
    ui.openTray(n, `Round ${r.score[0] + r.score[1] + 1}`);
    board.locked = true;
    bar();
    countdown([$('call')], () => { board.locked = false; r.live = true; r.t0 = performance.now(); });
  }
  function deal() {
    const n = draw(ONLINE, r.n);
    r.link.send({ t: 'round', n, score: [r.score[1], r.score[0]] });
    round(n);
  }
  /** Only the host decides, after a beat, so a photo finish is judged on time and not on lag. */
  function judge() {
    if (!r || r.judging) return;
    r.judging = true;
    const mine = r;
    setTimeout(() => {
      if (r !== mine || r.phase !== 'play') return;
      const win = hostWins(r.mine, r.theirs), score = [r.score[0] + (win ? 1 : 0), r.score[1] + (win ? 0 : 1)];
      r.link.send({ t: 'end', win: !win, score: [score[1], score[0]] });
      ended(win, score);
    }, 500);
  }
  function ended(win, score) {
    r.phase = 'rest'; r.live = false; r.score = score;
    clearTimeout(clock);
    board.freeze();
    bar();
    ui.wobble($(win ? 'score-me' : 'score-them'), 2);
    $('call').className = 'call beat'; $('call').textContent = win ? 'Your round!' : 'Their round!';
    if (win) { sound('win'); buzz('win'); board.celebrate(); } else { sound('stuck'); buzz('stuck'); }
    clock = setTimeout(() => {
      if (!r) return;
      $('call').textContent = '';
      if (Math.max(...score) >= GOAL) finish(win); else if (r.host) deal();
    }, 2300);
  }
  function finish(win) {
    r.phase = 'final';
    if (win) save.racesWon = (save.racesWon || 0) + 1;
    reward(win ? 40 : 15);
    sheet.dataset.stay = '1';
    show(`<div class="won"><h2>${win ? 'You win the race!' : 'So close!'}</h2><p class="tallyup"><b>${r.score[0]}</b> to <b>${r.score[1]}</b></p>
      <span class="purse earn"><i></i>+${win ? 40 : 15}</span>
      <div class="acts"><button class="jb cherry big" id="again">Rematch</button>${DONE}</div></div>`, {
      done: () => sheet.close(),
      again: e => {
        if (r.host) { r.score = [0, 0]; deal(); return; }
        r.link.send({ t: 'again' }); e.currentTarget.disabled = true; e.currentTarget.textContent = 'Asking...';
      },
    });
  }
  function leave() {
    clearTimeout(clock); clearInterval(solo?.tick); solo = null;
    const link = r?.link;
    r = null;
    link?.close();
    $('rival').hidden = true; $('call').textContent = '';
    ui.home();
  }
  function trouble(why) {
    clearTimeout(clock);
    r = null;
    $('rival').hidden = true; $('call').textContent = '';
    ui.home();
    delete sheet.dataset.stay;
    show(`<h2>${why === 'left' ? 'Race over' : 'Could not connect'}</h2><p>${PROBLEM[why]}</p><div class="acts"><button class="jb cherry" id="retry">Back to races</button>${DONE}</div>`, { retry: menu, done: () => sheet.close() });
  }
  const hear = m => {
    if (!r) return;
    if (m.t === 'bye') { const { link } = r; r = null; link.close(); trouble('left'); }
    else if (m.t === 'gone' && r.phase === 'play') { if (m.v > r.theirGone) sound('tick', m.v); r.theirGone = m.v; bar(); }
    else if (r.host) {
      if (m.t === 'done' && r.phase === 'play') { r.theirs = m.ms; judge(); }
      if (m.t === 'again' && r.phase === 'final') { r.score = [0, 0]; deal(); }
    } else if (m.t === 'round') {
      if (!CAMPAIGN[m.n]) { leave(); ui.toast('Your friend has a newer version. Reopen Wobblum to update.'); return; }
      r.score = m.score; round(m.n);
    } else if (m.t === 'end' && r.phase === 'play') ended(m.win, m.score);
  };
  function link(host, code, onReady) {
    const mine = r = { host, code, phase: 'wait', score: [0, 0], n: -1 };
    mine.link = connect({
      code, host, onReady,
      onJoin: () => { if (r === mine) { sound('thaw'); buzz('win'); if (host) setTimeout(() => { if (r === mine) deal(); }, 500); } },
      onMessage: m => { if (r === mine) hear(m); },
      onLost: why => { if (r === mine) trouble(why); },
    });
  }
  function make() {
    const code = newCode();
    show('<h2>Making a room</h2><p>One moment.</p>');
    link(true, code, () => {
      if (r?.phase !== 'wait') return;
      show(`<h2>Room ready</h2><p>Send the link or read out the code, then come back to this screen. The race starts when your friend joins.</p>
        <p class="code" aria-label="Room code ${[...code].join(' ')}">${code}</p>
        <div class="acts"><button class="jb cherry big" id="send">Send link</button><button class="jb cream" id="done">Cancel</button></div>`, {
        done: () => sheet.close(),
        send: e => send(e.currentTarget, `Race me at Wobblum. Room ${code}:`, linkTo(`race=${code}`)),
      });
    });
  }
  function join(code) {
    show(`<h2>Joining ${code}</h2><p>Finding your friend. They need Wobblum open on their room screen.</p><div class="acts"><button class="jb cream" id="done">Cancel</button></div>`, { done: () => sheet.close() });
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
    show(`<h2>Race a friend</h2><p>Same tray for both of you. Fastest wins.</p>
      <div class="acts"><button class="jb cherry big" id="dare">Send a challenge<small>Set a time, text it to a friend</small></button>
      <button class="jb lime big" id="share">Share this screen<small>Two players, one phone, first to ${GOAL}</small></button>
      ${ROOMS_URL ? '<button class="jb grape big" id="make">Live room<small>Both phones at once, first to 3</small></button><button class="jb blue" id="ask">Join with a code</button>' : ''}</div>
      ${ROOMS_URL ? `<p class="fine">${save.racesWon ? `Live races won: ${save.racesWon}. ` : ''}Live rooms connect the two phones directly, so race people you know.</p>` : ''}`, { dare: () => challenge(), make, ask, share: () => { sheet.close(); duel(); } });
  }
  sheet.addEventListener('close', () => {
    // Backing out of a waiting room or the final score ends the match.
    if (r && (r.phase === 'wait' || r.phase === 'final') && !sheet.open) leave();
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
          onStuck: () => { sound('stuck'); buzz('stuck'); }, onGone: () => { sound('gulp', side.state.gone); buzz('slurp'); }, onThaw: () => sound('thaw'), onFlip: () => {},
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
    clearTimeout(clock);
    sides.forEach(s => {
      s.board.freeze();
      s.won.textContent = d.score[s.k];
      s.call.className = 'call beat'; s.call.textContent = s.k === k ? (d.score[k] >= GOAL ? 'You win!' : 'Your round!') : (d.score[k] >= GOAL ? 'So close!' : 'Too slow!');
    });
    ui.wobble(sides[k].won, 2);
    setTimeout(() => { if (d) { sound('win'); buzz('win'); sides[k].board.celebrate(); } }, 450);
    clock = setTimeout(() => {
      if (!d) return;
      if (d.score[k] < GOAL) { duelRound(); return; }
      reward(15);
      d.over = true;
      sheet.dataset.stay = '1';
      show(`<div class="won"><h2>${k ? 'Blue side wins!' : 'Pink side wins!'}</h2><p class="tallyup"><b>${Math.max(...d.score)}</b> to <b>${Math.min(...d.score)}</b></p>
        <span class="purse earn"><i></i>+15</span><div class="acts"><button class="jb cherry big" id="again">Rematch</button>${DONE}</div></div>`,
      { again: () => { d = { score: [0, 0], n: d.n, live: false }; sheet.close(); duelRound(); }, done: () => sheet.close() });
    }, 2600);
  }
  function endDuel() { clearTimeout(clock); d = null; sides?.forEach(s => { s.board.stop(); s.call.textContent = ''; }); ui.home(); }
  sheet.addEventListener('close', () => { if (d?.over) endDuel(); });
  $('duel-quit').onclick = endDuel;
  $('race').onclick = menu;

  return {
    /** The puzzle screen reports progress here while racing. */
    progress(gone) { if (r?.phase === 'play' && gone !== r.gone) { r.gone = gone; r.link.send({ t: 'gone', v: gone }); bar(); } },
    cleared() {
      if (solo?.live) { timed(); return; }
      if (!r?.live) return;
      r.live = false; r.mine = Math.round(performance.now() - r.t0);
      r.link.send({ t: 'done', ms: r.mine });
      if (r.host) judge();
    },
    leave,
    invited(text) { const code = cleanCode(text); if (ROOMS_URL && validCode(code)) join(code); else menu(); },
    dared(text) { const c = readChallenge(text); if (c) dared(c.n, c.ms); else menu(); },
  };
}
