// Puzzles made from the player's own mistakes, coming back at growing gaps until they stick.
const GAPS = [1, 3, 7, 16], MAX = 150; // days until the next try after each success in a row
const DAY = 864e5, BAD = ["miss", "mistake", "blunder"];

// Due at the start of the local day, so "tomorrow" means any time tomorrow.
export const dayAfter = (now, n) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return +d; };
export const mastered = p => p.box > GAPS.length;
export const due = (list, now = Date.now()) => list.filter(p => !mastered(p) && p.due <= now).sort((a, b) => a.due - b.due || b.box - a.box);

// Mistakes of one reviewed game. Positions already lost teach little, so they are left out.
export function fromReview(game, rows, foe, now = Date.now()) {
  return rows.filter(r => r.color === game.color && BAD.includes(r.kind) && r.best[0] && r.w0 >= 15).map(r => ({
    id: game.id + ":" + r.i, g: game.id, fen: r.before, best: r.best[0], bad: r.san, badLan: r.lan, kind: r.kind, w0: Math.round(r.w0 * 10) / 10, foe,
    last: r.i ? [rows[r.i - 1].from, rows[r.i - 1].to] : null, box: 0, due: now, t: now,
  }));
}
// Adds a game's puzzles. Reviewing the game again refreshes the answers but keeps progress.
export function addPuzzles(list, game, fresh) {
  const old = new Map(list.map(p => [p.id, p])), ids = new Set(fresh.map(p => p.id));
  const mine = fresh.map(p => { const o = old.get(p.id); return o ? { ...p, box: o.box, due: o.due, t: o.t } : p; });
  const all = [...mine, ...list.filter(p => p.g !== game.id || (!ids.has(p.id) && p.box > 0))];
  // When full, let go of mastered ones first, then the oldest.
  return all.length <= MAX ? all : all.sort((a, b) => mastered(a) - mastered(b) || b.g - a.g).slice(0, MAX);
}
export function grade(p, clean, now = Date.now()) {
  p.box = clean ? p.box + 1 : 0; p.t = now;
  p.due = mastered(p) ? 0 : dayAfter(now, clean ? GAPS[p.box - 1] : 1);
}
export const daysUntil = (t, now = Date.now()) => Math.round((dayAfter(t, 0) - dayAfter(now, 0)) / DAY);
