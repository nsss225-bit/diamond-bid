// The fighters mod: draws the Board in 3D with the figures standing on it, and fights captures out on the square itself.
// Board keeps the position and takes the moves; this shows it and answers "which square is under the pointer".
import { T, kit, lights, loadFigures, statue, Arena, styleOf, track, slam, quick, ease, clamp, calm, FPS, HIT } from "./fighters.js";
const S = 1.62, EDGE = .5, BASE = .17, END = 50, PX = 1024, TALL = { k: 2.5, q: 2.3, b: 2.2, n: 2.1, r: 1.85, p: 1.5 };
const HALF = 4 * S + EDGE, UNIT = PX / (2 * HALF); // the board's half width; pixels per unit of its picture

export class Field {
  constructor(board) { Object.assign(this, { board, on: false, speed: 1, men: new Map(), geo: {}, figs: {}, busy: Promise.resolve(), view: null }); }
  // Turns the mod on or off. Resolves to whether 3D is showing.
  async show(want) {
    this.want = want;
    if (want && !this.loading) this.loading = this.load().then(() => true, () => false);
    if (want && !await this.loading) return false;
    if (this.want !== want) return this.on; // changed again while loading
    if (this.on !== want) {
      this.on = want; const b = this.board; this.skip(); b.d3 = want ? this : null; b.el.classList.toggle("d3", want);
      if (want) { b.el.prepend(this.gl.domElement); b.adopt(); this.resize(); this.key = null; this.sync(true); } else { this.gl.domElement.remove(); b.adopt(); }
      b.paint(); b.arrows(b._arrows || []); b.badge(b._badge);
    }
    return this.on;
  }
  async load() {
    await kit();
    const gl = this.gl = new T.WebGLRenderer({ antialias: true, alpha: true }), scene = this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(30, 1, 1, 80);
    gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); lights(scene, .8);
    gl.domElement.addEventListener("webglcontextlost", () => this.show(false));
    this.cv = Object.assign(document.createElement("canvas"), { width: PX, height: PX }); this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 4;
    const top = new T.Mesh(new T.PlaneGeometry(2 * HALF, 2 * HALF), new T.MeshBasicMaterial({ map: this.tex })); top.rotation.x = -Math.PI / 2;
    const slab = new T.Mesh(new T.BoxGeometry(2 * HALF, .5, 2 * HALF), new T.MeshBasicMaterial({ color: 0x081b20 })); slab.position.y = -.26; scene.add(top, slab);
    this.arena = new Arena(scene); this.arena.group.position.y = BASE;
    this.skin = new T.MeshToonMaterial({ vertexColors: true, gradientMap: (await kit()).ramp, side: T.DoubleSide }); this.ink = (await kit()).bold; this.shade = (await kit()).shade; this.disc = new T.CircleGeometry(.72, 24);
    await loadFigures(this.arena.group, true, (k, fig) => { this.figs[k] = fig; this.geo[k] = statue(k, fig); });
    for (const f of Object.values(this.figs)) f.top.visible = true;
    for (const b of this.arena.bricks) b.visible = true;
    gl.compile(scene, this.cam); for (const f of Object.values(this.figs)) f.top.visible = false; this.arena.hide();
    new ResizeObserver(() => this.on && this.resize()).observe(this.board.el);
  }
  resize() {
    const w = this.board.el.clientWidth; if (!w) return;
    this.gl.setSize(w, w, false); this.home = this.frame(); if (!this.fight) this.view = { ...this.home };
    this.aim(); this.draw(); this.board.arrows(this.board._arrows || []); this.board.badge(this.board._badge);
  }
  // Finds the camera that just fits the board and the tallest piece on its far side.
  frame() {
    const v = { x: 0, z: 0, d: 24, el: 63 }, p = new T.Vector3(), pts = [[-HALF, 0, HALF], [HALF, 0, HALF], [-HALF, 0, -HALF], [HALF, 0, -HALF], [-3.5 * S, 2.6, -3.5 * S], [3.5 * S, 2.6, -3.5 * S]];
    for (let i = 0; i < 40; i++) {
      this.aim(v); let lo = 9, hi = -9, wide = 0;
      for (const q of pts) { p.set(...q).project(this.cam); lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); wide = Math.max(wide, Math.abs(p.x)); }
      v.z -= (hi + lo) / 2 * 4; v.d *= 1 + (Math.max(wide, (hi - lo) / 2) - .985) * .6;
    }
    return v;
  }
  aim(v = this.view) {
    const e = v.el * Math.PI / 180; this.cam.position.set(v.x, v.d * Math.sin(e), v.z + v.d * Math.cos(e)); this.cam.lookAt(v.x, 0, v.z); this.cam.updateMatrixWorld();
  }
  spot(sq) { const [x, y] = this.board.xy(sq); return { x: (x - 3.5) * S, z: (y - 3.5) * S }; }

  // ---- the position
  sync(instant) {
    const b = this.board, key = b.flip + b.pieces.map(p => p.k + p.sq).sort().join();
    if (key === this.key) return; // the same position drawn again
    instant ||= calm.matches || this.key === null || b.flip !== this.flip; this.key = key; this.flip = b.flip;
    this.skip(); const act = this.armed; this.armed = null;
    const gone = [...this.men].filter(([p]) => !b.pieces.includes(p));
    let mover = null;
    for (const p of b.pieces) {
      let m = this.men.get(p); const at = this.spot(p.sq);
      if (!m) { m = this.man(p.k); this.men.set(p, m); m.o.position.set(at.x, BASE, at.z); }
      else if (m.k !== p.k) { this.scene.remove(m.o); const o = this.man(p.k); o.o.position.copy(m.o.position); Object.assign(m, o); }
      m.o.rotation.y = (p.k[0] === "w") !== b.flip ? Math.PI : 0;
      if (instant) { m.go = null; m.o.position.set(at.x, BASE, at.z); m.o.rotation.x = 0; }
      else if (Math.hypot(m.o.position.x - at.x, m.o.position.z - at.z) > .01) { this.glide(m, at); if (b.last && p.sq === b.last[1]) mover = m; }
    }
    for (const [p, m] of gone) this.men.delete(p);
    if (act && mover && gone.length === 1 && !instant) this.begin(act, mover, gone[0][1], this.spot(act.m.from));
    else { if (act) act.done(); for (const [, m] of gone) if (instant) this.scene.remove(m.o); else m.leave = performance.now() + 200; this.leaving = (this.leaving || []).concat(instant ? [] : gone.map(x => x[1])); }
    this.wake();
  }
  man(k) {
    const o = new T.Mesh(this.geo[k], this.skin), s = new T.Mesh(this.disc, this.shade); o.add(new T.Mesh(this.geo[k], this.ink)); s.rotation.x = -Math.PI / 2; s.position.y = -BASE + .012; o.add(s); this.scene.add(o); return { o, k };
  }
  glide(m, to) {
    const p = m.o.position, L = Math.hypot(p.x - to.x, p.z - to.z);
    m.go = { x: p.x, y: p.y, z: p.z, to, t: performance.now(), ms: (200 + 38 * L) / this.speed, hop: m.k[1] === "n" ? 1.5 : .14 };
  }
  place(p) { const m = this.men.get(p); if (m) { this.glide(m, this.spot(p.sq)); this.wake(); } }
  drag(p, e) {
    const m = this.men.get(p), q = this.ground(e, .9); if (!m || !q) return;
    m.go = null; m.o.position.set(q.x, BASE + .5, q.z); this.wake();
  }

  // ---- fights
  // The next capture shown is fought out. Resolves when the fight is over, or at once if there is none.
  arm(m, onHit) { if (this.armed) this.armed.done(); return this.busy = new Promise(done => { this.armed = { m, onHit, done }; }); }
  begin(act, mover, victim, from) {
    const to = victim.o.position, dx = to.x - from.x, dz = to.z - from.z, L = Math.hypot(dx, dz), m = act.m, reach = Math.min(styleOf(m)[1], L), g = this.arena.group;
    const home = -Math.min(L, reach + 1.2), f0 = -Math.min(16, Math.max(0, L + home) * 2);
    g.position.set(to.x, BASE, to.z); g.rotation.y = Math.atan2(-dz, dx); mover.go = null; mover.o.visible = victim.o.visible = false;
    const a = this.figs[m.color + m.piece], v = this.figs[victim.k]; a.top.visible = v.top.visible = true;
    this.fight = { act, mover, victim, a, v, f: f0, t: null, hit: false, look: { x: to.x * .72 - dx / L * .7, z: to.z * .72 - dz / L * .7 + this.home.z * .3, d: this.home.d * .56, el: 42 },
      o: { cam: this.cam, d: 1, there: 0, clash: -reach, yaw: [90, 90], fade: 41, vpath: [[0, 0]], path: [[f0, -L], [5, home], [10, home - .3], [HIT, -reach, slam], [22, -reach], [30, -reach + .2, quick], [36, -reach + .2], [46, 0]] } };
  }
  // Ends a fight at once.
  skip() {
    const F = this.fight; if (!F) return; this.fight = null;
    F.a.top.visible = F.v.top.visible = false; this.arena.hide(); this.scene.remove(F.victim.o); F.mover.o.visible = true;
    // After taking in passing, the pawn still has to step to its own square.
    const p = [...this.men].find(([, m]) => m === F.mover), v = F.victim.o.position;
    if (p) { F.mover.o.position.set(v.x, BASE, v.z); const at = this.spot(p[0].sq); if (Math.hypot(at.x - v.x, at.z - v.z) > .01) this.glide(F.mover, at); }
    F.act.done(); this.wake();
  }

  // ---- drawing: only while something moves
  wake() { if (!this.raf && this.on) { this.was = performance.now(); this.raf = requestAnimationFrame(t => this.step(t)); } }
  step(t) {
    this.raf = 0; if (!this.on) return;
    const dt = Math.min(60, Math.max(0, t - this.was)), F = this.fight; this.was = t; let more = false;
    for (const m of this.men.values()) if (m.go) {
      const g = m.go, k = clamp((t - g.t) / g.ms), e = ease(k); m.o.position.set(g.x + (g.to.x - g.x) * e, g.y + (BASE - g.y) * e + Math.sin(k * Math.PI) * g.hop, g.z + (g.to.z - g.z) * e);
      if (k === 1) m.go = null; else more = true;
    }
    if (this.leaving) { this.leaving = this.leaving.filter(m => { if (t < m.leave) return true; this.scene.remove(m.o); return false; }); if (this.leaving.length) more = true; }
    if (F) {
      F.f += dt / 1000 * FPS * this.speed; if (F.f >= HIT && !F.hit) { F.hit = true; if (F.act.onHit) F.act.onHit(); }
      if (F.f >= END) this.skip(); else this.arena.pose(F.f, F.a, F.v, F.act.m, F.o); more = true;
    }
    const want = this.fight && this.fight.f < 40 ? this.fight.look : this.home, V = this.view, k = 1 - Math.exp(-dt * .0065 * this.speed);
    for (const n in V) { V[n] += (want[n] - V[n]) * k; if (Math.abs(want[n] - V[n]) > .02) more = true; else V[n] = want[n]; }
    const f = this.fight ? this.fight.f : 0, sh = f > HIT && f < 25 ? (1 - (f - HIT) / 7) * .13 : 0;
    this.aim({ ...V, x: V.x + Math.sin(f * 7) * sh, z: V.z + Math.cos(f * 9) * sh }); this.draw(); if (more) this.wake();
  }
  draw() { this.gl.render(this.scene, this.cam); }
  // The squares are a picture on the board, in the flat board's colours.
  paint() {
    const c = this.cv.getContext("2d"), b = this.board, q = S * UNIT, o = EDGE * UNIT, cl = b.el.classList, dots = !cl.contains("nodots"), css = getComputedStyle(b.el);
    c.fillStyle = "#0c262c"; c.fillRect(0, 0, PX, PX); c.textAlign = "center"; c.textBaseline = "middle"; c.font = "700 27px Alexandria, sans-serif";
    for (const s in b.sq) {
      const e = b.sq[s].classList, [x, y] = b.xy(s), X = o + x * q, Y = o + y * q, wash = (col, a) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(X, Y, q, q); c.globalAlpha = 1; };
      wash(e.contains("d") ? "#5c8f98" : "#e9efe4", 1);
      if (e.contains("pre")) wash("#e8604c", e.contains("sel") ? .85 : .62);
      else if (e.contains("sel")) wash("#ffc93c", .8);
      else if (e.contains("last")) wash(cl.contains("graded") && css.getPropertyValue("--mark").trim() || "#ffc93c", .6);
      if (e.contains("chk")) wash("#ff4b3e", .8);
      c.strokeStyle = c.fillStyle = "#0c262c";
      if (dots && e.contains("to")) { c.globalAlpha = .4; c.beginPath(); c.arc(X + q / 2, Y + q / 2, q * .17, 0, 7); c.fill(); c.globalAlpha = 1; }
      if (dots && e.contains("cap")) { c.lineWidth = 9; c.strokeStyle = "#d8301f"; c.beginPath(); c.arc(X + q / 2, Y + q / 2, q * .455, 0, 7); c.stroke(); }
      if (e.contains("cur")) { c.lineWidth = 9; c.strokeStyle = "#ff7a59"; c.strokeRect(X + 5, Y + 5, q - 10, q - 10); }
      if (!cl.contains("nocoords")) { c.fillStyle = "#b3cdcd"; if (x === 0) c.fillText(s[1], o / 2, Y + q / 2); if (y === 7) c.fillText(s[0], X + q / 2, PX - o / 2); }
    }
    this.tex.needsUpdate = true; this.wake();
  }

  // ---- between the screen and the board
  // A place on the board as the flat board counts it: 0 to 8 from the top left.
  flat(sq, up = 0) { const p = this.spot(sq), v = new T.Vector3(p.x, up, p.z), was = this.view; if (this.home) this.aim(this.home); v.project(this.cam); if (was) this.aim(was); return [(v.x + 1) * 4, (1 - v.y) * 4]; }
  ray(e) { const r = this.board.el.getBoundingClientRect(), c = new T.Raycaster(); c.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.cam); return c.ray; }
  ground(e, y = 0) { return this.ray(e).intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3()); }
  // The square meant by a touch: the ground under it, or that of a figure it falls on.
  pick(e) {
    const b = this.board, g = this.ground(e), ray = this.ray(e), at = g && b.at(Math.floor(g.x / S + 4), Math.floor(g.z / S + 4)), hit = new T.Vector3(), box = new T.Box3(), over = [];
    for (const [p, m] of this.men) { const { x, z } = this.spot(p.sq), r = .52; box.min.set(x - r, 0, z - r); box.max.set(x + r, TALL[m.k[1]], z + r); if (ray.intersectBox(box, hit)) over.push([hit.distanceTo(ray.origin), p.sq]); }
    const men = over.sort((a, c) => a[0] - c[0]).map(x => x[1]), go = b.sel ? b.targets(b.sel) : [];
    if (go.includes(at)) return at;
    return men.find(s => go.includes(s)) || men.find(s => b.targets(s).length) || at || men[0] || null;
  }
}
