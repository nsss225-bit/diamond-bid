// The daily practice plan: three small tasks, and the days they were all done. No page code here.
export const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const dayBefore = (key, n = 1) => { const [y, m, d] = key.split("-").map(Number); return dayKey(new Date(y, m - 1, d - n, 12)); };

// due: puzzles waiting; lesson: {id, why}; unseen: id of a game not reviewed yet, or null.
export function makeDay({ due, lesson, unseen }, now) {
  const t = [];
  if (due) t.push({ k: "puz", n: Math.min(5, due), c: 0 }); else if (unseen) t.push({ k: "review", id: unseen, n: 1, c: 0 });
  t.push({ k: "lesson", ...lesson, n: 1, c: 0 }, { k: "game", n: 1, c: 0 });
  return { d: dayKey(now), t };
}
export const isDone = t => t.c >= t.n, allDone = day => day.t.every(isDone);
// Keeps today's plan doable after games, and their puzzles, were deleted.
export function fit(day, due, has) {
  day.t = day.t.filter(t => { if (isDone(t)) return true; if (t.k === "puz") t.n = Math.min(t.n, t.c + due); return t.k === "puz" ? t.n > 0 : t.k !== "review" || has(t.id); });
}
// Counts one piece of work. Returns the task if this finished it.
export function count(day, k) {
  const t = day.t.find(t => t.k === k); if (!t || isDone(t)) return null;
  t.c++; return isDone(t) ? t : null;
}
export function streak(done, now) {
  const all = new Set(done), today = dayKey(now); let d = all.has(today) ? today : dayBefore(today), n = 0;
  while (all.has(d)) { n++; d = dayBefore(d); }
  let best = 0; for (const x of all) if (!all.has(dayBefore(x, -1))) { let m = 0, y = x; while (all.has(y)) { m++; y = dayBefore(y); } best = Math.max(best, m); }
  return { now: n, best };
}
// The same day on two devices: the further of each task.
export function mergeDay(a, b) {
  if (!a || !b) return a || b || null;
  if (a.d !== b.d) return a.d > b.d ? a : b;
  return { ...a, t: a.t.map(t => { const o = b.t.find(x => x.k === t.k); return o ? { ...t, c: Math.min(t.n, Math.max(t.c, o.c)) } : t; }) };
}
