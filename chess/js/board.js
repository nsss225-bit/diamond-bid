// d3, when set, is the 3D field that shows this board instead (board3d.js).
// The chess board: draws a position, animates moves, and takes moves by drag, tap or keyboard.
import { PIECES } from "./pieces.js";
const FILES = "abcdefgh", NAMES = { p: "بيدق", n: "حصان", b: "فيل", r: "قلعة", q: "وزير", k: "ملك" };

export class Board {
  // onClear: an empty tap or right click, used to drop queued moves
  // targets(square) → list of squares the piece there may go to (empty = can't be picked up)
  constructor(el, { targets, onMove, onClear = () => {} }) {
    Object.assign(this, { el, targets, onMove, onClear, pre: [], flip: false, pieces: [], sel: null, cursor: "e2" });
    el.classList.add("board"); el.dir = "ltr"; el.tabIndex = 0; el.setAttribute("role", "application");
    el.setAttribute("aria-label", "رقعة الشطرنج. الأسهم للتنقل، و Enter لاختيار القطعة ووجهتها.");
    el.innerHTML = '<div class="sqs"></div><div class="pcs"></div><svg class="arr" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="top"></div>';
    this.adopt();
    this.drawSquares();
    el.addEventListener("pointerdown", e => this.down(e));
    el.addEventListener("pointermove", e => this.moveDrag(e));
    el.addEventListener("pointerup", e => this.up(e));
    el.addEventListener("pointercancel", () => this.endDrag());
    el.addEventListener("contextmenu", e => { e.preventDefault(); this.onClear(); });
    el.addEventListener("keydown", e => this.key(e));
    el.addEventListener("blur", () => { this.kb = false; this.paint(); });
  }
  adopt() { [this.sqs, this.pcs, this.arr, this.top] = ["sqs", "pcs", "arr", "top"].map(c => this.el.querySelector("." + c)); }
  xy(sq) { const f = FILES.indexOf(sq[0]), r = +sq[1] - 1; return this.flip ? [7 - f, r] : [f, 7 - r]; }
  at(x, y) { return x < 0 || y < 0 || x > 7 || y > 7 ? null : this.flip ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y); }
  drawSquares() {
    let h = "";
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const s = this.at(x, y);
      h += `<i data-s="${s}" class="${(x + y) % 2 ? "d" : "l"}">${x === 0 ? `<b class="rk">${s[1]}</b>` : ""}${y === 7 ? `<b class="fl">${s[0]}</b>` : ""}</i>`;
    }
    this.sqs.innerHTML = h;
    this.sq = Object.fromEntries([...this.sqs.children].map(i => [i.dataset.s, i]));
  }
  orient(flip) {
    if (flip === this.flip) return;
    this.flip = flip; this.drawSquares();
    this.pieces.forEach(p => this.place2d(p)); if (this.d3) this.d3.sync(true); this.paint(); this.arrows(this._arrows || []); this.badge(this._badge);
  }
  place(p) { this.place2d(p); if (this.d3) this.d3.place(p); }
  place2d(p) { const [x, y] = this.xy(p.sq); p.el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  // last: [from,to] squares to highlight; check: king's square
  set(fen, { last = null, check = null, instant = false, pre = [], keep = false } = {}) {
    const want = [];
    fen.split(" ")[0].split("/").forEach((row, r) => { let f = 0; for (const c of row) { if (+c) f += +c; else { want.push({ sq: FILES[f] + (8 - r), k: (c < "a" ? "w" : "b") + c.toLowerCase() }); f++; } } });
    const old = this.pieces, left = [];
    this.pieces = [];
    for (const w of want) { const i = old.findIndex(p => p.sq === w.sq && p.k === w.k); if (i >= 0) this.pieces.push(old.splice(i, 1)[0]); else left.push(w); }
    this.el.classList.toggle("still", instant);
    for (const w of left) {
      const near = (a, b) => Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), a[1] - b[1]);
      let c = old.filter(p => p.k === w.k).sort((a, b) => near(a.sq, w.sq) - near(b.sq, w.sq))[0];
      if (last && w.sq === last[1]) c = old.find(p => p.sq === last[0]) || c;
      if (c) {
        old.splice(old.indexOf(c), 1);
        if (c.k !== w.k) { c.k = w.k; c.el.innerHTML = PIECES[w.k]; }
      } else { c = { k: w.k, el: document.createElement("div") }; c.el.className = "pc"; c.el.innerHTML = PIECES[w.k]; this.pcs.append(c.el); }
      c.sq = w.sq; this.pieces.push(c);
    }
    old.forEach(p => p.el.remove());
    // keep: a piece already picked up stays in hand if it is still standing there.
    const held = keep && this.sel && this.pieces.find(p => p.sq === this.sel), d = this.drag;
    if (d && (!held || held !== d.p)) { this.drag = null; d.p.el.classList.remove("drag"); }
    this.pieces.forEach(p => { if (!this.drag || !this.drag.on || p !== this.drag.p) this.place2d(p); });
    this.last = last; this.check = check; this.pre = pre; if (!held) this.sel = null; if (this.d3) this.d3.sync(instant); this.badge(null); this.paint();
  }
  paint() {
    const t = this.sel ? this.targets(this.sel) : [], occ = new Set(this.pieces.map(p => p.sq));
    for (const s in this.sq) {
      const c = this.sq[s].classList;
      c.toggle("last", !!this.last && this.last.includes(s)); c.toggle("sel", this.sel === s); c.toggle("pre", this.pre.includes(s)); c.toggle("chk", this.check === s);
      c.toggle("to", t.includes(s) && !occ.has(s)); c.toggle("cap", t.includes(s) && occ.has(s)); c.toggle("cur", !!this.kb && this.cursor === s);
    }
    if (this.d3) this.d3.paint();
  }
  mid(sq) { if (this.d3) return this.d3.flat(sq); const [x, y] = this.xy(sq); return [x + .5, y + .5]; }
  // list of {from, to, color}
  arrows(list) {
    this._arrows = list;
    this.arr.innerHTML = list.map(({ from, to, color }) => {
      const [a, b] = this.mid(from), [c, d] = this.mid(to), L = Math.hypot(c - a, d - b), A = Math.atan2(d - b, c - a) * 180 / Math.PI;
      return `<path transform="translate(${a} ${b}) rotate(${A})" d="M.3-.1H${L - .42}V-.27L${L - .05} 0L${L - .42} .27V.1H.3Z" fill="${color}" opacity=".86"/>`;
    }).join("");
  }
  badge(b) { // {sq, html, color}
    this._badge = b;
    if (!b) { this.top.innerHTML = ""; return; }
    const [x, y] = this.d3 ? this.d3.flat(b.sq, 1.9).map((v, i) => v - (i ? .1 : .6)) : this.xy(b.sq);
    this.top.innerHTML = `<span class="bdg" style="left:${Math.min(96, x * 12.5 + 12)}%;top:${Math.max(1, y * 12.5 + .8)}%;background:${b.color}">${b.html}</span>`;
    this.sq[b.sq].style.setProperty("--k", b.color);
  }
  hit(e) { if (this.d3) return this.d3.pick(e); const r = this.el.getBoundingClientRect(); return this.at(Math.floor((e.clientX - r.left) / r.width * 8), Math.floor((e.clientY - r.top) / r.height * 8)); }
  try(from, to) { this.sel = null; this.paint(); this.onMove(from, to); }
  down(e) {
    if (e.button || this.drag) return;
    this.kb = false;
    const s = this.hit(e); if (!s) return;
    if (this.sel && this.sel !== s && this.targets(this.sel).includes(s)) { this.try(this.sel, s); return; }
    const was = this.sel === s;
    if (this.targets(s).length) {
      this.sel = s; const p = this.pieces.find(p => p.sq === s);
      this.drag = { p, s, was, x: e.clientX, y: e.clientY, id: e.pointerId };
      this.el.setPointerCapture(e.pointerId);
    } else if (this.sel) this.sel = null;
    else this.onClear();
    this.paint();
  }
  moveDrag(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.on = true; d.p.el.classList.add("drag");
    if (this.d3) { this.d3.drag(d.p, e); return; }
    const r = this.el.getBoundingClientRect(), q = r.width / 8, lift = e.pointerType === "touch" ? q * .55 : 0;
    d.p.el.style.transform = `translate(${e.clientX - r.left - q / 2}px,${e.clientY - r.top - q / 2 - lift}px)`;
  }
  up(e) {
    const d = this.drag; if (!d || e.pointerId !== d.id) return;
    this.endDrag();
    if (d.on) { const s = this.hit(e); if (s && s !== d.s && this.targets(d.s).includes(s)) { this.el.classList.add("still"); this.try(d.s, s); } }
    else if (d.was) { this.sel = null; this.paint(); }
  }
  endDrag() { const d = this.drag; if (!d) return; this.drag = null; d.p.el.classList.remove("drag"); if (d.on) this.place(d.p); else this.place2d(d.p); }
  key(e) {
    const D = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (D) { const [x, y] = this.xy(this.cursor); this.cursor = this.at(x + D[0], y + D[1]) || this.cursor; }
    else if (e.key === "Enter" || e.key === " ") {
      if (this.sel && this.targets(this.sel).includes(this.cursor)) { e.preventDefault(); this.try(this.sel, this.cursor); return; }
      this.sel = this.targets(this.cursor).length ? this.cursor : null;
    } else if (e.key === "Escape") { if (this.sel) this.sel = null; else this.onClear(); }
    else return;
    e.preventDefault(); e.stopPropagation(); this.kb = true; this.paint();
    const p = this.pieces.find(p => p.sq === this.cursor);
    this.say && this.say(this.cursor + " " + (p ? NAMES[p.k[1]] + (p.k[0] === "w" ? " أبيض" : " أسود") : "فارغة"));
  }
}
