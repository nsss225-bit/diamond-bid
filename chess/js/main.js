import { Chess } from "../lib/chess.js";
import { Board } from "./board.js";
import { PIECES } from "./pieces.js";
import { avatar, YOU } from "./avatars.js";
import { BOTS, botById } from "./bots.js";
import { botMove } from "./brain.js";
import { browserEngine } from "./engine.js";
import { evaluate, ANALYSIS, DEEP, reviewGame, ratingFrom, winOf, VALUE } from "./review.js";
import { KINDS, explain, evalText, opening, setOpenings, sanOf, ltr } from "./coach.js";
import { due, mastered, fromReview, addPuzzles, grade, daysUntil } from "./train.js";
import { play as ping, sound } from "./sound.js";
import { battle, stopBattle, preload, duelReady } from "./duel3d.js";
import { calm } from "./fighters.js";
import { Field } from "./board3d.js";
import { LIMIT, after, toFen, reach } from "./premove.js";
import { splitPgn, readPgn } from "./pgn.js";
import { me, save, saveSettings, live, connect, deepStore, removeGame } from "./store.js";

const $ = id => document.getElementById(id), COACH = botById("huda");
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pick = { bot: "reem", color: "w", tc: "0", ...(me.set.pick || {}) };
const TIMES = { 0: ["بدون", null], "10": ["10 د", [600, 0]], "5+3": ["5+3", [300, 3]], "3": ["3 د", [180, 0]] };
const COLORS = { w: ["أبيض", "wk"], r: ["عشوائي", null], b: ["أسود", "bk"] };
const RESULT = { 1: ["فوز", "res1"], 0: ["خسارة", "res0"], 0.5: ["تعادل", "res5"] };
const REASON = { mate: "كش ملك", resign: "انسحاب", time: "انتهاء الوقت", stale: "الملك مخنوق (بات)", rep: "تكرار الموقف 3 مرات", fifty: "قاعدة الخمسين نقلة", material: "ما بقى قطع تكفي للكش", agreed: "باتفاق الطرفين" };
sound.on = me.set.sound;

// The other side of a game: one of the bots, or a player from an imported game.
const GUEST = { skin: "#c99a74", hair: "#3b3b44", style: "short", cloth: "#6b7f86", bg: "#c3d2d2" };
const foeOf = g => g.ext ? { name: esc(g.foe || "الخصم"), rating: g.foeElo, look: GUEST } : botById(g.bot);
const outcome = g => g.result === null ? "بدون نتيجة" : RESULT[g.result][0];

// ---------- engine ----------
let engine = null, engineOk = null;
const evals = new Map();
function bootEngine() {
  engine = browserEngine();
  engineOk = Promise.race([engine.ready.then(() => true, () => false), new Promise(r => setTimeout(r, 90000, false))]);
}
bootEngine();
// Each position is analysed once; the game in progress is analysed quietly while you think, so the review opens fast.
function evalOf(fen, prio = 1, how = ANALYSIS) {
  const key = how.go + fen;
  if (!evals.has(key)) {
    const p = evaluate(engine, fen, prio, how);
    evals.set(key, p);
    p.then(r => { if (!r || !r.lines.length) evals.delete(key); });
  }
  return evals.get(key);
}
const stopDeep = () => engine.cancel(j => j.go === DEEP.go);
fetch(new URL("../lib/openings.txt", import.meta.url)).then(r => r.ok ? r.text() : "").then(t => { if (t) { setOpenings(t); showOpening(); } }).catch(() => {});

// ---------- dialog ----------
const dlg = $("dlg");
let dlgClose = null;
function ask(html, { close = null, pick: also = null } = {}) {
  dlg.innerHTML = html; dlgClose = close;
  if (!dlg.open) dlg.showModal();
  return new Promise(r => { dlg.onclick = e => { if (also) also(e); const b = e.target.closest("[data-v]"); if (b) { dlgClose = null; dlg.close(); r(b.dataset.v); } else if (e.target === dlg && close !== null) dlg.close(); }; dlg.onclose = () => { if (dlg.open) return; /* late event from the dialog before this one */ if (dlgClose !== null) r(dlgClose); }; dlg.oncancel = e => { if (close === null) e.preventDefault(); }; });
}

// ---------- home ----------
const seg = (el, opts, key, draw) => {
  el.innerHTML = Object.keys(opts).map(k => `<button role="radio" data-k="${k}">${draw(opts[k])}</button>`).join("");
  const mark = () => [...el.children].forEach(b => b.setAttribute("aria-checked", b.dataset.k === pick[key]));
  el.onclick = e => { const b = e.target.closest("button"); if (b) { pick[key] = b.dataset.k; mark(); keepPick(); } };
  mark();
};
const keepPick = () => { me.set.pick = { ...pick }; saveSettings(); };
function hero(scroll) {
  const b = botById(pick.bot);
  $("hero").style.setProperty("--b", b.look.bg);
  $("hero").style.color = b.id === "saqr" ? "#f3f7f1" : "";
  $("heroSay").style.color = "#1d1a1c";
  $("heroArt").innerHTML = avatar(b.look); $("heroSay").textContent = b.say.hi; $("heroName").textContent = b.name; $("heroTag").textContent = `${b.tag}. تقييمه ${b.rating}`;
  [...$("bots").children].forEach(x => { const on = x.dataset.b === b.id; x.setAttribute("aria-checked", on); if (on && scroll) x.scrollIntoView({ block: "nearest", inline: "center" }); });
}
const chip = () => { $("meBtn").textContent = me.rating ? `${me.name || "أنت"} ${me.rating}` : "لاعب جديد"; };
function home() {
  $("grade").innerHTML = "";
  stopBattle(); field.skip(); endSim();
  stopClock(); R = P = null; stopDeep();
  $("home").hidden = false; $("play").hidden = true; $("opn").textContent = "";
  $("resume").hidden = !(G && !G.over);
  chip();
  const gs = me.games, rated = gs.filter(g => g.after != null).slice().reverse();
  const own = gs.filter(g => !g.ext && !g.start), won = own.filter(g => g.result === 1).length;
  let chart = "";
  if (rated.length > 1) {
    const v = [rated[0].before, ...rated.map(g => g.after)], lo = Math.min(...v) - 20, hi = Math.max(...v) + 20;
    const pts = v.map((y, i) => `${(i / (v.length - 1) * 296 + 2).toFixed(1)},${(86 - (y - lo) / (hi - lo) * 80).toFixed(1)}`).join(" ");
    chart = `<svg viewBox="0 0 300 90" preserveAspectRatio="none" role="img" aria-label="تطور تقييمك من ${v[0]} إلى ${v.at(-1)}"><polyline points="${pts}" fill="none" stroke="#ff7a59" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  $("rateBox").innerHTML = me.rating ? `<b>${me.rating}</b><p>تقييمك الحالي. المباريات: ${own.length}، والفوز: ${won}.</p>${chart}` : `<p class="empty">أول ما تبدأ نسألك عن مستواك، ونعطيك تقييم يتغيّر مع كل مباراة.</p>`;
  trainCard();
  $("games").innerHTML = gs.length ? gs.map(g => {
    const b = foeOf(g), n = Math.ceil(g.moves.split(" ").length / 2), d = g.after != null ? g.after - g.before : null;
    return `<div class="game"><button data-g="${Number(g.id)}"><span class="av" style="background:${b.look.bg}">${avatar(b.look)}</span><span><bdi>${b.name}</bdi> <small>${g.ext ? "مستوردة" : g.start ? "من موقف" : esc(REASON[g.reason] || "")}، ${n} نقلة، ${new Date(g.id).toLocaleDateString("ar-u-nu-latn", { day: "numeric", month: "long" })}</small></span><span>${g.acc ? `<small>الدقة</small>${Number(g.acc).toFixed(1)}` : `<small>راجعها</small>`}</span><em class="${g.result === null ? "res5" : RESULT[g.result][1]}">${g.result === null ? "" : outcome(g)}${d === null ? "" : ` <bdi dir="ltr">${d >= 0 ? "+" : ""}${d}</bdi>`}</em></button><button class="del" data-del="${Number(g.id)}" aria-label="احذف المباراة ضد ${b.name}"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>`;
  }).join("") : `<p class="empty">ما لعبت ولا مباراة بعد. كل مباراة تلعبها تنحفظ هنا، وتقدر تراجعها متى ما تبي.</p>`;
}
$("games").onclick = async e => {
  const x = e.target.closest("[data-del]");
  if (x) {
    const id = +x.dataset.del, n = me.puz.filter(p => p.g === id).length;
    if (await ask(`<h2>تحذف المباراة؟</h2><p>تنحذف من سجلك${n ? ` مع الألغاز اللي طلعت منها (${n})` : ""}، وما ترجع. تقييمك ما يتغيّر.</p><button class="cta" data-v="">لا، خلّها</button><button class="ghost" data-v="y">احذفها</button>`, { close: "" }) === "y") { removeGame(id); home(); }
    return;
  } const b = e.target.closest("[data-g]"); if (b) review(me.games.find(g => g.id === +b.dataset.g)); };
$("bots").innerHTML = BOTS.map(b => `<button role="radio" data-b="${b.id}"><i style="background:${b.look.bg}">${avatar(b.look)}</i>${b.name}<small>${b.rating}</small></button>`).join("");
$("bots").onclick = e => { const b = e.target.closest("button"); if (b) { pick.bot = b.dataset.b; keepPick(); hero(); } };
for (const g of [$("bots"), $("colorSeg"), $("timeSeg")]) g.addEventListener("keydown", e => {
  const d = { ArrowLeft: 1, ArrowDown: 1, ArrowRight: -1, ArrowUp: -1 }[e.key], a = [...g.children], i = a.indexOf(document.activeElement);
  if (d && i >= 0) { e.preventDefault(); const n = a[(i + d + a.length) % a.length]; n.focus(); n.click(); }
});
seg($("colorSeg"), COLORS, "color", ([t, p]) => (p ? PIECES[p] : "") + t);
seg($("timeSeg"), TIMES, "tc", ([t]) => t);

// ---------- game ----------
let duel = Promise.resolve(); // the capture scene now on the board
let Q = []; // moves queued while the bot thinks: {from, to}
let G = null, R = null, P = null, view = null, ticker = null, token = 0;
const board = new Board($("board"), {
  targets: sq => {
    if (P) return P.done ? [] : new Chess(P.cur.fen).moves({ square: sq, verbose: true }).map(m => m.to);
    if (R) return R.retry ? new Chess(R.retry.before).moves({ square: sq, verbose: true }).map(m => m.to) : [];
    if (!G || G.over || G.sim || view !== null) return [];
    if (G.ch.turn() !== G.color) {
      if (!me.set.pre) return [];
      const m = after(G.ch.fen(), Q); return m[sq] && m[sq][0] === G.color ? reach(m, sq) : [];
    }
    return G.ch.moves({ square: sq, verbose: true }).map(m => m.to);
  },
  onClear: () => { if (Q.length && !R && !P) ACT.unpre(); },
  onMove: async (from, to) => {
    if (!P && !R && G.ch.turn() !== G.color) {
      if (Q.length < LIMIT) { Q.push({ from, to }); ping("pre"); } else G.hint = `وصلت الحد: ${LIMIT} نقلات مسبقة.`;
      drawGame(); return;
    }
    const fen = P ? P.cur.fen : R ? R.retry.before : G.ch.fen(), opts = new Chess(fen).moves({ square: from, verbose: true }).filter(m => m.to === to);
    let lan = opts[0].lan;
    if (opts.length > 1) {
      const c = opts[0].color, v = await ask(`<h2>ترقية البيدق</h2><div class="promo">${["q", "r", "b", "n"].map(p => `<button data-v="${p}" aria-label="${{ q: "وزير", r: "قلعة", b: "فيل", n: "حصان" }[p]}">${PIECES[c + p]}</button>`).join("")}</div>`, { close: "" });
      if (!v) { board.set(fen, { last: board.last, check: board.check }); return; }
      lan = from + to + v;
    }
    if (P) solvePuzzle(lan); else if (R) { if (R.retry) tryMove(lan); } else if (G && !G.over && G.ch.fen() === fen) userMove(lan);
  },
});
// Touching the board skips the fight, and the touch still counts.
board.el.addEventListener("pointerdown", () => { stopBattle(); field.skip(); }, true);
// The fighters mod: the board in 3D, in every mode of play. A simulation always shows it.
const field = new Field(board), in3d = () => !!(me.set.d3 || G && G.sim && !R && !P);
const mod = () => { const want = in3d(); if (!want && me.set.duel) preload(); return field.show(want); };
async function setMod(on) {
  me.set.d3 = on; saveSettings(); modCard(); if ($("play").hidden) return;
  if (on) $("bubble").textContent = "المقاتلين في الطريق…";
  if (!await mod() && on && me.set.d3) { me.set.d3 = false; saveSettings(); $("bubble").textContent = "متصفحك ما يقدر يعرض اللوحة ثلاثية الأبعاد."; return; }
  if (G && !R && !P) drawGame(true);
}
board.say = t => { $("live").textContent = t; };
const kingSq = ch => ch.isCheck() ? ch.findPiece({ type: "k", color: ch.turn() })[0] : null;

// A game still in progress must be finished or given up before another starts.
async function settleOld() {
  endSim();
  if (!G || G.over || G.ch.history().length < 2) return true;
  if (await ask(`<h2>عندك مباراة ما خلصت</h2><p>${G.rated ? "لو بدأت وحدة جديدة تنحسب عليك خسارة." : "لو بدأت وحدة جديدة تنتهي القديمة بانسحابك."}</p><button class="cta" data-v="">أكمل القديمة</button><button class="ghost" data-v="new">ابدأ جديدة</button>`, { close: "" }) !== "new") { openGame(); return false; }
  finish(0, "resign", true); return true;
}
// Play on from any position of a reviewed game, against any bot, without touching the rating.
async function playFrom(fen, side) {
  const stm = fen.split(" ")[1];
  const v = await ask(`<h2>كمّل من هنا</h2><p>الدور على ${stm === "w" ? "الأبيض" : "الأسود"}. ما تنحسب في تقييمك.</p><div class="seg sides" role="radiogroup" aria-label="لونك">${["w", "b"].map(c => `<button role="radio" data-side="${c}" aria-checked="${c === side}">${PIECES[c + "k"]}${c === "w" ? "أنا الأبيض" : "أنا الأسود"}</button>`).join("")}</div><div class="foes">${BOTS.map(b => `<button data-v="${b.id}"><span class="av" style="background:${b.look.bg}">${avatar(b.look)}</span>${b.name}<small>${b.rating}</small></button>`).join("")}</div><button class="ghost" data-v="">إلغاء</button>`, { close: "", pick: e => {
    const b = e.target.closest("[data-side]"); if (!b) return;
    side = b.dataset.side; dlg.querySelectorAll("[data-side]").forEach(x => x.setAttribute("aria-checked", x === b));
  } });
  if (!v || !await settleOld()) return;
  engine.cancel(); evals.clear();
  G = { id: Date.now(), bot: v, color: side, tc: null, clock: null, ch: new Chess(fen), start: fen, rated: false, over: false, say: "من هنا؟ تمام، نشوف وش بتسوي." };
  openGame();
}
async function newGame() {
  if (!me.rating) {
    const v = await ask(`<h2>وش مستواك؟</h2><p>نبدأ تقييمك منه، وبعدها يتغيّر حسب نتائجك.</p><label>اسمك <input type="text" id="nm" maxlength="16" placeholder="اختياري" autocomplete="off"></label>${[[400, "توّي أتعلّم"], [800, "ألعب للتسلية"], [1200, "أعرف الخطط والفخاخ"], [1600, "لاعب متمرّس"]].map(([n, t]) => `<button class="ghost" data-v="${n}">${t} (${n})</button>`).join("")}`, { close: "" });
    if (!v) return;
    me.name = $("nm").value.trim(); me.rating = +v; save();
  }
  if (!await settleOld()) return;
  engine.cancel(); evals.clear();
  const tc = TIMES[pick.tc][1];
  G = { id: Date.now(), bot: pick.bot, color: pick.color === "r" ? (Math.random() < .5 ? "w" : "b") : pick.color, tc, clock: tc && { w: tc[0] * 1000, b: tc[0] * 1000 }, ch: new Chess(), rated: true, over: false, say: botById(pick.bot).say.hi };
  openGame();
}
function openGame() {
  $("grade").innerHTML = "";
  stopBattle(); R = P = null; field.speed = G.sim ? G.speed : 1; mod(); Q = []; stopDeep(); view = null; token++; $("play").classList.remove("intro"); $("nav").hidden = $("moves").hidden = $("report").hidden = false;
  $("home").hidden = true; $("play").hidden = false; $("side").className = "";
  $("report").innerHTML = ""; $("graphBox").hidden = true;
  board.el.classList.remove("graded"); board.arrows([]);
  board.orient(G.color === "b"); $("table").style.flexDirection = ""; chip();
  drawGame(true); startClock(); scrollTo(0, 0); keep();
  if (G.sim || G.ch.turn() !== G.color) botTurn(); else evalOf(G.ch.fen());
}
const keep = () => (!G || !G.sim) && live.set(G && !G.over ? { id: G.id, bot: G.bot, color: G.color, tc: G.tc, clock: G.clock, rated: G.rated, start: G.start, moves: G.ch.history().join(" ") } : null);

function who(el, isMe, ch, color, extra) {
  const g = R ? R.game : G, b = !R && g.sim ? botById(g.sim[color]) : foeOf(g);
  if (!R && g.sim) isMe = false;
  // Pieces this side has taken, and by how many points it leads.
  const n = {}; for (const r of ch.board()) for (const p of r) if (p) n[p.color + p.type] = (n[p.color + p.type] || 0) + 1;
  const foe = color === "w" ? "b" : "w", full = { q: 1, r: 2, b: 2, n: 2, p: 8 };
  let got = "", lead = 0;
  for (const t in full) { got += PIECES[foe + t].repeat(Math.max(0, full[t] - (n[foe + t] || 0))); lead += VALUE[t] * ((n[color + t] || 0) - (n[foe + t] || 0)); }
  const rating = isMe ? (g.ext ? g.myElo : R ? g.before : me.rating) : b.rating;
  el.innerHTML = `<span class="av" style="background:${isMe ? YOU.bg : b.look.bg}">${avatar(isMe ? YOU : b.look)}</span><div><b><bdi>${isMe ? esc(g.ext && g.mine || me.name || "أنت") : b.name}</bdi></b><small>${rating ?? ""}</small><span class="caps">${got ? `<span class="got">${got}</span>` : ""}${lead > 0 ? `<b dir="ltr">+${lead}</b>` : ""}</span></div>${extra || ""}`;
}
function drawGame(instant) {
  const h = G.ch.history({ verbose: true }), n = view === null ? h.length : view;
  let ch = G.ch;
  if (view !== null) { ch = new Chess(G.start); h.slice(0, n).forEach(m => ch.move(m.san)); }
  const m = h[n - 1];
  const queued = view === null && Q.length;
  board.set(queued ? toFen(after(ch.fen(), Q)) : ch.fen(), { last: m ? [m.from, m.to] : null, check: queued ? null : kingSq(ch), instant, keep: view === null, pre: queued ? Q.flatMap(q => [q.from, q.to]) : [] });
  const clk = c => G.clock ? `<span class="clock" data-c="${c}"></span>` : "", foe = G.color === "w" ? "b" : "w";
  who($("whoTop"), false, ch, foe, clk(foe)); who($("whoBot"), true, ch, G.color, clk(G.color));
  drawClock(); bar(ch.fen());
  drawMoves(h.map(m => m.san), n, me.set.bar ? G.kinds : null, G.start); markMove();
  const b = botById(G.sim ? G.talker : G.bot), thinking = !G.over && G.ch.turn() !== G.color;
  $("talk").querySelector(".face").innerHTML = avatar(b.look); $("talk").querySelector(".face").style.background = b.look.bg;
  $("bubble").textContent = G.hint || G.say;
  if (G.hint) $("bubble").innerHTML = G.hint;
  if (G.sim) $("acts").innerHTML = G.over ? `<button class="cta" data-a="review">راجع المباراة</button><button class="ghost" data-a="sim">محاكاة جديدة</button><button class="ghost" data-a="home">الرئيسية</button>`
    : `<button class="cta" data-a="pause">${G.paused ? "كمّل القتال" : "وقّف"}</button><button class="ghost" data-a="speed">السرعة ×${G.speed}</button><button class="ghost" data-a="flip">اقلب الرقعة</button><button class="ghost" data-a="sim">غيّر المقاتلين</button>`;
  else $("acts").innerHTML = G.over ? `<button class="cta" data-a="review">راجع المباراة</button><button class="ghost" data-a="again">مباراة جديدة</button><button class="ghost" data-a="home">الرئيسية</button>`
    : `${Q.length ? `<button class="ghost full" data-a="unpre">إلغاء النقلات المسبقة (${Q.length} من ${LIMIT})</button>` : ""}<button class="ghost" data-a="hint" ${thinking || view !== null ? "disabled" : ""}>تلميح</button><button class="ghost" data-a="undo" ${h.some(m => m.color === G.color) ? "" : "disabled"}>تراجع</button><button class="ghost" data-a="flip">اقلب الرقعة</button><button class="ghost" data-a="draw" ${h.length < 2 ? "disabled" : ""}>اعرض تعادل</button><button class="ghost" data-a="resign">انسحب</button><button class="ghost" data-a="mod">${me.set.d3 ? "لوحة عادية" : "لوحة 3D"}</button>`;
  showOpening();
}
function showOpening() {
  if (P) { $("opn").textContent = ""; return; }
  if (!G && !R) return;
  const o = R ? R.opn : G.start ? null : opening(G.ch.history({ verbose: true }).map(m => m.lan));
  $("opn").dir = o && o.name && !o.ar ? "ltr" : "rtl";
  $("opn").innerHTML = o && o.name && !$("play").hidden ? (o.ar ? o.ar + " " : "") + ltr(esc(o.name)) : "";
}
function drawMoves(sans, n, rows, start) {
  const f = start ? start.split(" ") : [], off = f[1] === "b" ? 1 : 0, first = +f[5] || 1; // a game may start from a set position
  let h = off ? `<span>${first}.</span><span>…</span>` : "";
  sans.forEach((s, i) => {
    if ((i + off) % 2 === 0) h += `<span>${(i + off) / 2 + first}.</span>`;
    const k = rows && rows[i] && KINDS[rows[i].kind];
    h += `<button data-i="${i + 1}" class="${i + 1 === n ? "on" : ""}">${k ? badge(rows[i].kind) : ""}${esc(s)}</button>`;
  });
  const el = $("moves"); el.innerHTML = h || `<span style="grid-column:1/-1" dir="rtl">النقلات تظهر هنا</span>`;
  const on = el.querySelector(".on");
  // Scroll only this list, never the page.
  if (on) { el.scrollTop = on.offsetTop - el.offsetTop - el.clientHeight / 2; el.scrollLeft = on.offsetLeft - el.offsetLeft - el.clientWidth / 2; }
}
const badge = k => `<span class="k" style="background:${KINDS[k].color}">${KINDS[k].sym}</span>`;

async function bar(fen) {
  const on = R ? true : me.set.bar; $("bar").hidden = !on; if (!on) return;
  const e = R && R.evals ? R.evals[R.retry ? R.retry.i : R.intro ? R.evals.length - 1 : R.at] : await evalOf(fen, 2), cur = shownFen(); if (!e || !e.lines.length || cur !== fen) return;
  const w = fen.split(" ")[1] === "w", l = e.lines[0], p = w ? winOf(l) : 100 - winOf(l);
  $("bar").classList.toggle("flip", board.flip);
  $("bar").firstElementChild.style.transform = `scaleY(${p / 100})`; $("bar").lastElementChild.textContent = l.mate === 0 ? "#" : evalText(l, w).replace(/^[+-]/, "");
}
function shownFen() {
  if (P) return null;
  if (R) return R.retry ? R.retry.before : R.data ? R.intro ? R.data.rows.at(-1).after : fenAt(R.at) : null;
  if (!G) return null;
  if (view === null) return G.ch.fen();
  const ch = new Chess(G.start); G.ch.history().slice(0, view).forEach(m => ch.move(m)); return ch.fen();
}
function moveSound(m, ch) { ping(ch.isCheck() ? "check" : m.captured ? "capture" : m.san.startsWith("O") ? "castle" : "move"); }

function commit(lan) {
  const c = G.ch.turn(), m = G.ch.move(lan);
  if (G.clock) { tick(); G.clock[c] += G.tc[1] * 1000; }
  G.hint = null; board.arrows([]);
  if (m.captured && me.set.duel && field.on && !calm.matches) {
    ping("whoosh"); duel = field.arm(m, () => ping("clash"));
  } else if (m.captured && me.set.duel && !in3d() && duelReady(m)) {
    ping("whoosh"); duel = battle(board.el, m, () => ping("clash"));
  } else moveSound(m, G.ch);
  $("live").textContent = (G.sim ? botById(G.sim[c]).name + ": " : c === G.color ? "أنت: " : botById(G.bot).name + ": ") + m.san;
  view = null; evalOf(G.ch.fen());
  const ch = G.ch;
  const end = ch.isCheckmate() ? [ch.turn() === G.color ? 0 : 1, "mate"] : ch.isStalemate() ? [.5, "stale"] : ch.isInsufficientMaterial() ? [.5, "material"] : ch.isThreefoldRepetition() ? [.5, "rep"] : ch.isDrawByFiftyMoves() ? [.5, "fifty"] : null;
  if (end) { finish(...end); return m; }
  keep(); return m;
}
// With the evaluation bar on, each of your moves is graded as you play, by the review's own rules.
async function gradeMove(g) {
  if (!me.set.bar || g.sim) return;
  const h = g.ch.history({ verbose: true }), ply = h.length, last = h.slice(-2), m = last.at(-1);
  const ev = await Promise.all([last[0].before, ...last.map(x => x.after)].map(f => evalOf(f, 2)));
  if (ev.some(e => !e || !e.lines.length)) return;
  const known = g.start ? 0 : opening(h.map(x => x.lan)).ply;
  const k = reviewGame({ start: last[0].before, moves: last.map(x => x.san), evals: ev, bookPly: known >= ply ? last.length : 0 }).rows.at(-1).kind;
  await duel;
  const same = () => G === g && !R && !P && me.set.bar && !$("play").hidden && (x => x && x.after === m.after)(g.ch.history({ verbose: true })[ply - 1]);
  if (!same() || k === "forced") return;
  (g.kinds ||= [])[ply - 1] = { kind: k }; g.mark = { sq: m.to, ply };
  // Only the move list and the badge change, so nothing being dragged or read is disturbed.
  const n = g.ch.history().length; if (view === null) { drawMoves(g.ch.history(), n, g.kinds, g.start); markMove(); }
  $("grade").innerHTML = `<div style="border-color:${KINDS[k].color}">${badge(k)}<b>${KINDS[k].name}</b>${ltr(esc(m.san))}</div>`;
  $("live").textContent = `${m.san} ${KINDS[k].name}`;
  if (k === "brilliant" || k === "great") ping("good"); else if (k === "blunder") ping("bad");
  clearTimeout(gradeMove.t); gradeMove.t = setTimeout(() => { $("grade").innerHTML = ""; }, 3000);
}
// The label on the square, until the move after the reply.
function markMove() {
  const k = G.mark && me.set.bar && G.kinds[G.mark.ply - 1], n = G.ch.history().length, p = k && G.ch.get(G.mark.sq);
  if (k && view === null && !Q.length && n - G.mark.ply < 2 && n >= G.mark.ply && p && p.color === G.color) board.badge({ sq: G.mark.sq, html: KINDS[k.kind].sym, color: KINDS[k.kind].color });
}
function userMove(lan) {
  const m = commit(lan); gradeMove(G); if (G.over) return;
  if (m.captured && m.captured !== "p") G.say = botById(G.bot).say.lost;
  drawGame(); botTurn();
}
async function botTurn() {
  const my = ++token, b = botById(G.sim ? G.sim[G.ch.turn()] : G.bot), fen = G.ch.fen(), t0 = performance.now();
  if (!engine.up) { G.say = "لحظة، أجهّز نفسي…"; drawGame(); }
  if (!await engineOk) {
    if (my !== token) return;
    stopClock(); G.hint = "ما قدرنا نشغّل محرك الشطرنج. تأكد من الاتصال وحدّث الصفحة، والمباراة محفوظة."; drawGame(); return;
  }
  if (G.sim && in3d()) { await field.loading; if (my !== token) return; }
  let mv = await botMove(engine, fen, b.think);
  if (my !== token) return;
  const left = G.clock ? G.clock[G.ch.turn()] : 1e9, want = Math.min(500 + Math.random() * 1100 * (G.ch.history().length > 10 ? 1 : .4), left / 25) / (G.sim ? G.speed : 1);
  await new Promise(r => setTimeout(r, Math.max(0, want - (performance.now() - t0))));
  if (!G || !G.clock) await duel; // with no clock running, let the scene finish
  if (my !== token || !G || G.over || G.ch.fen() !== fen) return;
  if (!mv || mv === "(none)") mv = G.ch.moves({ verbose: true })[0].lan;
  const m = commit(mv); if (G.over) return;
  if (G.sim && (G.ch.isCheck() || m.captured && m.captured !== "p")) G.talker = b.id; // the face goes with the words
  if (G.ch.isCheck()) G.say = b.say.check; else if (m.captured && m.captured !== "p") G.say = b.say.cap; else if (G.say === "لحظة، أجهّز نفسي…") G.say = b.say.hi;
  drawGame(); if (G.sim) botTurn(); else playQueued();
}
// The bot has moved: play the next queued move if it is legal now, otherwise drop the whole queue.
function playQueued() {
  if (!Q.length) return;
  const { from, to } = Q.shift(), m = G.ch.moves({ square: from, verbose: true }).filter(m => m.to === to), go = m.find(x => !x.promotion || x.promotion === "q");
  if (go) userMove(go.lan); else { Q = []; drawGame(); ping("bad"); }
}
function finish(result, reason, quiet) {
  token++; Q = []; stopClock(); G.over = true;
  if (G.sim) return finishSim(result, reason);
  const b = botById(G.bot), before = me.rating;
  let after = null;
  if (G.rated) {
    const n = me.games.filter(g => g.after != null).length, exp = 1 / (1 + 10 ** ((b.rating - before) / 400));
    after = Math.max(100, Math.round(before + (n < 10 ? 60 : n < 30 ? 32 : 20) * (result - exp))); me.rating = after;
  }
  G.saved = { id: G.id, bot: G.bot, color: G.color, result, reason, moves: G.ch.history().join(" "), before, after, tc: G.tc, start: G.start || null };
  if (G.saved.moves) me.games.unshift(G.saved);
  save(); live.set(null); chip();
  if (quiet) return;
  G.say = result === 1 ? b.say.lose : result === 0 ? b.say.win : "تعادل! مباراة متكافئة.";
  drawGame(); ping(result === 1 ? "win" : result === 0 ? "lose" : "draw");
  // Let the last move be seen before the result covers the board.
  const id = G.id;
  duel.then(() => setTimeout(async () => {
    if (!G || G.id !== id || R || P || $("play").hidden) return;
    const d = after === null ? null : after - before;
    const v = await ask(`<div class="face" style="background:${b.look.bg}">${avatar(b.look)}</div><h2>${result === 1 ? "فزت على " + b.name + "!" : result === 0 ? b.name + (["noura", "reem", "huda", "dana", "layla"].includes(b.id) ? " فازت" : " فاز") : "تعادل"}</h2><p>${REASON[reason]}</p>${d === null ? `<p>${G.start ? "مباراة من موقف مختار، ما تنحسب في تقييمك." : "ما انحسبت في تقييمك لأنك استخدمت تلميح أو تراجع."}</p>` : `<p class="delta">${after} <bdi dir="ltr" style="font-size:22px;color:${d >= 0 ? "#3f7d22" : "#c2283a"}">${d >= 0 ? "+" : ""}${d}</bdi></p><p>تقييمك الجديد</p>`}${G.saved.moves ? `<button class="cta" data-v="review">راجع المباراة</button>` : ""}<button class="ghost" data-v="again">مباراة جديدة</button><button class="ghost" data-v="">شوف الرقعة</button>`, { close: "" });
    if (v === "review") review(G.saved); if (v === "again") newGame();
  }, reason === "mate" ? 1100 : 350));
}

// ---------- simulation: two bots fight it out on the 3D board while you watch ----------
let held = null; // your own unfinished game, put aside meanwhile
function endSim() { if (!G || !G.sim) return; token++; engine.cancel(j => j.prio === 3); G = held; held = null; }
async function newSim() {
  const s = { w: "bukhalid", b: "salloom", ...(me.set.sim || {}) }, list = c => `<label>${c === "w" ? "الأبيض" : "الأسود"}<select id="sim-${c}">${BOTS.map(b => `<option value="${b.id}" ${b.id === s[c] ? "selected" : ""}>${b.name} (${b.rating})</option>`).join("")}</select></label>`;
  if (await ask(`<h2>من يقاتل من؟</h2><p>اختر بوتين، وتفرّج عليهم يلعبون بالمقاتلين.</p>${list("w")}${list("b")}<button class="cta" data-v="y">ابدأ القتال</button><button class="ghost" data-v="">إلغاء</button>`, { close: "" }) !== "y") return;
  me.set.sim = { w: $("sim-w").value, b: $("sim-b").value }; saveSettings(); startSim();
}
function startSim() {
  const speed = G && G.sim ? G.speed : 1; endSim(); if (G && !G.over) { stopClock(); held = G; } else held = null;
  engine.cancel(); evals.clear();
  const sim = me.set.sim; G = { id: Date.now(), sim, talker: sim.w, bot: sim.b, color: "w", tc: null, clock: null, ch: new Chess(), rated: false, over: false, speed, say: field.on || !in3d() ? botById(sim.w).say.hi : "المقاتلين في الطريق…" };
  openGame(); const id = G.id; field.loading.then(ok => { if (G && G.id === id && !G.over && !G.ch.history().length) { G.say = ok ? botById(sim.w).say.hi : "متصفحك ما يقدر يعرض اللوحة ثلاثية الأبعاد، فبيلعبون على العادية."; drawGame(); } });
}
function finishSim(result, reason) {
  const [w, b] = [botById(G.sim.w), botById(G.sim.b)], won = result === 1 ? w : result === 0 ? b : null, id = G.id, d = new Date(id);
  // Kept only for its review: it is not one of your games.
  G.saved = { id, ext: true, sim: true, color: "w", mine: w.name, foe: b.name, myElo: w.rating, foeElo: b.rating, date: `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`, result, reason, moves: G.ch.history().join(" "), start: null };
  if (won) { G.talker = won.id; G.say = won.say.win; } else G.say = "تعادل! مباراة متكافئة.";
  drawGame(); ping(won ? "win" : "draw");
  duel.then(() => setTimeout(async () => {
    if (!G || G.id !== id || R || P || $("play").hidden) return;
    const v = await ask(`${won ? `<div class="face" style="background:${won.look.bg}">${avatar(won.look)}</div>` : ""}<h2>${won ? "الفايز: " + won.name : "تعادل"}</h2><p>${REASON[reason]}، بعد ${Math.ceil(G.ch.history().length / 2)} نقلة</p><button class="cta" data-v="again">أعد القتال</button><button class="ghost" data-v="new">غيّر المقاتلين</button><button class="ghost" data-v="review">راجع المباراة</button><button class="ghost" data-v="">شوف الرقعة</button>`, { close: "" });
    if (v === "again") startSim(); if (v === "new") newSim(); if (v === "review") review(G.saved);
  }, 1100));
}
function modCard() { const b = $("modOn"); b.setAttribute("aria-checked", !!me.set.d3); }
$("modOn").onclick = () => setMod(!me.set.d3); $("simGo").onclick = newSim;

// ---------- clock ----------
let stamp = 0;
function tick() {
  if (!G || !G.clock || G.over) return;
  const now = performance.now(), c = G.ch.turn();
  if (G.ch.history().length > 1) G.clock[c] = Math.max(0, G.clock[c] - (now - stamp));
  stamp = now;
}
function startClock() {
  stopClock(); if (!G.clock || G.over) return;
  stamp = performance.now();
  ticker = setInterval(() => {
    const c = G.ch.turn(), was = G.clock[c]; tick(); drawClock();
    if (c === G.color && was > 10000 && G.clock[c] <= 10000) ping("low");
    if (G.clock[c] <= 0) {
      const foe = c === "w" ? "b" : "w", alone = G.ch.board().flat().filter(p => p && p.color === foe).length === 1;
      finish(alone ? .5 : c === G.color ? 0 : 1, "time");
    }
  }, 100);
}
function stopClock() { if (ticker) { tick(); clearInterval(ticker); ticker = null; if (G && !G.over) keep(); } }
function drawClock() {
  if (!G || !G.clock || R || P) return;
  for (const el of document.querySelectorAll(".clock")) {
    const c = el.dataset.c, ms = G.clock[c], s = Math.ceil(ms / 1000), t = ms < 10000 ? (ms / 1000).toFixed(1) : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    if (el.textContent !== t) el.textContent = t;
    el.className = "clock" + (!G.over && G.ch.turn() === c ? ms < 20000 ? " low" : " on" : "");
  }
}
addEventListener("pagehide", () => { if (G && !G.over) { tick(); keep(); } });

// ---------- buttons ----------
const unrate = async what => !G.rated || await ask(`<h2>${what}؟</h2><p>المباراة ما بتنحسب في تقييمك بعدها.</p><button class="cta" data-v="y">تمام</button><button class="ghost" data-v="">لا، أكمل بدون</button>`, { close: "" }) === "y";
const ACT = {
  mod() { setMod(!me.set.d3); }, sim() { newSim(); },
  pause() { G.paused = !G.paused; if (G.paused) { token++; engine.cancel(j => j.prio === 3); drawGame(); } else { view = null; drawGame(); botTurn(); } },
  speed() { G.speed = G.speed === 1 ? 2 : G.speed === 2 ? 4 : 1; field.speed = G.speed; drawGame(); },
  unpre() { Q = []; G.hint = null; drawGame(); },
  async hint() {
    const fen = G.ch.fen();
    if (!await unrate("تبي تلميح") || G.over || G.ch.fen() !== fen) return;
    G.rated = false; keep(); G.hint = "خلّني أشوف…"; drawGame();
    const e = await evalOf(fen, 2); if (!G || G.over || R || G.ch.fen() !== fen) return;
    if (!e) { G.hint = null; drawGame(); return; }
    const mv = e.lines[0].pv[0]; G.hint = `جرّب ${ltr(sanOf(fen, mv))}.`; drawGame();
    board.arrows([{ from: mv.slice(0, 2), to: mv.slice(2, 4), color: "#12a594" }]);
  },
  async undo() {
    if (!await unrate("تتراجع عن نقلتك") || G.over) return;
    token++; engine.cancel(j => j.prio === 3); G.rated = false; G.hint = null; view = null;
    Q = []; G.ch.undo(); if (G.ch.turn() !== G.color) G.ch.undo();
    if (G.kinds) G.kinds.length = Math.min(G.kinds.length, G.ch.history().length); G.mark = null; $("grade").innerHTML = "";
    if (G.ch.turn() !== G.color) botTurn();
    board.arrows([]); stamp = performance.now(); keep(); drawGame();
  },
  flip() { board.orient(!board.flip); if (P) return; if (R) showRow(); else drawGame(true); flipWho(); },
  async draw() {
    const e = await evalOf(G.ch.fen(), 2); if (!e || !G || G.over) return;
    const l = e.lines[0], s = G.ch.turn() === G.color ? -1 : 1, forBot = l.mate !== null ? l.mate * s * 1000 : l.cp * s;
    if (G.ch.history().length >= 30 && forBot < 40) finish(.5, "agreed"); else { G.say = "تعادل؟ لا، خلّنا نكمّل."; G.hint = null; drawGame(); }
  },
  async resign() { if (await ask(`<h2>تنسحب؟</h2><p>تنحسب خسارة.</p><button class="cta" data-v="">أكمل اللعب</button><button class="ghost" data-v="y">انسحب</button>`, { close: "" }) === "y" && G && !G.over) finish(0, "resign"); },
  review() { review(G.saved); }, again() { newGame(); }, home() { home(); },
  deep() { review(R.game, DEEP); }, fast() { review(R.game, ANALYSIS); },
  start() { R.at = 0; R.intro = false; go("next"); },
  sum() { R.intro = true; R.retry = null; R.at = 0; showRow(); },
  key() { const i = R.data.rows.findIndex((r, i) => i >= R.at && NOTABLE.includes(r.kind)); R.intro = false; R.at = (i < 0 ? R.data.rows.findIndex(r => NOTABLE.includes(r.kind)) : i) + 1; showRow(); },
  retry() { const r = R.data.rows[R.at - 1]; R.retry = { ...r, note: null }; showRow(); },
  solve() { R.retry.done = true; R.retry.note = `الحل: ${ltr(sanOf(R.retry.before, R.retry.best[0]))}.`; showRow(); },
  back() { R.retry = null; showRow(); },
  from() { playFrom(fenAt(R.at), R.game.color); },
  train() { train(); },
  best() { R.best = !R.best; showRow(); },
  async pgn(btn) {
    const g = R.game, ch = new Chess(R.start), b = { name: g.ext ? g.foe || "?" : botById(g.bot).name }, d = new Date(g.id);
    const mine = (g.ext ? g.mine : me.name) || "Player";
    ch.setHeader("Event", "Kish"); ch.setHeader("Date", g.ext ? g.date || "????.??.??" : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`);
    ch.setHeader("White", g.color === "w" ? mine : b.name); ch.setHeader("Black", g.color === "b" ? mine : b.name);
    ch.setHeader("Result", g.result === null ? "*" : g.result === .5 ? "1/2-1/2" : (g.result === 1) === (g.color === "w") ? "1-0" : "0-1");
    g.moves.split(" ").forEach(m => ch.move(m));
    try { await navigator.clipboard.writeText(ch.pgn()); btn.textContent = "انتسخت"; } catch { btn.textContent = "ما قدرنا ننسخ"; }
  },
};
// The player's own bar stays at the bottom unless the board is turned round.
function flipWho() { const g = R ? R.game : G, up = board.flip !== (g.color === "b"); $("table").style.flexDirection = up ? "column-reverse" : ""; }
$("acts").onclick = e => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) ACT[b.dataset.a](b); };
$("moves").onclick = e => { const b = e.target.closest("[data-i]"); if (b) go(+b.dataset.i); };
$("nav").onclick = e => { const b = e.target.closest("[data-n]"); if (b) go(b.dataset.n); };
function go(to) {
  if ($("play").hidden || P || (R && !R.data)) return;
  const max = R ? R.data.rows.length : G.ch.history().length, cur = R ? R.at : view === null ? max : view;
  const n = Math.max(0, Math.min(max, to === "first" ? 0 : to === "last" ? max : to === "next" ? cur + 1 : to === "prev" ? cur - 1 : to));
  if (R) {
    if (n === cur && !R.retry && !R.intro) return;
    const fwd = n === cur + 1; R.at = n; R.retry = null; R.best = false; R.intro = false; showRow();
    const r = R.data.rows[n - 1]; if (r && fwd) moveSound(r, { isCheck: () => /[+#]/.test(r.san) });
  } else { if (G.sim && !G.over && !G.paused) { G.paused = true; token++; engine.cancel(j => j.prio === 3); } view = n === max ? null : n; board.arrows([]); drawGame(); }
}
addEventListener("keydown", e => {
  if ($("play").hidden || dlg.open || e.target.closest("input,select,textarea")) return;
  const k = { ArrowLeft: "prev", ArrowRight: "next", Home: "first", End: "last" }[e.key];
  if (k) { e.preventDefault(); go(k); }
});
$("go").onclick = newGame; $("resume").onclick = openGame; $("logo").onclick = home; $("meBtn").onclick = async () => { home(); $("past").scrollIntoView({ behavior: "smooth" }); };
$("setBtn").onclick = async () => {
  const s = me.set, box = (k, t) => `<label>${t}<input type="checkbox" id="s-${k}" ${s[k] ? "checked" : ""}></label>`;
  const p = ask(`<h2>الإعدادات</h2><label>اسمك <input type="text" id="s-name" maxlength="16" value="${esc(me.name)}" autocomplete="off"></label>${box("sound", "الأصوات")}${box("d3", "طور المقاتلين (لوحة 3D)")}${box("duel", "مشهد القتال عند الأخذ")}${box("dots", "أظهر النقلات الممكنة")}${box("pre", "نقلات مسبقة (premove)")}${box("coords", "أرقام وحروف الرقعة")}${box("bar", "شريط التقييم، مع تقييم كل نقلة لك")}<p class="credit">كش، الإصدار 1.3. المحرك: <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js 18</a> برخصة <a href="https://www.gnu.org/licenses/gpl-3.0.html">GPLv3</a>. رسم القطع: Colin M.L. Burnett.</p><button class="cta" data-v="">تم</button>`, { close: "" });
  dlg.oninput = e => { const k = e.target.id.slice(2); if (k === "name") me.name = e.target.value.trim(); else { s[k] = e.target.checked; sound.on = s.sound; } applySet(); };
  await p; dlg.oninput = null; if (me.at) save(); else saveSettings();
  modCard(); if (!$("play").hidden) await mod();
  if ($("play").hidden) home(); else if (P) showPuzzle(); else if (R) { if (R.data) showRow(); } else drawGame();
};
function applySet() { board.el.classList.toggle("nodots", !me.set.dots); board.el.classList.toggle("nocoords", !me.set.coords); board.paint(); }

// ---------- review ----------
const NOTABLE = ["brilliant", "great", "miss", "mistake", "blunder"];
const fenAt = i => i ? R.data.rows[i - 1].after : R.start;
async function review(game, how = null) {
  $("grade").innerHTML = "";
  stopBattle(); field.skip(); field.speed = 1;
  stopClock(); token++; stopDeep(); P = null;
  // A game analysed deeply before opens straight from what was kept.
  const kept = how ? null : deepStore.get(game.id), deep = how === DEEP;
  const my = R = { game, at: 0, intro: true, retry: null, data: null, deep: deep || !!kept, start: game.start || new Chess().fen() };
  $("play").classList.remove("intro"); $("report").hidden = $("moves").hidden = false; $("nav").hidden = true;
  $("home").hidden = true; $("play").hidden = false; $("side").className = "rev"; $("graphBox").hidden = true; $("moves").innerHTML = ""; $("acts").innerHTML = ""; $("bar").hidden = true;
  scrollTo(0, 0);
  const sans = game.moves.split(" "), ch = new Chess(R.start), fens = [ch.fen()], lans = [];
  for (const s of sans) { lans.push(ch.move(s).lan); fens.push(ch.fen()); }
  R.opn = game.start ? { ply: 0, name: null } : opening(lans); showOpening();
  mod(); board.arrows([]); board.orient(game.color === "b"); flipWho(); board.set(ch.fen(), { check: kingSq(ch) });
  const foe = game.color === "w" ? "b" : "w"; who($("whoTop"), false, ch, foe); who($("whoBot"), true, ch, game.color);
  let out = kept && kept.length === fens.length ? kept : null;
  if (!out) {
    R.deep = deep;
    coach(deep ? "<strong>تحليل عميق…</strong>أحسب كل موقف أعمق بكثير. ياخذ دقايق، فخلّ الصفحة مفتوحة." : "<strong>أراجع مباراتك…</strong>أمرّ على كل نقلة وأقارنها بأقوى نقلة في الموقف.");
    $("report").innerHTML = `<div class="prog" role="progressbar" aria-label="تقدم المراجعة" aria-valuemin="0" aria-valuemax="100"><i></i></div><p id="left"></p>`;
    if (deep) $("acts").innerHTML = `<button class="ghost" data-a="fast">إلغاء التحليل العميق</button>`;
    if (!await engineOk) { if (R === my) { coach("ما قدرنا نشغّل محرك الشطرنج. تأكد من الاتصال وحدّث الصفحة."); $("report").innerHTML = ""; $("acts").innerHTML = `<button class="ghost" data-a="home">الرئيسية</button>`; } return; }
    let done = 0; const t0 = performance.now();
    out = await Promise.all(fens.map(async f => {
      let e = null;
      for (let t = 0; !e && t < 4 && R === my; t++) { e = await evalOf(f, 2, deep ? DEEP : ANALYSIS); if (e && !e.lines.length) e = null; }
      if (R !== my) return e;
      const pc = Math.round(++done / fens.length * 100), box = $("report").querySelector(".prog");
      if (box) { box.firstElementChild.style.width = pc + "%"; box.setAttribute("aria-valuenow", pc); }
      if (deep && done > 3 && $("left")) { const s = (performance.now() - t0) / done * (fens.length - done) / 1000; $("left").textContent = `${done} من ${fens.length}. ` + (s < 60 ? "باقي أقل من دقيقة." : `باقي حوالي ${Math.ceil(s / 60)} د.`); }
      return e;
    }));
  }
  if (R !== my) return;
  if (out.some(e => !e)) { coach("ما اكتملت المراجعة. جرّبها مرة ثانية."); $("report").innerHTML = ""; $("acts").innerHTML = `<button class="ghost" data-a="home">الرئيسية</button>`; return; }
  R.evals = out; if (deep) deepStore.set(game.id, out);
  R.data = reviewGame({ start: game.start, moves: sans, evals: out, bookPly: R.opn.ply });
  const mine = R.data[game.color], bot = foeOf(game), scored = game.result !== null;
  const long = sans.length >= 20; // too few moves say little about strength
  R.est = { me: !long || mine.accuracy === null ? "-" : ratingFrom(mine.accuracy, scored ? bot.rating : null, game.result), bot: !long ? "-" : ratingFrom(R.data[foe].accuracy, scored ? (game.ext ? game.myElo : game.before) : null, 1 - game.result) };
  const saved = me.games.find(g => g.id === game.id);
  if (saved && mine.accuracy !== null && saved.acc !== +mine.accuracy.toFixed(1)) { saved.acc = +mine.accuracy.toFixed(1); save(); }
  const fresh = game.sim ? [] : fromReview(game, R.data.rows, game.ext ? game.foe || "الخصم" : bot.name);
  R.puz = fresh.length;
  // Only games still in the list feed the trainer.
  if (saved) { const was = JSON.stringify(me.puz); me.puz = addPuzzles(me.puz, game, fresh); if (JSON.stringify(me.puz) !== was) save(); }
  showRow(); ping("good");
}
function coach(html) { const f = $("talk").querySelector(".face"); f.innerHTML = avatar(COACH.look); f.style.background = COACH.look.bg; $("bubble").innerHTML = html; }
function verdict() {
  if (R.data[R.game.color].accuracy === null) return "انتهت قبل ما تلعب ولا نقلة، فما فيه شي نقيّمه لك.";
  const c = R.data[R.game.color], n = k => c.counts[k] || 0, bad = n("blunder") + n("mistake") + n("miss");
  const ph = Object.entries({ open: "الافتتاح", mid: "وسط المباراة", end: "النهاية" }).filter(([k]) => c.phases[k] !== null).sort((a, b) => c.phases[a[0]] - c.phases[b[0]]);
  let t = c.accuracy >= 90 ? "لعب ممتاز ودقيق!" : c.accuracy >= 78 ? "مباراة قوية." : c.accuracy >= 62 ? "مباراة فيها أفكار حلوة وأخطاء تتعلّم منها." : "كانت مباراة صعبة. نشوف وين صار الخلل.";
  if (n("brilliant")) t += " وفيها نقلة عبقرية!";
  t += bad ? ` عندك ${bad === 1 ? "لحظة وحدة تستاهل" : bad === 2 ? "لحظتين تستاهل" : bad < 11 ? bad + " لحظات تستاهل" : bad + " لحظة تستاهل"} المراجعة` : " وما فيه أخطاء كبيرة";
  return t + (ph.length > 1 ? `، وأضعف مرحلة لك كانت ${ph[0][1]}.` : ".");
}
function report() {
  const g = R.game, m = R.data[g.color], b = R.data[g.color === "w" ? "b" : "w"], bot = foeOf(g), f = x => x === null ? "-" : x.toFixed(1);
  const row = (t, k, a, z) => `<span class="t">${t}</span><b ${k ? `style="color:${lite(k)}"` : ""}>${a}</b>${k ? badge(k) : "<span></span>"}<b ${k ? `style="color:${lite(k)}"` : ""}>${z}</b>`;
  $("report").innerHTML = `<div class="rep"><span></span><span class="av" style="background:${YOU.bg}">${avatar(YOU)}</span><span></span><span class="av" style="background:${bot.look.bg}">${avatar(bot.look)}</span>
<span class="t">الدقة</span><span class="big me">${f(m.accuracy)}</span><span></span><span class="big">${f(b.accuracy)}</span>
<span class="t">لعبت بمستوى</span><span class="big me">${R.est.me}</span><span></span><span class="big">${R.est.bot}</span>${R.est.me === "-" ? `<span class="note">المباراة أقصر من أن نقدّر المستوى منها.</span>` : ""}<hr>
${Object.keys(KINDS).filter(k => k !== "forced" && (m.counts[k] || b.counts[k] || !["book"].includes(k))).map(k => row(KINDS[k].name, k, m.counts[k] || 0, b.counts[k] || 0)).join("")}<hr>
${row("دقة الافتتاح", "", f(m.phases.open), f(b.phases.open))}${row("دقة الوسط", "", f(m.phases.mid), f(b.phases.mid))}${row("دقة النهاية", "", f(m.phases.end), f(b.phases.end))}</div>`;
}
const lite = k => `color-mix(in srgb,${KINDS[k].color} 62%,white)`;
function showRow() {
  const d = R.data, r = d.rows[R.at - 1], g = R.game, t = R.retry, foe = g.color === "w" ? "b" : "w";
  const fen = t ? t.before : R.intro ? d.rows.at(-1).after : fenAt(R.at), ch = new Chess(fen), shown = R.intro ? d.rows.at(-1) : r;
  const prev = t && d.rows[t.i - 1], lst = t ? prev : shown;
  board.set(fen, { last: lst ? [lst.from, lst.to] : null, check: kingSq(ch) });
  board.el.classList.toggle("graded", !!r && !t && !R.intro);
  const acc = c => `<span class="acc">${d[c].accuracy === null ? "-" : d[c].accuracy.toFixed(1)}</span>`;
  who($("whoTop"), false, ch, foe, acc(foe)); who($("whoBot"), true, ch, g.color, acc(g.color)); flipWho();
  drawMoves(d.rows.map(r => r.san), R.intro ? 0 : t ? t.i : R.at, d.rows, R.start); graph(); showOpening();
  $("play").classList.toggle("intro", R.intro); $("nav").hidden = !!R.intro; $("moves").hidden = !!R.intro; $("report").hidden = !R.intro;
  board.arrows([]);
  const A = (a, t, cls = "ghost") => `<button class="${cls}" data-a="${a}">${t}</button>`;
  if (R.intro) {
    bar(fen); coach(`<strong>${outcome(g)}${g.reason ? ` (${REASON[g.reason]})` : ""}${R.deep ? `<span class="tagd">تحليل عميق</span>` : ""}</strong>${verdict()}`); report();
    $("acts").innerHTML = A("start", "ابدأ المراجعة", "cta") + (due(me.puz).some(p => p.g === g.id) ? A("train", "تدرّب على أخطائك") : "") + (R.deep ? "" : A("deep", "تحليل عميق")) + A("pgn", "انسخ PGN") + A("again", "مباراة جديدة") + A("home", "الرئيسية"); return;
  }
  bar(fen);
  if (t) {
    coach(t.note || `<strong>دورك!</strong>في المباراة لعبت ${ltr(t.san)}. لاقِ نقلة أحسن.`);
    if (t.done) board.arrows([{ from: t.best[0].slice(0, 2), to: t.best[0].slice(2, 4), color: "#5d9e3a" }]);
    $("acts").innerHTML = (t.done ? "" : A("solve", "ورّني الحل")) + A("back", "رجوع للمراجعة", t.done ? "cta" : "ghost"); return;
  }
  if (!r) coach("<strong>بداية المباراة</strong>امشِ مع النقلات بالأسهم.");
  else {
    const mine = r.color === g.color, k = KINDS[r.kind];
    board.badge({ sq: r.to, html: k.sym, color: k.color }); [r.from, r.to].forEach(s => board.sq[s].style.setProperty("--mark", k.color));
    coach(`<strong>${badge(r.kind)}<span>${ltr(esc(r.san))} ${k.name}</span><small dir="ltr" style="margin-inline-start:auto;font-size:14px">${evalText(r.cp, r.color === "b")}</small></strong>${explain(r, R.opn, mine)}`);
    if (!r.isBest && r.best[0] && !["book", "forced"].includes(r.kind) && (R.best || ["miss", "mistake", "blunder", "inaccuracy"].includes(r.kind))) board.arrows([{ from: r.best[0].slice(0, 2), to: r.best[0].slice(2, 4), color: "#5d9e3a" }]);
    $("live").textContent = `${r.san} ${k.name}`;
  }
  const bad = r && r.color === g.color && ["miss", "mistake", "blunder", "inaccuracy"].includes(r.kind);
  $("acts").innerHTML = (bad ? A("retry", "جرّبها من جديد", "cta") : "") + (d.rows.some(x => NOTABLE.includes(x.kind)) ? A("key", "اللحظة التالية") : "") + (new Chess(fen).isGameOver() ? "" : A("from", "كمّل من هنا")) + A("sum", "الملخّص") + A("flip", "اقلب الرقعة");
}
async function tryMove(lan) {
  const t = R.retry, my = R, ch = new Chess(t.before), m = ch.move(lan);
  board.set(ch.fen(), { last: [m.from, m.to], check: kingSq(ch) }); moveSound(m, ch); coach("أشوف نقلتك…");
  const e = await evalOf(ch.fen(), 2, R.deep ? DEEP : ANALYSIS); if (R !== my || R.retry !== t) return;
  const loss = !e ? 100 : t.w0 - (100 - winOf(e.lines[0])), ok = lan === t.best[0] || loss < 2;
  ping(ok ? "good" : "bad");
  if (ok) {
    coach(`<strong>${badge(lan === t.best[0] ? "best" : "excellent")}<span>صح! ${ltr(esc(m.san))}</span></strong>${lan === t.best[0] ? "هذي أقوى نقلة في الموقف." : `نقلة قوية. وفيه بعد ${ltr(sanOf(t.before, t.best[0]))}.`}`);
    board.badge({ sq: m.to, html: "✓", color: KINDS.best.color }); R.retry.done = true; R.retry.before = t.before;
    $("acts").innerHTML = `<button class="cta" data-a="back">كمّل المراجعة</button>`;
  } else {
    board.badge({ sq: m.to, html: "×", color: KINDS.blunder.color });
    t.note = `<strong>مو هذي</strong>${ltr(esc(m.san))} ${lan === t.lan ? "هي نفس نقلتك في المباراة." : "ما تكفي."} جرّب غيرها.`;
    $("bubble").innerHTML = t.note; setTimeout(() => { if (R === my && R.retry === t && !t.done) showRow(); }, 1000);
  }
}
function graph() {
  const s = $("graph"), w = R.data.wins, n = w.length - 1; $("graphBox").hidden = false;
  const W = s.clientWidth || 400, H = 84, x = i => i / Math.max(1, n) * W, y = v => H - 4 - v / 100 * (H - 8);
  s.setAttribute("viewBox", `0 0 ${W} ${H}`);
  s.innerHTML = `<path d="M0 ${H}${w.map((v, i) => `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("")}L${W} ${H}Z" fill="#f3f7f1"/><path d="M0 ${H / 2}H${W}" stroke="#8aa0a4" stroke-dasharray="4 4"/>${R.intro ? "" : `<path d="M${x(R.at)} 0V${H}" stroke="#ff7a59" stroke-width="2"/>`}${R.data.rows.filter(r => NOTABLE.includes(r.kind)).map(r => `<circle cx="${Math.max(5, Math.min(W - 5, x(r.i + 1)))}" cy="${y(w[r.i + 1])}" r="4.5" fill="${KINDS[r.kind].color}" stroke="#263238" stroke-width="1.5"/>`).join("")}`;
}
$("graph").onclick = e => { const b = $("graph").getBoundingClientRect(); go(Math.round((e.clientX - b.left) / b.width * R.data.rows.length)); };
const ro = new ResizeObserver(() => { if (R && R.data && !$("graphBox").hidden) graph(); }); ro.observe($("graphBox"));

// ---------- training ----------
function mini(fen, flip) {
  const cells = fen.split(" ")[0].split("/").flatMap(r => [...r].flatMap(c => +c ? Array(+c).fill("") : [(c < "a" ? "w" : "b") + c.toLowerCase()]));
  const order = cells.map((c, i) => [c, i]); if (flip) order.reverse();
  return `<div class="mini" dir="ltr" aria-hidden="true">${order.map(([c, i]) => `<i class="${((i >> 3) + i) % 2 ? "d" : "l"}">${c ? PIECES[c] : ""}</i>`).join("")}</div>`;
}
function trainCard() {
  const now = due(me.puz), left = me.puz.filter(p => !mastered(p)), next = left.length ? Math.min(...left.map(p => p.due)) : 0, d = daysUntil(next);
  const show = now[0] || left[0], start = "4rrk1/pp3ppp/2p5/3qn3/8/2N3Q1/PPP2PPP/3RR1K1 w - - 0 1";
  const fen = show ? show.fen : start;
  $("train").innerHTML = `${mini(fen, fen.split(" ")[1] === "b")}<div><h2>ألغاز من أخطائك</h2><p>${!me.puz.length ? "راجع أي مباراة، وكل خطأ كبير لك فيها يصير لغز هنا. يرجع لك بعد أيام لين تتقنه." : now.length ? "مواقف من مبارياتك أنت. لاقِ النقلة اللي فاتتك." : left.length ? `خلصت ألغاز اليوم. القادم ${d <= 1 ? "بكرة" : `بعد ${d} ${d > 10 ? "يوم" : "أيام"}`}.` : "أتقنت كل ألغازك! مباراة جديدة تجيب غيرها."}</p>
${me.puz.length ? `<dl><div><dt>جاهزة الحين</dt><dd>${now.length}</dd></div><div><dt>تتعلّمها</dt><dd>${left.length}</dd></div><div><dt>أتقنتها</dt><dd>${me.puz.length - left.length}</dd></div></dl>` : ""}${now.length ? `<button class="cta" id="trainGo">ابدأ التمرين</button>` : ""}</div>`;
  if (now.length) $("trainGo").onclick = train;
}
function train() {
  const list = due(me.puz).slice(0, 10); if (!list.length) { home(); return; }
  stopClock(); token++; stopDeep(); R = null; P = { list, k: 0, won: 0 }; mod();
  $("home").hidden = true; $("play").hidden = false; $("play").classList.remove("intro"); $("side").className = "puz"; $("table").style.flexDirection = "";
  $("report").innerHTML = ""; $("report").hidden = $("bar").hidden = $("graphBox").hidden = $("nav").hidden = $("moves").hidden = true;
  $("whoTop").innerHTML = $("whoBot").innerHTML = ""; showOpening(); scrollTo(0, 0); nextPuzzle();
}
function nextPuzzle() {
  const c = P.list[P.k]; board.el.classList.remove("graded");
  Object.assign(P, { cur: c, done: !c, help: false, note: null });
  if (!c) {
    const n = P.list.length;
    coach(`<strong>خلصت التمرين!</strong>حلّيت ${P.won} من ${n} من أول محاولة. ${P.won === n ? "ترجع لك بعد فترة أطول." : "اللي غلطت فيها ترجع لك بكرة."}`);
    $("acts").innerHTML = `${due(me.puz).length ? `<button class="cta" data-a="train">كمّل التمرين</button>` : ""}<button class="ghost" data-a="home">الرئيسية</button>`; ping("win"); return;
  }
  board.orient(c.fen.split(" ")[1] === "b"); showPuzzle(true);
}
function showPuzzle(instant) {
  const c = P.cur; if (!c || P.done) return;
  board.arrows([]); board.set(c.fen, { last: c.last, check: kingSq(new Chess(c.fen)), instant: instant === true });
  coach(P.note || `<strong>لغز ${P.k + 1} من ${P.list.length}</strong>دورك بـ${c.fen.split(" ")[1] === "w" ? "الأبيض" : "الأسود"}. ضد <bdi>${esc(c.foe)}</bdi> لعبت ${ltr(esc(c.bad))} وكانت ${KINDS[c.kind].name}. وش الأفضل؟`);
  $("acts").innerHTML = `<button class="ghost" data-a="phint">تلميح</button><button class="ghost" data-a="psolve">ورّني الحل</button><button class="ghost" data-a="home">الرئيسية</button>`;
}
function endPuzzle(clean) {
  P.done = true; if (clean) P.won++;
  // The list may have been refreshed from another device meanwhile: grade the live copy.
  const p = me.puz.find(p => p.id === P.cur.id); if (p) { grade(p, clean); save(); }
  $("acts").innerHTML = `<button class="cta" data-a="pnext">${P.k + 1 < P.list.length ? "اللغز التالي" : "خلاص"}</button>`;
}
Object.assign(ACT, {
  phint() { P.help = true; const s = P.cur.best.slice(0, 2); board.sel = s; board.paint(); P.note = "حرّك القطعة المحدّدة."; $("bubble").textContent = P.note; },
  psolve() {
    const { fen, best } = P.cur, ch = new Chess(fen), m = ch.move(best);
    board.set(ch.fen(), { last: [m.from, m.to], check: kingSq(ch) }); moveSound(m, ch);
    endPuzzle(false); coach(`<strong>الحل ${ltr(esc(m.san))}</strong>يرجع لك هذا اللغز بكرة.`);
  },
  pnext() { P.k++; nextPuzzle(); },
});
// Is this move as good as the best one? w0: winning chances before it.
async function judge(ch, w0, slack, how) {
  const e = await evalOf(ch.fen(), 2, how); return !!e && w0 - (100 - winOf(e.lines[0])) < slack;
}
async function solvePuzzle(lan) {
  const my = P, c = P.cur, ch = new Chess(c.fen), m = ch.move(lan);
  board.set(ch.fen(), { last: [m.from, m.to], check: kingSq(ch) }); moveSound(m, ch);
  P.done = true; coach("أشوف نقلتك…"); $("acts").innerHTML = "";
  const ok = lan === c.best || ch.isCheckmate() || (lan !== c.badLan && await judge(ch, c.w0, 3));
  if (P !== my || P.cur !== c) return;
  ping(ok ? "good" : "bad"); board.badge({ sq: m.to, html: ok ? "✓" : "×", color: KINDS[ok ? "best" : "blunder"].color });
  if (ok) {
    const clean = !P.help; endPuzzle(clean);
    const p = me.puz.find(p => p.id === c.id);
    coach(`<strong>${badge("best")}<span>صح! ${ltr(esc(m.san))}</span></strong>${!clean ? "يرجع لك بكرة عشان تحلّه من أول محاولة." : p && mastered(p) ? "أتقنت هذا اللغز!" : `يرجع لك ${p && daysUntil(p.due) > 1 ? `بعد ${daysUntil(p.due)} ${daysUntil(p.due) > 10 ? "يوم" : "أيام"}` : "بكرة"}.`}`);
  } else {
    P.help = true; P.note = `<strong>مو هذي</strong>${ltr(esc(m.san))} ${lan === c.badLan ? "هي نفس نقلتك في المباراة." : "ما تكفي."} جرّب غيرها.`;
    $("bubble").innerHTML = P.note;
    setTimeout(() => { if (P === my && P.cur === c) { P.done = false; showPuzzle(); } }, 900);
  }
}

// ---------- import ----------
let draft = "";
async function importGame() {
  let note = "", games = [];
  while (!games.length) {
    const p = ask(`<h2>حلّل مباراة PGN</h2><p>الصق نص المباراة أو افتح ملفها. تلقاه في chess.com و Lichess من زر المشاركة أو التنزيل.</p><textarea id="pgnText" dir="ltr" spellcheck="false" aria-label="نص PGN" placeholder="1. e4 e5 2. Nf3 Nc6 …">${esc(draft)}</textarea><p id="pgnErr" role="alert">${note}</p><button class="cta" data-v="go">حلّل</button><button class="ghost" data-v="file">افتح ملف PGN</button><input type="file" id="pgnFile" accept=".pgn,.txt,application/x-chess-pgn,text/plain" hidden><button class="ghost" data-v="">إلغاء</button>`, { close: "" });
    dlg.querySelector('[data-v="file"]').onclick = e => { e.stopPropagation(); $("pgnFile").click(); };
    $("pgnFile").onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (f.size > 2e6) { $("pgnErr").textContent = "الملف كبير. اختر ملف أقل من 2 ميغابايت."; return; }
      $("pgnText").value = await f.text(); $("pgnErr").textContent = "انفتح الملف. اضغط حلّل.";
    };
    const v = await p; draft = $("pgnText").value;
    if (v !== "go") return;
    const parts = splitPgn(draft);
    // Only a list to choose from is needed first; each game is read when chosen.
    if (parts.length > 1) games = parts.slice(0, 200).map(text => ({ text, tag: k => (text.match(new RegExp(`\\[${k}\\s+"([^"]*)"`)) || [])[1] || "?" }));
    else { const g = parts.length && readPgn(parts[0]); if (g) games = [g]; }
    if (!games.length) note = !draft.trim() ? "الصق المباراة أول." : /^\s*https?:/.test(draft) ? "هذا رابط. نحتاج نص PGN نفسه، انسخه من صفحة المباراة." : "ما قدرنا نقرأ المباراة. تأكد إن النص كامل وإنها شطرنج عادي.";
  }
  let g = games[0];
  if (games.length > 1) {
    const v = await ask(`<h2>أي مباراة؟</h2><p>${games.length === 200 ? "نعرض أول 200 مباراة." : `عدد المباريات: ${games.length}`}</p><div class="list">${games.map((x, i) => `<button class="ghost" data-v="${i}"><bdi>${esc(x.tag("White"))}</bdi> ضد <bdi>${esc(x.tag("Black"))}</bdi> <small dir="ltr">${esc(x.tag("Result"))} ${esc(x.tag("Date"))}</small></button>`).join("")}</div>`, { close: "" });
    if (v === "") return;
    g = readPgn(games[+v].text);
    if (!g) { await ask(`<h2>ما قدرنا نقرأ هذي المباراة</h2><p>يمكن تكون فاضية أو مو شطرنج عادي.</p><button class="cta" data-v="">تمام</button>`, { close: "" }); return; }
  }
  const side = (c, name, elo) => `<button class="ghost side" data-v="${c}">${PIECES[c + "k"]}<span><bdi>${esc(name || (c === "w" ? "الأبيض" : "الأسود"))}</bdi> ${elo || ""}</span></button>`;
  const color = await ask(`<h2>مين أنت فيها؟</h2><p>نراجعها من جهتك.</p>${side("w", g.white, g.we)}${side("b", g.black, g.be)}`, { close: "" });
  if (!color) return;
  const w = color === "w";
  let rec = me.games.find(x => x.ext && x.moves === g.moves && x.color === color && (x.start || null) === g.start);
  if (!rec) {
    rec = { id: Date.now(), ext: true, color, mine: w ? g.white : g.black, foe: w ? g.black : g.white, myElo: w ? g.we : g.be, foeElo: w ? g.be : g.we, date: g.date, result: g.score === null ? null : w ? g.score : 1 - g.score, reason: g.reason, moves: g.moves, start: g.start };
    me.games.unshift(rec); save();
  }
  draft = ""; review(rec);
}
$("import").onclick = importGame;

// ---------- start ----------
applySet(); hero(); modCard();
const L = live.get();
if (L && L.moves !== undefined) {
  try { const ch = new Chess(L.start || undefined); if (L.moves) L.moves.split(" ").forEach(m => ch.move(m)); G = { ...L, ch, over: false, say: "وين وصلنا؟ آه، دورك." }; } catch { live.set(null); }
}
home(); hero(true);
connect(() => { if (!$("home").hidden) home(); });
