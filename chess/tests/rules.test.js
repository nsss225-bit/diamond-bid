// npm test — reviews known games with the real engine and checks the labels.
import assert from "assert/strict";
import { readFileSync } from "fs";
import { Chess } from "../lib/chess.js";
import { nodeEngine } from "../tools/node-engine.mjs";
import { evaluate, reviewGame, ratingFrom, hanging } from "../js/review.js";
import { setOpenings, opening, explain } from "../js/coach.js";
import { botMove } from "../js/brain.js";
import { BOTS } from "../js/bots.js";
import { splitPgn, readPgn } from "../js/pgn.js";
// PGN: chess.com style clocks, comments, variations, several games, set positions, junk.
const cc = `[Event "Live Chess"]\r\n[White "a<b>"]\r\n[Black "bob"]\r\n[Result "0-1"]\r\n[WhiteElo "812"]\r\n[BlackElo "?"]\r\n\r\n1. e4 {[%clk 0:09:58.1]} 1... e5 {[%clk 0:09:55]} 2. Nf3 $1 (2. f4 exf4) 2... Nc6 0-1\r\n`;
const g1 = readPgn(cc);
assert.deepEqual([g1.moves, g1.white, g1.we, g1.be, g1.score, g1.start], ["e4 e5 Nf3 Nc6", "a<b>", 812, null, 0, null]);
assert.equal(splitPgn(cc + "\n" + cc + "\n" + cc).length, 3);
assert.equal(readPgn(splitPgn(cc + "\n" + cc)[1]).moves, g1.moves);
assert.equal(readPgn("1. f3 e5 2. g4 Qh4#").score, 0);
assert.equal(readPgn("e4 e5 Nf3").moves, "e4 e5 Nf3");
assert.equal(readPgn("1. e4 e5 *").score, null);
const set = readPgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 b - - 0 30"]\n\n30... Kd7 31. e4 *');
assert.equal(set.moves, "Kd7 e4"); assert.ok(set.start.startsWith("4k3"));
for (const bad of ["", "hello", "1. e4 e5 2. Ke4", "https://www.chess.com/game/live/1"]) assert.equal(readPgn(bad), null);
// Training: mistakes become puzzles, progress survives another review, deleted games stay deleted.
import { fromReview, addPuzzles, grade, due, mastered, daysUntil } from "../js/train.js";
import { merge } from "../js/store.js";
{
  const row = (i, color, kind, w0 = 60) => ({ i, color, kind, w0, best: ["e2e4"], before: "f" + i, san: "a3", lan: "a2a3", from: "a2", to: "a3" });
  const rows = [row(0, "w", "blunder"), row(1, "b", "blunder"), row(2, "w", "best"), row(3, "w", "miss", 5), row(4, "w", "mistake")], g = { id: 7, color: "w" };
  const now = +new Date(2026, 0, 31, 23, 50);
  let l = addPuzzles([], g, fromReview(g, rows, "x", now));
  assert.deepEqual(l.map(p => p.id), ["7:0", "7:4"]); assert.equal(due(l, now).length, 2);
  grade(l[0], true, now); assert.equal(daysUntil(l[0].due, now), 1); assert.equal(due(l, now + 6e5 * 2).length, 2); // past midnight
  l = addPuzzles(l, g, fromReview(g, rows, "x", now)); assert.equal(l.length, 2); assert.equal(l[0].box, 1);
  for (let i = 0; i < 4; i++) grade(l[0], true, now); assert.ok(mastered(l[0])); assert.equal(due(l, now * 2).length, 1);
  grade(l[1], true, now); grade(l[1], false, now); assert.equal(l[1].box, 0);
  const m = merge({ at: 2, games: [], puz: [{ id: "7:0", g: 7, t: 1, box: 0 }], gone: [9] }, { at: 1, games: [{ id: 9 }, { id: 7 }], puz: [{ id: "7:0", g: 7, t: 5, box: 2 }, { id: "9:1", g: 9, t: 9 }] });
  assert.deepEqual(m.games.map(g => g.id), [7]); assert.deepEqual(m.puz.map(p => [p.id, p.box]), [["7:0", 2]]);
}
// Daily plan and weakness report.
import { makeDay, count, allDone, streak, mergeDay, fit, dayKey, dayBefore } from "../js/daily.js";
import { forks, wins, lessonFor, weaknesses, nextLesson, THEMES } from "../js/report.js";
import { lessonById } from "../js/lessons.js";
{
  const now = +new Date(2026, 11, 31, 23, 0), day = makeDay({ due: 9, lesson: { id: "fork", why: null }, unseen: 3 }, now);
  assert.equal(day.d, "2026-12-31"); assert.deepEqual(day.t.map(t => [t.k, t.n]), [["puz", 5], ["lesson", 1], ["game", 1]]);
  assert.equal(makeDay({ due: 0, lesson: { id: "fork" }, unseen: 3 }, now).t[0].k, "review"); assert.equal(makeDay({ due: 0, lesson: { id: "fork" }, unseen: null }, now).t.length, 2);
  assert.equal(count(day, "puz"), null); fit(day, 1, () => true); assert.equal(day.t[0].n, 2); assert.ok(count(day, "puz")); assert.equal(count(day, "puz"), null);
  count(day, "lesson"); assert.ok(!allDone(day)); count(day, "game"); assert.ok(allDone(day));
  assert.equal(dayBefore("2027-01-01"), "2026-12-31"); assert.equal(dayBefore("2026-02-28", -1), "2026-03-01"); assert.equal(dayKey(now + 72e5), "2027-01-01");
  assert.deepEqual(streak(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-29", "2026-12-30"], now), { now: 2, best: 3 });
  assert.equal(streak(["2026-12-29"], now).now, 0); assert.equal(streak([], now).now, 0);
  assert.deepEqual(mergeDay({ d: "x", t: [{ k: "puz", n: 3, c: 1 }] }, { d: "x", t: [{ k: "puz", n: 5, c: 4 }] }).t[0].c, 3);
  const m = merge({ at: 2, games: [{ id: 1, acc: 5 }], done: ["b"], day: { d: "1", t: [] } }, { at: 1, games: [{ id: 1, rep: 7 }], done: ["a"], day: { d: "2", t: [] } });
  assert.deepEqual(m.done, ["a", "b"]); assert.equal(m.day.d, "2"); assert.deepEqual(m.games, [{ id: 1, rep: 7, acc: 5 }]);
  assert.equal(lessonFor({ moves: "d4 d5 c4 h6", color: "w", start: "x" }), null);
  assert.equal(wins("3q2k1/5pp1/7p/8/8/8/5PPP/3R2K1 w - - 0 1", ["d1d8", "g8h7", "h2h3"]), 9);
  assert.equal(wins("3rr1k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", ["d1d8", "e8d8", "h2h3"]), 0); assert.equal(wins(new Chess().fen(), []), 0);
  assert.ok(forks("2q2rk1/pp3ppp/8/3N4/8/8/PPP2PPP/3R2K1 w - - 0 1", "d5e7")); assert.ok(!forks(new Chess().fen(), "g1f3"));
  assert.equal(lessonFor({ moves: "e4 c6 Nf3 d5 exd5", color: "b" }), "caro"); assert.equal(lessonFor({ moves: "e4 e5 Nf3 Nc6 Bc4 d6", color: "w" }), "italian"); assert.equal(lessonFor({ moves: "e4 e5 Nf3 Nc6 h3", color: "w" }), null);
  for (const k in THEMES) for (const id of THEMES[k].lessons) assert.ok(lessonById(id), id);
  const g = (id, bad) => ({ id, color: "w", result: 0, moves: "e4 e5 Nf3 Nc6 Bc4 d6", rep: { ph: { open: [12, 1100], mid: [12, 700] }, bad, op: ["Italian Game", ""] } });
  const w = weaknesses([g(1, [[4, "hung", 30], [8, "mate", 20]]), g(2, [[6, "hung", 40]]), { id: 3, moves: "e4" }]);
  assert.deepEqual([w.games, w.weak, w.themes[0].k, w.themes[0].count, w.themes[0].in, w.themes[0].ex], [2, "mid", "hung", 2, 2, { id: 2, i: 6 }]);
  assert.deepEqual([w.openings[0].lost, w.openings[0].lesson], [2, "italian"]); assert.equal(nextLesson(w, {}).id, "guard"); assert.equal(nextLesson(w, { guard: 2, trapped: 2, overload: 2 }).id, "mates");
  assert.equal(nextLesson(weaknesses([]), {}).id, "tworooks");
}
// Premoves: geometry only, own squares included (for recaptures), castling, promotion, chains.
import { after, toFen, reach } from "../js/premove.js";
{
  const s0 = new Chess().fen(), m = after(s0, []);
  assert.equal(toFen(m).replace(/1+/g, x => x.length), s0.split(" ")[0]);
  assert.deepEqual(reach(m, "e2").sort(), ["d3", "e3", "e4", "f3"]); assert.ok(reach(m, "f1").includes("e2") && reach(m, "f1").includes("a6"));
  assert.ok(reach(m, "e1").includes("g1") && reach(m, "e8").includes("c8")); assert.ok(!reach(m, "e8").includes("e6"));
  const c = after(s0, [{ from: "g1", to: "f3" }, { from: "f1", to: "c4" }, { from: "e1", to: "g1" }]);
  assert.equal(c.f1, "wr"); assert.equal(c.g1, "wk"); assert.ok(!c.h1); assert.ok(!reach(c, "g1").includes("e1"));
  assert.equal(after("8/P7/8/8/8/8/8/k1K5 w - - 0 1", [{ from: "a7", to: "a8" }]).a8, "wq");
}
const e = await nodeEngine();
setOpenings(readFileSync(new URL("../lib/openings.txt", import.meta.url), "utf8"));
async function review(text) {
  const moves = text.split(" "), ch = new Chess(), evals = [await evaluate(e, ch.fen())], lans = [];
  for (const m of moves) { lans.push(ch.move(m).lan); evals.push(await evaluate(e, ch.fen())); }
  const o = opening(lans), d = reviewGame({ moves, evals, bookPly: o.ply });
  d.o = o; d.show = d.rows.map(r => r.san + ":" + r.kind).join(" "); return d;
}
const opera = await review("e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#");
console.log(opera.show);
const at = (d, san) => d.rows.find(r => r.san === san);
assert.equal(opera.o.ar, "دفاع فيليدور");
assert.equal(at(opera, "Qb8+").kind, "brilliant"); // Morphy's queen sacrifice
assert.equal(at(opera, "Rd8#").kind, "best");
assert.ok(opera.w.accuracy > opera.b.accuracy + 5);
const fool = await review("e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#");
console.log(fool.show);
assert.equal(at(fool, "Nf6").kind, "blunder");
assert.match(explain(at(fool, "Nf6"), null, true), /كش ملك خلال 1/);
const drop = await review("e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Nc3 d6 h3 Qe7 Ng5 h6 Nxf7 Rf8 Nd5 Nxd5 a3 Rxf7");
console.log(drop.show, drop.w.accuracy, drop.b.accuracy);
for (const d of [opera, fool, drop]) for (const r of d.rows) { const t = explain(r, d.o, true); assert.ok(t && !/undefined|null|NaN/.test(t), t); }
assert.equal(hanging(new Chess("4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1")).type, "q");
for (let a = 45; a < 100; a++) assert.ok(ratingFrom(a + 1) >= ratingFrom(a));
for (const b of BOTS) { const f = "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1"; assert.ok(new Chess(f).move(await botMove(e, f, b.think))); }
// An urgent search interrupts a background one, and both still answer.
const bg = e.search({ fen: new Chess().fen(), go: "nodes 400000", prio: 1 }), now = await e.search({ fen: new Chess().fen(), go: "depth 4", prio: 3 });
assert.ok(now.best); assert.ok((await bg).best);
e.quit(); console.log("ok");
