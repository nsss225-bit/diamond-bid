// How a bot picks its move.
import { Chess } from "../lib/chess.js";

// think: slip = how loosely it chooses between moves (centipawns); depth = how far it looks;
// miss = chance per move of not looking at all beyond the obvious; elo = use Stockfish's own strength limit.
export async function botMove(engine, fen, think, rnd = Math.random) {
  const legal = new Chess(fen).moves({ verbose: true });
  if (legal.length === 1) return legal[0].lan;
  if (think.elo || think.full) {
    const r = await engine.search({ fen, go: think.go || "movetime 500", prio: 3, opts: think.elo ? { UCI_LimitStrength: true, UCI_Elo: think.elo } : {} });
    return r && r.best;
  }
  const r = await engine.search({ fen, go: "depth " + think.depth, prio: 3, fresh: true, opts: { MultiPV: Math.min(legal.length, think.depth > 7 ? 12 : 40) } });
  if (!r) return null;
  if (!r.lines.length) return r.best;
  const val = l => l.mate !== null ? (l.mate > 0 ? 3000 - 50 * l.mate : -3000 - 50 * l.mate) : Math.max(-2000, Math.min(2000, l.cp));
  const top = val(r.lines[0]);
  const blind = rnd() < think.miss;
  const slip = think.slip * (blind ? 4 : 1);
  const w = r.lines.map(l => {
    const m = legal.find(x => x.lan === l.pv[0]);
    let loss = top - val(l);
    // People see captures, checks and simple mates more easily than quiet moves.
    if (m && m.captured) loss *= 0.75;
    if (m && m.san.includes("+")) loss *= 0.85;
    if (m && m.piece === "k" && !m.san.startsWith("O") && !m.captured) loss += think.slip * 0.6;
    return Math.exp(-Math.min(loss, 1500) / slip);
  });
  let x = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((x -= w[i]) <= 0) return r.lines[i].pv[0];
  return r.lines[0].pv[0];
}
