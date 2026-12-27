// Scenery: three places, each built once as a few 30 m street sections that are then reused.
import { THREE, U, patch, Kit, BOX, CUBE, CYL, BALL, BLOB, LEAF, canvas, lerp, clamp, damp, TAU } from './util.js';
import { rng } from './sim.js';
import { Wood, GRAVEL } from './woods.js';
export const LEN = 30, ZONE = 480, NAMES = ['Tag Town', 'Old Forest', 'Coconut Bay'];
const VARIANTS = 4, VIEW = 7;
// the light of each stretch: sky top, horizon (also the fog), sun, sun strength, sky fill, ground fill, fill strength, far hills
const MOODS = [
  [0x2f8fe0, 0xbfe6f2, 0xfff0d0, 3.0, 0xcfeaff, 0x9a8468, 1.75, 0x7fb4cf], [0xe0683f, 0xffce8a, 0xffc27a, 3.1, 0xffd9b8, 0x7d6748, 1.6, 0xc9785a], [0x159fd8, 0xc4f3ee, 0xfff6dc, 3.2, 0xd8f5ff, 0xd0b487, 1.8, 0x6cc0c0],
  [0x1a1c4e, 0x7a5a9c, 0xb9c4ff, 1.9, 0x8f98e8, 0x4b3f63, 1.75, 0x443a78], [0x3aa0a0, 0xd9efc0, 0xfff2c4, 2.8, 0xd9f5e2, 0x74804c, 1.7, 0x7fb58c], [0xf0708a, 0xffd3a0, 0xffcf9a, 3.0, 0xffdccc, 0xc79c74, 1.65, 0xc8788c],
];
export const zoneAt = d => Math.floor(Math.max(0, d) / ZONE);

// ---------- plants and things ----------
const GREENS = [0x3f9a3c, 0x57ad3f, 0x2f8748, 0x74b83e];
const pick = (r, a) => a[r() * a.length | 0];
function palm(k, r, h = 6 + r() * 3) {
  const lean = (r() - .5) * .8; for (let i = 0; i < 6; i++) k.add(CYL(.86, 7), i % 2 ? 0x9b7148 : 0x87603d, { at: [lean * (i / 6) ** 2 * 2, h * i / 6, 0], size: [.24 - i * .015, h / 6 + .04, .24 - i * .015], rot: [0, 0, -lean * i / 9] });
  const x = lean * 2, a0 = r() * 6; for (let i = 0; i < 11; i++) k.add(LEAF(.17, i % 2 ? 1.05 : .55, .5), i % 2 ? 0x4a9f3a : 0x6cbb42, { at: [x, h, 0], rot: [0, a0 + i * TAU / 11, 0], size: [3, 2.6, 3], lo: 0x2c7a3a, sway: .8 });
  for (let i = 0; i < 4; i++) k.add(BALL(7, 5), 0x7a5230, { at: [x + Math.cos(i * 1.6) * .3, h - .25, Math.sin(i * 1.6) * .3], size: .24 });
}
function flowers(k, r, c) { for (let i = 0; i < 5; i++) { const x = r() - .5, z = r() - .5; k.add(CYL(1, 4), 0x4b9a3e, { at: [x, 0, z], size: [.02, .4, .02] }); k.add(BALL(6, 4), c, { at: [x, .42, z], size: [.11, .08, .11] }); } }
function grass(k, r) { for (let i = 0; i < 4; i++) k.add(CYL(.05, 4), 0x7cc04a, { at: [(r() - .5) * .5, 0, (r() - .5) * .5], rot: [(r() - .5) * .6, 0, (r() - .5) * .6], size: [.05, .35 + r() * .25, .05], lo: 0x3b8a3a, sway: .15 }); }
const rock = (k, r, s, c = 0x9a978c) => k.add(BLOB(r() * 4 | 0), c, { rot: [r(), r() * 6, 0], size: [s, s * .7, s * .9], lo: 0x5f5c58 });
function lamp(k) { k.add(CYL(.7, 8), 0x33414d, { size: [.1, 5, .1] }); k.add(CYL(.7, 8), 0x33414d, { size: [.2, .5, .2] }); k.add(BOX(), 0x33414d, { at: [.6, 5, 0], size: [1.4, .1, .12] }); k.add(BALL(8, 6), 0xfff0b8, { at: [1.2, 4.86, 0], size: [.24, .15, .24], lo: 0xffffff }); }

// ---------- buildings ----------
function building(k, r, w, h, d) {
  const wall = pick(r, [0xc9694a, 0xe0a458, 0x6f93a8, 0xd9c7a3, 0xa4544e, 0x5f8f86]), trim = pick(r, [0xf3e6c8, 0x3b4652, 0xe9d8b4]), dark = 0x24394c;
  k.add(CUBE(), wall, { at: [0, h / 2, 0], size: [d, h, w], lo: new THREE.Color(wall).multiplyScalar(.55).getHex() }); k.add(CUBE(), trim, { at: [0, h + .1, 0], size: [d + .3, .3, w + .3] }); k.add(CUBE(), trim, { at: [d / 2 + .02, 3, 0], size: [.12, .22, w] });
  const n = Math.max(2, w / 2.1 | 0), f = (h - 3.6) / 2.3 | 0;
  for (let i = 0; i < f; i++) for (let j = 0; j < n; j++) {
    const z = (j + .5) / n * w - w / 2, y = 4.3 + i * 2.3, lit = r() < .3; k.add(CUBE(), trim, { at: [d / 2 + .02, y, z], size: [.1, 1.45, 1.06] }); k.add(CUBE(), lit ? 0xffdf8a : dark, { at: [d / 2 + .06, y, z], size: [.1, 1.2, .82], lo: lit ? 0xffb84a : 0x6fa3bd });
    if (r() < .28) k.add(CUBE(), 0xd8dbd6, { at: [d / 2 + .2, y - .45, z], size: [.4, .42, .6] }); else if (r() < .2) for (let q = 0; q < 3; q++) k.add(BLOB(q), pick(r, GREENS), { at: [d / 2 + .2, y - .65, z - .3 + q * .3], size: .2 });
  }
  const aw = pick(r, [0xe2513f, 0x1f9d8f, 0xf2b22c]), m = Math.round(w / .7); k.add(CUBE(), 0x2c4454, { at: [d / 2 + .03, 1.25, 0], size: [.1, 2.1, w * .86], lo: 0x8fc3cf });
  for (let i = 0; i < m; i++) k.add(CUBE(), i % 2 ? 0xfaf1dd : aw, { at: [d / 2 + .6, 2.6, (i + .5) / m * w - w / 2], rot: [0, 0, -.38], size: [1.4, .08, w / m] });
  if (r() < .5) { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.add(CYL(1, 4), 0x5a4030, { at: [x * .7, h, z * .7], size: [.08, 1.5, .08] }); k.add(CYL(1, 12), 0xa8703f, { at: [0, h + 1.4, 0], size: [1.15, 1.9, 1.15] }); k.add(CYL(.05, 12), 0x5e4334, { at: [0, h + 3.3, 0], size: [1.3, .8, 1.3] }); }
  else k.add(BOX(), 0xb9bdb8, { at: [0, h + .6, w * .2], size: [1.4, 1, 1.4] });
}
function fence(k, z0, z1, x) { for (let z = z0; z <= z1; z += 2.5) k.add(CYL(1, 5), 0x7d8a90, { at: [x, 0, z], size: [.05, 1.7, .05] }); for (const y of [.35, .85, 1.35, 1.68]) for (let z = z0; z < z1; z += 2.5) k.add(CUBE(), 0x93a1a6, { at: [x, y, z + 1.25], size: [.04, .05, 2.5] }); }
function container(k, r, y = 1.3) { const c = pick(r, [0xe05a3c, 0x2b8fa3, 0xefb02e, 0x6a5aa8]); k.add(BOX(.03), c, { at: [0, y, 0], size: [2.4, 2.5, 6] }); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) k.add(CUBE(), c, { at: [s * 1.22, y, -2.7 + i * .415], size: [.07, 2.2, .16] }); }

// ---------- temple ----------
const STONE = 0xb9ab88, STONE2 = 0x9c9276, MOSS = 0x6f9a48;
function column(k, r, h = 4.5) { k.add(BOX(), STONE2, { at: [0, .3, 0], size: [1.5, .6, 1.5] }); const n = Math.ceil(h / 1.1); for (let i = 0; i < n; i++) k.add(CYL(.94, 10), i % 2 ? STONE : 0xc7ba98, { at: [0, .6 + i * 1.1, 0], rot: [0, r(), 0], size: [.56, 1.06, .56] }); if (r() < .6) k.add(BOX(), STONE, { at: [0, .85 + n * 1.1, 0], size: [1.5, .5, 1.5] }); for (let i = 0; i < 3; i++) k.add(BLOB(i), MOSS, { at: [(r() - .5) * .9, .7 + r() * h, .4 * (r() - .5)], size: [.4, .2, .4] }); }
function idol(k, r, s = 1) { // a great stone monkey head
  k.within([0, 0, 0], 0, s, k => {
    k.add(BOX(), STONE2, { at: [0, .5, 0], size: [4.4, 1, 3.6] }); k.add(BOX(.16), STONE, { at: [0, 2.9, -.2], size: [3.3, 3.9, 2.8] }); k.add(BOX(.2), 0xcdbf9c, { at: [0, 2, 1.1], size: [2.5, 1.6, 1.4] }); k.add(CUBE(), 0x4a4234, { at: [0, 1.75, 1.82], size: [1.7, .14, .06] });
    for (const s of [-1, 1]) { k.add(CYL(1, 14), STONE, { at: [s * 1.9, 3, -.2], rot: [Math.PI / 2, 0, 0], size: [.85, .5, .85] }); k.add(CYL(1, 14), 0x8a7f64, { at: [s * 1.95, 3, .2], rot: [Math.PI / 2, 0, 0], size: [.55, .15, .55] }); k.add(BALL(10, 8), 0x40382c, { at: [s * .75, 3.35, 1.1], size: [.42, .46, .2], lo: 0x2a241c }); k.add(BALL(8, 6), 0xffb93a, { at: [s * .75, 3.35, 1.27], size: [.17, .2, .08], lo: 0xff7a1a }); k.add(CUBE(), 0x7a6f56, { at: [s * .26, 2.45, 1.8], size: [.2, .14, .08] }); }
    k.add(BOX(), STONE2, { at: [0, 4, 1], size: [2.8, .5, .7] }); for (let i = 0; i < 6; i++) k.add(BLOB(i % 4), MOSS, { at: [(r() - .5) * 3.4, 4.8, (r() - .5) * 2], size: [.7, .3, .6] });
  });
}
function ziggurat(k, r) { for (let i = 0; i < 5; i++) { k.add(CUBE(), i % 2 ? STONE : STONE2, { at: [0, 1 + i * 2, 0], size: [15 - i * 2.7, 2, 15 - i * 2.7] }); for (let j = 0; j < 4; j++) k.add(BLOB(j), pick(r, [MOSS, 0x4f8a3e]), { at: [(r() - .5) * (13 - i * 2.7), 2 + i * 2, (7.3 - i * 1.35) * (r() < .5 ? 1 : .6)], size: [.9, .35, .7] }); } for (let i = 0; i < 14; i++) k.add(CUBE(), 0xcabd9b, { at: [7.6 - i * .5, .4 + i * .72, 0], size: [.9, .75, 3] }); k.add(CUBE(), 0x3a3226, { at: [1.55, 10.6, 0], size: [.4, 1.7, 1.4] }); k.add(CUBE(), STONE, { at: [0, 11, 0], size: [3, 2.6, 3] }); }
function arch(k, r, c = STONE, c2 = STONE2) { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.add(BOX(), i % 2 ? c : c2, { at: [s * 5.1, .75 + i * 1.5, 0], size: [1.7, 1.52, 1.7 + (i % 2) * .15] }); for (let i = -3; i <= 3; i++) k.add(BOX(), i % 2 ? c : c2, { at: [i * 1.75, 8.1, 0], size: [1.76, 1.3, 1.9] }); }
function vines(k, r) { for (let i = 0; i < 9; i++) { const x = -4.2 + i * 1.05, l = .6 + r() * 1.5; k.add(CYL(.6, 4), 0x4f8f3c, { at: [x, 7.5 - l, .8], size: [.05, l, .05], sway: -.1 }); k.add(BLOB(i % 4), pick(r, GREENS), { at: [x, 7.5 - l, .8], size: .22 }); } }

// ---------- bay ----------
function hut(k, r) {
  const c = pick(r, [0xf28f6b, 0x59c0b4, 0xf5cf5a, 0xf3a7b5]); for (const x of [-1.5, 1.5]) for (const z of [-1.8, 1.8]) k.add(CYL(1, 6), 0x7a5636, { at: [x, 0, z], size: [.13, 1.2, .13] }); k.add(BOX(.03), 0xa67a4c, { at: [.3, 1.1, 0], size: [4.6, .2, 4.8] }); k.add(BOX(.03), c, { at: [0, 2.5, 0], size: [3.3, 2.7, 4] });
  k.add(CUBE(), 0x6b4a30, { at: [1.67, 2.2, .9], size: [.06, 1.9, 1] }); k.add(CUBE(), 0xfff3d6, { at: [1.67, 2.7, -.9], size: [.06, 1.1, 1.2] }); k.add(CUBE(), 0x2b5f74, { at: [1.7, 2.7, -.9], size: [.06, .85, .95] });
  for (let i = 0; i < 4; i++) k.add(CYL(.82, 4), i % 2 ? 0xd9ab5f : 0xc79349, { at: [0, 3.7 + i * .42, 0], rot: [0, Math.PI / 4, 0], size: [3.7 - i * .85, .55, 3.7 - i * .85], lo: 0x9a6a34 });
}
function umbrella(k, r) { const c = pick(r, [0xe94f45, 0x1fa39a, 0xf7b62d, 0xef7fa0]); k.add(CYL(1, 6), 0xf6efe0, { size: [.05, 2.5, .05] }); for (let i = 0; i < 8; i++) { const g = memoWedge(); k.add(g, i % 2 ? 0xfff6e2 : c, { at: [0, 2.1, 0], rot: [0, i * TAU / 8, 0], size: [1.7, .7, 1.7] }); } k.add(BOX(), 0xf6efe0, { at: [1.1, .3, .3], rot: [0, .2, .06], size: [1.9, .12, .7] }); }
let wedge; const memoWedge = () => wedge ||= new THREE.ConeGeometry(1, 1, 2, 1, true, 0, TAU / 8).translate(0, .5, 0);
function boat(k, r) { const c = pick(r, [0xe94f45, 0x2374a8, 0xf7b62d]); k.add(BALL(12, 8), c, { at: [0, .1, 0], size: [1, .75, 2.9], lo: 0xfff3dc }); k.add(CYL(1, 12), 0x8f673f, { at: [0, .28, 0], size: [.84, .1, 2.5] }); k.add(CYL(.7, 5), 0x7a5636, { at: [0, .3, 0], size: [.07, 3.8, .07] }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, .9, .1, 0, 4, .1, 0, .9, 2.2], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3)); k.add(g, 0xfff6e2); }
function board(k, r) { k.add(BALL(10, 8), pick(r, [0xf25c54, 0x25b0a6, 0xffc93c]), { at: [0, 1.15, 0], size: [.36, 1.25, .07], lo: 0xfff1d0 }); }

// ---------- a 30 m section: d runs from 0 (near) to 30 (far), which is z = 0 to -30 ----------
const GROUND = [[0x8b8580, 0x9aa0a0, 0x7c8a78], [0x9c8a66, 0x5c9b42, 0x3b7f3c], [0xd6bb86, 0xf0d9a0, 0xe9cf94]];
function section(zone, v) {
  const r = rng(zone * 100 + v * 7 + 5), k = new Kit(), w = new Wood(r), [bed, near, far] = GROUND[zone].map(c => new THREE.Color(c)), sea = zone === 2 ? (v % 2 ? 1 : -1) : 0, W = TAU / LEN;
  const height = (x, z) => { const a = Math.abs(x); if (a < 4.4) return 0; if (sea && Math.sign(x) === sea) return a < 9 ? .1 : -(a - 9) * .32 + .1; const t = clamp((a - 4.4) / 9); return zone === 0 ? .16 : t * t * (zone === 1 ? 2.4 : 1.2) + (Math.sin(z * W * 2 + x) + Math.sin(z * W * 3 - x * .7)) * .16 * t + Math.max(0, a - 16) * (zone === 1 ? .34 : .2); };
  // ground sheet
  const xs = [-60, -44, -32, -24, -18, -14, -11.5, -9.5, -7.6, -6, -5, -4.4, -4.1, -2, 0, 2, 4.1, 4.4, 5, 6, 7.6, 9.5, 11.5, 14, 18, 24, 32, 44, 60], zs = 15, p = [], c = [], idx = [], q = new THREE.Color();
  for (let i = 0; i <= zs; i++) for (const x of xs) { const z = -i / zs * LEN, a = Math.abs(x), wet = sea && Math.sign(x) === sea ? clamp((a - 12) / 2) : 0; p.push(x, height(x, z), z); q.copy(bed); if (a > 4.2) q.copy(near).lerp(far, clamp((a - 5) / 12 + Math.sin(z * W * 3 + x) * .2)); if (wet) q.lerp(new THREE.Color(0xb99a63), wet); if (a > 4.05 && a < 4.45) q.multiplyScalar(.7); c.push(q.r, q.g, q.b); }
  for (let i = 0; i < zs; i++) for (let j = 0; j < xs.length - 1; j++) { const a = i * xs.length + j, b = a + xs.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); const N = g.attributes.normal.array; for (let i = 0; i < p.length; i += 3) if (i / 3 < xs.length || i / 3 >= zs * xs.length) N.set([0, 1, 0], i);
  // the ground is cut into the gravel bed, the forest's leaf litter, and plain painted earth
  const sheet = (keep, rep, tint) => { const o = new THREE.BufferGeometry(), C = new Float32Array(c.length), uv = []; for (let i = 0; i < c.length; i += 3) { const t = tint(p[i], p[i + 2], c.slice(i, i + 3)); C.set(t, i); uv.push(p[i] / rep, p[i + 2] / rep); } o.setAttribute('position', g.attributes.position); o.setAttribute('normal', g.attributes.normal); o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const ix = []; for (let i = 0; i < idx.length; i += 3) if (keep(Math.abs(p[idx[i] * 3] + p[idx[i + 1] * 3] + p[idx[i + 2] * 3]) / 3)) ix.push(idx[i], idx[i + 1], idx[i + 2]); o.setIndex(ix); return o; };
  const parts = { bed: sheet(a => a < 4.42, 3.75, (x, z, c) => [c[0] / GRAVEL.r, c[1] / GRAVEL.g, c[2] / GRAVEL.b]) };
  if (zone === 1) parts.litter = sheet(a => a >= 4.42, 3.75, (x, z) => { const m = clamp(.5 + Math.sin(z * W * 2 + x * .9) * .4 + Math.sin(z * W * 5 - x * .5) * .35); return [lerp(4.6, 2.2, m), lerp(4.2, 5.4, m), lerp(3.4, 1.7, m)]; });
  else { const n0 = k.p.length / 3; k.p.push(...p); k.c.push(...c); k.n.push(...N); for (let i = 0; i < p.length; i += 3) k.s.push(0); for (let i = 0; i < idx.length; i += 3) if (Math.abs(p[idx[i] * 3] + p[idx[i + 1] * 3] + p[idx[i + 2] * 3]) / 3 >= 4.42) k.i.push(n0 + idx[i], n0 + idx[i + 1], n0 + idx[i + 2]); }
  const grow = (kind, x, d, s, far) => w.tree(kind, x, height(x, -d) - .06, -d, s, far);
  // rails
  const tie = [0x6d5646, 0x7a5c3e, 0x9b7a55][zone];
  for (let i = 0; i < 30; i++) for (const l of [-1, 0, 1]) k.add(CUBE(), tie, { at: [l * 2.4, .03, -i - .5], rot: [0, (r() - .5) * .05, 0], size: [2, .1, .34] });
  for (const l of [-1, 0, 1]) for (const s of [-1, 1]) for (let i = 0; i < 15; i++) k.add(CUBE(), 0xcfd6da, { at: [l * 2.4 + s * .68, .13, -1 - i * 2], size: [.1, .14, 2], lo: 0x6a5a52 }); // short pieces, so they follow the curve of the world
  const put = (x, d, ry, s, fn) => k.within([x, height(x, -d) - .03, -d], ry, s, fn), both = f => { for (const s of [-1, 1]) f(s); };
  if (zone === 0) {
    both(s => {
      let d = 0; while (d < 29) { const w = Math.min(30 - d, 7 + r() * 3); if (30 - d - w < 5) d = 30 - w - (30 - d - w); const ww = 30 - d - w < 5 ? 30 - d : w, h = 8 + (r() * 5 | 0) * 2.3; put(s * 13.5, d + ww / 2, s > 0 ? Math.PI : 0, 1, k => building(k, r, ww - .25, h, 7)); d += ww; }
      fence(k, -30, 0, s * 5.2); put(s * 6.2, 8 + v, s > 0 ? Math.PI : 0, 1, lamp); grow(r() < .55 ? 'birch' : 'oak', s * 7.2, 22 - v, .62); if (v % 2) grow('birch', s * 7.3, 3, .6);
      if (r() < .8) put(s * 7.4, 15, .1, .8, k => container(k, r)); for (let i = 0; i < 4; i++) put(s * (6 + r() * 1.2), r() * 28, r(), 1, k => k.add(BOX(), pick(r, [0xb8834a, 0x3f7f8f, 0xd9ae62]), { at: [0, .4, 0], size: [.8, .8, .8] }));
      for (let i = 0; i < 2; i++) put(s * (5.9 + r()), r() * 28, 0, 1, k => { k.add(CYL(1, 10), 0x4f7f6a, { size: [.34, 1, .34] }); k.add(CYL(.9, 10), 0x7d8a90, { at: [0, 1, 0], size: [.38, .1, .38] }); });
    });
    if (v === 1) { for (const s of [-1, 1]) k.add(CYL(1, 8), 0x33414d, { at: [s * 5, 0, -15], size: [.14, 8.4, .14] }); k.add(BOX(.02), 0x33414d, { at: [0, 8.2, -15], size: [10.4, .25, .3] }); for (const l of [-1, 0, 1]) { k.add(BOX(), 0x1d2730, { at: [l * 2.4, 7.5, -14.9], size: [.6, 1.3, .3] }); k.add(BALL(8, 6), l ? 0xff5340 : 0x4fe07a, { at: [l * 2.4, l ? 7.8 : 7.25, -14.72], size: [.18, .18, .08], lo: 0xffffff }); } }
    if (v === 3) for (let j = 0; j < 2; j++) for (let i = -9; i <= 9; i++) k.add(LEAF(.6, 0, 0), pick(r, [0xe94f45, 0xf7b62d, 0x25b0a6, 0xef7fa0]), { at: [i * .82, 8.6 - (1 - (i / 9) ** 2) * 1.2, -8 - j * 14], rot: [Math.PI / 2, 0, 0], size: [.4, .2, .7], sway: .1 });
  } else if (zone === 1) {
    both(s => {
      const K = ['oak', 'pine', 'oak2', 'pine2', 'birch', 'oak', 'pine'];
      for (let i = 0; i < 4; i++) grow(K[(i + v * 2 + (s > 0 ? 3 : 0)) % 7], s * (8.4 + r() * 2.6), i * 7.5 + r() * 4, .8 + r() * .3); for (let i = 0; i < 8; i++) grow(K[r() * 7 | 0], s * (13 + r() * 7), i * 3.75 + r() * 2, .95 + r() * .35, true); for (let i = 0; i < 7; i++) grow(K[r() * 4 | 0], s * (22 + r() * 13), i * 4.3 + r() * 2, 1.2 + r() * .4, true);
      for (let i = 0; i < 2; i++) grow('fir', s * (6.8 + r() * 2), r() * 30, .4 + r() * .4); for (let i = 0; i < 15; i++) { const x = s * (5.3 + r() * r() * 9), d = r() * 30; w.fern(x, height(x, -d) - .04, -d, .7 + r() * .7); } { const x = s * (7.2 + r() * 2), d = 4 + r() * 22; w.log(x, height(x, -d), -d, 1.2 + r() * .7, 3 + r() * 2, .22 + r() * .14); }
      for (let i = 0; i < 12; i++) put(s * (4.7 + r() * 2.5), r() * 30, 0, 1, k => grass(k, r)); for (let i = 0; i < 3; i++) put(s * (5.4 + r() * 2), r() * 30, 0, 1, k => flowers(k, r, pick(r, [0xff6f91, 0xffc93c, 0xffffff]))); for (let i = 0; i < 4; i++) put(s * (5.6 + r() * 5), r() * 30, 0, 1, k => rock(k, r, .4 + r() * .7));
      if (v !== 1) for (let i = 0; i < 2; i++) put(s * 6.6, 6 + i * 15 + r() * 3, 0, 1, k => column(k, r, 2.2 + r() * 3.5));
    });
    if (v === 0) both(s => put(s * 9.5, 15, s > 0 ? -.7 : .7, 1.05, k => idol(k, r))); if (v === 2) put(-22, 15, 0, 1.2, k => ziggurat(k, r)); if (v === 1) k.within([0, 0, -15], 0, 1, k => { arch(k, r); vines(k, r); });
  } else {
    const land = -sea; k.add(CUBE(), 0x2cb7c4, { at: [sea * 38, -.75, -15], size: [50, .1, 30], lo: 0x2cb7c4 }); for (let i = 0; i < 3; i++) k.add(CUBE(), [0xffffff, 0xd8f7f2, 0x7fe0dc][i], { at: [sea * (12.1 + i * 1.3), -.72 + i * .015, -15], size: [[.5, .3, 1][i], .1, 30] });
    for (let i = 0; i < 5; i++) put(land * (8 + r() * 12), i * 6 + r() * 3, r() * 6, 1, k => palm(k, r)); put(land * 11, 8, land > 0 ? Math.PI : 0, 1.1, k => hut(k, r)); if (v % 2) put(land * 12, 22, land > 0 ? Math.PI : 0, 1, k => hut(k, r)); for (let i = 0; i < 3; i++) put(land * 6.4, 14 + i * .8, land * .3, 1, k => board(k, r));
    for (let i = 0; i < 2; i++) put(sea * (7 + r() * 1.5), 5 + i * 14 + r() * 4, r(), 1, k => umbrella(k, r)); put(sea * 7.6, 27, 0, .9, k => palm(k, r, 6)); k.within([sea * (19 + r() * 12), -.5, -8 - r() * 14], r() * 2, 1.4, k => boat(k, r)); both(s => { for (let i = 0; i < 6; i++) put(s * (4.9 + r() * 3), r() * 30, 0, 1, k => grass(k, r)); for (let i = 0; i < 3; i++) put(s * (5.2 + r() * 3), r() * 30, 0, 1, k => rock(k, r, .25 + r() * .3, 0xc9b28c)); });
    for (let i = 0; i < 6; i++) grow(i % 2 ? 'oak2' : 'oak', land * (18 + r() * 14), i * 5 + r() * 3, 1.1, true);
    if (v === 2) { for (const s of [-1, 1]) k.add(CYL(.9, 8), 0x8f673f, { at: [s * 4.9, 0, -15], size: [.22, 7.6, .22] }); k.add(CYL(1, 8), 0x8f673f, { at: [5.6, 7.3, -15], rot: [0, 0, Math.PI / 2], size: [.18, 11.2, .18] }); for (let i = -8; i <= 8; i++) k.add(LEAF(.2, .9, .3), i % 2 ? 0x6cbb42 : 0x4a9f3a, { at: [i * .6, 7.3, -15], rot: [.9, i % 2 ? .2 : -.2, 0], size: 1.3, sway: .4 }); }
  }
  parts.kit = k.build(); for (const n of ['oak', 'pine', 'leaf']) if (w[n].p.length) parts[n] = w[n].done(); return parts;
}
function gateway(zone) { // stands where one place ends and the next begins
  const k = new Kit(), r = rng(9 + zone); const c = [[0x3f7f8f, 0x33687a], [STONE, STONE2], [0xc99a5e, 0xa97b45]][zone]; arch(k, r, ...c); for (const s of [-1, 1]) k.within([s * 9, 0, 0], 0, 1.3, k => { for (let i = 0; i < 6; i++) k.add(BLOB(i % 4), zone === 0 ? c[i % 2] : pick(r, GREENS), { at: [s * i * .9, .8 + (i % 3) * 1.3, (i % 2) * .8], size: 1.7 }); }); if (zone === 1) vines(k, r); return k.build();
}
function sign(zone) { return canvas(1024, 160, (g, w, h) => { g.fillStyle = ['#ffc62e', '#4b8f3f', '#f25c54'][zone]; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, 36); g.fill(); g.lineWidth = 10; g.strokeStyle = '#fff6df'; g.stroke(); g.font = '400 104px "Titan One",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = zone ? '#fff6df' : '#233044'; g.fillText(NAMES[zone], w / 2, h / 2 + 8); }); }

export class World {
  constructor(scene, wood) {
    this.root = new THREE.Group(); scene.add(this.root); this.scene = scene; this.wood = wood; this.mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { grain: .34 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(1536, 1536); Object.assign(s.camera, { left: -15, right: 15, top: 30, bottom: -14, near: 1, far: 80 }); s.bias = -.0006; s.normalBias = .05; scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.Fog(0xffffff, 55, 175);
    this.geos = []; this.live = new Map(); this.pool = {}; this.now = null; this.sky(); this.motes();
  }
  *load() { for (let z = 0; z < 3; z++) { for (let v = 0; v < VARIANTS; v++) { this.geos.push(section(z, v)); yield; } } this.gates = [0, 1, 2].map(z => { const m = new THREE.Mesh(gateway(z), this.mat), t = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.5), patch(new THREE.MeshBasicMaterial({ map: sign(z), transparent: true }))); t.position.set(0, 8.1, 1.05); m.add(t); m.castShadow = true; m.visible = false; m.frustumCulled = t.frustumCulled = false; this.root.add(m); return m; }); }
  make(kind) { const G = new THREE.Group(), P = this.geos[kind]; G.userData.kind = kind; for (const n in P) { const m = new THREE.Mesh(P[n], n === 'kit' ? this.mat : this.wood[n]); m.castShadow = n !== 'bed' && n !== 'litter' && !this.wood[n]?.castless; m.receiveShadow = true; m.frustumCulled = false; G.add(m); } this.root.add(G); return G; }
  sky() {
    this.sk = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, hill: { value: new THREE.Color() }, night: { value: 0 }, shift: { value: 0 }, uTime: U.uTime, uNoise: U.uNoise };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.sk, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}',
      fragmentShader: `uniform vec3 top,hor,sun,hill;uniform float night,shift,uTime;uniform sampler2D uNoise;varying vec3 d;
      float ridge(float a,float f,float s){return sin(a*f+s)*.5+sin(a*f*2.3+s*2.)*.28+sin(a*f*5.1+s)*.12;}
      void main(){vec3 n=normalize(d);float y=n.y+.1,a=atan(n.x,-n.z);vec3 c=mix(hor,top,pow(clamp(y*1.5,0.,1.),.62));
      vec3 sd=normalize(vec3(-.32,.27,-1.));float s=max(dot(n,sd),0.);c+=sun*(smoothstep(.9988,.9992,s)*.9+pow(s,60.)*.35+pow(s,8.)*.16);
      if(y>.0){vec2 q=n.xz/(y+.18)*.055+vec2(uTime*.0012,0.);float k=texture2D(uNoise,q).r*.7+texture2D(uNoise,q*3.1).r*.3;float w=smoothstep(.5,.66,k)*smoothstep(.02,.3,y);c=mix(c,mix(hor,vec3(1.),.65*(1.-night*.8)),w*.8*(1.-night*.4));c=mix(c,mix(hor,top,.35),smoothstep(.6,.78,k)*w*.3);
      if(night>.0){vec2 g=vec2(a*46.,y*60.);vec2 f=fract(g)-.5;vec2 h=floor(g);float r=fract(sin(dot(h,vec2(12.9,78.2)))*43758.5);c+=night*smoothstep(.12,.0,length(f))*step(.93,r)*(1.-w)*(.6+.4*sin(uTime*2.+r*90.));}}
      for(int i=0;i<3;i++){float f=float(i),e=.17-f*.045+ridge(a+shift*(.2+f*.3),3.+f*2.,f*2.1)*.045;c=mix(c,mix(hor,hill,.28+f*.3),smoothstep(.004,-.004,y-e));}
      c=mix(c,hor,smoothstep(.09,-.02,y));gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome);
  }
  motes() { // drifting pollen by day, fireflies by night
    const n = 90, p = new Float32Array(n * 3), r = rng(3); for (let i = 0; i < n; i++) { p[i * 3] = (r() - .5) * 26; p[i * 3 + 1] = .5 + r() * 7; p[i * 3 + 2] = -r() * 60; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.moteU = { uTime: U.uTime, uD: { value: 0 }, uC: { value: new THREE.Color() }, uS: { value: 1 } }; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.moteU, vertexShader: 'uniform float uTime,uD,uS;varying float a;void main(){vec3 p=position;p.z=mod(p.z+uD,60.)-55.;p.x+=sin(uTime*.7+position.y*3.)*.8;p.y+=sin(uTime+position.x*2.)*.4;vec4 q=modelViewMatrix*vec4(p,1.);a=(.5+.5*sin(uTime*2.+position.x*9.))*smoothstep(-55.,-35.,p.z);gl_Position=projectionMatrix*q;gl_PointSize=uS*90./-q.z;}', fragmentShader: 'uniform vec3 uC;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uC,a*smoothstep(.5,.0,d)*.7);}' }); this.dots = new THREE.Points(g, m); this.dots.frustumCulled = false; this.scene.add(this.dots);
  }
  update(dist, dt, back = 1, front = 0) { // back: sections kept behind; front: 1 while the camera looks at Kip's face
    const i0 = Math.floor(dist / LEN) - back, i1 = Math.floor(dist / LEN) + VIEW - 1; this.root.position.z = dist;
    for (const [i, m] of this.live) if (i < i0 || i > i1) { m.visible = false; (this.pool[m.userData.kind] ||= []).push(m); this.live.delete(i); }
    for (let i = i0; i <= i1; i++) if (!this.live.has(i)) { const z = zoneAt(i * LEN + 1) % 3, kind = z * VARIANTS + ((i * 7 + (i >> 2)) % VARIANTS + VARIANTS) % VARIANTS, m = this.pool[kind]?.pop() || this.make(kind); m.position.z = -i * LEN; m.visible = true; this.live.set(i, m); }
    const nz = zoneAt(dist - 20) + 1; this.gates.forEach((g, z) => { g.visible = nz % 3 === z; if (g.visible) g.position.z = -nz * ZONE; });
    const m = MOODS[zoneAt(dist + 30) % MOODS.length], t = this.now ? 1 - Math.exp(-dt * .9) : 1, n = this.now ||= m.map((v, i) => i === 3 || i === 6 ? v : new THREE.Color(v)); m.forEach((v, i) => { if (i === 3 || i === 6) n[i] = lerp(n[i], v, t); else n[i].lerp(tmp.set(v), t); });
    const night = this.sk.night.value = damp(this.sk.night.value, zoneAt(dist + 30) % MOODS.length === 3 ? 1 : 0, .9, dt); this.night = night;
    this.sk.top.value.copy(n[0]); this.sk.hor.value.copy(n[1]); this.sk.sun.value.copy(n[2]); this.sk.hill.value.copy(n[7]); this.sk.shift.value = Math.sin(dist * .0011) * .6; this.scene.fog.color.copy(n[1]); this.sun.color.copy(n[2]); this.sun.intensity = n[3]; this.hemi.color.copy(n[4]); this.hemi.groundColor.copy(n[5]); this.hemi.intensity = n[6];
    this.sun.position.set(-9, 17, lerp(9, -11, front)); this.sun.target.position.set(0, 0, lerp(-9, 0, front)); this.sun.target.updateMatrixWorld();
    U.uBend.value.set(Math.sin(dist * .0042) * .0009 * (1 - front), -.0012 * (1 - front * .7)); this.moteU.uD.value = dist; this.moteU.uC.value.set(night > .5 ? 0xd8ff6a : 0xfff2c0); this.moteU.uS.value = 1 + night;
  }
}
const tmp = new THREE.Color();
