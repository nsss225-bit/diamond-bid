// The weakness report: what kind of mistakes the player's own games contain, by theme, phase and opening. No page code here.
import { Chess } from "../lib/chess.js";
import { VALUE, hanging, exchange } from "./review.js";
import { LESSONS, lessonById } from "./lessons.js";

const BAD = ["miss", "mistake", "blunder"];
// Each kind of mistake, how to describe it, and the lessons that help, best first.
export const THEMES = {
  hung: { name: "قطع بدون حماية", what: "نقلتك تركت قطعة يقدر الخصم ياخذها.", tip: "قبل كل نقلة اسأل: وش يقدر ياخذ بعدها؟", lessons: ["guard", "trapped", "overload"] },
  forked: { name: "وقعت في شوكة", what: "قطعة وحدة للخصم هاجمت هدفين عندك.", tip: "انتبه لقفزات الحصان وكشّات الوزير على قطعك البعيدة.", lessons: ["fork", "decoy"] },
  mated: { name: "ملكك مكشوف", what: "نقلتك سمحت بكش ملك.", tip: "شوف كشّات الخصم أول شي، وافتح لملكك مهرب.", lessons: ["back", "mates", "mates2"] },
  mate: { name: "كش ملك ضاع منك", what: "كان عندك كش ملك وما شفته.", tip: "إذا ملكه مكشوف، جرّب كل الكشّات قبل أي نقلة ثانية.", lessons: ["mates", "mates2", "back"] },
  missfork: { name: "شوكات فاتتك", what: "كان تقدر تهاجم هدفين بنقلة وحدة.", tip: "دوّر على قطعتين له بدون حماية على مسافة قطعة وحدة منك.", lessons: ["fork", "decoy"] },
  free: { name: "قطع ببلاش ما أخذتها", what: "كانت عنده قطعة تقدر تاخذها.", tip: "بعد كل نقلة له، شوف وش صار بدون حماية.", lessons: ["guard", "between", "pin"] },
  shot: { name: "ضربات فاتتك", what: "كان عندك تكتيك يربح قطعة أو أكثر من بيدق خلال كم نقلة.", tip: "شوف كل كش وكل أخذة عندك، واحسب نقلتين بعدها.", lessons: ["disc", "pin", "skewer", "overload", "between"] },
  struck: { name: "ضربات ما شفتها عليك", what: "نقلتك فتحت للخصم تكتيك يربح قطعة أو أكثر من بيدق خلال كم نقلة.", tip: "قبل كل نقلة، تخيّل أقوى كش أو أخذة عند الخصم بعدها.", lessons: ["pin", "skewer", "disc", "guard"] },
  opening: { name: "أخطاء في البداية", what: "خسرت من موقفك في أول النقلات.", tip: "طوّر قطعك، سيطر على الوسط، وبيّت بدري.", lessons: [] },
  quiet: { name: "نقلات ضعّفت موقفك", what: "ما ضاعت قطعة على طول، بس الموقف صار أصعب عليك.", tip: "إذا ما فيه تكتيك، حسّن أضعف قطعة عندك.", lessons: ["file", "outpost", "isolated", "trade"] },
  endgame: { name: "أخطاء في النهايات", what: "النقلة ضيّعت موقفك والقطع قليلة.", tip: "في النهاية الملك قطعة هجوم. ودّه للوسط.", lessons: ["oppwin", "lucena", "kr", "outside"] },
};
export const PHASES = { open: "البداية", mid: "وسط المباراة", end: "النهاية" };

// Does this move safely attack two things worth winning at once?
export function forks(fen, lan) {
  const ch = new Chess(fen); let m; try { m = ch.move(lan); } catch { return false; }
  if (exchange(ch, m.to) > 0) return false;
  const foe = ch.turn(), type = m.promotion || m.piece; let n = 0;
  for (const row of ch.board()) for (const p of row) {
    if (!p || p.color !== foe || p.type === "p" || !ch.attackers(p.square, m.color).includes(m.to)) continue;
    if (p.type === "k" || VALUE[p.type] > VALUE[type] || !ch.attackers(p.square, foe).length) n++;
  }
  return n > 1;
}
// Material (pawns = 1) the side to move wins by the end of the first moves of an engine line, stopping where captures are over.
export function wins(fen, pv) {
  const ch = new Chess(fen), me = ch.turn(); let sum = 0, calm = 0;
  for (let i = 0; i < Math.min(pv.length, 8); i++) {
    let m; try { m = ch.move(pv[i]); } catch { break; }
    const d = (m.captured ? VALUE[m.captured] : 0) + (m.promotion ? VALUE[m.promotion] - 1 : 0);
    if (!d && i > 5) break;
    sum += m.color === me ? d : -d; if (!d) calm = sum;
    if (i === pv.length - 1 || i === 7) calm = Math.min(calm, sum);
  }
  return calm;
}
export function themeOf(r) {
  const a = r.evalBefore, z = r.cp, reply = r.reply[0] || "", best = r.best[0] || "";
  if (a.mate > 0) return "mate";
  if (z.mate > 0 && !(a.mate < 0)) return "mated";
  const h = hanging(new Chess(r.after));
  if (h && h.gain >= 2 && reply.slice(2, 4) === h.sq) return "hung";
  if (reply && forks(r.after, reply)) return "forked";
  const g = hanging(new Chess(r.before));
  if (g && g.gain >= 2 && best.slice(2, 4) === g.sq) return "free";
  if (best && forks(r.before, best)) return "missfork";
  // Nothing at once: follow the engine's line a little. Positions where the material was going anyway are left to the phase.
  const lost = wins(r.after, r.reply), won = wins(r.before, r.best);
  if (won >= 2) return "shot";
  if (lost >= 2 && won > -2) return "struck";
  return { open: "opening", end: "endgame" }[r.phase] || "quiet";
}
// What is kept with a reviewed game: moves and accuracy per phase, the bad moves [index, theme, winning chances lost], the opening.
export function digest(rows, color, opn) {
  const ph = {}, bad = [];
  for (const r of rows) if (r.color === color) {
    const p = ph[r.phase] ||= [0, 0]; p[0]++; p[1] = Math.round(p[1] + r.acc);
    if (BAD.includes(r.kind)) bad.push([r.i, themeOf(r), Math.round(r.loss)]);
  }
  return { ph, bad, op: opn && opn.name ? [opn.name.split(/[:,]/)[0], opn.ar || ""] : null };
}
// The opening lesson that follows this game furthest. Between equals the first (the basic one) counts, once the player's own move led there and it is deep enough to be that opening.
export function lessonFor(game) {
  if (game.start) return null;
  const ms = game.moves.split(" "); let top = 0, id = null, tie = false;
  for (const l of LESSONS) if (l.course === "open" && l.side === game.color) {
    let n = 0; while (n < l.moves.length && l.moves[n][0] === ms[n]) n++;
    if (n > top) { top = n; id = l.id; tie = false; } else if (n === top) tie = true;
  }
  return top < 2 || tie && (top < 5 || (top % 2 ? "w" : "b") !== game.color) ? null : id;
}
export const checkable = g => g.moves.split(" ").length >= 10;
export function weaknesses(games) {
  const seen = games.filter(g => g.rep), themes = {}, phases = {}, ops = {};
  for (const g of seen) {
    for (const [i, k, loss] of g.rep.bad) {
      const t = themes[k] ||= { k, count: 0, loss: 0, in: new Set(), worst: 0 };
      t.count++; t.loss += loss; t.in.add(g.id);
      if (loss > t.worst) { t.worst = loss; t.ex = { id: g.id, i }; }
    }
    for (const p in g.rep.ph) { const q = phases[p] ||= { n: 0, sum: 0 }; q.n += g.rep.ph[p][0]; q.sum += g.rep.ph[p][1]; }
    if (g.rep.op && !g.start) {
      const o = ops[(g.rep.op[1] || g.rep.op[0]) + g.color] ||= { name: g.rep.op[0], ar: g.rep.op[1], color: g.color, n: 0, won: 0, lost: 0, drawn: 0, moves: 0, sum: 0, ids: {} };
      o.n++; o[{ 1: "won", 0: "lost", .5: "drawn" }[g.result] || "none"]++;
      const p = g.rep.ph.open; if (p) { o.moves += p[0]; o.sum += p[1]; }
      const id = lessonFor(g); if (id) o.ids[id] = (o.ids[id] || 0) + 1;
    }
  }
  for (const p in phases) phases[p].acc = phases[p].sum / phases[p].n;
  // A phase is called weak only with enough moves behind it and a real gap to the best one.
  const fair = Object.keys(phases).filter(p => phases[p].n >= 10).sort((a, b) => phases[a].acc - phases[b].acc);
  return {
    games: seen.length, phases, weak: fair.length > 1 && phases[fair.at(-1)].acc - phases[fair[0]].acc >= 3 ? fair[0] : null,
    themes: Object.values(themes).map(t => ({ ...t, in: t.in.size })).sort((a, b) => b.loss - a.loss),
    openings: Object.values(ops).map(o => ({ ...o, acc: o.moves ? o.sum / o.moves : null, lesson: Object.keys(o.ids).sort((a, b) => o.ids[b] - o.ids[a])[0] || null })).sort((a, b) => b.n - a.n),
  };
}
// The lesson for a kind of mistake: the first helpful one not yet mastered.
export function lessonsFor(k, w, learn) {
  const ids = k === "opening" ? [...w.openings].sort((a, b) => (a.acc ?? 100) - (b.acc ?? 100)).map(o => o.lesson).filter(Boolean).concat("italian") : THEMES[k].lessons;
  return ids.find(id => (learn[id] || 0) < 2) || null;
}
const PATH = ["tworooks", "fork", "italian", "kq", "back", "caro", "square", "pin", "guard", "kr", "london", "mates", "oppwin", "skewer", "trade", "qgd", "disc", "oppdraw", "opera", "file", "lucena", "philidor"];
// Today's lesson and why: the costliest weakness first, then the openings they play, then a path from the basics.
export function nextLesson(w, learn) {
  for (const t of w.themes) { const id = lessonsFor(t.k, w, learn); if (id) return { id, why: t.k }; }
  const o = w.openings.find(o => o.lesson && (learn[o.lesson] || 0) < 2); if (o) return { id: o.lesson, why: "plays" };
  const id = [...PATH, ...LESSONS.map(l => l.id)].find(id => lessonById(id) && (learn[id] || 0) < 2);
  return id ? { id, why: null } : { id: "kr", why: null };
}
