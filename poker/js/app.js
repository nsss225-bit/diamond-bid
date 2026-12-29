/* Screens, pacing, sound and saving. The rules live in engine.js and the opponents in bots.js. */
{
const ME = 0, KEY = "diamond-poker.v1";
const $ = s => document.querySelector(s);
const app = $("#app"), dialog = $("#dialog"), live = $("#live");
const fmt = n => n.toLocaleString("en-US");
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Saved choices, record and the match in progress ---------- */
const store = { sound: true, char: "unicorn", rivals: 5, level: "normal", played: 0, wins: 0, biggest: 0, match: null };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* storage blocked: play without saving */ }
if (!CHARS[store.char]) store.char = "unicorn";
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* same */ } };

let s = store.match;     // the match, or null
let playing = false;     // the table is on screen
let run = 0;             // bumped to cancel whatever the table is waiting for
let raiseTo = 0;         // total bet chosen on the slider
let drawn = { hand: 0, board: 0, open: false }; // what has already been animated

/* ---------- Sound ---------- */
let ctx = null;
function audio() {
  if (!store.sound) return null;
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; } catch (e) { return null; }
}
function tone(freq, dur, vol = .1, at = 0, type = "sine") {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, freq, vol, at = 0) {
  const c = audio(); if (!c) return;
  const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination); src.start(c.currentTime + at);
}
const sfx = {
  cards(n) { for (let i = 0; i < n; i++) noise(.06, 3600, .22, i * .09); },
  chips() { [0, .045, .1].forEach((at, i) => tone(3100 + i * 420, .05, .045, at, "triangle")); },
  check() { noise(.05, 420, .5); noise(.05, 420, .4, .11); },
  fold() { noise(.1, 1500, .13); },
  turn() { tone(880, .09, .05); tone(1175, .12, .05, .08); },
  win() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i === 3 ? .5 : .16, .13, i * .08, "triangle")); },
  lose() { tone(330, .25, .07); tone(262, .4, .07, .18); },
};

/* ---------- Pieces ---------- */
const PIPS = ["♥", "♦", "♣", "♠"], SUIT_WORDS = ["hearts", "diamonds", "clubs", "spades"];
const rankText = c => RANKS[c % 13] === "T" ? "10" : RANKS[c % 13];
const cardHTML = (c, cls = "", style = "") => `<span class="card ${c < 26 ? "red" : ""} ${cls}" style="${style}" role="img" aria-label="${rankText(c)} of ${SUIT_WORDS[c / 13 | 0]}"><b>${rankText(c)}</b><i>${PIPS[c / 13 | 0]}\uFE0E</i></span>`;
const backHTML = (cls = "", style = "") => `<span class="card back ${cls}" style="${style}"></span>`;
const faceHTML = id => `<span class="face" style="--ring:${CHARS[id].ring}"><svg viewBox="0 0 100 100" aria-hidden="true">${face(PEOPLE[id])}</svg></span>`;
const chipHTML = n => `<i class="chip ${n >= 1000 ? "high" : n >= 200 ? "mid" : ""}"></i>`;
const ICON = {
  back: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>`,
  help: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18v.01"/></svg>`,
  sound: () => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4z"/><path d="${store.sound ? "M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" : "M17 10l4 4M21 10l-4 4"}"/></svg>`,
};
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const nth = n => ["", "1st", "2nd", "3rd", "4th", "5th", "6th"][n];
/** A hand's name inside a sentence: "a straight, six high", "two pair, kings and fives". */
const inWords = t => (/^(Pair|Straight|Flush|Full|Royal)/.test(t) ? "a " : "") + t[0].toLowerCase() + t.slice(1);

/* ---------- Lobby ---------- */
function lobby() {
  run++; playing = false;
  const radios = (name, opts) => `<div class="pick">${opts.map(([v, label]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(store[name]) === String(v) ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>`;
  app.innerHTML = `<div class="lobby"><div>
    <section class="hero">
      <div class="fan">${[8, 9, 10, 11, 12].map((r, i) => cardHTML(r + 13, "", `--k:${i - 2}`)).join("")}</div>
      <h1>Diamond Poker</h1>
      <p>Texas Hold'em. Take every chip on the table.</p>
    </section>
    <form class="setup">
      <fieldset><legend>Play as <span id="who">${CHARS[store.char].name}</span></legend>
        <div class="people">${Object.keys(CHARS).map(id => `<label><input type="radio" name="char" id="char-${id}" value="${id}" aria-label="${CHARS[id].name}" ${store.char === id ? "checked" : ""}>${faceHTML(id)}</label>`).join("")}</div></fieldset>
      <fieldset><legend>Opponents</legend>${radios("rivals", [[1, "1"], [3, "3"], [5, "5"]])}</fieldset>
      <fieldset><legend>Difficulty</legend>${radios("level", [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]])}</fieldset>
      <div class="go">${s ? `<button type="button" class="btn main" data-do="resume">Continue hand ${s.handNo}</button><button class="btn">New game</button>` : `<button class="btn main">Deal me in</button>`}</div>
      <p class="record">${store.played ? `${fmt(store.wins)} won of ${fmt(store.played)} played. Biggest pot ${fmt(store.biggest)}.` : `Everyone starts with ${fmt(START_STACK)} play chips. Blinds go up every ${HANDS_PER_LEVEL} hands.`}</p>
    </form></div></div>`;
}
function start() {
  const others = Object.keys(CHARS).filter(id => id !== store.char).sort(() => Math.random() - .5).slice(0, +store.rivals);
  s = newMatch([{ name: "You", char: store.char }, ...others.map(id => ({ name: CHARS[id].name, char: id, bot: true, style: CHARS[id].style }))]);
  s.level = store.level;
  newHand(s);
  resume();
}
function resume() {
  if (dialog.open) dialog.close();
  playing = true; drawn = { hand: 0, board: 0, open: false };
  store.match = s; save();
  app.innerHTML = `<div class="game"><header>
      <button class="round" data-do="lobby" aria-label="Leave the table">${ICON.back}</button>
      <div><b id="hand-no"></b><small id="blinds"></small></div>
      <button class="round" data-do="sound" aria-label="Sound" aria-pressed="${store.sound}">${ICON.sound()}</button>
      <button class="round" data-do="help" aria-label="How to play">${ICON.help}</button>
    </header><div class="stage"></div><div class="controls"></div></div>`;
  sizes.disconnect(); sizes.observe($(".stage"));
  loop();
}

/* ---------- The table ----------
 * Positions in % of the stage, clockwise from you: [seat x, seat y, bet x, bet y]. */
const WIDE = {
  2: [[50, 85, 50, 67], [50, 11, 63, 19]],
  4: [[50, 85, 50, 67], [10, 47, 23, 52], [50, 11, 63, 19], [90, 47, 77, 52]],
  6: [[50, 85, 50, 67], [14, 70, 28, 63], [14, 25, 28, 32], [50, 11, 63, 19], [86, 25, 72, 32], [86, 70, 72, 63]],
};
const TALL = {
  2: [[50, 87, 50, 66], [50, 9, 50, 22.5]],
  4: [[50, 87, 50, 66], [14, 23, 36, 28.5], [50, 9, 50, 22.5], [86, 23, 64, 28.5]],
  6: [[50, 87, 50, 66], [14, 67, 37, 59], [14, 23, 36, 28.5], [50, 9, 50, 22.5], [86, 23, 64, 28.5], [86, 67, 63, 59]],
};
let tall = false;
const sizes = new ResizeObserver(([e]) => { tall = e.contentRect.width < e.contentRect.height * 1.15; if (playing) drawTable(); });

function drawTable() {
  const stage = $(".stage"), r = s.phase === "over" ? s.result : null;
  const spots = (tall ? TALL : WIDE)[s.seats.length], open = r ? r.showdown : s.runout && s.phase === "deal";
  const freshHand = drawn.hand !== s.handNo, freshOpen = open && !drawn.open, first = freshHand && s.board.length ? s.board.length : freshHand ? 0 : drawn.board;
  // At the showdown, light up the five cards that won the main pot.
  let best = null;
  if (r?.showdown) best = new Set(r.pots[0].winners.flatMap(i => bestFive(s.seats[i].hole.concat(s.board))));
  const mark = c => !best ? "" : best.has(c) ? "win" : "dim";
  const paid = potTotal(s), bets = s.seats.reduce((a, p) => a + p.bet, 0);
  $("#hand-no").textContent = `Hand ${s.handNo}`;
  const left = HANDS_PER_LEVEL - (s.handNo - 1) % HANDS_PER_LEVEL;
  $("#blinds").textContent = `Blinds ${fmt(s.sb)}/${fmt(s.bb)}` + (blindLevel(s.handNo) === BLINDS.length - 1 ? "" : left === 1 ? ", up next hand" : `, up in ${left} hands`);
  stage.className = "stage" + (tall ? " tall" : "");
  stage.innerHTML = `<div class="felt"></div>
    ${paid - (r ? 0 : bets) > 0 ? `<div class="at pot" style="--x:50;--y:${tall ? 34.5 : 30}">Pot ${fmt(paid - (r?.refund?.amount || 0) - (r ? 0 : bets))}</div>` : ""}
    <div class="at board" style="--x:50;--y:46">${[0, 1, 2, 3, 4].map(k => k < s.board.length ? cardHTML(s.board[k], `${mark(s.board[k])} ${k >= first ? "new" : ""}`, `animation-delay:${(k - first) * 90}ms`) : `<span class="slot"></span>`).join("")}</div>
    ${s.seats.map((p, i) => {
      const [x, y, bx, by] = spots[i], me = i === ME, won = r?.won[i] > 0, gone = p.place > 0 && (!r || !p.total);
      const show = me || (open && !p.folded), k = (i - s.button - 1 + s.seats.length) % s.seats.length;
      const hand = p.hole.length && (me || !p.folded) ? `<span class="hand ${!me && show ? "open" : ""}">${p.hole.map((c, j) => {
        const cls = `${freshHand ? "new" : !me && freshOpen ? "flip" : ""} ${p.folded ? "dim" : show ? mark(c) : ""}`, st = freshHand ? `animation-delay:${(k + j * s.seats.length) * 60}ms` : "";
        return show ? cardHTML(c, cls, st) : backHTML(cls, st);
      }).join("")}</span>` : "";
      const note = won ? `+${fmt(r.won[i])}` : p.place && r?.winner == null && p.stack === 0 ? `Out, ${nth(p.place)}` : p.last;
      const who = `<span class="top">${faceHTML(p.char)}${i === s.button && !gone ? `<i class="dealer" style="font-style:normal" title="Dealer button">D</i>` : ""}${me ? "" : hand}</span>
        <span class="plate"><span>${esc(p.name)}</span><b>${gone ? "Out" : fmt(p.stack)}</b>${note && !gone ? `<em>${esc(note)}</em>` : ""}</span>`;
      return `<div class="at seat ${me ? "me" : ""} ${gone ? "out" : p.folded ? "folded" : ""} ${s.toAct === i ? "turn" : ""} ${won ? "won" : ""} ${p.bet && !r ? "bets" : ""}" style="--x:${x};--y:${y}" title="${esc(p.name)}: ${CHARS[p.char].title}">${me ? `<span class="who">${who}</span>${hand}` : who}</div>
        ${p.bet && !r ? `<div class="at bet" style="--x:${bx};--y:${by}">${chipHTML(p.bet)}${fmt(p.bet)}</div>` : ""}`;
    }).join("")}`;
  drawn = { hand: s.handNo, board: s.board.length, open };
}

/* ---------- Controls ---------- */
function yourHand() {
  const p = s.seats[ME];
  if (p.folded || !p.hole.length) return "";
  if (s.board.length) return handName(evaluate(p.hole.concat(s.board)));
  const [a, b] = p.hole.map(c => c % 13).sort((x, y) => y - x);
  return a === b ? `Pair of ${RANK_MANY[a]}` : `${RANK_ONE[a][0].toUpperCase() + RANK_ONE[a].slice(1)} and ${RANK_ONE[b]}${(p.hole[0] / 13 | 0) === (p.hole[1] / 13 | 0) ? ", suited" : ""}`;
}
function outcome() {
  const r = s.result, lines = [], named = i => i === ME ? "You" : s.seats[i].name;
  r.pots.forEach((pot, k) => {
    const w = pot.winners, one = w.length === 1, verb = one && w[0] !== ME ? "wins" : "win";
    const which = r.pots.length === 1 ? "" : k ? " from a side pot" : " from the main pot";
    lines.push(`${list(w.map(named))} ${one ? verb : "split"} ${fmt(pot.amount)}${which}` + (r.showdown ? ` with ${inWords(handName(r.values[w[0]]))}` : ""));
  });
  return lines.join(". ") + ".";
}
const controls = html => { $(".controls").innerHTML = html; };
const sayHTML = html => `<p class="say">${html}</p>`;

function drawTurn() {
  const L = legal(s, ME), pot = potTotal(s), p = s.seats[ME], opening = s.curBet === 0;
  const clamp = n => Math.max(L.min, Math.min(L.max, Math.round(n / 5) * 5));
  const after = pot + L.toCall; // the pot once you've called
  raiseTo = L.min;
  const presets = [["Min", L.min], ["½ pot", clamp(s.curBet + after / 2)], ["Pot", clamp(s.curBet + after)], ["All in", L.max]]
    .filter(([, v], k, all) => k === 3 || v < L.max && all.findIndex(q => q[1] === v) === k);
  controls(`${sayHTML(`You have <b>${inWords(yourHand())}</b>`)}
    ${L.raise && L.max > L.min ? `<div class="sizes">${presets.map(([t, v]) => `<button data-size="${v}">${t}</button>`).join("")}<input type="range" id="raise" min="${L.min}" max="${L.max}" value="${L.min}" step="1" aria-label="Raise to"></div>` : ""}
    <div class="moves">${L.check ? "" : `<button class="btn" data-do="fold">Fold</button>`}
      <button class="btn ${L.raise ? "" : "main"}" data-do="call">${L.check ? "Check" : L.toCall === p.stack ? `Call ${fmt(L.toCall)}, all in` : `Call ${fmt(L.toCall)}`}</button>
      ${L.raise ? `<button class="btn main" data-do="raise" id="raise-go"></button>` : ""}</div>`);
  const show = () => {
    const b = $("#raise-go"); if (!b) return;
    b.textContent = raiseTo === L.max ? `All in ${fmt(L.max)}` : `${opening ? "Bet" : "Raise to"} ${fmt(raiseTo)}`;
    document.querySelectorAll("[data-size]").forEach(e => e.setAttribute("aria-pressed", +e.dataset.size === raiseTo));
  };
  const slider = $("#raise");
  if (slider) {
    slider.oninput = () => { const v = +slider.value, step = s.bb / 2; raiseTo = v >= L.max - step / 2 ? L.max : Math.max(L.min, Math.min(L.max, Math.round(v / step) * step)); show(); };
    document.querySelectorAll("[data-size]").forEach(e => { e.onclick = () => { raiseTo = +e.dataset.size; slider.value = raiseTo; show(); }; });
  }
  show();
}
function drawWaiting() {
  const p = s.seats[ME];
  if (s.phase === "over") {
    controls(sayHTML(esc(outcome())) + `<div class="moves"><button class="btn main" data-do="next">${s.winner != null || p.place ? "See the result" : "Next hand"}</button></div>`);
  } else if (p.folded) controls(sayHTML(s.toAct >= 0 ? `${esc(s.seats[s.toAct].name)} is thinking` : "") + `<div class="moves"><button class="btn" data-do="skip">Skip to the end of the hand</button></div>`);
  else controls(sayHTML(s.runout ? "All in. Dealing the rest of the board." : `You have <b>${inWords(yourHand())}</b>`) + `<div class="moves" inert style="opacity:.35"><button class="btn">Fold</button><button class="btn">Call</button><button class="btn">Raise</button></div>`);
}

/* ---------- Running a hand ---------- */
let skipping = false, wake = null;
const pause = ms => skipping ? Promise.resolve() : Promise.race([wait(ms), new Promise(r => { wake = r; })]);
function play(i, move) {
  const L = legal(s, i);
  act(s, i, move);
  if (!skipping) move.type === "fold" ? sfx.fold() : move.type === "call" && L.check ? sfx.check() : sfx.chips();
  if (i !== ME && !skipping) live.textContent = `${s.seats[i].name}: ${s.seats[i].last}${s.seats[i].bet ? " " + s.seats[i].bet : ""}`;
}
/** Plays everyone else until it is your turn or the hand is over. A newer loop, or leaving, stops it. */
async function loop() {
  const mine = ++run, stop = () => mine !== run;
  const fresh = drawn.hand !== s.handNo && !s.board.length;
  save(); drawTable(); drawWaiting();
  if (fresh) { sfx.cards(Math.min(6, s.seats.length)); await pause(900); if (stop()) return; }
  while (s.phase !== "over") {
    if (s.phase === "deal") {
      drawTable(); drawWaiting();
      await pause(s.runout ? 1100 : 650); if (stop()) return;
      const before = s.board.length; next(s);
      if (!skipping && s.board.length > before) sfx.cards(s.board.length - before);
      save(); drawTable();
      await pause(500); if (stop()) return;
    } else if (s.toAct === ME) {
      drawTable(); drawTurn(); sfx.turn();
      live.textContent = `Your turn. ${yourHand()}. ${legal(s, ME).check ? "You can check" : legal(s, ME).toCall + " to call"}.`;
      return;
    } else {
      const i = s.toAct; drawTable(); drawWaiting();
      const move = BOTS.decide(viewFor(s, i), i, s.level);
      await pause(450 + Math.random() * 550 + (move.type === "raise" ? 250 : 0)); if (stop()) return;
      play(i, move); save(); drawTable();
      await pause(250); if (stop()) return;
    }
  }
  skipping = false;
  finishHand();
}
function finishHand() {
  const won = s.result.won[ME];
  if (won > store.biggest) store.biggest = won;
  save(); drawTable(); drawWaiting();
  live.textContent = outcome();
  if (won) sfx.win(); else if (!s.seats[ME].folded) sfx.lose();
}
const over = () => s.winner != null || s.seats[ME].place > 0;
function nextHand() {
  if (over()) return showResult();
  newHand(s); loop();
}
function showResult() {
  const p = s.seats[ME], won = p.place === 1, champ = won ? null : s.seats[s.seats.reduce((b, q, i) => q.stack > s.seats[b].stack ? i : b, 0)];
  store.played++; if (won) store.wins++;
  const total = s.seats.length, hands = s.handNo;
  s = store.match = null; save();
  openDialog(`<div class="end">${faceHTML(won ? p.char : champ.char)}<div><h2 id="dialog-title">${won ? "You took every chip" : `You finished ${nth(p.place)}`}</h2>
    <p>${won ? `Won in ${hands} hands against ${total - 1} ${total === 2 ? "opponent" : "opponents"}.` : `Out of ${total}, after ${hands} hands. ${esc(champ.name)} has the most chips.`}</p></div></div>
    <div class="go"><button class="btn main" data-do="again">Play again</button><button class="btn" data-do="lobby">Change the table</button></div>`);
}

/* ---------- Dialogs ---------- */
function openDialog(html) { dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); }
const EXAMPLES = [["As Ks Qs Js Ts", 5], ["9h 9d 9c 9s 4d", 4], ["Kh Kd Kc 5s 5d", 5], ["Ah Jh 8h 6h 2h", 5], ["8c 7d 6s 5h 4c", 5], ["7h 7d 7c Ks 2d", 3], ["Jh Jd 4c 4s 9d", 4], ["Th Td As 6c 3h", 2], ["Ah Qd 9c 5s 3h", 1]];
function help() {
  const name = k => ["Straight flush", ...HAND_NAMES.slice(0, 8).reverse()][k];
  openDialog(`<h2 id="dialog-title" tabindex="-1" autofocus>How to play</h2>
    <p style="margin-top:12px">You get two cards of your own. Five more are dealt face up for everyone: three, then one, then one. Make the best five-card hand from all seven, or bet well enough that everybody else folds.</p>
    <p>There is a round of betting before and after each deal. <b>Check</b> passes, <b>call</b> matches the bet, <b>raise</b> makes it bigger and <b>fold</b> gives up the hand.</p>
    <p>The two players after the dealer button (D) pay the blinds, which go up every ${HANDS_PER_LEVEL} hands. Lose all your chips and you're out.</p>
    <h3>Hands, best first</h3>
    <ol class="ranks">${EXAMPLES.map(([t, n], k) => `<li>${name(k)}<span>${t.split(" ").map((x, j) => cardHTML(RANKS.indexOf(x[0]) + 13 * SUIT_IDS.indexOf(x[1]), j < n ? "" : "dim")).join("")}</span></li>`).join("")}</ol>
    <p class="keys" style="margin-top:16px"><kbd>F</kbd> fold, <kbd>C</kbd> check or call, <kbd>R</kbd> raise, <kbd>←</kbd> <kbd>→</kbd> raise size, <kbd>Space</kbd> next hand</p>
    <div class="go"><button class="btn main" data-do="close">Got it</button></div>`);
}

/* ---------- Input ---------- */
const myTurn = () => playing && s && s.phase === "act" && s.toAct === ME;
const move = m => { if (!myTurn()) return; play(ME, m); loop(); };
const DO = {
  resume, lobby() { if (dialog.open) dialog.close(); lobby(); }, help, close: () => dialog.close(),
  again() { dialog.close(); start(); },
  fold: () => { if (myTurn() && !legal(s, ME).check) move({ type: "fold" }); },
  call: () => move({ type: "call" }),
  raise: () => { if (myTurn() && legal(s, ME).raise) move({ type: "raise", to: raiseTo }); },
  next: () => { if (playing && s?.phase === "over") nextHand(); },
  skip() { skipping = true; wake?.(); },
  sound(b) { store.sound = !store.sound; save(); b.innerHTML = ICON.sound(); b.setAttribute("aria-pressed", store.sound); sfx.turn(); },
};
document.addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b) DO[b.dataset.do](b); });
app.addEventListener("change", e => { if (e.target.name in store) { store[e.target.name] = e.target.value; save(); if (e.target.name === "char") $("#who").textContent = CHARS[store.char].name; } });
app.addEventListener("submit", e => { e.preventDefault(); start(); });
dialog.addEventListener("cancel", e => { if (!s) e.preventDefault(); }); // the result needs a choice
document.addEventListener("keydown", e => {
  if (!playing || dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat && !e.key.startsWith("Arrow")) return;
  const k = e.key.toLowerCase(), slider = $("#raise");
  if (k === "f") DO.fold(); else if (k === "c") DO.call(); else if (k === "r") DO.raise();
  else if (k === " " && !e.target.closest("button")) DO.next();
  else if (slider && e.target !== slider && (k === "arrowleft" || k === "arrowright")) { slider.value = Math.max(+slider.min, Math.min(+slider.max, raiseTo + (k === "arrowleft" ? -1 : 1) * s.bb)); slider.oninput(); }
  else return;
  e.preventDefault();
});
lobby();
}
