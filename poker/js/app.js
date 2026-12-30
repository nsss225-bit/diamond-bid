/* Screens, pacing, sound and saving. The rules live in engine.js and the opponents in bots.js. */
{
const ME = 0, KEY = "diamond-poker.v1";
const $ = s => document.querySelector(s);
const app = $("#app"), dialog = $("#dialog"), live = $("#live");
const fmt = n => n.toLocaleString("en-US");
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- Saved choices, record and the match in progress ---------- */
const store = { sound: true, char: "unicorn", rivals: 5, level: "normal", played: 0, wins: 0, biggest: 0, match: null, me: null };
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { /* storage blocked: play without saving */ }
if (!CHARS[store.char]) store.char = "unicorn";
const me = store.me = { ...PROGRESS.fresh(), ...store.me }; // chips, level, goals: see progress.js
const today = () => PROGRESS.dayKey();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* same */ } };

let s = store.match;     // the match, or null
let playing = false;     // the table is on screen
let run = 0;             // bumped to cancel whatever the table is waiting for
let raiseTo = 0;         // total bet chosen on the slider
let drawn = { hand: 0, board: 0, open: false }; // what has already been animated

/* ---------- Sound ---------- */
const opened = Date.now();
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
const coins = n => `<span class="coins"><i class="chip"></i>${fmt(n)}</span>`;
const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
const nth = n => ["", "1st", "2nd", "3rd", "4th", "5th", "6th"][n];
/** A hand's name inside a sentence: "a straight, six high", "two pair, kings and fives". */
const inWords = t => (/^(Pair|Straight|Flush|Full|Royal)/.test(t) ? "a " : "") + t[0].toLowerCase() + t.slice(1);

/* ---------- Lobby ---------- */
const radios = (name, opts) => `<div class="pick">${opts.map(([v, label]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${String(store[name]) === String(v) ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>`;
const LEVEL_WORDS = { easy: "Easy", normal: "Normal", hard: "Hard" };
function levelHTML() {
  const L = PROGRESS.levelOf(me.xp);
  return `<div class="level"><b>Level ${L.level}</b><span class="bar"><i style="width:${100 * L.have / L.need}%"></i></span></div>`;
}
function giftHTML() {
  const ready = PROGRESS.giftReady(me, today()), n = PROGRESS.GIFTS.length, at = me.gift.n % n, done = ready ? at : at || n;
  return `<section class="gift"><div><h2>${ready ? "Your daily chips are here" : "Daily chips collected"}</h2>
      <p>${ready ? "Miss a day and you keep your place." : `Next time: ${fmt(PROGRESS.giftSize(me))}, tomorrow or whenever you're back.`}</p></div>
    ${ready ? `<button class="btn main" data-do="gift">Take ${fmt(PROGRESS.giftSize(me))}</button>` : ""}
    <ol>${PROGRESS.GIFTS.map((g, k) => `<li class="${k < done ? "got" : k === at && ready ? "now" : ""}">${fmt(g)}</li>`).join("")}</ol></section>`;
}
function goalsHTML() {
  PROGRESS.newDay(me, today());
  return `<section><h2>Today's goals</h2><ul class="goals">${me.goals.list.map(g => { const d = PROGRESS.GOAL[g.id]; return `<li class="${g.done ? "done" : ""}"><span>${d.text}</span><b>${g.done ? "Done" : "+" + fmt(d.pay)}</b><span class="bar"><i style="width:${100 * g.n / d.need}%"></i></span><small>${g.n} of ${d.need}</small></li>`; }).join("")}</ul></section>`;
}
const ORDER = [8, 7, 6, 5, 4, 3, 2, 1, 0];
function handsHTML() {
  return `<section><h2>Hands you've won with</h2><p>${me.hands.filter(Boolean).length} of 9 collected${store.played ? `. ${fmt(store.wins)} won of ${fmt(store.played)} ${store.played === 1 ? "game" : "games"}, biggest pot ${fmt(store.biggest)}` : ""}.</p><ul class="hands">${ORDER.map(c => { const [cards, n] = EXAMPLES[8 - c]; return `<li class="${me.hands[c] ? "" : "locked"}"><span>${cards.split(" ").map((x, j) => cardHTML(cardOf(x), j < n ? "" : "dim")).join("")}</span><b>${HAND_NAMES[c]}</b><small>${me.hands[c] ? `${fmt(me.hands[c])} won` : "Not yet"}</small></li>`; }).join("")}</ul></section>`;
}
function looksHTML() {
  const lv = PROGRESS.levelOf(me.xp).level;
  const row = (kind, title) => `<fieldset><legend>${title}</legend><div class="looks">${PROGRESS.LOOKS.filter(l => l.kind === kind).map(l => `<label><input type="radio" name="${kind}" id="${kind}-${l.id}" value="${l.id}" ${me[kind] === l.id ? "checked" : ""} ${l.at > lv ? "disabled" : ""}><span class="swatch ${kind === "back" ? "deck" : ""}" style="--a:${l.css[0]};--b:${l.css[1]}"></span><small>${l.at > lv ? `Level ${l.at}` : l.name}</small></label>`).join("")}</div></fieldset>`;
  return `<section class="style"><h2 class="sr">Style</h2>${row("felt", "Table")}${row("back", "Card backs")}
    <fieldset><legend>Play as <span id="who">${CHARS[store.char].name}</span></legend><div class="people">${Object.keys(CHARS).map(id => `<label><input type="radio" name="char" id="char-${id}" value="${id}" aria-label="${CHARS[id].name}" ${store.char === id ? "checked" : ""}>${faceHTML(id)}</label>`).join("")}</div></fieldset></section>`;
}
function roomsHTML() {
  return `<fieldset><legend class="sr">Room</legend><div class="rooms">${PROGRESS.ROOMS.map((q, k) => {
    const open = PROGRESS.isOpen(me, q.id), short = me.chips < q.buyIn;
    const about = !open ? `Opens when you win in the ${PROGRESS.ROOMS[k - 1].name.toLowerCase()}` : !q.buyIn ? "Free, no prize" : `${LEVEL_WORDS[q.level]} opponents, <span data-prize="${q.buyIn}"></span> to the winner`;
    return `<label><input type="radio" name="room" id="room-${q.id}" value="${q.id}" ${me.room === q.id ? "checked" : ""} ${open && !short ? "" : "disabled"}><span><b>${q.name}</b><small>${about}</small><em>${q.buyIn ? fmt(q.buyIn) : "Free"}</em></span></label>`;
  }).join("")}</div></fieldset>`;
}
/* The lobby is four tabs under one purse bar. Play holds only the next game; choosing a table has its own sheet. */
const TABS = [
  ["play", "Play", `<rect x="4" y="5" width="10" height="14" rx="2"/><path d="M14 7l4.6 1.3a2 2 0 0 1 1.3 2.4l-2.2 8a2 2 0 0 1-2.4 1.4"/>`],
  ["rewards", "Rewards", `<path d="M4 12v8h16v-8M3 8h18v4H3zM12 8v12M12 8C9 8 7 7 7 5.3S10 3 12 8c2-5 5-4.4 5-2.7S15 8 12 8"/>`],
  ["hands", "Hands", `<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 20h8"/>`],
  ["style", "Style", `<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>`],
];
const PANEL = {
  play: () => `<div class="hero">
      <div class="fan">${[8, 9, 10, 11, 12].map((r, i) => cardHTML(r + 13, "", `--k:${i - 2}`)).join("")}</div>
      <h1>Diamond Poker</h1>${toppedUp ? `<p>You were short, so the house topped you up to ${fmt(PROGRESS.TOP_UP)}.</p>` : ""}</div>
    <div class="next">${s ? `<button class="btn main" data-do="resume">Continue hand ${s.handNo}</button><button class="btn" data-do="table">New game</button>`
      : `<button class="table" data-do="table" aria-label="Change table"><span><b>${PROGRESS.roomOf(me.room).name}</b><small>${tableLine()}</small></span><em>Change</em></button><button class="btn main" data-do="deal">${dealWords()}</button>`}
      ${store.played || s ? "" : `<button class="link" data-do="help">New to poker? Learn how to play</button>`}</div>`,
  rewards: () => giftHTML() + goalsHTML(),
  hands: handsHTML,
  style: looksHTML,
};
let tab = "play", toppedUp = false;
const tableLine = () => { const q = PROGRESS.roomOf(me.room), n = +store.rivals; return `${n} ${LEVEL_WORDS[q.level || store.level].toLowerCase()} ${n === 1 ? "opponent" : "opponents"}, ${q.buyIn ? `win ${fmt(PROGRESS.prize(q.buyIn, n + 1, 1))}` : "no prize"}`; };
const dealWords = () => { const q = PROGRESS.roomOf(me.room); return `Deal me in${q.buyIn ? ` for ${fmt(q.buyIn)}` : ""}`; };
function lobby() {
  run++; playing = false; tab = "play";
  toppedUp = !s && PROGRESS.topUp(me);
  if (!PROGRESS.isOpen(me, me.room) || me.chips < PROGRESS.roomOf(me.room).buyIn) me.room = PROGRESS.ROOMS.filter(q => PROGRESS.isOpen(me, q.id) && q.buyIn <= me.chips).pop().id;
  app.innerHTML = `<div class="lobby"><div class="purse"></div><main id="panel"></main><nav aria-label="Lobby"></nav></div>`;
  drawLobby(); save();
}
function drawLobby() {
  $(".purse").innerHTML = faceHTML(store.char) + levelHTML() + coins(me.chips);
  $("#panel").className = "on-" + tab; $("#panel").innerHTML = PANEL[tab]();
  const gift = PROGRESS.giftReady(me, today());
  $("nav").innerHTML = TABS.map(([id, name, icon]) => `<button data-do="tab" data-tab="${id}" id="tab-${id}" ${id === tab ? `aria-current="page"` : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}${id === "rewards" && gift ? `<i class="dot"></i><span class="sr">, daily chips ready</span>` : ""}</button>`).join("");
}
function tableSheet() {
  openDialog(`<div class="head"><h2 id="dialog-title" tabindex="-1" autofocus>Choose a table</h2><button class="round" data-do="close" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    ${roomsHTML()}
    <fieldset><legend>Opponents</legend>${radios("rivals", [[1, "1"], [3, "3"], [5, "5"]])}</fieldset>
    <fieldset id="how-hard"><legend>Difficulty</legend>${radios("level", [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]])}</fieldset>
    <div class="foot">${s ? `<p>This gives up your current game${s.buyIn ? ` and its ${fmt(s.buyIn)} buy-in` : ""}.</p>` : ""}<button class="btn main" data-do="deal" id="deal"></button></div>`, "sheet");
  tableChanged();
}
function tableChanged() {
  if (!$("#deal")) return;
  $("#how-hard").hidden = PROGRESS.roomOf(me.room).level !== null;
  $("#deal").textContent = dealWords();
  document.querySelectorAll("[data-prize]").forEach(e => { e.textContent = fmt(PROGRESS.prize(+e.dataset.prize, +store.rivals + 1, 1)); });
}
function dress() {
  const look = (kind, first) => PROGRESS.LOOKS.find(l => l.id === me[kind]) || PROGRESS.LOOKS.find(l => l.id === first), f = look("felt", "baize"), b = look("back", "oxblood"), st = document.documentElement.style;
  st.setProperty("--felt", f.css[0]); st.setProperty("--felt-deep", f.css[1]); st.setProperty("--back", b.css[0]); st.setProperty("--back-line", b.css[1]);
}
function start() {
  if (dialog.open) dialog.close();
  if (!PROGRESS.payIn(me, me.room)) return lobby();
  const others = Object.keys(CHARS).filter(id => id !== store.char).sort(() => Math.random() - .5).slice(0, +store.rivals), q = PROGRESS.roomOf(me.room);
  s = newMatch([{ name: "You", char: store.char }, ...others.map(id => ({ name: CHARS[id].name, char: id, bot: true, style: CHARS[id].style }))]);
  s.level = q.level || store.level; s.room = q.id; s.buyIn = q.buyIn; s.gain = 0;
  newHand(s);
  resume();
}
/* ---------- Notices ---------- */
function toast(html) {
  const e = document.createElement("p"); e.innerHTML = html; $("#toasts").append(e);
  setTimeout(() => e.remove(), 4200);
}
const noticeHTML = n => n.kind === "goal" ? `<b>Goal done</b> ${n.text} ${coins(n.pay)}`
  : n.kind === "first" ? `<b>New in your collection</b> ${HAND_NAMES[n.cat]}`
  : `<b>Level ${n.level}</b> ${n.looks.length ? `You opened ${list(n.looks.map(l => `${l.name} ${l.kind === "felt" ? "table" : "card backs"}`))}` : ""}`;
function flyChips() {
  const stage = $(".stage"), from = $(".pot"), a = from?.getBoundingClientRect(); if (!a) return;
  const z = stage.getBoundingClientRect();
  document.querySelectorAll(".seat.won .face").forEach(f => {
    const b = f.getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2;
    for (let k = 0; k < 9; k++) {
      const c = document.createElement("i"); c.className = "chip fly " + ["", "mid", "high"][k % 3];
      c.style.cssText = `left:${x - z.left - 8 + (k % 3 - 1) * 12}px;top:${y - z.top - 8}px;--dx:${b.left + b.width / 2 - x}px;--dy:${b.top + b.height / 2 - y}px;animation-delay:${k * 45}ms`;
      stage.append(c);
    }
  });
}

function resume() {
  if (dialog.open) dialog.close();
  playing = true; drawn = { hand: 0, board: 0, open: false };
  store.match = s; save();
  $("#toasts").innerHTML = "";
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
  $("#hand-no").textContent = `${s.buyIn ? PROGRESS.roomOf(s.room).name + ", hand" : "Hand"} ${s.handNo}`;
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
  // Side pots that went to the same winners read as one.
  const pots = [];
  for (const pot of r.pots) { const same = pots.find(q => String(q.winners) === String(pot.winners)); if (same) same.amount += pot.amount; else pots.push({ ...pot }); }
  pots.forEach((pot, k) => {
    const w = pot.winners, one = w.length === 1, verb = one && w[0] !== ME ? "wins" : "win";
    const which = pots.length === 1 ? "" : k ? " from a side pot" : " from the main pot";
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
  let notices = [];
  if (s.counted !== s.handNo) { s.counted = s.handNo; notices = PROGRESS.countHand(me, PROGRESS.handEvent(s, ME), today()); }
  save(); drawTable(); drawWaiting(); flyChips();
  notices.forEach(n => toast(noticeHTML(n)));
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
  const end = PROGRESS.endGame(me, { room: s.room, buyIn: s.buyIn || 0, players: total, place: p.place }), wasPaid = s.buyIn > 0;
  s = store.match = null;
  const q = PROGRESS.roomOf(me.room), again = me.chips >= q.buyIn; save();
  const news = [
    end.opened && `<b>${end.opened.name}</b> is open. Buy-in ${fmt(end.opened.buyIn)}.`,
    ...end.notices.map(noticeHTML),
    end.topped && `The house topped you up to ${fmt(PROGRESS.TOP_UP)} chips.`,
    Date.now() - opened > 36e5 && "You've been playing for over an hour. Everything is saved if you'd like a break.",
  ].filter(Boolean);
  openDialog(`<div class="end">${faceHTML(won ? p.char : champ.char)}<div><h2 id="dialog-title">${won ? "You took every chip" : `You finished ${nth(p.place)}`}</h2>
    <p>${won ? `Won in ${hands} hands against ${total - 1} ${total === 2 ? "opponent" : "opponents"}.` : `Out of ${total}, after ${hands} hands. ${esc(champ.name)} has the most chips.`}</p></div></div>
    <div class="tally">${wasPaid ? `<p><span>Prize</span><b>${fmt(end.won)}</b></p>` : ""}<p><span>Your chips</span>${coins(me.chips)}</p>${levelHTML()}</div>
    ${news.length ? `<ul class="news">${news.map(n => `<li>${n}</li>`).join("")}</ul>` : ""}
    <div class="go">${again ? `<button class="btn main" data-do="again">Play again${q.buyIn ? ` for ${fmt(q.buyIn)}` : ""}</button>` : ""}<button class="btn ${again ? "" : "main"}" data-do="lobby">Back to the lobby</button></div>`, "result");
  if (won) confetti();
}

function confetti() {
  const box = document.createElement("div"); box.className = "confetti";
  box.innerHTML = Array.from({ length: 60 }, (_, k) => `<i style="left:${Math.random() * 100}%;--c:${["#d9ab4f", "#f3ede0", "#c42a3c", "#1b5a4a"][k % 4]};--r:${Math.random() * 720 - 360}deg;animation-delay:${Math.random() * .7}s"></i>`).join("");
  dialog.append(box); sfx.win(); setTimeout(() => box.remove(), 4000);
}

/* ---------- Dialogs ---------- */
function openDialog(html, cls = "") { dialog.className = cls; dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); }
const cardOf = x => RANKS.indexOf(x[0]) + 13 * SUIT_IDS.indexOf(x[1]);
const EXAMPLES = [["As Ks Qs Js Ts", 5], ["9h 9d 9c 9s 4d", 4], ["Kh Kd Kc 5s 5d", 5], ["Ah Jh 8h 6h 2h", 5], ["8c 7d 6s 5h 4c", 5], ["7h 7d 7c Ks 2d", 3], ["Jh Jd 4c 4s 9d", 4], ["Th Td As 6c 3h", 2], ["Ah Qd 9c 5s 3h", 1]];
function help() {
  const name = k => ["Straight flush", ...HAND_NAMES.slice(0, 8).reverse()][k];
  openDialog(`<h2 id="dialog-title" tabindex="-1" autofocus>How to play</h2>
    <p style="margin-top:12px">You get two cards of your own. Five more are dealt face up for everyone: three, then one, then one. Make the best five-card hand from all seven, or bet well enough that everybody else folds.</p>
    <p>There is a round of betting before and after each deal. <b>Check</b> passes, <b>call</b> matches the bet, <b>raise</b> makes it bigger and <b>fold</b> gives up the hand.</p>
    <p>The two players after the dealer button (D) pay the blinds, which go up every ${HANDS_PER_LEVEL} hands. Lose all your chips and you're out.</p>
    <h3>Hands, best first</h3>
    <ol class="ranks">${EXAMPLES.map(([t, n], k) => `<li>${name(k)}<span>${t.split(" ").map((x, j) => cardHTML(cardOf(x), j < n ? "" : "dim")).join("")}</span></li>`).join("")}</ol>
    <p class="keys" style="margin-top:16px"><kbd>F</kbd> fold, <kbd>C</kbd> check or call, <kbd>R</kbd> raise, <kbd>←</kbd> <kbd>→</kbd> raise size, <kbd>Space</kbd> next hand</p>
    <div class="go"><button class="btn main" data-do="close">Got it</button></div>`);
}

/* ---------- Input ---------- */
const myTurn = () => playing && s && s.phase === "act" && s.toAct === ME;
const move = m => { if (!myTurn()) return; play(ME, m); loop(); };
const DO = {
  resume, lobby() { if (dialog.open) dialog.close(); lobby(); }, help, close: () => dialog.close(),
  again() { dialog.close(); start(); },
  deal: start, table: tableSheet, tab(b) { tab = b.dataset.tab; drawLobby(); $("#tab-" + tab).focus({ preventScroll: true }); $("#panel").scrollTop = 0; },
  gift() { const n = PROGRESS.takeGift(me, today()); if (!n) return; save(); sfx.chips(); sfx.win(); drawLobby(); live.textContent = `${n} chips added. You have ${me.chips}.`; },
  fold: () => { if (myTurn() && !legal(s, ME).check) move({ type: "fold" }); },
  call: () => move({ type: "call" }),
  raise: () => { if (myTurn() && legal(s, ME).raise) move({ type: "raise", to: raiseTo }); },
  next: () => { if (playing && s?.phase === "over") nextHand(); },
  skip() { skipping = true; wake?.(); },
  sound(b) { store.sound = !store.sound; save(); b.innerHTML = ICON.sound(); b.setAttribute("aria-pressed", store.sound); sfx.turn(); },
};
document.addEventListener("click", e => { const b = e.target.closest("[data-do]"); if (b) DO[b.dataset.do](b); });
document.addEventListener("change", e => {
  const { name, value } = e.target;
  if (["char", "rivals", "level"].includes(name)) store[name] = value; else if (["room", "felt", "back"].includes(name)) me[name] = value; else return;
  save(); dress(); tableChanged();
  if (name === "char") { $("#who").textContent = CHARS[value].name; $(".purse .face").outerHTML = faceHTML(value); }
});
dialog.addEventListener("close", () => { if (!playing && dialog.className === "sheet") drawLobby(); }); // show the table just chosen
dialog.addEventListener("cancel", e => { if (dialog.className === "result") e.preventDefault(); }); // the result needs a choice
document.addEventListener("keydown", e => {
  if (!playing || dialog.open || e.ctrlKey || e.metaKey || e.altKey || e.repeat && !e.key.startsWith("Arrow")) return;
  const k = e.key.toLowerCase(), slider = $("#raise");
  if (k === "f") DO.fold(); else if (k === "c") DO.call(); else if (k === "r") DO.raise();
  else if (k === " " && !e.target.closest("button")) DO.next();
  else if (slider && e.target !== slider && (k === "arrowleft" || k === "arrowright")) { slider.value = Math.max(+slider.min, Math.min(+slider.max, raiseTo + (k === "arrowleft" ? -1 : 1) * s.bb)); slider.oninput(); }
  else return;
  e.preventDefault();
});
dress(); lobby();
}
