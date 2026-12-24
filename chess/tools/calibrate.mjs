// Plays bots against each other and prints score and average accuracy per bot.
// node tools/calibrate.mjs [games per pair] [first bot] [last bot] [1 = also measure accuracy, slower]
import { Chess } from "../lib/chess.js";
import { nodeEngine } from "./node-engine.mjs";
import { BOTS } from "../js/bots.js";
import { botMove } from "../js/brain.js";
import { evaluate, reviewGame } from "../js/review.js";
const [n = 4, from = 0, to = BOTS.length - 2, full = 0] = process.argv.slice(2).map(Number);
const e = await nodeEngine(), acc = {};
for (let k = from; k <= to; k++) {
  const A = BOTS[k], B = BOTS[k + 1]; let s = 0;
  for (let g = 0; g < n; g++) {
    const ch = new Chess(), evals = [], aWhite = g % 2 === 0;
    while (!ch.isGameOver() && ch.history().length < 120) {
      const bot = (ch.turn() === "w") === aWhite ? A : B;
      if (full) evals.push(await evaluate(e, ch.fen()));
      ch.move(await botMove(e, ch.fen(), bot.think));
    }
    evals.push(await evaluate(e, ch.fen()));
    const last = evals.at(-1).lines[0], stm = ch.turn();
    let w = ch.isCheckmate() ? (stm === "b" ? 1 : 0) : ch.isGameOver() ? .5 : (() => { const c = (last.mate ? last.mate * 1e4 : last.cp) * (stm === "w" ? 1 : -1); return c > 200 ? 1 : c < -200 ? 0 : .5; })();
    s += aWhite ? w : 1 - w;
    if (!full) continue;
    const r = reviewGame({ moves: ch.history(), evals });
    (acc[A.id] ||= []).push((aWhite ? r.w : r.b).accuracy); (acc[B.id] ||= []).push((aWhite ? r.b : r.w).accuracy);
  }
  console.log(`${A.id} ${A.rating} v ${B.id} ${B.rating}: ${s}/${n}`);
}
for (const id in acc) console.log(id, (acc[id].reduce((a, b) => a + b) / acc[id].length).toFixed(1));
e.quit();
