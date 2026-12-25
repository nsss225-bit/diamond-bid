// The player's rating, games and settings: kept in this browser, and in the artifact's private
// per-person database when the page runs on claude.ai, so they follow the player to other devices.
const KEY = "kish.v1", LIVE = "kish.live", MAX = 60;
const fresh = () => ({ name: "", rating: null, at: 0, games: [], set: { sound: true, dots: true, coords: true, bar: false } });
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage is off */ } };
const base = fresh(), had = read(KEY) || {};
export const me = { ...base, ...had, set: { ...base.set, ...had.set } };
let doc = null, busy = false, again = false;

function merge(a, b) { // newer profile wins; games are joined
  const [n, o] = (a.at || 0) >= (b.at || 0) ? [a, b] : [b, a], ids = new Map();
  [...(o.games || []), ...(n.games || [])].forEach(g => ids.set(g.id, g));
  return { ...n, games: [...ids.values()].sort((x, y) => y.id - x.id).slice(0, MAX) };
}
async function push() {
  if (!doc) return; if (busy) { again = true; return; }
  busy = true;
  try { const { set, ...p } = me; await doc.set(JSON.parse(JSON.stringify(p))); } catch { /* the browser copy stays */ }
  busy = false; if (again) { again = false; push(); }
}
export function save() { me.at = Date.now(); me.games = me.games.slice(0, MAX); write(KEY, me); push(); }
export function saveSettings() { write(KEY, me); }
export const live = { get: () => read(LIVE), set: v => write(LIVE, v) };

export async function connect(changed) {
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    const id = db && user && await user.id(); if (!id) return;
    const d = db.doc("data/users/" + id + "/profile"), snap = await d.get();
    if (snap.metadata && snap.metadata.fromCache) return; // never overwrite from a stale read
    if (snap.exists) { const m = merge(me, snap.data()); Object.assign(me, m, { set: me.set }); write(KEY, me); changed(); }
    doc = d; if (me.at) push();
  } catch { /* play on with the browser copy */ }
}

// Deep analyses take minutes, so the last few are kept in this browser: per position, the two best lines' scores and first moves.
const DEEP = "kish.deep", KEEP = 20;
export const deepStore = {
  get(id) {
    const d = (read(DEEP) || []).find(x => x.id === id);
    return d ? d.e.map(p => ({ lines: p.map(([cp, mate, m]) => ({ cp, mate, pv: m ? [m] : [] })) })) : null;
  },
  set(id, evals) { write(DEEP, [{ id, e: evals.map(p => p.lines.slice(0, 2).map(l => [l.cp, l.mate, l.pv[0] || ""])) }, ...(read(DEEP) || []).filter(x => x.id !== id)].slice(0, KEEP)); },
};
