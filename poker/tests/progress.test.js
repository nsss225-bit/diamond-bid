// Run: node poker/tests/progress.test.js
const P = require("../js/progress.js"), E = require("../js/engine.js"), B = require("../js/bots.js");
let failures = 0, checks = 0;
const eq = (a, b, m) => { checks++; if (JSON.stringify(a) !== JSON.stringify(b)) { failures++; console.log(`FAIL: ${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); } };
const hand = o => ({ won: false, showdown: false, cat: -1, pot: 0, flop: false, knocked: 0, place: 0, players: 6, ...o });
let p = P.fresh();
eq(P.takeGift(p, "2026-12-29"), 200, "first gift"); eq(P.takeGift(p, "2026-12-29"), 0, "one gift a day");
eq(P.takeGift(p, "2026-12-28"), 0, "turning the clock back gives nothing");
eq(P.takeGift(p, "2027-02-10"), 250, "six weeks away: the ladder carries on");
eq(P.dayKey(new Date(2027, 0, 5, 23, 59)), "2027-01-05", "days are local");
for (const n of [2, 4, 6]) { let t = 0; for (let k = 1; k <= n; k++) t += P.prize(1000, n, k); eq(t, 1000 * n, `${n} players: prizes equal buy-ins`); }
p = P.fresh();
eq([P.payIn(p, "riverboat"), P.payIn(p, "backroom"), p.chips], [false, true, 800], "a closed room can't be entered; an open one costs its buy-in");
let r = P.endGame(p, { room: "backroom", buyIn: 200, players: 6, place: 1 });
eq([r.won, r.opened.id, p.chips, P.isOpen(p, "riverboat")], [720, "riverboat", 1520, true], "winning pays and opens the next room");
r = P.endGame(p, { room: "backroom", buyIn: 200, players: 6, place: 1 }); eq(r.opened, null, "only once");
p = P.fresh(); r = P.endGame(p, { room: "friendly", buyIn: 0, players: 2, place: 1 }); eq([r.won, r.opened], [0, null], "a friendly game pays no chips and opens nothing");
p = P.fresh(); p.chips = 0; r = P.endGame(p, { room: "backroom", buyIn: 200, players: 6, place: 6 }); eq([r.topped, p.chips], [true, 200], "broke players can always play again");
// Goals
const seen = new Set(); for (let d = 1; d < 29; d++) for (let m = 1; m < 10; m++) { P.newDay(p, `2027-0${m}-${String(d).padStart(2, "0")}`); p.goals.list.forEach(g => seen.add(g.id)); }
eq(seen.size, 9, "every goal comes up");
p = P.fresh(); p.goals = { day: "x", list: [{ id: "win5", n: 4, done: false }] };
let out = P.countHand(p, hand({ won: true, pot: 60 }), "x"); eq([out[0].kind, p.chips], ["goal", 1100], "a finished goal pays");
P.countHand(p, hand({ won: true }), "x"); eq(p.chips, 1100, "and pays once");
p = P.fresh(); out = P.countHand(p, hand({ won: true, showdown: true, cat: 5 }), "x"); eq([out.some(o => o.kind === "first"), p.hands[5]], [true, 1], "first flush is collected");
eq([P.levelOf(0).level, P.levelOf(99).level, P.levelOf(100).level, P.levelOf(250).level], [1, 1, 2, 3], "levels");
eq(P.addXp(P.fresh(), 100)[0].looks.map(l => l.id), ["ocean"], "level 2 opens Ocean");
// Real games end to end: how many hands goals take, and that events agree with the results
{
  const q = P.fresh(); let hands = 0, games = 0, bad = 0;
  while (games < 12) {
    const s = E.newMatch(Array.from({ length: 6 }, () => ({ name: "x" }))); games++;
    while (s.winner == null && !s.seats[0].place) {
      if (s.phase === "over") E.newHand(s); else if (s.phase === "deal") E.next(s); else { const i = s.toAct; E.act(s, i, B.decide(E.viewFor(s, i), i, i ? "easy" : "normal")); }
      if (s.phase === "over") { const e = P.handEvent(s, 0); hands++; if (e.won && e.showdown && e.cat < 0 || e.won !== s.seats[0].stack > s.seats[0].start) bad++; P.countHand(q, e, "day" + (games / 2 | 0)); }
    }
    P.endGame(q, { room: "backroom", buyIn: 0, players: 6, place: s.seats[0].place });
  }
  eq(bad, 0, "hand events are consistent"); console.log(`after ${games} games (${hands} hands): level ${P.levelOf(q.xp).level}, hands won with ${q.hands}`);
}
console.log(failures ? `${failures} of ${checks} failed` : `All ${checks} checks passed`); process.exit(failures ? 1 : 0);
