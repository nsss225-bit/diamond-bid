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
