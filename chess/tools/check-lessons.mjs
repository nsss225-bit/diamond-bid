// Checks js/lessons.js with the engine: legal lines, sound moves, one clear answer per exercise, endgames that are really won or drawn.
import { Chess } from "../lib/chess.js";
import { nodeEngine } from "./node-engine.mjs";
import { evaluate, winOf, ANALYSIS } from "../js/review.js";
import { readFileSync } from "node:fs";
import { opening, setOpenings } from "../js/coach.js";
import { LESSONS, slipped } from "../js/lessons.js";
setOpenings(readFileSync(new URL("../lib/openings.txt", import.meta.url), "utf8"));
const how = { go: "nodes 400000", opts: { MultiPV: 2 } }, show = l => l.mate != null ? "M" + l.mate : (l.cp / 100).toFixed(1);
let bad = 0; const no = (...a) => { bad++; console.log("BAD", ...a); };
async function run(ls, e) {
  const ev = ch => evaluate(e, ch.fen(), 1, how);
  if (ls.kind === "line") {
    const ch = new Chess(ls.fen); let out = "";
    for (const [i, [san, note]] of ls.moves.entries()) {
      const mine = ch.turn() === ls.side;
      if (mine && i >= (ls.from || 0) && !note) no(ls.id, san, "has no note");
      const w = mine && i >= (ls.from || 0) ? winOf((await ev(ch)).lines[0]) : null;
      let m; try { m = ch.move(san); } catch { no(ls.id, "illegal", san); return; }
      if (m.san !== san) no(ls.id, "written", san, "is", m.san);
      if (w !== null) { const loss = w - (100 - winOf((await ev(ch)).lines[0])); if (loss > (ls.famous ? 45 : ls.sharp ? 16 : 5)) out += ` ${san} loses ${loss.toFixed(0)}%`; }
    }
    if (ls.course === "open") {
      const o = opening(ch.history({ verbose: true }).map(m => m.lan)), l = (await ev(ch)).lines[0];
      console.log("open", ls.id, "|", o.name, "| known", o.ply, "of", ls.moves.length, "| you", (-l.cp / 100).toFixed(1));
      if (o.ply < ls.moves.length - 3) console.log("note", ls.id, "leaves the opening book early");
    }
    if (out) no(ls.id, out);
    if (ch.turn() === ls.side) no(ls.id, "ends on the other side's move");
  } else if (ls.kind === "find") for (const [n, x] of ls.ex.entries()) {
    const ch = new Chess(x.fen);
    for (const [i, san] of x.line.entries()) {
      const r = await ev(ch), [a, b] = r.lines, want = ch.moves({ verbose: true }).find(m => m.san === san);
      if (!want) { no(ls.id, n + 1, "illegal", san); break; }
      if (i % 2 === 0) { const gap = b ? winOf(a) - winOf(b) : 100; if (a.pv[0] !== want.lan || (i === 0 && gap < 8 && !(a.mate > 0 && !(b.mate > 0 && b.mate <= a.mate)))) no(ls.id, n + 1, san, "| engine", a.pv.slice(0, 4).join(" "), show(a), "| then", b && b.pv[0], b && show(b)); }
      else if (a.pv[0] !== want.lan) console.log("note", ls.id, n + 1, "reply", san, "engine", a.pv[0], show(a));
      ch.move(san);
    }
  } else {
    // Play the engine's own moves for both sides, at the strength and by the rules the game uses.
    const ch = new Chess(ls.fen); let n = 0, end = "";
    while (!end && n < 40) {
      let r = await evaluate(e, ch.fen(), 1, ANALYSIS); const m = ch.move(r.lines[0].pv[0]); n++;
      if (ch.isCheckmate()) { end = "mate"; break; }
      r = await evaluate(e, ch.fen(), 1, ANALYSIS); const w = 100 - winOf(r.lines[0]);
      if (ls.goal !== "draw" && ch.isDraw()) end = "drawn"; else if (slipped(ls.goal, w)) end = "called a slip: " + m.san + " " + w.toFixed(0);
      else if (ls.goal === "queen" && m.promotion) end = "queen"; else if (ls.goal === "take" && m.captured) end = "take";
      else if (ls.goal === "draw" && (ch.isDraw() || n >= ls.hold)) end = "draw"; else { ch.move(r.lines[0].pv[0]); if (ls.goal === "draw" && ch.isDraw()) end = "draw"; }
    }
    if (end !== ls.goal && !(ls.goal === "queen" && end === "mate")) no(ls.id, "ends in", end || "nothing after 40 moves");
    for (const san of ls.wrong || []) { const c = new Chess(ls.fen); c.move(san); const w = 100 - winOf((await evaluate(e, c.fen(), 1, ANALYSIS)).lines[0]); if (!slipped(ls.goal, w)) no(ls.id, san, "should be called a slip", w.toFixed(0)); }
    console.log("end", ls.id, end, "in", n);
  }
}
const only = process.argv[2], list = LESSONS.filter(l => !only || l.course === only); // e.g. "open" for one course
await Promise.all([1, 2, 3, 4].map(async () => { const e = await nodeEngine(); while (list.length) await run(list.shift(), e); e.quit(); }));
console.log(bad ? bad + " problems" : "lessons ok"); process.exit(bad ? 1 : 0);
