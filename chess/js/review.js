// Turns engine evaluations into a game review: a label and a comment for every move, accuracy, and a rating estimate.
import { Chess } from "../lib/chess.js";

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const ANALYSIS = { go: "nodes 120000", opts: { MultiPV: 2 } };
export const DEEP = { go: "nodes 1000000", opts: { MultiPV: 2 } };

// Lichess's published curve from centipawns to winning chances (0–100).
export const winOf = l => l.mate !== null ? (l.mate > 0 ? 100 : 0) : 100 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, l.cp))));

// Evaluation for the side to move, as {lines:[{cp|mate, pv}]}; finished games are scored here, not by the engine.
export function terminal(chess) {
  if (chess.isCheckmate()) return { over: true, lines: [{ cp: null, mate: 0, pv: [] }] };
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { over: true, lines: [{ cp: 0, mate: null, pv: [] }] };
  return null;
}
export async function evaluate(engine, fen, prio = 1, how = ANALYSIS) {
  return terminal(new Chess(fen)) || engine.search({ fen, prio, ...how });
}

// The most the side to move can win by capturing on a square, if both sides then take back sensibly.
export function exchange(ch, sq) {
  const caps = ch.moves({ verbose: true }).filter(m => m.to === sq && m.captured);
  if (!caps.length) return 0;
  const m = caps.reduce((a, b) => VALUE[b.piece] < VALUE[a.piece] ? b : a);
  ch.move(m);
  const g = VALUE[m.captured] - exchange(ch, sq);
  ch.undo();
  return Math.max(0, g);
}
// The piece the side to move can win most from right now: {sq, type, gain}
export function hanging(ch) {
  const seen = {}; let best = null;
  for (const m of ch.moves({ verbose: true })) if (m.captured && !seen[m.to]) {
    seen[m.to] = 1;
    const gain = exchange(ch, m.to);
    if (gain > (best ? best.gain : 0)) best = { sq: m.to, type: m.captured, gain };
  }
  return best;
}

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const moveAccuracy = loss => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

function sideAccuracy(rows, wins) {
  if (!rows.length) return null;
  // Moves in tense stretches count more, as on Lichess.
  const size = Math.max(2, Math.min(8, Math.round(wins.length / 10)));
  let sw = 0, s = 0, h = 0;
  for (const r of rows) {
    const w = wins.slice(Math.max(0, r.i + 2 - size), r.i + 2), m = mean(w);
    const vol = Math.max(0.5, Math.min(12, Math.sqrt(mean(w.map(x => (x - m) ** 2)))));
    sw += vol; s += vol * r.acc; h += 1 / Math.max(1, r.acc);
  }
  return (s / sw + rows.length / h) / 2;
}

// Phase of the game by what is left on the board.
function phaseOf(fen, ply) {
  const b = fen.split(" ")[0], big = (b.match(/[nbrq]/gi) || []).length;
  return big <= 6 ? "end" : ply < 20 && big >= 11 ? "open" : "mid";
}

// Rating estimate from accuracy, roughly fitted to a few games between the bots (tools/calibrate.mjs), nudged by opponent and result.
export const CURVE = [[45, 100], [56, 350], [68, 700], [75, 1000], [82, 1350], [88, 1700], [92, 2100], [96, 2600], [99, 3000]];
export function ratingFrom(acc, opp, score) {
  let r = CURVE[0][1];
  if (acc >= CURVE.at(-1)[0]) r = CURVE.at(-1)[1];
  else for (let i = 1; i < CURVE.length; i++) {
    const [a, x] = CURVE[i - 1], [b, y] = CURVE[i];
    if (acc >= a && acc < b) { r = x + (y - x) * (acc - a) / (b - a); break; }
  }
  if (opp != null) r = 0.7 * r + 0.3 * (opp + (score - 0.5) * 500);
  return Math.max(100, Math.round(r / 50) * 50);
}

// moves: SAN list. evals[i]: evaluation of the position before move i (one more than moves). bookPly: moves still in theory.
export function reviewGame({ start, moves, evals, bookPly = 0 }) {
  const ch = start ? new Chess(start) : new Chess();
  const rows = [], wins = [];
  const white = i => { const l = evals[i].lines[0]; const w = winOf(l); return ch.turn() === "w" ? w : 100 - w; };
  wins.push(white(0));
  moves.forEach((san, i) => {
    const before = ch.fen(), color = ch.turn(), legal = ch.moves().length;
    const ev = evals[i], best = ev.lines[0], second = ev.lines[1];
    const m = ch.move(san), after = ch.fen(), mated = ch.isCheckmate();
    const next = evals[i + 1], reply = next.lines[0];
    wins.push(white(i + 1));
    const w0 = winOf(best), isBest = best.pv[0] === m.lan;
    let w1 = mated ? 100 : 100 - winOf(reply);
    let loss = isBest || mated ? 0 : Math.max(0, w0 - w1);
    const prev = rows[i - 1];
    const r = { i, san: m.san, lan: m.lan, from: m.from, to: m.to, piece: m.piece, captured: m.captured, promotion: m.promotion, color, before, after, loss, w0, w1,
      acc: moveAccuracy(loss), phase: phaseOf(before, i), best: best.pv, isBest, reply: next.lines[0].pv, cp: reply, evalBefore: best, mated };
    let k;
    if (i < bookPly) k = "book";
    else if (legal === 1) k = "forced";
    else if (mated || isBest || loss < 0.5) k = "best";
    else if (loss < 2) k = "excellent";
    else if (loss < 5) k = "good";
    else if (loss < 10) k = "inaccuracy";
    else if (loss < 20) k = "mistake";
    else k = "blunder";
    if (k === "best" && !mated) {
      // A real sacrifice: a piece (not a pawn) can now be won for less than it is worth, and the position stays good.
      const h = hanging(ch), cost = h ? h.gain - (m.captured ? VALUE[m.captured] : 0) : 0;
      const only = second ? w0 - winOf(second) : 0;
      const mateSac = best.mate > 0 && best.mate <= 6 && (!second || !(second.mate > 0));
      if (h && h.type !== "p" && cost >= 2 && !m.promotion && w1 >= 50 && (mateSac || (w0 < 98 && (!second || winOf(second) < 95)))) { k = "brilliant"; r.sac = h; }
      else if (isBest && only >= 12 && w1 >= 35 && w0 < 99.5 && !(prev && prev.captured && prev.to === m.to)) k = "great";
    }
    // The other side just slipped and this move lets them off.
    if (["inaccuracy", "mistake", "blunder"].includes(k) && prev && prev.loss >= 10 && w0 >= 60 && w1 >= 40) k = "miss";
    if (best.mate > 0 && !mated && !(reply.mate !== null && reply.mate <= 0) && loss >= 2 && w1 >= 50) k = "miss";
    r.kind = k;
    rows.push(r);
  });
  const side = c => {
    const rs = rows.filter(r => r.color === c), counts = {};
    rs.forEach(r => { counts[r.kind] = (counts[r.kind] || 0) + 1; });
    const phases = {};
    for (const p of ["open", "mid", "end"]) phases[p] = sideAccuracy(rs.filter(r => r.phase === p), wins);
    return { accuracy: sideAccuracy(rs, wins), counts, phases };
  };
  return { rows, wins, w: side("w"), b: side("b") };
}
