// Moves queued while the bot is thinking. They are checked for real only when their turn comes.
export const LIMIT = 8;
const F = "abcdefgh";
export function pieces(fen) { // {e1: "wk", …}
  const m = {};
  fen.split(" ")[0].split("/").forEach((row, r) => { let f = 0; for (const c of row) if (+c) f += +c; else m[F[f++] + (8 - r)] = (c < "a" ? "w" : "b") + c.toLowerCase(); });
  return m;
}
// The board as it will look once the queued moves are played.
export function after(fen, queue) {
  const m = pieces(fen);
  for (const { from, to } of queue) {
    const p = m[from]; if (!p) break;
    delete m[from]; m[to] = p[1] === "p" && /[18]$/.test(to) ? p[0] + "q" : p;
    if (p[1] === "k" && from[0] === "e" && "cg".includes(to[0]) && from[1] === to[1]) {
      const a = (to[0] === "g" ? "h" : "a") + to[1], b = (to[0] === "g" ? "f" : "d") + to[1];
      if (m[a] === p[0] + "r") { m[b] = m[a]; delete m[a]; }
    }
  }
  return m;
}
export function toFen(m) {
  let s = "";
  for (let r = 8; r; r--) { for (const f of F) { const p = m[f + r]; s += p ? (p[0] === "w" ? p[1].toUpperCase() : p[1]) : "1"; } if (r > 1) s += "/"; }
  return s;
}
// Every square the piece could reach if the way were clear: things move before a premove is played.
export function reach(m, sq) {
  const p = m[sq]; if (!p) return [];
  const x = F.indexOf(sq[0]), y = +sq[1], up = p[0] === "w" ? 1 : -1, home = p[0] === "w" ? 1 : 8, out = [];
  for (let i = 0; i < 8; i++) for (let j = 1; j < 9; j++) {
    const dx = i - x, dy = j - y, a = Math.abs(dx), b = Math.abs(dy); if (!a && !b) continue;
    const line = !a || !b, diag = a === b;
    const ok = { r: line, b: diag, q: line || diag, n: a * b === 2, k: a < 2 && b < 2,
      p: (a < 2 && dy === up) || (!a && dy === 2 * up && y === home + up) }[p[1]]
      || (p[1] === "k" && sq === "e" + home && !b && a === 2 && m[(dx > 0 ? "h" : "a") + home] === p[0] + "r");
    if (ok) out.push(F[i] + j);
  }
  return out;
}
