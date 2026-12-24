// Talks to Stockfish (UCI) one search at a time. Searches queue by priority; a waiting
// urgent search (a bot's move, a hint) cuts a background one short, which is then run again later.
export class Engine {
  constructor(post) {
    this.post = post; this.queue = []; this.cur = null; this.opts = {};
    this.ready = new Promise((r, j) => { this._ready = r; this._fail = j; });
    this.ready.catch(() => {});
  }
  start() { this.post("uci"); }
  onLine(line) {
    if (line === "uciok") { this.post("setoption name Hash value 16"); this.post("isready"); return; }
    if (line === "readyok") { if (!this.up) { this.up = true; this._ready(); this.next(); } return; }
    const c = this.cur;
    if (!c) return;
    if (line.startsWith("info") && line.includes(" pv ")) {
      const t = line.split(" "), at = k => t[t.indexOf(k) + 1];
      if (line.includes("bound")) return;
      const s = t.indexOf("score"), v = +t[s + 2], n = line.includes(" multipv ") ? +at("multipv") : 1;
      const l = { depth: +at("depth"), pv: t.slice(t.indexOf("pv") + 1), cp: t[s + 1] === "cp" ? v : null, mate: t[s + 1] === "mate" ? v : null };
      // Only keep complete rounds: every line of the same depth.
      (c.round[l.depth] ||= [])[n - 1] = l;
    } else if (line.startsWith("bestmove")) {
      this.cur = null;
      if (c.cancelled) c.resolve(null);
      else if (c.requeue) { c.requeue = false; c.round = {}; this.queue.push(c); }
      else {
        const ds = Object.keys(c.round).map(Number).sort((a, b) => b - a);
        const full = Math.max(0, ...ds.map(d => c.round[d].filter(Boolean).length));
        const d = ds.find(d => c.round[d].filter(Boolean).length === full);
        c.resolve({ best: line.split(" ")[1], lines: d === undefined ? [] : c.round[d].filter(Boolean) });
      }
      this.next();
    }
  }
  // go: UCI limits, e.g. "depth 12". opts: UCI options for this search. prio: higher first.
  search({ fen, go, opts = {}, prio = 1, fresh = false }) {
    const job = { fen, go, opts, prio, fresh, round: {} };
    const p = new Promise(r => { job.resolve = r; });
    p.job = job;
    this.queue.push(job);
    if (this.cur && this.cur.prio < prio && !this.cur.requeue) { this.cur.requeue = true; this.post("stop"); }
    this.next();
    return p;
  }
  cancel(filter = () => true) {
    this.queue = this.queue.filter(j => { if (filter(j)) { j.resolve(null); return false; } return true; });
    if (this.cur && filter(this.cur) && !this.cur.cancelled) { this.cur.cancelled = true; this.post("stop"); }
  }
  next() {
    if (!this.up || this.cur || !this.queue.length) return;
    this.queue.sort((a, b) => b.prio - a.prio);
    const j = this.cur = this.queue.shift();
    const want = { MultiPV: 1, UCI_LimitStrength: false, UCI_Elo: 1320, ...j.opts };
    for (const k in want) if (this.opts[k] !== want[k]) { this.opts[k] = want[k]; this.post(`setoption name ${k} value ${want[k]}`); }
    if (j.fresh) this.post("ucinewgame");
    this.post("position fen " + j.fen);
    this.post("go " + j.go);
  }
}

export function browserEngine() {
  const js = new URL("../engine/stockfish-18-lite-single.js", import.meta.url).href;
  const wasm = new URL("../engine/stockfish-18-lite-single.wasm", import.meta.url).href;
  const w = new Worker(js + "#" + encodeURIComponent(wasm));
  const e = new Engine(m => w.postMessage(m));
  w.onmessage = m => typeof m.data === "string" && m.data.split("\n").forEach(l => e.onLine(l.trim()));
  w.onerror = x => e._fail(x);
  e.start();
  return e;
}
