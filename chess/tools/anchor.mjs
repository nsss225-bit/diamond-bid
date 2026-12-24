// Plays one of our bots against Stockfish's own strength limit, to see where it stands.
// node tools/anchor.mjs <bot id> <UCI_Elo 1320-3190 | other bot id> [seconds to play for]
import { Chess } from "../lib/chess.js";
import { nodeEngine } from "./node-engine.mjs";
import { BOTS, botById } from "../js/bots.js";
import { botMove } from "../js/brain.js";
const [id, foe, secs = 50] = process.argv.slice(2);
const A = botById(id).think, B = +foe ? { elo: +foe, go: "movetime 80" } : botById(foe).think;
const e = await nodeEngine(), end = Date.now() + secs * 1000;
let s = 0, n = 0;
out: for (let g = 0; ; g++) {
  const ch = new Chess(), aw = g % 2 === 0; let w = .5;
  for (let i = 0; i < 160; i++) {
    if (ch.isGameOver()) { if (ch.isCheckmate()) w = ch.turn() === "b" ? 1 : 0; break; }
    if (Date.now() > end) break out;
    if (i % 6 === 5) { // call decided games early
      const l = (await e.search({ fen: ch.fen(), go: "depth 9" })).lines[0], c = (l.mate !== null ? l.mate * 1e4 : l.cp) * (ch.turn() === "w" ? 1 : -1);
      if (Math.abs(c) > 900) { w = c > 0 ? 1 : 0; break; }
    }
    ch.move(await botMove(e, ch.fen(), (ch.turn() === "w") === aw ? A : B));
  }
  s += aw ? w : 1 - w; n++;
}
console.log(`${id} v ${foe}: ${s}/${n}`); e.quit();
