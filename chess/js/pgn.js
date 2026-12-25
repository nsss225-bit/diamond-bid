// Reads games pasted or opened as PGN (chess.com, Lichess, or a bare list of moves).
import { Chess } from "../lib/chess.js";

// A file can hold many games: a new one starts at the first tag after some moves.
export function splitPgn(text) {
  const out = []; let cur = [], moves = false, depth = 0;
  for (const line of text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").split("\n")) {
    const tag = !depth && /^\s*\[\w+\s+"/.test(line);
    if (tag && moves) { out.push(cur.join("\n")); cur = []; moves = false; }
    if (!tag && line.trim()) moves = true;
    if (!tag) for (const c of line) { if (c === "{") depth = 1; else if (c === "}") depth = 0; }
    cur.push(line);
  }
  if (cur.join("").trim()) out.push(cur.join("\n"));
  return out;
}
const RES = { "1-0": 1, "0-1": 0, "1/2-1/2": .5 };
// Returns the game, or null when it can't be read as standard chess.
export function readPgn(text) {
  try {
    const ch = new Chess(); ch.loadPgn(text.trim());
    const moves = ch.history(); if (!moves.length) return null;
    const h = ch.getHeaders(), str = v => v && !/^\?*$/.test(v) ? String(v).slice(0, 40) : "", elo = v => +v > 0 && +v < 4000 ? Math.round(+v) : null;
    const start = h.FEN && h.FEN !== new Chess().fen() ? h.FEN : null;
    // The final position settles the result when the tag is missing.
    const white = ch.isCheckmate() ? (ch.turn() === "b" ? 1 : 0) : ch.isStalemate() || ch.isInsufficientMaterial() ? .5 : RES[h.Result] ?? null;
    return { moves: moves.join(" "), start, white: str(h.White), black: str(h.Black), we: elo(h.WhiteElo), be: elo(h.BlackElo), date: str(h.Date), score: white, reason: ch.isCheckmate() ? "mate" : ch.isStalemate() ? "stale" : null };
  } catch { return null; }
}
