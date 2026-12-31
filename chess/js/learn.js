// The learning mode: the list of lessons, and playing one of the three kinds of lesson on the board (see lessons.js).
import { Chess } from "../lib/chess.js";
import { COURSES, LESSONS, lessonById, slipped } from "./lessons.js";
import { KINDS, ltr, sanOf } from "./coach.js";
import { winOf } from "./review.js";
import { me, save } from "./store.js";

const GOAL = { mate: "كش ملك", queen: "ترقّي البيدق وأنت فايز", take: "تاخذ البيدق بأمان", draw: "تعادل" }, GREEN = "#12a594";

export function learning({ $, board, coach, badge, kingSq, moveSound, ping, mini, esc, evalOf, engineOk, openBoard, home, playFrom, current, ACT }) {
  let tab = "open", E = null; // E: the lesson being played, also main's P
  const level = l => me.learn[l.id] || 0;
  const count = c => LESSONS.filter(l => l.course === c && level(l)).length, total = c => LESSONS.filter(l => l.course === c).length;
  const A = (a, t, cls = "ghost") => `<button class="${cls}" data-a="${a}">${t}</button>`;
  const acts = html => { $("acts").innerHTML = html; };
  const wait = (ms, f) => { const my = E, t = ++E.tick; setTimeout(() => { if (current() === my && my.tick === t) f(); }, ms); };
  const title = (t, n = "") => `<strong><span>${t}</span>${n ? `<span class="tagd">${n}</span>` : ""}</strong>`;

  // ---------- the list ----------
  function card() {
    $("learnCard").innerHTML = `<h2>تعلّم</h2><div>${Object.entries(COURSES).map(([k, c]) => `<button data-c="${k}"><b>${c.name}</b><span>${c.about}</span><i><u style="width:${count(k) / total(k) * 100}%"></u></i><small>${count(k) ? `خلّصت ${count(k)} من ${total(k)}` : `${total(k)} ${total(k) > 10 ? "درس" : "دروس"}`}</small></button>`).join("")}</div>`;
  }
  function picture(l) {
    if (l.kind === "find") return l.ex[0].fen;
    if (l.kind === "play") return l.fen;
    if (l.fen) return l.fen;
    const ch = new Chess(); l.moves.slice(0, l.from || l.moves.length).forEach(([m]) => ch.move(m)); return ch.fen();
  }
  function screen() {
    $("tabs").innerHTML = Object.entries(COURSES).map(([k, c]) => `<button role="tab" data-c="${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}">${c.name}</button>`).join("");
    $("course").innerHTML = COURSES[tab].groups.map(([t, ls]) => `<section><h2>${t}</h2><div>${ls.map(l => `<button data-l="${l.id}">${mini(picture(l), l.side === "b")}<span><b>${l.name}</b><small>${l.about}</small>${level(l) ? `<em class="lv${level(l)}">${level(l) === 2 ? "أتقنته" : "خلّصته"}</em>` : ""}</span></button>`).join("")}</div></section>`).join("");
    $("home").hidden = $("play").hidden = true; $("learn").hidden = false; $("opn").textContent = "";
  }
  const open = c => { home(); tab = c || tab; screen(); scrollTo(0, 0); $("learn").querySelector("h1").focus({ preventScroll: true }); };
  const back = () => { home(); $("learnCard").scrollIntoView({ block: "center" }); $("learnCard").querySelector(`[data-c="${tab}"]`).focus({ preventScroll: true }); };
  $("learnCard").onclick = e => { const b = e.target.closest("[data-c]"); if (b) open(b.dataset.c); };
  $("learnBack").onclick = back;
  $("tabs").onclick = e => { const b = e.target.closest("[data-c]"); if (b) { tab = b.dataset.c; screen(); $("tabs").querySelector(`[data-c="${tab}"]`).focus(); } };
  $("tabs").onkeydown = e => { const d = { ArrowLeft: 1, ArrowRight: -1 }[e.key], a = Object.keys(COURSES); if (d) { e.preventDefault(); tab = a[(a.indexOf(tab) + d + a.length) % a.length]; screen(); $("tabs").querySelector(`[data-c="${tab}"]`).focus(); } };
  $("course").onclick = e => { const b = e.target.closest("[data-l]"); if (b) start(b.dataset.l); };

  // ---------- playing a lesson ----------
  // slips: mistakes or help in this run. A clean run earns "أتقنته"; for a set line that means from memory.
  function start(id, test = false) {
    const l = lessonById(id); tab = l.course;
    E = { l, test, slips: 0, tick: 0, title: l.name, cur: { fen: new Chess().fen() }, done: true, play, show };
    openBoard(E); board.arrows([]);
    if (l.kind === "find") { E.n = 0; exercise(); }
    else {
      E.ch = new Chess(l.fen); E.i = 0; board.orient(l.side === "b");
      if (l.kind === "line") { for (; E.i < (l.from || 0); E.i++) E.last = E.ch.move(l.moves[E.i][0]); put(true); next(); }
      else { E.moves = 0; put(true); E.text = `${title("الهدف: " + GOAL[l.goal])}${l.tips.join(" ")}`; turn(); }
    }
  }
  // Draws the lesson's position; `mark` is a badge on the last move's square.
  function put(instant, mark) {
    E.cur.fen = E.ch.fen();
    board.set(E.cur.fen, { last: E.last ? [E.last.from, E.last.to] : null, check: kingSq(E.ch), instant: instant === true });
    if (mark) board.badge({ sq: E.last.to, html: mark === "ok" ? "✓" : "×", color: KINDS[mark === "ok" ? "best" : "blunder"].color });
  }
  const go = san => { E.last = E.ch.move(san); moveSound(E.last, E.ch); };
  const arrow = (lan, color = GREEN) => board.arrows([{ from: lan.slice(0, 2), to: lan.slice(2, 4), color }]);
  const lanOf = san => new Chess(E.ch.fen()).move(san).lan;
  const say = html => { E.text = html; coach(html); };
  function show() { // again, after settings changed
    if (!E.l) return; put(true, E.mark); coach(E.text);
  }
  function play(lan) { E.mark = null; ({ line: onLine, find: onFind, play: onPlay })[E.l.kind](lan); }

  function finish(text, clean) {
    E.done = true; const was = level(E.l), now = Math.max(was, clean ? 2 : 1);
    if (now !== was) { me.learn = { ...me.learn, [E.l.id]: now }; save(); }
    ping("win"); say(text);
    const line = E.l.kind === "line", i = LESSONS.indexOf(E.l), nx = LESSONS[i + 1] && LESSONS[i + 1].course === E.l.course;
    const recall = line && !(E.test && clean);
    acts((recall ? A("lrecall", E.test ? "جرّبها مرة ثانية" : "العبها من ذاكرتك", "cta") : "") + (nx ? A("lnext", "الدرس التالي", recall ? "ghost" : "cta") : "")
      + (line && E.l.course === "open" ? A("lbot", "كمّلها ضد بوت") : "") + A("lagain", line ? "عيد الشرح" : "عيد الدرس") + A("learn", "كل الدروس", recall || nx ? "ghost" : "cta"));
  }

  // A set line, with the reason for each move. From memory, the arrow comes only after a second miss.
  const mineLeft = () => E.l.moves.slice(E.i).filter((_, k) => (E.i + k) % 2 === (E.l.side === "b" ? 1 : 0)).length;
  function next() {
    const l = E.l, m = l.moves[E.i], all = l.moves.length;
    if (!m) {
      const clean = E.test && !E.slips;
      finish(title(E.test ? clean ? "حفظتها!" : "وصلت للنهاية" : "خلّصت الشرح") + (E.test ? clean ? "لعبتها كاملة من ذاكرتك." : `احتجت مساعدة ${E.slips === 1 ? "مرة" : E.slips + " مرات"}. عيدها لين تصير بدون أخطاء.` : (E.ch.isCheckmate() ? "كش ملك! " : "") + "الحين جرّبها بدون أسهم."), clean);
      return;
    }
    if (E.ch.turn() !== l.side) {
      E.done = true; acts("");
      wait(E.i ? 650 : 350, () => { go(m[0]); E.heard = m[1] ? `الخصم لعب ${ltr(m[0])}: ${m[1]} ` : `الخصم لعب ${ltr(m[0])}. `; E.i++; put(); next(); });
      return;
    }
    E.done = false; E.miss = 0;
    const left = mineLeft(), n = `باقي ${left}`;
    if (E.test) { say(title("وش نقلتك؟", n) + (E.heard || "")); acts(A("lhint", "ورّني النقلة") + A("lagain", "عيد الشرح") + A("learn", "كل الدروس")); }
    else { arrow(lanOf(m[0])); say(title(`العب ${ltr(m[0])}`, n) + `${E.heard ? `<small class="heard">${E.heard}</small>` : ""}${m[1]}`); acts(A("learn", "كل الدروس")); }
    E.heard = "";
  }
  function onLine(lan) {
    const want = E.l.moves[E.i], ok = lan === lanOf(want[0]);
    if (ok) { board.arrows([]); go(lan); E.i++; put(false, "ok"); if (E.test) say(title(`صح! ${ltr(want[0])}`) + want[1]); E.done = true; if (E.test) { acts(""); wait(900, next); } else next(); return; }
    const san = sanOf(E.ch.fen(), lan); ping("bad"); E.miss++;
    if (E.test && E.miss === 1) E.slips++;
    put();
    if (!E.test || E.miss > 1) arrow(lanOf(want[0]));
    say(title(`${ltr(esc(san))} مو نقلة هذا الخط`) + (!E.test || E.miss > 1 ? `اتبع السهم: ${ltr(want[0])}. ${want[1]}` : "ممكن تنلعب، بس إحنا نحفظ خط معيّن. جرّب مرة ثانية."));
  }

  // Positions with one best move, sometimes followed up.
  function exercise() {
    const x = E.l.ex[E.n]; E.ch = new Chess(x.fen); E.i = 0; E.last = null; E.miss = 0; E.done = false;
    board.orient(E.ch.turn() === "b"); board.arrows([]); put(true);
    say(title(E.l.name, `${E.n + 1} من ${E.l.ex.length}`) + (E.n ? "" : E.l.about + " ") + x.ask); findActs();
  }
  const findActs = () => acts(A("lhint", "تلميح") + A("lsolve", "ورّني الحل") + A("learn", "كل الدروس"));
  function solved(mark) { // the learner's move has been made: the reply and the next move, or the end
    const x = E.l.ex[E.n]; E.mark = mark; put(false, mark);
    if (E.i < x.line.length) { E.done = true; acts(""); wait(800, () => { go(x.line[E.i++]); E.mark = null; put(); if (E.auto) wait(800, () => { go(x.line[E.i++]); solved(null); }); else { E.done = false; say(title("كمّل") + `رد عليك ${ltr(E.last.san)}. وش بعدها؟`); findActs(); } }); return; }
    E.done = true; const last = E.n + 1 === E.l.ex.length;
    if (!E.auto) ping("good");
    const text = title(E.auto ? "الحل" : "صح!", `${E.n + 1} من ${E.l.ex.length}`) + x.why;
    E.auto = false;
    if (!last) { say(text); acts(A("lmore", "الموقف التالي", "cta") + A("learn", "كل الدروس")); }
    else finish(text + `<br>${E.slips ? "خلّصت الدرس. عيده بدون مساعدة عشان تتقنه." : "حلّيت الدرس كله من أول محاولة!"}`, !E.slips);
  }
  async function onFind(lan) {
    const x = E.l.ex[E.n], my = E, before = E.ch.fen(), ch = new Chess(before), m = ch.move(lan);
    board.arrows([]);
    if (lan === lanOf(x.line[E.i])) { go(lan); E.i++; solved("ok"); return; }
    if (ch.isCheckmate()) { go(lan); E.i = x.line.length; solved("ok"); return; }
    // Say honestly whether the other move was weak, or only not the idea of the lesson.
    E.done = true; E.slips++; E.miss++; const t = ++E.tick;
    board.set(ch.fen(), { last: [m.from, m.to], check: kingSq(ch) }); moveSound(m, ch); coach("أشوف نقلتك…"); acts("");
    const [a, z] = await Promise.race([Promise.all([evalOf(before, 2), evalOf(ch.fen(), 2)]), new Promise(r => setTimeout(r, 6000, []))]);
    if (current() !== my || my.tick !== t) return;
    const good = a && z && winOf(a.lines[0]) - (100 - winOf(z.lines[0])) < 5;
    ping(good ? "low" : "bad"); board.badge({ sq: m.to, html: good ? "✓" : "×", color: KINDS[good ? "good" : "blunder"].color });
    coach(title(`${ltr(esc(m.san))} ${good ? "نقلة قوية، بس فيه أوضح" : "مو هذي"}`) + (!good && z && z.lines[0].pv[0] ? `يرد عليك ${ltr(sanOf(ch.fen(), z.lines[0].pv[0]))}. ` : "") + "جرّب غيرها.");
    wait(1500, () => { E.done = false; put(); E.text = title("جرّب مرة ثانية") + x.ask; findActs(); });
  }

  // An endgame against the engine: one search judges the move and gives the reply.
  function turn() {
    E.done = false; if (E.text) coach(E.text);
    acts(A("lhint", "تلميح") + A("lagain", "من البداية") + A("learn", "كل الدروس"));
  }
  async function onPlay(lan) {
    const l = E.l, my = E; board.arrows([]); go(lan); E.moves++; put(); E.done = true;
    const m = E.last, ch = E.ch, t = ++E.tick, live = () => current() === my && my.tick === t;
    if (ch.isCheckmate()) { won(); return; }
    const over = ch.isStalemate() ? "الملك انخنق بدون كش، وصار تعادل." : ch.isDraw() ? "الموقف صار تعادل." : "";
    if (over) { if (l.goal === "draw") won(); else slip(over); return; }
    if (!E.quiet) { coach(title("دور الخصم") + "يفكر…"); acts(""); }
    if (!await engineOk()) { if (live()) { say("ما قدرنا نشغّل المحرك. حدّث الصفحة وجرّب مرة ثانية."); acts(A("learn", "كل الدروس")); } return; }
    const [e] = await Promise.all([evalOf(ch.fen(), 2), new Promise(r => setTimeout(r, 450))]);
    if (!live() || !e || !e.lines.length) { if (live()) { ch.undo(); E.moves--; E.last = null; put(); E.text = title("ما وصل رد المحرك") + "العب النقلة مرة ثانية."; turn(); } return; }
    const reply = e.lines[0].pv[0];
    if (slipped(l.goal, 100 - winOf(e.lines[0]))) { slip(`${l.goal === "draw" ? "هذي تخسّرك." : "هذي تضيّع الفوز."} الرد القوي ${ltr(sanOf(ch.fen(), reply))}.`, reply); return; }
    if (l.goal === "queen" && m.promotion || l.goal === "take" && m.captured || l.goal === "draw" && E.moves >= l.hold) { won(); return; }
    go(reply); put();
    if (ch.isDraw()) { if (l.goal === "draw") won(); else slip("الموقف صار تعادل."); return; }
    E.text = title(`رد عليك ${ltr(E.last.san)}`, l.goal === "draw" ? `اصمد ${l.hold - E.moves}` : `النقلة ${E.moves + 1}`) + l.tips[Math.min(l.tips.length - 1, E.moves >> 1)]; turn();
  }
  function won() {
    E.mark = "ok"; put(false, "ok"); const l = E.l;
    finish(title(l.goal === "draw" ? "مسكت التعادل!" : l.goal === "take" ? "أخذت البيدق!" : l.goal === "queen" && !E.ch.isCheckmate() ? "ترقّى البيدق!" : "كش ملك!") + ((l.goal === "queen" || l.goal === "take") && !E.ch.isCheckmate() ? "الباقي سهل إذا خلّصت درس كش الملك بالوزير أو القلعة. " : "") + (E.slips ? "خلّصت الدرس. عيده بدون مساعدة عشان تتقنه." : "بدون ولا مساعدة!"), !E.slips);
  }
  function slip(text, reply) {
    E.slips++; ping("bad"); E.mark = "no"; board.badge({ sq: E.last.to, html: "×", color: KINDS.blunder.color });
    if (reply) arrow(reply, KINDS.blunder.color);
    say(title("لا، انتبه") + text); acts(A("ltake", "رجّع النقلة", "cta") + A("lagain", "من البداية") + A("learn", "كل الدروس"));
  }

  Object.assign(ACT, {
    learn() { open(); },
    lnext() { start(LESSONS[LESSONS.indexOf(E.l) + 1].id); },
    lagain() { start(E.l.id); }, lrecall() { start(E.l.id, true); },
    lbot() { playFrom(E.ch.fen(), E.l.side); },
    lmore() { E.n++; exercise(); },
    ltake() {
      // Back to the learner's own turn, whoever moved last.
      do E.ch.undo(); while (E.ch.turn() !== E.l.side);
      E.moves--; E.mark = null; E.last = null; board.arrows([]); put(); E.text = title("جرّب نقلة ثانية") + E.l.tips[0]; turn();
    },
    async lhint() {
      const my = E, l = E.l;
      if (l.kind === "line") { if (!E.miss) E.slips++; E.miss = 2; const [san, why] = l.moves[E.i]; arrow(lanOf(san)); say(title(`النقلة ${ltr(san)}`) + why); return; }
      E.slips++;
      if (l.kind === "find") { const s = lanOf(l.ex[E.n].line[E.i]).slice(0, 2); board.sel = s; board.paint(); $("bubble").innerHTML = "حرّك القطعة المحدّدة."; return; }
      const fen = E.ch.fen(), e = await evalOf(fen, 2); if (current() !== my || E.ch.fen() !== fen || !e || !e.lines.length) return;
      const lan = e.lines[0].pv[0]; arrow(lan); say(title(`جرّب ${ltr(sanOf(fen, lan))}`) + l.tips[Math.min(l.tips.length - 1, E.moves >> 1)]);
    },
    lsolve() { E.slips++; E.auto = true; board.arrows([]); go(E.l.ex[E.n].line[E.i++]); solved(null); },
  });
  return { card, screen, back };
}
