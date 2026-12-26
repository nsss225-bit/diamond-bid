'use strict';
/* Small maths helpers, seeded random numbers, noise and a geometry merger. Every other file uses these. */
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const gauss = () => (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.0;

/* Perlin noise. `per` makes it repeat, for textures that tile. */
const PERM = new Uint8Array(512);
{ const r = rng(77), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const g3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
function noise(x, y, z = 0, per = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
  const m = n => ((n % per) + per) % per, x0 = m(X), x1 = m(X + 1), y0 = m(Y), y1 = m(Y + 1), z0 = Z & 255, z1 = Z + 1 & 255;
  const u = fade(x), v = fade(y), w = fade(z), h = (a, b, c) => PERM[PERM[PERM[a] + b] + c];
  return lerp(lerp(lerp(g3(h(x0, y0, z0), x, y, z), g3(h(x1, y0, z0), x - 1, y, z), u), lerp(g3(h(x0, y1, z0), x, y - 1, z), g3(h(x1, y1, z0), x - 1, y - 1, z), u), v),
    lerp(lerp(g3(h(x0, y0, z1), x, y, z - 1), g3(h(x1, y0, z1), x - 1, y, z - 1), u), lerp(g3(h(x0, y1, z1), x, y - 1, z - 1), g3(h(x1, y1, z1), x - 1, y - 1, z - 1), u), v), w);
}
function fbm(x, y, z = 0, oct = 4, per = 256) { let a = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z + i * 7.3, per); n += a; a *= .5; x *= 2; y *= 2; per *= 2; if (per > 256) per = 256; } return s / n; }

/* Merges many small shapes into one mesh: position, normal, colour and (for people) the bone each part follows. */
class Merger {
  constructor() { this.p = []; this.n = []; this.c = []; this.b = []; this.m = []; }
  add(g, color = 0xffffff, mat, o = {}) {
    if (g.index) g = g.toNonIndexed();
    if (mat) g.applyMatrix4(mat);
    const P = g.attributes.position.array, N = g.attributes.normal.array, c = new THREE.Color(color);
    for (let i = 0; i < P.length; i += 3) {
      const ao = o.ao ? lerp(o.ao, 1, sstep(o.y0, o.y1, P[i + 1])) : 1;
      this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(c.r * ao, c.g * ao, c.b * ao);
      this.b.push(o.bone || 0); this.m.push(o.metal || 0);
    }
    return this;
  }
  build(skinned) {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('metal', F(this.m, 1));
    if (skinned) {
      const si = new Uint8Array(this.b.length * 4), sw = new Float32Array(this.b.length * 4);
      this.b.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; });
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    }
    g.computeBoundingSphere(); return g;
  }
}
const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new M4().compose(new V3(x, y, z), new Q4().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? new V3(s, s, s) : new V3(...s));
/* A box with softened edges; `shape` can then bend it (used for car bodies). */
function rbox(w, h, d, r = .02, shape) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, n = g.attributes.normal, H = [w / 2, h / 2, d / 2];
  r = Math.min(r, w * .45, h * .45, d * .45);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], c = v.map((a, k) => Math.abs(a) < H[k] * .5 ? Math.sign(a) * (H[k] - r) : a), inn = c.map((a, k) => clamp(a, r - H[k], H[k] - r));
    const q = new V3(c[0] - inn[0], c[1] - inn[1], c[2] - inn[2]); if (q.lengthSq() < 1e-9) q.set(n.getX(i), n.getY(i), n.getZ(i)); q.normalize();
    const o = [inn[0] + q.x * r, inn[1] + q.y * r, inn[2] + q.z * r]; if (shape) shape(o);
    p.setXYZ(i, ...o); n.setXYZ(i, q.x, q.y, q.z);
  }
  if (shape) g.computeVertexNormals();
  return g;
}
/* A smooth tube through rings [y, rx, rz, cx, cz]: bodies, heads, limbs. */
function loft(rings, seg = 12) {
  const p = [], idx = [], n = rings.length;
  rings.forEach(([y, rx, rz = rx, cx = 0, cz = 0]) => { for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; p.push(cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz); } });
  const s = Math.sign(rings[n - 1][0] - rings[0][0]);
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg, c = a + seg, d = b + seg; s > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  for (const [j, up] of [[0, false], [n - 1, true]]) { const k = p.length / 3, r = rings[j]; p.push(r[3] || 0, r[0], r[4] || 0); for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + (i + 1) % seg; (up === s > 0) ? idx.push(k, b, a) : idx.push(k, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const cyl = (r1, r2, h, s = 12) => new THREE.CylinderGeometry(r1, r2, h, s);
