// Words for the review: labels, openings, and what to say about a move.
import { Chess } from "../lib/chess.js";
import { hanging, VALUE } from "./review.js";

export const KINDS = {
  brilliant: { name: "عبقرية", sym: "!!", color: "#12a594" },
  great: { name: "رائعة", sym: "!", color: "#3d7fc4" },
  best: { name: "الأفضل", sym: "★", color: "#5d9e3a" },
  excellent: { name: "ممتازة", sym: "✓", color: "#6fae4b" },
  good: { name: "جيدة", sym: "+", color: "#7d9f78" },
  book: { name: "افتتاحية", sym: "B", color: "#a5805d" },
  inaccuracy: { name: "غير دقيقة", sym: "?!", color: "#e0a81c" },
  mistake: { name: "خطأ", sym: "?", color: "#e57f25" },
  miss: { name: "فرصة ضائعة", sym: "×", color: "#e8604c" },
  blunder: { name: "خطأ فادح", sym: "??", color: "#d92f3a" },
  forced: { name: "إجبارية", sym: "→", color: "#78909a" },
};
export const PIECE = { p: "البيدق", n: "الحصان", b: "الفيل", r: "القلعة", q: "الوزير", k: "الملك" };
export const ltr = s => `<bdi dir="ltr">${s}</bdi>`;

const AR = { "King's Pawn Game": "افتتاح بيدق الملك", "King's Pawn Opening": "افتتاح بيدق الملك", "Queen's Pawn Game": "افتتاح بيدق الوزير", "Sicilian Defense": "الدفاع الصقلي", "French Defense": "الدفاع الفرنسي", "Caro-Kann Defense": "دفاع كارو-كان", "Italian Game": "الافتتاح الإيطالي", "Giuoco Piano": "الافتتاح الإيطالي", "Ruy Lopez": "الافتتاح الإسباني", "Scotch Game": "الافتتاح الاسكتلندي", "Vienna Game": "افتتاح فيينا", "Queen's Gambit": "غامبيت الوزير", "Queen's Gambit Accepted": "غامبيت الوزير المقبول", "Queen's Gambit Declined": "غامبيت الوزير المرفوض", "King's Gambit": "غامبيت الملك", "King's Gambit Accepted": "غامبيت الملك المقبول", "King's Gambit Declined": "غامبيت الملك المرفوض", "Slav Defense": "الدفاع السلافي", "Semi-Slav Defense": "الدفاع شبه السلافي", "King's Indian Defense": "الدفاع الهندي الملكي", "Queen's Indian Defense": "الدفاع الهندي الوزيري", "Nimzo-Indian Defense": "دفاع نيمزو الهندي", "Indian Defense": "الدفاع الهندي", "Grünfeld Defense": "دفاع غرونفيلد", "London System": "نظام لندن", "English Opening": "الافتتاح الإنجليزي", "Scandinavian Defense": "الدفاع الإسكندنافي", "Pirc Defense": "دفاع بيرتس", "Modern Defense": "الدفاع الحديث", "Alekhine Defense": "دفاع أليخين", "Philidor Defense": "دفاع فيليدور", "Russian Game": "الدفاع الروسي", "Four Knights Game": "افتتاح الأحصنة الأربعة", "Three Knights Opening": "افتتاح الأحصنة الثلاثة", "Bishop's Opening": "افتتاح الفيل", "Center Game": "افتتاح الوسط", "King's Knight Opening": "افتتاح حصان الملك", "Catalan Opening": "الافتتاح الكتالاني", "Dutch Defense": "الدفاع الهولندي", "Benoni Defense": "دفاع بينوني", "Réti Opening": "افتتاح ريتي", "Bird Opening": "افتتاح بيرد", "Zukertort Opening": "افتتاح زوكرتورت", "Tarrasch Defense": "دفاع تاراش", "Danish Gambit": "الغامبيت الدنماركي", "Trompowsky Attack": "هجوم ترومبوفسكي", "Nimzowitsch Defense": "دفاع نيمزوفيتش", "King's Indian Attack": "الهجوم الهندي الملكي", "Bongcloud Attack": "هجوم بونغ كلاود", "Ponziani Opening": "افتتاح بونزياني" };

let LINES = [];
export const setOpenings = text => { LINES = text.split("\n").map(l => { const [m, eco, name] = l.split("|"); return { m, eco, name }; }); };
// Longest named line the game followed, and how many moves stayed inside known theory.
export function opening(lans) {
  let name = null, ply = 0, pre = "", pool = LINES;
  for (let i = 0; i < lans.length && i < 40; i++) {
    pre += (i ? " " : "") + lans[i];
    pool = pool.filter(l => l.m.startsWith(pre) && (l.m.length === pre.length || l.m[pre.length] === " "));
    if (!pool.length) break;
    ply = i + 1;
    const hit = pool.find(l => l.m === pre); if (hit) name = hit;
  }
  if (!name) return { ply, name: null };
  const ar = AR[name.name.split(/[:,]/)[0]];
  return { ply, eco: name.eco, name: name.name, ar };
}

export function evalText(l, whiteToMove) {
  const s = whiteToMove ? 1 : -1;
  if (l.mate !== null) return l.mate === 0 ? "#" : (l.mate * s > 0 ? "+" : "-") + "M" + Math.abs(l.mate);
  const v = l.cp * s / 100; return (v > 0 ? "+" : v < 0 ? "-" : "") + Math.abs(v).toFixed(1);
}
export function sanOf(fen, lan) { try { return new Chess(fen).move(lan).san; } catch { return lan; } }

// One or two sentences on a reviewed move (HTML; everything in it is generated here).
export function explain(r, opn, mine) {
  const who = mine ? "" : "الخصم: ", bestSan = r.best[0] ? sanOf(r.before, r.best[0]) : "";
  const better = r.isBest || !bestSan ? "" : ` الأفضل كانت ${ltr(bestSan)}.`;
  if (r.mated) return "كش ملك! بهذي النقلة انتهت المباراة.";
  switch (r.kind) {
    case "book": return opn && opn.name ? `نقلة معروفة من ${opn.ar || "افتتاحية"} ${ltr(opn.name)}.` : "نقلة افتتاحية معروفة.";
    case "forced": return "ما فيه غيرها، النقلة القانونية الوحيدة.";
    case "brilliant": return `تضحية صحيحة! ${PIECE[r.sac.type]} على ${ltr(r.sac.sq)} معروض للأخذ، ومع ذلك هذي أقوى نقلة في الموقف.`;
    case "great": return r.w0 >= 60 ? "النقلة الوحيدة اللي تحافظ على الأفضلية. أي نقلة ثانية تضيّعها." : "النقلة الوحيدة اللي تمسك الموقف. غيرها كان خسارة.";
    case "best": {
      const h = r.captured && VALUE[r.captured] >= 3 ? ` تكسب ${PIECE[r.captured]} على ${ltr(r.to)}.` : "";
      return (r.san.startsWith("O") ? "تبييت في وقته، والملك صار بأمان." : r.promotion ? "ترقية! البيدق وصل." : "أقوى نقلة في الموقف.") + h;
    }
    case "excellent": return "نقلة قوية، قريبة جدًا من الأفضل." + better;
    case "good": return "نقلة معقولة، بس فيه أقوى منها." + better;
  }
  const a = r.evalBefore, z = r.cp;
  let why = "";
  if (z.mate > 0 && !(a.mate < 0)) why = `تسمح بكش ملك خلال ${z.mate} ${z.mate > 2 && z.mate < 11 ? "نقلات" : "نقلة"}.`;
  else if (a.mate > 0) why = a.mate === 1 ? "كان فيه كش ملك بنقلة وحدة!" : `ضاع كش ملك خلال ${a.mate} نقلات.`;
  else {
    const ch = new Chess(r.after), h = hanging(ch), reply = r.reply[0] || "";
    if (h && h.gain >= 1 && reply.slice(2, 4) === h.sq) why = h.sq === r.to ? `${PIECE[h.type]} راح لخانة يقدر الخصم ياخذه فيها (${ltr(h.sq)}).` : `تترك ${PIECE[h.type]} على ${ltr(h.sq)} بدون حماية كافية.`;
    else {
      const b = r.best[0]; let cap = null; try { cap = b && new Chess(r.before).move(b).captured; } catch { /* no line */ }
      const g = cap && hanging(new Chess(r.before));
      if (g && g.sq === b.slice(2, 4) && !r.isBest) why = `كان ممكن أخذ ${PIECE[g.type]} على ${ltr(g.sq)}.`;
      else if (reply) why = `الرد القوي عليها ${ltr(sanOf(r.after, reply))}.`;
    }
  }
  const lead = { inaccuracy: "مو أدق نقلة.", mistake: "خطأ يغيّر الموقف.", miss: "فرصة ضاعت.", blunder: "خطأ كبير!" }[r.kind];
  return `${lead} ${why}${better}`;
}
