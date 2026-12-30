/* Terrain, the Ordinate base at Karsa Ridge, collision, line of sight, baked lamps and pathfinding. */
import { THREE, V3, G, clamp, lerp, sstep, noise, fbm, rng, v3 } from './core.js';
import { M, TX, U, SUN, lit, canvasTex, pic } from './gfx.js';
import MODELS from './models.js';
import { put, hdSize, flushHd } from './hd.js';
import { makeDropship, makeWarship } from './vehicles.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------- terrain ---------- */
const X0 = -170, X1 = 170, Z0 = -150, Z1 = 220, NX = X1 - X0 + 1, NZ = Z1 - Z0 + 1;
const HM = new Float32Array(NX * NZ);
export const creekZ = x => 88 + 5 * Math.sin(x * .05);
/* trenches: x0,x1,z0,z1, optional ramp direction */
const T = 2.2;
const TRENCH = [[-60, -20, 50, 54], [-24, -20, 50, 62], [-24, 24, 58, 62], [20, 24, 50, 62], [20, 60, 50, 54]];
const RAMPS = [[-70, -60, 50, 54, 'x', 0, T], [60, 70, 50, 54, 'x', T, 0], [-24, -20, 40, 50, 'z', 0, T], [20, 24, 40, 50, 'z', 0, T]];
function rawH(x, z) {
  let h = (fbm(x * .045, z * .045) - .5) * 3.4;
  const w = (noise(x * .035, z * .02 + 9) - .5) * 26;
  const cz = creekZ(x), creek = Math.exp(-(((z - cz) / 5) ** 2)); h *= 1 - Math.exp(-(((z - cz) / 12) ** 2)) * .9;
  h += sstep(98, 152, z + w * .55) * 22;
  h += sstep(86, 150, Math.abs(x) + w) * 30 * (.55 + .9 * fbm(x * .02, z * .02 + 40)) * sstep(230, 120, z);
  h += sstep(-94, -150, z) * 36 * (.6 + .8 * fbm(x * .03, 70));
  if (z > 40 && z < 72 && Math.abs(x) < 76) h *= .12;
  const dx = Math.max(Math.abs(x) - 70, 0), dz = Math.max(-88 - z, z - 38, 0); h *= sstep(0, 14, Math.hypot(dx, dz));
  h -= creek * 2.3;
  if (Math.abs(x) < 4 && z > 38 && z < 100) h = lerp(h, Math.max(h, -.05), sstep(4, 3, Math.abs(x)) * (Math.abs(z - cz) < 8 ? 0 : 1));
  for (const t of TRENCH) if (x > t[0] && x < t[1] && z > t[2] && z < t[3]) return -T;
  for (const r of RAMPS) if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) return -lerp(r[5], r[6], r[4] === 'x' ? (x - r[0]) / (r[1] - r[0]) : (z - r[2]) / (r[3] - r[2]));
  return h;
}
export function heightAt(x, z) {
  x = clamp(x - X0, 0, NX - 1.001); z = clamp(z - Z0, 0, NZ - 1.001); const i = x | 0, j = z | 0, fx = x - i, fz = z - j, k = j * NX + i;
  const a = HM[k], b = HM[k + 1], c = HM[k + NX], d = HM[k + NX + 1];
  return fx + fz < 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}
export function normalAt(x, z, o = new V3()) { return o.set(heightAt(x - .6, z) - heightAt(x + .6, z), 1.2, heightAt(x, z - .6) - heightAt(x, z + .6)).normalize(); }
export const inTrench = (x, z) => heightAt(x, z) < -1.2 && z < 70;
/* how much tall grass stands here, 0-1; the stealth rules and the visible blades use the same function */
export function grassAt(x, z) {
  if (z < 40 && Math.abs(x) < 74 && z > -90) return 0; const h = heightAt(x, z); if (h < -.6) return 0;
  if (Math.abs(x) < 5 && z < 100) return 0; if (z > 138 && z < 157 && Math.abs(x + 13) < 3.2 + (157 - z) * .12) return 0; for (const t of [...TRENCH, ...RAMPS]) if (x > t[0] - 2 && x < t[1] + 2 && z > t[2] - 2 && z < t[3] + 2) return 0;
  const n = fbm(x * .05 + 31, z * .05 + 12, 3); return sstep(.46, .56, n) * (z > 146 ? .6 : 1);
}

/* ---------- colliders ---------- */
export const C = []; const CELL = 8, buckets = new Map();
export function addC(x0, y0, z0, x1, y1, z1, k = 'concrete', o) {
  const c = { x0, y0, z0, x1, y1, z1, k, dead: false, ghost: false, ref: null, ...o }; C.push(c); if (!c.ghost) bucket(c); return c;
}
function bucket(c) { for (let i = Math.floor((c.x0 - 1) / CELL); i <= Math.floor((c.x1 + 1) / CELL); i++) for (let j = Math.floor((c.z0 - 1) / CELL); j <= Math.floor((c.z1 + 1) / CELL); j++) { const k = i * 1000 + j; let b = buckets.get(k); if (!b) buckets.set(k, b = []); b.push(c); } }
const NONE = [];
export const near = (x, z) => buckets.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) || NONE;
export function groundAt(x, z, y, step = .5, r = .22) {
  let h = heightAt(x, z); for (const c of near(x, z)) if (!c.dead && c.y1 > h && c.y1 <= y + step && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) h = c.y1; return h;
}
export function blocked(x, z, y0, y1, r = .32) { for (const c of near(x, z)) if (!c.dead && c.y1 > y0 && c.y0 < y1 && x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return c; return null; }
const R = { t: 0, n: new V3(), p: new V3(), k: '', c: null };
/* mode 0: sight (glass and small devices ignored), 1: bullets */
export function ray(o, d, max, mode = 1) {
  let best = max, bc = null, bn = 0, bs = 0; const ix = 1 / (d.x || 1e-9), iy = 1 / (d.y || 1e-9), iz = 1 / (d.z || 1e-9);
  for (let i = 0; i < C.length; i++) {
    const c = C[i]; if (c.dead || (mode === 0 && (c.ghost || c.k === 'glass'))) continue;
    let a = (c.x0 - o.x) * ix, b = (c.x1 - o.x) * ix, n = 0, t0, t1; if (a < b) { t0 = a; t1 = b; } else { t0 = b; t1 = a; } if (t1 < 0 || t0 > best) continue;
    a = (c.y0 - o.y) * iy; b = (c.y1 - o.y) * iy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; n = 1; } if (b < t1) t1 = b; if (t1 < t0) continue;
    a = (c.z0 - o.z) * iz; b = (c.z1 - o.z) * iz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) { t0 = a; n = 2; } if (b < t1) t1 = b;
    if (t1 < t0 || t0 < 0 || t0 >= best) continue; best = t0; bc = c; bn = n; bs = n === 0 ? -Math.sign(d.x) : n === 1 ? -Math.sign(d.y) : -Math.sign(d.z);
  }
  /* march over the ground, then close in */
  let s = Math.min(1, best), prev = 0; for (let t = s; ; t = Math.min(t + s, best)) {
    const gap = o.y + d.y * t - heightAt(o.x + d.x * t, o.z + d.z * t);
    if (gap < 0) { let a = prev, b = t; for (let i = 0; i < 8; i++) { const m = (a + b) / 2; if (o.y + d.y * m < heightAt(o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; } best = b; bc = null; R.t = best; R.p.copy(o).addScaledVector(d, best); normalAt(R.p.x, R.p.z, R.n); R.k = 'dirt'; R.c = null; if (R.p.y < -.85 && Math.abs(R.p.z - creekZ(R.p.x)) < 7) R.k = 'water'; else if (Math.abs(R.p.x) < 62 && R.p.z < 30 && R.p.z > -80) R.k = 'concrete'; return R; }
    prev = t; if (t >= best) break; s = clamp(gap * .7, .6, 6);
  }
  if (!bc) return null; R.t = best; R.p.copy(o).addScaledVector(d, best); R.n.set(bn === 0 ? bs : 0, bn === 1 ? bs : 0, bn === 2 ? bs : 0); R.k = bc.k; R.c = bc; return R;
}
const _d = new V3();
export function los(a, b, mode = 0) { _d.subVectors(b, a); const l = _d.length(); if (l < .01) return true; _d.divideScalar(l); return !ray(a, _d, l - .05, mode); }

/* ---------- merged static geometry ---------- */
const parts = new Map(); const _m = new THREE.Matrix4(), _p = new V3(), _n = new V3(), _nm = new THREE.Matrix3();
const slot = m => { let s = parts.get(m); if (!s) parts.set(m, s = { p: [], n: [], u: [], i: [] }); return s; };
const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const SCALE = new Map();
export function box(m, x, y, z, w, h, d, o = {}) {
  const s = slot(m), S = SCALE.get(m) || 3; _m.makeRotationFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]))).setPosition(x, y, z);
  for (const f of FACES) {
    const b = s.p.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      let q; if (f[0]) q = [f[0], c, -a * f[0]]; else if (f[1]) q = [a, f[1], -c * f[1]]; else q = [a * f[2], c, f[2]];
      const lx = q[0] * w / 2, ly = q[1] * h / 2, lz = q[2] * d / 2; _p.set(lx, ly, lz).applyMatrix4(_m); s.p.push(_p.x, _p.y, _p.z); _n.set(...f).transformDirection(_m); s.n.push(_n.x, _n.y, _n.z);
      const ux = lx + x, uy = ly + y, uz = lz + z; if (o.fit) s.u.push(a * .5 + .5, c * .5 + .5); else if (f[0]) s.u.push(uz / S, uy / S); else if (f[1]) s.u.push(ux / S, uz / S); else s.u.push(ux / S, uy / S);
    } s.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  if (o.c !== false) return addC(x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2, o.k || (m === M.concrete ? 'concrete' : m === M.wood ? 'wood' : m === M.sand ? 'dirt' : m === M.glass ? 'glass' : 'metal'));
}
export function geo(m, g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const s = slot(m), b = s.p.length / 3; _m.compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz)); _nm.getNormalMatrix(_m); const P = g.attributes.position, N = g.attributes.normal, V = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { _p.fromBufferAttribute(P, i).applyMatrix4(_m); s.p.push(_p.x, _p.y, _p.z); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); s.n.push(_n.x, _n.y, _n.z); s.u.push(V ? V.getX(i) : 0, V ? V.getY(i) : 0); }
  if (g.index) for (let i = 0; i < g.index.count; i++) s.i.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) s.i.push(b + i);
}
const cyl = (r, r2, h, n = 12, open = false) => new THREE.CylinderGeometry(r, r2, h, n, 1, open);
const tube = (m, x0, y0, z0, x1, y1, z1, r = .05, n = 6) => { const a = new V3(x0, y0, z0), b = new V3(x1, y1, z1), d = b.clone().sub(a), l = d.length(), q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q); geo(m, cyl(r, r, l, n), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, e.x, e.y, e.z); };
function flush(scene) {
  for (const [m, s] of parts) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); g.setIndex(s.i); const o = new THREE.Mesh(g, m); if (m.polygonOffset) o.renderOrder = 2; else if (m.transparent) o.renderOrder = 5; o.castShadow = !m.transparent && !(m.emissiveIntensity > 4); o.receiveShadow = true; scene.add(o); }
  parts.clear();
}
/* grime, rust, cracks: flat quads laid on walls and floors */
const dr = rng(404);
function decal(m, x, y, z, w, h, n, spin = 0) { /* n: 0 +z, 1 -z, 2 +x, 3 -x, 4 up */
  const s = slot(m), b = s.p.length / 3, c = Math.cos(spin), q = Math.sin(spin); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = (i * c - j * q) * w / 2, v = (i * q + j * c) * h / 2; const P = [[x + u, y + v, z], [x - u, y + v, z], [x, y + v, z - u], [x, y + v, z + u], [x + u, y, z - v]][n]; s.p.push(...P); s.n.push(...[[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0]][n]); s.u.push(i * .5 + .5, j * .5 + .5); } s.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
}
function weather(ax, fix, a, b, h, ops, th) {
  if (h < 3 || b - a < 5) return; for (const f of [1, -1]) for (let p = a + 1 + dr() * 2; p < b - 1.4; p += 1.8 + dr() * 4.5) {
    const k = dr(), m = k < .42 ? M.dLeak : k < .72 ? M.dRust : k < .86 ? M.dCrack : M.dDirt, w = m === M.dRust ? .35 + dr() * .4 : m === M.dCrack ? .9 + dr() : 1.6 + dr() * 1.8, hh = m === M.dRust ? 1 + dr() * 1.6 : m === M.dCrack ? w : Math.min(h * .8, 1.6 + dr() * 2); if (p + w / 2 > b - .4) break; if (ops.some(o => Math.abs(o.at - p) < o.w / 2 + w / 2 + .15)) continue; const y = m === M.dCrack ? .8 + dr() * (h - 2) : h - hh / 2 - .04, d = fix + f * (th / 2 + .012); ax === 'x' ? decal(m, p, y, d, w, hh, f > 0 ? 0 : 1) : decal(m, d, y, p, w, hh, f > 0 ? 2 : 3); }
}
/* a straight wall with openings: {at, w, b (bottom), t (top), g (glass)} */
function wall(m, ax, fix, a, b, h, ops = [], th = .3, y0 = 0) {
  const seg = (p, q, lo, hi, mat = m, thick = th, o) => { if (q - p < .02 || hi - lo < .02) return; const c = (p + q) / 2, l = q - p, y = (lo + hi) / 2; return ax === 'x' ? box(mat, c, y, fix, l, hi - lo, thick, o) : box(mat, fix, y, c, thick, hi - lo, l, o); };
  if (!y0) weather(ax, fix, a, b, h, ops, th);
  let p = a; for (const o of ops.slice().sort((x, y) => x.at - y.at)) {
    const l = o.at - o.w / 2, r = o.at + o.w / 2; seg(p, l, y0, h); seg(l, r, y0, o.b || 0); seg(l, r, o.t, h); p = r;
    const f = .09, D = th + .1; seg(l - f, l, o.b || 0, o.t + f, M.dark, D, { c: false }); seg(r, r + f, o.b || 0, o.t + f, M.dark, D, { c: false }); seg(l, r, o.t, o.t + f, M.dark, D, { c: false }); if (o.b) seg(l - f, r + f, o.b - f, o.b, M.dark, D + .1, { c: false });
    if (o.g) glass(ax, fix, l, r, o.b || 0, o.t);
  } seg(p, b, y0, h);
}
export const panes = [];
function glass(ax, fix, l, r, b, t) {
  const n = Math.max(1, Math.round((r - l) / 1.8)), w = (r - l) / n; for (let i = 0; i < n; i++) { const c = l + w * (i + .5); const col = ax === 'x' ? addC(c - w / 2, b, fix - .03, c + w / 2, t, fix + .03, 'glass') : addC(fix - .03, b, c - w / 2, fix + .03, t, c + w / 2, 'glass'); panes.push({ ax, fix, c, w, b, t, col }); if (i) box(M.dark, ...(ax === 'x' ? [c - w / 2, (b + t) / 2, fix, .06, t - b, .1] : [fix, (b + t) / 2, c - w / 2, .1, t - b, .06]), { c: false }); }
}

/* ---------- lamps and the baked light map ---------- */
const LX = -80, LZ = -96, LW = 320, LH = 336, LS = .5, LF = new Float32Array(LW * LH * 3), LA = new Uint8Array(LW * LH), LT = new Uint8Array(LW * LH * 4);
export const lamps = [], roofs = []; const bulbG = new THREE.BoxGeometry(1, 1, 1);
export const coneMat = (color, k = 1) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, th: U.thermal, uTime: U.time },
  vertexShader: 'varying vec3 vN,vV;varying float vH;varying vec3 vW;void main(){vH=uv.y;vN=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);vV=-p.xyz;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}',
  fragmentShader: 'uniform vec3 c;uniform float k,th,uTime;varying vec3 vN,vV,vW;varying float vH;void main(){float f=abs(dot(normalize(vN),normalize(vV)));float d=.8+.2*sin(vW.x*1.3+uTime*.6)*sin(vW.y*1.7-uTime*.4);float a=pow(f,1.8)*pow(vH,2.2)*smoothstep(1.,.96,vH)*k*d*smoothstep(1.,6.,length(vV))*step(th,.5);gl_FragColor=vec4(c*a,1.);}',
});
export function coneGeo(len, r, n = 28) { const g = new THREE.CylinderGeometry(.06, r, len, n, 1, true); g.translate(0, -len / 2, 0); return g; }
let warmCone, coldCone;
function lamp(scene, x, y, z, o = {}) {
  const L = { x, y, z, c: o.c || [1, .72, .42], i: o.i || 1, R: o.R || 13, alive: true, idx: null, val: null };
  const m = new THREE.Mesh(bulbG, o.cold ? M.eCold : o.red ? M.eRed : M.eWarm); m.scale.set(...(o.s || [.5, .08, .3])); m.position.set(x, y, z); scene.add(m); L.mesh = m; if (o.cold) L.c = [.55, .8, 1];
  if (o.cone) { L.cone = new THREE.Mesh(coneGeo(y + .3, o.cone), o.cold ? coldCone : warmCone); L.cone.position.set(x, y, z); L.cone.renderOrder = 8; scene.add(L.cone); }
  const s = o.s || [.5, .08, .3]; L.col = addC(x - s[0] / 2 - .08, y - .12, z - s[2] / 2 - .08, x + s[0] / 2 + .08, y + .12, z + s[2] / 2 + .08, 'lamp', { ghost: true, ref: L }); L.type = 'lamp'; lamps.push(L); return L;
}
function bakeLamp(L) {
  const idx = [], val = [], a = new V3(L.x, L.y - .1, L.z), solid = C.filter(c => !c.ghost && c.k !== 'glass' && c.k !== 'tree' && !(a.x > c.x0 - .02 && a.x < c.x1 + .02 && a.y > c.y0 && a.y < c.y1 && a.z > c.z0 - .02 && a.z < c.z1 + .02) && c.x1 > L.x - L.R && c.x0 < L.x + L.R && c.z1 > L.z - L.R && c.z0 < L.z + L.R && c.y1 > .75);
  const n = Math.ceil(L.R / LS), ci = Math.floor((L.x - LX) / LS), cj = Math.floor((L.z - LZ) / LS);
  for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
    if (i < 0 || j < 0 || i >= LW || j >= LH) continue; const px = LX + (i + .5) * LS, pz = LZ + (j + .5) * LS, dx = px - a.x, dz = pz - a.z, r = Math.hypot(dx, dz); if (r > L.R) continue;
    const py = heightAt(px, pz) + .9, dy = py - a.y; let hit = false;
    for (const c of solid) { let t0 = 0, t1 = .97; const f = (o, d, lo, hi) => { if (Math.abs(d) < 1e-6) return o > lo && o < hi; let p = (lo - o) / d, q = (hi - o) / d; if (p > q) { const w = p; p = q; q = w; } if (p > t0) t0 = p; if (q < t1) t1 = q; return t0 <= t1; }; if (f(a.x, dx, c.x0, c.x1) && f(a.y, dy, c.y0, c.y1) && f(a.z, dz, c.z0, c.z1)) { hit = true; break; } }
    if (hit) continue; const d2 = r * r + dy * dy, k = L.i * 9 / (6 + d2) * (.35 + .65 * Math.abs(dy) / Math.sqrt(d2)) * sstep(L.R, L.R * .55, r); if (k > .004) { idx.push(j * LW + i); val.push(k); }
  }
  L.idx = Int32Array.from(idx); L.val = Float32Array.from(val);
}
function addLamp(L, s) { for (let q = 0; q < L.idx.length; q++) { const k = L.idx[q] * 3, v = L.val[q] * s; LF[k] += v * L.c[0]; LF[k + 1] += v * L.c[1]; LF[k + 2] += v * L.c[2]; } }
function writeLight() { for (let i = 0; i < LW * LH; i++) { for (let c = 0; c < 3; c++) LT[i * 4 + c] = Math.sqrt(clamp(LF[i * 3 + c] / 3)) * 255; LT[i * 4 + 3] = LA[i]; } U.lamp.value.needsUpdate = true; }
export function breakLamp(L) { if (!L.alive) return; L.alive = false; L.col.dead = true; L.mesh.visible = false; if (L.cone) L.cone.visible = false; addLamp(L, -1); writeLight(); }
/* 0 dark - 1 fully lit; used by the guards' eyes */
export function lightAt(x, z) { const i = Math.floor((x - LX) / LS), j = Math.floor((z - LZ) / LS); let v = 0; if (i >= 0 && j >= 0 && i < LW && j < LH) { const k = (j * LW + i) * 3; v = (LF[k] + LF[k + 1] + LF[k + 2]) * .55 * G.power; if (LA[j * LW + i]) return clamp(.12 + v); } return sunlit(x, z) ? .8 : clamp(.32 + v * .3); }
const sunQ = { x: 1e9, z: 0, v: true }, _so = new V3();
function sunlit(x, z) { if (Math.abs(x - sunQ.x) + Math.abs(z - sunQ.z) > .35) { sunQ.x = x; sunQ.z = z; _so.set(x, heightAt(x, z) + 1, z); sunQ.v = !ray(_so, SUN, 70, 0); } return sunQ.v; }
export const indoors = (x, z) => { const i = Math.floor((x - LX) / LS), j = Math.floor((z - LZ) / LS); return i >= 0 && j >= 0 && i < LW && j < LH && LA[j * LW + i] > 0; };

/* ---------- navigation (1 m grid) ---------- */
const GX = -128, GZ = -96, GW = 256, GH = 264, nav = new Uint8Array(GW * GH), navY = new Float32Array(GW * GH);
function buildNav() {
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = GX + i + .5, z = GZ + j + .5, k = j * GW + i, y = groundAt(x, z, .35, 0, .1); navY[k] = Math.max(y, heightAt(x, z)); nav[k] = blocked(x, z, navY[k] + .45, navY[k] + 1.6, .45) ? 0 : 1; if (Math.abs(z - creekZ(x)) < 3 && Math.abs(x) > 4) nav[k] = 0; }
}
const ok = (a, b) => nav[b] && Math.abs(navY[a] - navY[b]) < .85;
const cellOf = (x, z) => clamp(Math.floor(z - GZ), 0, GH - 1) * GW + clamp(Math.floor(x - GX), 0, GW - 1);
function freeCell(k) { if (nav[k]) return k; const i = k % GW, j = k / GW | 0; for (let r = 1; r < 9; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < GW && y < GH && nav[y * GW + x]) return y * GW + x; } return k; }
const gs = new Float32Array(GW * GH), from = new Int32Array(GW * GH), stamp = new Int32Array(GW * GH), closed = new Int32Array(GW * GH); let run = 0;
function straight(a, b) { const ax = a % GW, ay = a / GW | 0, bx = b % GW, by = b / GW | 0, n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2; let p = a; for (let i = 1; i <= n; i++) { const c = Math.round(lerp(ay, by, i / n)) * GW + Math.round(lerp(ax, bx, i / n)); if (c !== p) { if (!ok(p, c)) return false; const dx = c % GW - p % GW, dy = (c - p - dx) / GW; if (dx && dy && !(ok(p, p + dx) && ok(p, p + dy * GW))) return false; p = c; } } return true; }
export const navAt = (x, z) => nav[cellOf(x, z)];
export function findPath(a, b, limit = 26000) {
  const s = freeCell(cellOf(a.x, a.z)), e = freeCell(cellOf(b.x, b.z)); if (s === e) return [v3(b.x, 0, b.z)]; run++;
  const hx = [], hf = []; const push = (k, f) => { let i = hx.length; hx.push(k); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hx[i] = hx[p]; hf[i] = hf[p]; i = p; } hx[i] = k; hf[i] = f; };
  const pop = () => { const r = hx[0], k = hx.pop(), f = hf.pop(), n = hx.length; if (n) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hx[i] = hx[c]; hf[i] = hf[c]; i = c; } hx[i] = k; hf[i] = f; } return r; };
  const ex = e % GW, ey = e / GW | 0, H = k => { const dx = Math.abs(k % GW - ex), dy = Math.abs((k / GW | 0) - ey); return Math.max(dx, dy) + .414 * Math.min(dx, dy); }; let bestK = s, bestH = H(s), n = 0;
  gs[s] = 0; from[s] = -1; stamp[s] = run; push(s, bestH);
  while (hx.length && n++ < limit) {
    const k = pop(); if (closed[k] === run) continue; closed[k] = run; if (k === e) { bestK = e; break; } const h = H(k); if (h < bestH) { bestH = h; bestK = k; } const x = k % GW, y = k / GW | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const q = ny * GW + nx; if (closed[q] === run || !ok(k, q)) continue; if (dx && dy && !(ok(k, k + dx) && ok(k, k + dy * GW))) continue; const g = gs[k] + (dx && dy ? 1.414 : 1); if (stamp[q] !== run || g < gs[q]) { gs[q] = g; from[q] = k; stamp[q] = run; push(q, g + H(q) * 1.05); } }
  }
  const raw = []; for (let k = bestK; k >= 0; k = from[k]) raw.push(k); raw.reverse(); const out = []; let i = 0; while (i < raw.length - 1) { let j = Math.min(raw.length - 1, i + 24); while (j > i + 1 && !straight(raw[i], raw[j])) j--; out.push(raw[j]); i = j; }
  const P = out.map(k => v3(GX + k % GW + .5, 0, GZ + (k / GW | 0) + .5)); if (bestK === e && P.length && nav[cellOf(b.x, b.z)]) P[P.length - 1].set(b.x, 0, b.z); return P;
}

/* ---------- the base ---------- */
export const ladders = [], terminals = [], rockPiles = [], crates = [], props = { spin: [] };
export const MAP = []; /* footprints for the radar */
function crate(x, z, s = 1.2, y = 0) { const n = Math.max(1, Math.round(s / .5)), h = s / n; for (let i = 0; i < n; i++) for (const a of [-1, 1]) put('mcrate', x + (dr() - .5) * .05, y + i * h, z + a * s / 4, (dr() - .5) * .05 + (dr() < .5 ? Math.PI : 0), [s / 1.24, h / .46, s / 2 / .52]); addC(x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, 'wood'); }
function container(m, x, z, alongX = true, y = 0) { const L = 6, W = 2.5, H = 2.6; box(m, x, y + H / 2, z, alongX ? L : W, H, alongX ? W : L); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [0, 1]) box(M.dark, x + a * (alongX ? L : W) / 2, y + .08 + c * (H - .16), z + b * (alongX ? W : L) / 2, .22, .2, .22, { c: false }); if (!y) MAP.push([x - (alongX ? 3 : 1.25), z - (alongX ? 1.25 : 3), alongX ? 6 : 2.5, alongX ? 2.5 : 6]); }
function barrier(x, z, alongX = true) { for (const a of [-1, 1]) put('jersey', x + (alongX ? a * .76 : (dr() - .5) * .08), 0, z + (alongX ? (dr() - .5) * .08 : a * .76), (alongX ? 0 : Math.PI / 2) + (dr() - .5) * .05 + (dr() < .5 ? Math.PI : 0), [.97, .95, 1.15]); addC(x - (alongX ? 1.5 : .25), 0, z - (alongX ? .25 : 1.5), x + (alongX ? 1.5 : .25), 1, z + (alongX ? .25 : 1.5), 'concrete'); }
function bldg(x0, x1, z0, z1, h, m, o) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; wall(m, 'x', z1, x0, x1, h, o.S); wall(m, 'x', z0, x0, x1, h, o.N); wall(m, 'z', x0, z0, z1, h, o.W); wall(m, 'z', x1, z0, z1, h, o.E);
  box(M.floor, cx, .03, cz, x1 - x0, .06, z1 - z0); box(M.concrete, cx, h + .15, cz, x1 - x0 + .5, .3, z1 - z0 + .5); roofs.push([x0, x1, z0, z1, h]); MAP.push([x0, z0, x1 - x0, z1 - z0]);
  for (const [a, b, c, d] of [[cx, z1 + .15, x1 - x0 + .7, .2], [cx, z0 - .15, x1 - x0 + .7, .2], [x0 - .15, cz, .2, z1 - z0 + .3], [x1 + .15, cz, .2, z1 - z0 + .3]]) { box(M.dark, a, h + .45, b, c, .5, d); box(M.eRedB, a, h + .22, b, c + .02, .03, d + .02, { c: false }); }
  /* slanted corner buttresses */
  for (const sx of [0, 1]) for (const sz of [0, 1]) { const x = sx ? x1 : x0, z = sz ? z1 : z0; box(M.dark, x, h / 2 + .1, z, .7, h + .2, .7); box(M.concrete, x + (sx ? .35 : -.35), h * .22, z, .5, h * .5, .5, { r: [0, 0, sx ? .16 : -.16], c: false }); }
  /* downpipes, conduit, vents and roof plant */
  for (const [f, z, ops] of [[1, z1, o.S], [-1, z0, o.N]]) { const d = z + f * .27; for (let x = x0 + 1.1; x < x1 - .8; x += 5.7) if (!(ops || []).some(q => Math.abs(q.at - x) < q.w / 2 + .3)) { tube(M.steel, x, .05, d, x, h - .1, d, .055, 8); for (const y of [.6, h * .5, h - .6]) box(M.dark, x, y, z + f * .2, .2, .07, .16, { c: false }); } box(M.steel, cx, h - .42, z + f * .2, x1 - x0 - 1, .06, .1, { c: false }); for (let x = x0 + 3.4; x < x1 - 2; x += 7.3) if (!(ops || []).some(q => Math.abs(q.at - x) < q.w / 2 + .6)) { box(M.dark, x, h - 1.05, z + f * .2, .9, .55, .1, { c: false }); for (let k = 0; k < 5; k++) box(M.steel, x, h - 1.25 + k * .1, z + f * .26, .8, .02, .05, { c: false, r: [f * .5, 0, 0] }); } }
  for (let i = 0; i < 3; i++) { const x = lerp(x0 + 2, x1 - 2, (i + .3) / 3), z = z0 + 1.6 + i; tube(M.steel, x, h + .5, z, x + 3.4, h + .5, z, .12, 10); tube(M.steel, x, h + .3, z, x, h + 1.3, z, .16, 10); geo(M.dark, cyl(.26, .2, .16, 12), x, h + 1.36, z); }
  for (let i = 0; i < (x1 - x0) / 8; i++) { const x = x0 + 3 + i * 8, z = cz + (i % 2 ? 2.5 : -2.5); box(M.panel, x, h + .85, z, 1.6, 1.1, 1.4); geo(M.dark, cyl(.5, .5, .12, 14), x, h + 1.45, z); }
}
function desk(x, z, ry = 0) { const s = ry ? [.8, 1.8] : [1.8, .8]; put('desk', x, 0, z, ry ? Math.PI / 2 : 0, [.92, .985, .88]); addC(x - s[0] / 2, 0, z - s[1] / 2, x + s[0] / 2, .79, z + s[1] / 2, 'metal'); const o = { c: false }; if (ry) { box(M.black, x - .15, 1.12, z, .05, .46, .9, o); box(M.screen, x - .12, 1.12, z, .01, .4, .84, { c: false, fit: true }); } else { box(M.black, x, 1.12, z - .15, .9, .46, .05, o); box(M.screen, x, 1.12, z - .12, .84, .4, .01, { c: false, fit: true }); } box(M.black, x + (ry ? .2 : 0), .8, z + (ry ? 0 : .2), ry ? .16 : .5, .02, ry ? .5 : .16, o); const cx = x + (ry ? .85 : 0), cz = z + (ry ? 0 : .85); box(M.black, cx, .48, cz, .48, .08, .48, o); box(M.black, cx + (ry ? .22 : 0), .85, cz + (ry ? 0 : .22), ry ? .06 : .44, .6, ry ? .44 : .06, o); geo(M.steel, cyl(.03, .2, .44, 8), cx, .22, cz); }
function rack(x, z, ax = 'x') { const w = ax === 'x' ? .9 : .7, d = ax === 'x' ? .7 : .9; box(M.black, x, 1.05, z, w, 2.1, d); for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { if (ax === 'x') box(i % 3 ? M.eMint : M.eRed, x - .1 + (i * .37 % .3), .35 + i * .25, z + s * .352, .34, .02, .01, { c: false }); else box(i % 3 ? M.eMint : M.eRed, x + s * .352, .35 + i * .25, z - .1 + (i * .37 % .3), .01, .02, .34, { c: false }); } }
function locker(x, z, ax = 'x') { box(M.panel, x, 1, z, ax === 'x' ? .6 : .5, 2, ax === 'x' ? .5 : .6); }
function tower(scene, x, z, i) {
  const H = 9, s = 1.7; for (const a of [-1, 1]) for (const b of [-1, 1]) { box(M.dark, x + a * s, H / 2, z + b * s, .32, H, .32); box(M.concrete, x + a * s, .3, z + b * s, .8, .6, .8); }
  for (let k = 0; k < 3; k++) { const y0 = .5 + k * 2.8, y1 = y0 + 2.8; for (const b of [-1, 1]) { tube(M.steel, x - s, y0, z + b * s, x + s, y1, z + b * s, .05); tube(M.steel, x + b * s, y1, z - s, x + b * s, y0, z + s, .05); } }
  box(M.concrete, x, H - .12, z, 4.6, .25, 4.6); const W = 2.2, rail = 1.05; const lx = -Math.sign(x); /* ladder on the side facing the yard */
  for (const [a, b, c, d] of [[0, W, 4.4, .14], [0, -W, 4.4, .14], [-lx * W, 0, .14, 4.4]]) { box(M.panel, x + a, H + rail / 2, z + b, c, rail, d); }
  for (const b of [-1, 1]) box(M.panel, x + lx * W, H + rail / 2, z + b * 1.5, .14, rail, 1.4);
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(M.dark, x + a * 2.1, H + 1.4, z + b * 2.1, .14, 2.8, .14); box(M.panel, x, H + 2.85, z, 5, .16, 5); box(M.dark, x, H + 3, z, 3, .2, 3); for (const q of [-1, 1]) { box(M.eRedB, x, H + 2.75, z + q * 2.5, 5, .05, .05, { c: false }); box(M.eRedB, x + q * 2.5, H + 2.75, z, .05, .05, 5, { c: false }); }
  box(M.eRedB, x, H + 3.6, z, .1, 1, .1, { c: false }); for (let y = .3; y < H; y += .35) box(M.steel, x + lx * 2.45, y, z, .05, .05, .6, { c: false }); for (const b of [-1, 1]) box(M.steel, x + lx * 2.45, H / 2 + .4, z + b * .3, .06, H + .8, .06, { c: false });
  ladders.push({ x: x + lx * 2.95, z, y0: 0, y1: H + .02, tx: x + lx * 1.3, tz: z, yaw: Math.atan2(lx, 0) }); MAP.push([x - 2, z - 2, 4, 4]);
  const L = lamp(scene, x, H + 2.55, z, { i: .8, R: 7, s: [.7, .06, .7] }); L.tower = i;
}
function dropship(scene) { const g = makeDropship(); g.position.set(0, .12, -16); scene.add(g); addC(-2, .4, -23, 2, 3.9, -9, 'metal'); addC(-6.9, 2, -14.6, 6.9, 4.2, -9.4, 'metal'); MAP.push([-1.8, -23, 3.6, 14]); props.ship = g; }
function capitalShip(scene) { const g = makeWarship(); g.position.set(-150, 185, -430); g.rotation.y = 1.15; scene.add(g); props.capital = g; }
/* broken stone with soft shading */
export function rubble(d = 2, seed = 9) { let g = new THREE.IcosahedronGeometry(1, d); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = .68 + .62 * fbm(x * 1.2 + seed, y * 1.2 + z * 1.6 + seed, 3); p.setXYZ(i, Math.max(-.8, Math.min(.85, x * f)), y * f * .78, z * f); } g.computeVertexNormals(); g = g.toNonIndexed(); const q = g.attributes.position, n = g.attributes.normal, u = new Float32Array(q.count * 2); for (let i = 0; i < q.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), c = Math.abs(n.getZ(i)); u[i * 2] = a > b && a > c ? q.getZ(i) : q.getX(i); u[i * 2 + 1] = b > a && b > c ? q.getZ(i) : q.getY(i); } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
function buildBase(scene) {
  warmCone = coneMat(0xffb469, .03); coldCone = coneMat(0x9fd4ff, .03);
  const W = 4.5, P = M.concrete;
  /* perimeter */
  wall(P, 'x', 30, -62, 62, W, [{ at: 0, w: 8, t: W }], .7); wall(P, 'x', -80, -62, 62, W, [], .7); wall(P, 'z', -62, -80, 30, W, [{ at: -30, w: 5, t: W }], .7); wall(P, 'z', 62, -80, 30, W, [{ at: -44, w: 4, t: 3 }], .7);
  for (let x = -58; x <= 58; x += 8) for (const z of [30, -80]) if (Math.abs(x) > 6 || z < 0) { box(M.dark, x, W / 2 + .1, z, .5, W + .3, 1.1, { c: false }); box(P, x, .9, z + (z > 0 ? .75 : -.75), .6, 2, .9, { r: [z > 0 ? -.3 : .3, 0, 0], c: false }); }
  for (let z = -76; z <= 28; z += 8) for (const x of [62, -62]) if (Math.abs(z + (x < 0 ? 30 : 44)) > 4) box(M.dark, x, W / 2 + .1, z, 1.1, W + .3, .5, { c: false });
  for (const [x, z, w, d] of [[-33, 30, 58, 1], [33, 30, 58, 1], [0, -80, 124, 1], [-62, -56, 1, 48], [-62, 2, 1, 56], [62, -63, 1, 34], [62, -6, 1, 72]]) box(M.eRedB, x, W + .02, z, w === 1 ? .08 : w, .05, d === 1 ? .08 : d, { c: false });
  MAP.push([-62, 29.6, 58, .8], [4, 29.6, 58, .8], [-62, -80, 124, .8], [-62, -80, .8, 47], [-62, -27, .8, 57], [61.6, -80, .8, 34], [61.6, -42, .8, 72]);
  /* rubble at the west breach */
  { const r = rng(31), g = rubble(1); for (let i = 0; i < 26; i++) { const x = -62 + (r() - .5) * 6, z = -30 + (r() - .5) * 8, s = .15 + r() * .4; put('moss' + (1 + i % 6), x, -.05, z, r() * 6, s * .5); } box(P, -62.6, 1, -33.3, 1.2, 2, 1, { r: [.2, .3, .35] }); box(P, -61.5, .7, -26.8, 1.3, 1.5, .9, { r: [-.2, .1, -.3] }); }
  /* main gate */
  for (const s of [-1, 1]) { box(M.panel, s * 5, 3, 30, 2, 6, 2.4); box(M.dark, s * 5, 6.2, 30, 2.4, .5, 2.8); box(M.eRedB, s * 3.97, 3, 31, .04, 4.6, .1, { c: false }); box(M.hazard, s * 5, .5, 30, 2.05, 1, 2.45, { c: false }); box(M.banner, s * 9.5, 2.6, 30.5, 1.7, 3.6, .02, { c: false, fit: true }); }
  box(M.panel, 0, 6.6, 30, 12.4, 1.1, 1.8); box(M.eRed, 0, 6.2, 30.95, 7, .08, .06, { c: false });
  /* office A: administration */
  bldg(-48, -20, -2, 16, 4, M.panel, { S: [{ at: -34.5, w: 1.8, t: 2.6 }, { at: -43, w: 5, b: 1, t: 2.8, g: 1 }, { at: -26, w: 6, b: 1, t: 2.8, g: 1 }], N: [{ at: -42.5, w: 1.6, t: 2.6 }, { at: -28, w: 7, b: 1, t: 2.8, g: 1 }], E: [{ at: 4.5, w: 1.6, t: 2.6 }, { at: 11.5, w: 4, b: 1, t: 2.8, g: 1 }], W: [{ at: 7, w: 6, b: 1, t: 2.8, g: 1 }] });
  wall(M.white, 'x', 6, -48, -20, 4, [{ at: -44.5, w: 1.4, t: 2.5 }, { at: -36.5, w: 1.4, t: 2.5 }, { at: -30, w: 5, b: 1, t: 2.5, g: 1 }, { at: -22.5, w: 1.4, t: 2.5 }], .16); wall(M.white, 'z', -38, 6, 16, 4, [{ at: 13.5, w: 1.4, t: 2.5 }], .16); wall(M.white, 'z', -30, 8, 16, 4, [], .16); wall(M.white, 'z', -34, -2, 6, 4, [{ at: 2.5, w: 1.5, t: 2.5 }], .16);
  desk(-45, 9); desk(-41, 9); desk(-45, 12.6); desk(-27, 9.5); desk(-23, 9.5); desk(-27, 13); desk(-23, 13); desk(-40, 0); desk(-24, .2); for (let i = 0; i < 4; i++) locker(-47.5, -.9 + i * .65, 'z'); box(M.dark, -33.9, .45, 14.4, 2.4, .9, .8); for (let i = 0; i < 3; i++) rack(-37.5, 8 + i, 'z');
  for (const [x, z] of [[-43, 11], [-34, 11], [-25, 11.5], [-41, 2], [-27, 2]]) lamp(scene, x, 3.85, z, { s: [2.2, .06, .18], i: .7, R: 9, cold: 1 });
  /* office B: signals and security */
  bldg(22, 46, 0, 16, 4, M.panel, { W: [{ at: 8.5, w: 1.8, t: 2.6 }, { at: 12.8, w: 3, b: 1, t: 2.8, g: 1 }], N: [{ at: 40.5, w: 1.6, t: 2.6 }, { at: 30, w: 6, b: 1, t: 2.8, g: 1 }], S: [{ at: 28, w: 6, b: 1, t: 2.8, g: 1 }, { at: 41, w: 5, b: 1, t: 2.8, g: 1 }], E: [{ at: 8, w: 5, b: 1, t: 2.8, g: 1 }] });
  wall(M.white, 'z', 35, 0, 16, 4, [{ at: 8.5, w: 1.8, t: 2.5 }], .16); for (let i = 0; i < 4; i++) { rack(37.2 + i * 1.5, 14.8); rack(37.2 + i * 1.5, 11.6); } desk(26, 3); desk(30, 3); desk(26, 12.5); desk(31, 12.5); rack(33.9, 1, 'z'); rack(33.9, 2.2, 'z');
  for (const [x, z] of [[28, 8], [28, 3], [40, 8], [40, 13]]) lamp(scene, x, 3.85, z, { s: [2.2, .06, .18], i: .65, R: 9, cold: 1 });
  for (const [x, y, z, w, d] of [[34, 4.3, 8, 1.6, 1.6]]) { const H = 17; for (const a of [-1, 1]) for (const b of [-1, 1]) tube(M.dark, x + a * .8, y, z + b * .8, x + a * .15, y + H, z + b * .15, .06); for (let i = 0; i < 9; i++) { const k = 1 - i / 9 * .8, yy = y + i * H / 9, r = .8 * k, r2 = .8 * (1 - (i + 1) / 9 * .8); for (const b of [-1, 1]) { tube(M.steel, x - r, yy, z + b * r, x + r2, yy + H / 9, z + b * r2, .025, 4); tube(M.steel, x + b * r, yy, z + r, x + b * r2, yy + H / 9, z - r2, .025, 4); } } geo(M.eRedB, new THREE.SphereGeometry(.16, 8, 6), x, y + H + .2, z); geo(M.eRedB, new THREE.SphereGeometry(.1, 8, 6), x + .5, y + H * .55, z); for (const a of [.6, 2.4, 4.2]) geo(M.panel, new THREE.SphereGeometry(.8, 14, 6, 0, 6.3, 0, .9), x + Math.cos(a) * .8, y + H * .62, z + Math.sin(a) * .8, Math.sin(a) * 1.6, 0, -Math.cos(a) * 1.6); }
  /* HQ */
  bldg(-16, 16, -70, -46, 6.4, M.white, { S: [{ at: 0, w: 3, t: 3 }, { at: -9, w: 10, b: .5, t: 5, g: 1 }, { at: 9, w: 10, b: .5, t: 5, g: 1 }], W: [{ at: -54.5, w: 1.6, t: 2.6 }, { at: -65, w: 5, b: 1.2, t: 4.4, g: 1 }], E: [{ at: -56, w: 9, b: 1, t: 4.6, g: 1 }], N: [{ at: -7.5, w: 1.5, t: 2.6 }, { at: 4, w: 5, b: 1.2, t: 4.4, g: 1 }] });
  wall(M.panel, 'x', -61, -16, 16, 6.4, [{ at: -3.5, w: 1.8, t: 2.7 }, { at: 4.5, w: 5, b: 1, t: 3.6, g: 1 }], .2); wall(M.dark, 'z', 9, -70, -61, 6.4, [{ at: -63.5, w: 1.4, t: 2.5 }], .3);
  for (const s of [-1, 1]) { box(M.panel, s * 3.4, 3.8, -45, 1, 7.6, 1.6); box(M.banner, s * 3.4, 4.2, -44.17, .9, 4.6, .02, { c: false, fit: true }); } box(M.panel, 0, 7.4, -45, 9, 1.2, 2.4); box(M.eRedB, 0, 6.76, -43.9, 8.4, .06, .08, { c: false }); box(M.concrete, 0, .08, -43.6, 9, .16, 3.4); 
  geo(M.black, cyl(1.7, 1.9, .9, 8), 0, .45, -53.5); addC(-1.7, 0, -55.2, 1.7, .95, -51.8, 'metal'); geo(M.eMint, cyl(1.55, 1.55, .02, 8), 0, .92, -53.5);
  { const g = new THREE.Mesh(new THREE.PlaneGeometry(3, 3, 32, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 2.2, 1.8), wireframe: true, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false })); const a = g.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.max(-.02, heightAt(a.getX(i) * 50, -a.getY(i) * 50 + 20)) * .018); g.rotation.x = -Math.PI / 2; g.position.set(0, 1.05, -53.5); scene.add(g); props.holo = g; }
  for (const x of [-12, -8, 8, 12]) desk(x, -56); desk(-10, -65); desk(3, -66.5); box(M.dark, 6, 1, -62.2, 2, 2, .5); rack(-14.8, -59, 'z'); rack(-14.8, -60, 'z'); for (let i = 0; i < 3; i++) locker(15.4, -69 + i * .65, 'z');
  for (const [x, z] of [[-9, -53], [9, -53], [0, -49], [-9, -66], [2, -66], [12.5, -66]]) lamp(scene, x, 6.2, z, { s: [2.6, .06, .25], i: 1.2, R: 11 });
  { const g = new THREE.Group(), d = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 8, 0, 6.3, 0, 1), M.panel); d.material.side = THREE.DoubleSide; d.rotation.x = Math.PI / 2 + .5; d.position.y = 2; d.castShadow = true; const p = new THREE.Mesh(cyl(.2, .4, 2, 10), M.dark); p.position.y = .8; g.add(d, p); g.position.set(9, 6.7, -58); scene.add(g); props.spin.push([g, .5]); }
  /* hangar */
  bldg(-52, -28, -62, -34, 8, M.panel, { E: [{ at: -48, w: 18, t: 6.4 }], S: [{ at: -48.5, w: 1.6, t: 2.6 }], N: [{ at: -40, w: 8, b: 3, t: 5, g: 1 }] });
  box(M.hazard, -27.8, 6.5, -48, .1, .5, 18, { c: false }); for (let i = 0; i < 5; i++) box(M.dark, -40, 7.7, -59 + i * 5.4, 23.6, .35, .35, { c: false }); crate(-50, -36.5, 1.4); crate(-48.4, -36.3, 1.1); crate(-50, -36.5, 1, 1.4); crate(-30, -60.4, 1.3); container(M.contB, -47, -60, true);
  for (const z of [-55, -41]) lamp(scene, -40, 7.4, z, { s: [3, .1, .4], i: 1.6, R: 14, cone: 4 });
  /* barracks */
  bldg(24, 50, -74, -60, 3.6, M.concrete, { S: [{ at: 28.5, w: 1.6, t: 2.5 }, { at: 46.5, w: 1.6, t: 2.5 }, { at: 37, w: 8, b: 1.1, t: 2.6, g: 1 }], W: [{ at: -67, w: 4, b: 1.1, t: 2.6, g: 1 }] }); for (let i = 0; i < 6; i++) { const x = 28 + i * 3.6; box(M.dark, x, .4, -72.6, 1, .12, 2.1); box(M.sand, x, .52, -72.6, .92, .14, 2, { c: false }); box(M.dark, x, 1.5, -72.6, 1, .12, 2.1, { c: false }); for (const a of [-.48, .48]) box(M.steel, x + a, 1, -71.6, .05, 2, .05, { c: false }); }
  for (const x of [30, 37, 44]) lamp(scene, x, 3.45, -66, { s: [1.8, .06, .16], i: .55, R: 8 });
  /* fuel depot */
  for (const x of [40, 48]) { geo(M.panel, cyl(3, 3, 5.4, 28), x, 2.9, -28); geo(M.dark, new THREE.SphereGeometry(3, 24, 6, 0, 6.3, 0, 1.57), x, 5.6, -28, 0, 0, 0, 1, .35, 1); geo(M.hazard, cyl(3.03, 3.03, .4, 28, true), x, 1, -28); addC(x - 2.6, 0, -30.6, x + 2.6, 6, -25.4, 'metal'); MAP.push([x - 3, -31, 6, 6]); tube(M.steel, x, .4, -25, x, .4, -21, .14); } tube(M.steel, 40, .4, -21, 52, .4, -21, .14);
  /* containers, cover */
  container(M.contA, -14, 20); container(M.contB, -14, 20, true, 2.6); container(M.contC, 12, 22, false); container(M.contB, 16, 21, false); container(M.contA, 52, 6, false); container(M.contC, -56, -4, false); container(M.contA, -56, -16, false); container(M.contB, 20, -50, false); container(M.contA, 30, -48); container(M.contC, 30, -51); container(M.contA, 30, -49.5, true, 2.6);
  container(M.contC, 42, 33.2); crate(46.2, 33, 1.3); /* a way over the south wall */
  for (const [x, z, a] of [[-10, 8, 1], [10, 8, 1], [-14, -2, 0], [14, -2, 0], [-12, -32, 1], [6, -38, 1], [-22, -30, 0], [56, -52, 0], [-8, 38, 1], [8, 38, 1], [-3, 44, 1]]) barrier(x, z, !!a);
  for (const [x, z, s] of [[-18, -8, 1.2], [-18, -9.4, 1], [18, -8, 1.3], [24, -22, 1.2], [25.4, -22, 1], [-24, -20, 1.3], [-20, -68, 1.2], [20, -72, 1.4], [-34, 22, 1.3], [-35.5, 22, 1], [36, 22, 1.2], [56, 20, 1.3], [-52, 20, 1.2], [-57, -44, 1.3], [-57, -68, 1.3]]) crate(x, z, s);
  for (let i = 0; i < 46; i++) { const x = lerp(-58, 58, dr()), z = lerp(-76, 27, dr()), m = dr() < .5 ? M.dOil : M.dCrack; if (roofs.some(q => x > q[0] - 2 && x < q[1] + 2 && z > q[2] - 2 && z < q[3] + 2)) continue; decal(m, x, .02, z, 1.4 + dr() * 2.6, 1.4 + dr() * 2.6, 4, dr() * 6); }
  for (const [x, z, l, a] of [[1.6, 34, 14, 0], [-1.6, 24, 14, .06], [2.2, 14, 12, -.1], [-24, -20, 13, 1.3], [-30, -48, 12, 1.57], [20, -30, 13, .4], [40, -12, 14, 1.2], [-20, 6, 12, .2]]) for (const q of [-.95, .95]) decal(M.dTyre, x + Math.cos(a) * q, .021, z - Math.sin(a) * q, .5, l, 4, a);
  /* pallets of stores under netting-green tarpaulin */
  [[-46, -8, 0], [-43.6, -8.3, .1], [34, -6, .05], [31.4, -6.4, 0], [48, -46, .1], [-6, 22, 0], [22, 26, .08], [-26, -72, 0]].forEach(([x, z, a], n) => { for (const k of [-.45, 0, .45]) box(M.wood, x, .07, z + k, 1.5, .14, .12, { c: false }); box(M.wood, x, .16, z, 1.5, .04, 1.2, { c: false }); addC(x - .7, 0, z - .55, x + .7, 1.15, z + .55, 'metal'); const y = .18;
    if (n % 4 === 0) { for (let i = 0; i < 3; i++) for (const q of [-.29, .29]) put('ocrate', x - .3 + (i % 2) * .05, y + i * .3, z + q, a, 1); put('gen', x + .42, y, z, a + 1.57, .85); put('jerry', x + .42, y + .5, z, a, .9); } else if (n % 4 === 1) put('comp', x, y, z, a + 1.57, .82); else if (n % 4 === 2) { for (let i = 0; i < 2; i++) for (const q of [-.27, .27]) put('mcrate', x, y + i * .46, z + q, a, 1); put('ammo', x + .3, y + .92, z + .2, .4, 1); put('ammo', x + .1, y + .92, z + .24, 1.3, 1); } else { for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (const q of [-.28, .26]) put('box', x - .44 + j * .43, y + i * .33, z + q, a + (dr() - .5) * .1, 1); } });
  /* the clutter a working base collects */
  const solid = (k, x, z, ry = 0, s = 1) => { put(k, x, 0, z, ry, s); const [w, h, d] = hdSize(k), t = Math.abs(Math.sin(ry)) > .7, a = (t ? d : w) * s / 2, b = (t ? w : d) * s / 2; addC(x - a, 0, z - b, x + a, h * s, z + b, 'metal'); };
  for (const [x, z, r] of [[-27, 22, .1], [28, 24.5, 1.6], [-44, -28, 1.57], [36, -14, .3]]) solid('car', x, z, r); for (const [x, z, r] of [[-33, 16.7, 0], [-22, 16.7, 0], [33, 16.7, 0], [24, -.7, 3.14], [-39, -2.7, 3.14], [-16.9, -50, -1.57], [16.9, -64, 1.57], [35, -59.3, 0], [-27.2, -36, 1.57]]) solid(x > 0 ? 'util1' : 'util2', x, z, r);
  for (const [x, z, r] of [[-31.5, 16.35, 0], [43.5, 16.35, 0], [-46, 16.35, 0], [5.2, -45.65, 0], [-5.2, -45.65, 0], [33, -59.6, 0], [26, 16.35, 0]]) put('powerbox', x, 1.25, z, r, 1.1); for (const [x, z, r] of [[-38, 16.6, 0], [-29, 16.6, 0], [36.5, 16.6, 0], [30, -59.4, 0], [42.4, -59.4, 0], [16.6, -50, 1.57], [-16.6, -57, -1.57], [46.6, 3, 1.57], [-48.6, 12, -1.57]]) solid('aircon', x, z, r, 1.05);
  for (const [x, z] of [[37, -24.6], [37.4, -24.5], [37.8, -24.7], [44, -31.6], [44.4, -31.4], [-29, -39], [-29.4, -39.1]]) put('jerry', x, 0, z, dr() * 6); for (const [x, z, r] of [[-49.4, -50, 1.57], [-29.5, -57, -1.57], [44, 14.9, 3.14]]) solid('chest', x, z, r, 1.25); for (const [x, z] of [[-51, -42], [-29, -43], [50.5, -33]]) solid('gen', x, z, dr() * 3, 1.3);
  for (const [x, z] of [[-7, 34.7], [-6.4, 34.8], [7, 34.7], [-56, 53.2], [-45, 53.2], [38, 53.2], [-14, 61.4], [14, 61.4]]) { const y = groundAt(x, z, .3); put('ammo', x, y, z, dr() * 6, 1.1); put('ocrate', x + .7, y, z, dr() * .4, .9); } for (const [x, z] of [[-9, 24.5], [-8.2, 24.9], [51, -10], [51.9, -10.3], [51.3, -11], [-57.5, 14], [-19, -47], [-19.8, -47.4]]) solid('drum3', x, z, dr() * 6); for (const [x, z] of [[-21, -5], [27, -20], [-23.5, -62], [46, -58.8], [-36.5, 21]]) for (let i = 0; i < 4; i++) put('box', x + (i % 2) * .46, i > 2 ? .34 : 0, z + (i > 1 && i < 3 ? .55 : 0), (dr() - .5) * .5, 1);
  /* helipad */
  geo(M.floor, cyl(12, 12.2, .12, 40), 0, .06, -16); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; box(M.eAmber, Math.cos(a) * 11.6, .13, -16 + Math.sin(a) * 11.6, .25, .05, .25, { c: false }); }
  dropship(scene); capitalShip(scene); [[-56, 24], [56, 24], [-56, -74], [56, -74]].forEach(([x, z], i) => tower(scene, x, z, i));
  /* flood lights */
  for (const [x, z, c] of [[-18, 26, 0], [18, 28, 0], [-22, -12, 0], [20, -12, 0], [-22, -40, 1], [20, -42, 1], [54, -16, 0], [-56, 10, 0], [-58, -52, 1], [56, -66, 1], [-20, -75, 1], [18, -76, 1], [52, 24, 0], [0, 26, 0]]) { box(M.dark, x, 2.9, z, .16, 5.8, .16); box(M.concrete, x, .2, z, .6, .4, .6); box(M.dark, x, 5.75, z, 1.1, .12, .5, { c: false }); lamp(scene, x, 5.62, z, { i: 1.9, R: 15, cone: 3.4, cold: c, s: [.9, .1, .4] }); }
  for (const s of [-1, 1]) lamp(scene, s * 3, 5.95, 31.2, { i: 1.4, R: 12, cone: 2.6, s: [.8, .1, .3] });
  /* trenches */
  const Y = .08; const board = (x0, x1, z0, z1, out) => { const ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0; for (let r = 0; r < 4; r++) box(M.wood, (x0 + x1) / 2, -T + .3 + r * .56, (z0 + z1) / 2, ax ? L : .1, .52, ax ? .1 : L, { c: false }); for (let i = 0; i <= L; i += 2) box(M.wood, ax ? x0 + i : (x0 + x1) / 2, -T / 2 + .1, ax ? (z0 + z1) / 2 : z0 + i, .16, T + .3, .16, { c: false }); const a = [x0 - (ax ? 0 : .06), z0 - (ax ? .06 : 0), x1 + (ax ? 0 : .06), z1 + (ax ? .06 : 0)]; if (out === 'n') a[1] -= e; if (out === 's') a[3] += e; if (out === 'w') a[0] -= e; if (out === 'e') a[2] += e; addC(a[0], -T, a[1], a[2], Y, a[3], 'wood'); box(M.sand, (a[0] + a[2]) / 2, Y - .07, (a[1] + a[3]) / 2, a[2] - a[0], .1, a[3] - a[1], { c: false }); };
  const e = .95; board(-60, -24, 50 + e, 50 + e, 'n'); board(-60, -24, 54 - e, 54 - e, 's'); board(-24 + e, -24 + e, 54, 62 - e, 'w'); board(-20 - e, -20 - e, 50, 58, 'e'); board(-24, 24, 62 - e, 62 - e, 's'); board(-20, 20, 58 + e, 58 + e, 'n'); board(24 - e, 24 - e, 54, 62, 'e'); board(20 + e, 20 + e, 50, 58, 'w'); board(24, 60, 50 + e, 50 + e, 'n'); board(24, 60, 54 - e, 54 - e, 's');
  for (const t of TRENCH) { const ax = t[1] - t[0] > t[3] - t[2]; for (let i = .5; i < (ax ? t[1] - t[0] : t[3] - t[2]); i += .55) box(M.wood, ax ? t[0] + i : (t[0] + t[1]) / 2, -T + .03, ax ? (t[2] + t[3]) / 2 : t[2] + i, ax ? .42 : 1.7, .05, ax ? 1.7 : .42, { c: false, r: [0, (i * 7 % 1 - .5) * .12, 0] }); }
  box(M.dark, 0, .02, 60, 7, .16, 5.4); for (const s of [-1, 1]) box(M.hazard, s * 3.4, .16, 60, .2, .12, 5.4, { c: false });
  box(M.concrete, 0, .1, creekZ(0), 8, .3, 15); for (const s of [-1, 1]) { box(M.concrete, s * 3.8, .55, creekZ(0), .3, .7, 15); }
  for (const [x, z] of [[-50, 51.1], [-34, 52.9], [-10, 60.9], [10, 59.1], [34, 52.9], [50, 51.1], [-21.1, 57], [22.9, 57]]) lamp(scene, x, -.45, z, { s: [.12, .22, .12], i: .5, R: 6 });
  { const s = [], bag = (x, z, ry, y) => s.push([x, y, z, ry]); const row = (x0, x1, z, gaps = []) => { for (let y = 0; y < 3; y++) for (let x = x0 + (y % 2) * .3; x < x1; x += .62) if (!gaps.some(g => Math.abs(x - g) < .9)) bag(x, z, 0, .1 + y * .2); }; row(-60, -25, 54.7, [-52, -40, -30]); row(25, 60, 54.7, [30, 42, 54]); row(-20, -4.5, 62.7, [-12]); row(4.5, 20, 62.7, [12]); row(-9, -5, 34); row(5, 9, 34);
    for (const g of [[-60, -25, 54.7, [-52, -40, -30]], [25, 60, 54.7, [30, 42, 54]], [-20, -4.5, 62.7, [-12]], [4.5, 20, 62.7, [12]], [-9, -5, 34, []], [5, 9, 34, []]]) { let p = g[0]; for (const q of [...g[3], g[1] + .9]) { if (q - .9 > p) addC(p - .2, 0, g[2] - .25, q - .9, .68, g[2] + .25, 'dirt'); p = q + .9; } }
    const g = new THREE.SphereGeometry(.5, 10, 7), P2 = g.attributes.position; for (let i = 0; i < P2.count; i++) { const f = v => Math.sign(v) * Math.pow(Math.abs(v) * 2, .55) / 2; P2.setXYZ(i, f(P2.getX(i)), f(P2.getY(i)), f(P2.getZ(i))); } g.computeVertexNormals(); const im = new THREE.InstancedMesh(g, M.sand, s.length), o = new THREE.Object3D(), r = rng(8); s.forEach((b, i) => { o.position.set(b[0], b[1], b[2] + (r() - .5) * .06); o.rotation.set((r() - .5) * .1, b[3] + (r() - .5) * .16, (r() - .5) * .08); o.scale.set(.66, .24, .4); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = im.receiveShadow = true; scene.add(im); }
  /* razor posts and tank traps in the field */
  for (const [x, z] of [[-40, 68], [-30, 70], [-14, 71], [15, 71], [32, 69], [45, 68], [-55, 66], [57, 65]]) { const y = heightAt(x, z); for (const [a, b, c] of [[1, 1, 1], [1, 1, -1], [-1, 1, .2]]) tube(M.dark, x - a * .7, y, z - c * .7, x + a * .7, y + 1.4 * b, z + c * .7, .09, 4); addC(x - .4, y, z - .4, x + .4, y + 1, z + .4, 'metal'); }
}

/* ---------- ground, plants, rocks ---------- */
function buildTerrain(scene) {
  const p = new Float32Array(NX * NZ * 3), n = new Float32Array(NX * NZ * 3), idx = []; const t = new V3();
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, x = X0 + i, z = Z0 + j; p[k * 3] = x; p[k * 3 + 1] = HM[k]; p[k * 3 + 2] = z; normalAt(x, z, t); n[k * 3] = t.x; n[k * 3 + 1] = t.y; n[k * 3 + 2] = t.z; if (i < NX - 1 && j < NZ - 1) idx.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NX * NZ * 2), 2)); g.setIndex(idx);
  /* mask: r = paving, g = bare earth, b = paint */
  const S = 4, mask = canvasTex(1024, 1024, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.globalCompositeOperation = 'lighter'; const X = x => (x + 128) * S, Z = z => (z + 116) * S;
    c.filter = 'blur(6px)'; c.fillStyle = '#0f0'; c.fillRect(X(-68), Z(-86), 136 * S, 124 * S); for (const q of [...TRENCH, ...RAMPS]) c.fillRect(X(q[0] - 2.5), Z(q[2] - 2.5), (q[1] - q[0] + 5) * S, (q[3] - q[2] + 5) * S); c.strokeStyle = '#0f0'; c.lineWidth = 7 * S; c.beginPath(); c.moveTo(X(0), Z(30)); c.lineTo(X(0), Z(98)); c.quadraticCurveTo(X(4), Z(112), X(40), Z(114)); c.lineTo(X(128), Z(122)); c.stroke(); c.lineWidth = 2 * S; c.beginPath(); c.moveTo(X(-14), Z(152)); c.quadraticCurveTo(X(-40), Z(120), X(-34), Z(98)); c.lineTo(X(-40), Z(74)); c.stroke();
    c.filter = 'none'; c.fillStyle = '#f00'; c.fillRect(X(-62), Z(-80), 124 * S, 110 * S); c.fillRect(X(-5), Z(28), 10 * S, 14 * S); c.fillStyle = '#00f'; c.strokeStyle = '#00f'; c.lineWidth = 2; for (const x of [-9.8, 9.8]) c.fillRect(X(x), Z(-2), 2, 30 * S); for (let z = 0; z < 28; z += 3) c.fillRect(X(0) - 1, Z(z), 2, 6); c.lineWidth = 3; c.beginPath(); c.arc(X(0), Z(-16), 13.4 * S, 0, 7); c.stroke(); for (let x = -26; x < -10; x += 4) c.fillRect(X(x), Z(-56), 2, 40); c.strokeRect(X(-27), Z(-57), 12 * S, 18 * S);
  }); mask.colorSpace = THREE.NoColorSpace; mask.flipY = false; mask.generateMipmaps = true;
  const m = lit(new THREE.MeshStandardMaterial({ roughness: 1, map: pic('mud_c') }), {
    key: 'ground', uniforms: { tT: { value: pic('turf_c') }, tR: { value: pic('rock_c') }, tS: { value: pic('asphalt_c') }, tV: { value: pic('pave_c') }, tG: { value: pic('trail_c') }, tK: { value: mask }, nM: { value: pic('mud_n') }, nT: { value: pic('turf_n') }, nR: { value: pic('rock_n') }, nV: { value: pic('pave_n') }, nG: { value: pic('trail_n') }, tShade: { value: U.shade } }, vhead: 'varying vec3 vWP,vWN;', vertex: 'vWP=position;vWN=normal;', fhead: 'varying vec3 vWP,vWN;uniform sampler2D tT,tR,tS,tV,tG,tK,nM,nT,nR,nV,nG,tShade;float gR;vec3 gN;float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+vec2(1,1)),f.x),f.y);} float lu(vec3 c){return dot(c,vec3(.3,.6,.1));} vec3 two(sampler2D t,vec2 w,float s,float k){return mix(texture2D(t,w*s).rgb,texture2D(t,mat2(.8,-.6,.6,.8)*w*s*.37+.31).rgb,k);} vec2 nn(sampler2D t,vec2 w){return texture2D(t,w).xy*2.-1.;}',
    map: `vec2 w=vWP.xz; vec4 K=texture2D(tK,(w+vec2(128.,116.))/256.); if(w.x<-127.||w.x>127.||w.y<-115.||w.y>139.)K=vec4(0.);
      float far=smoothstep(8.,60.,length(vViewPosition)); float mac=texture2D(uGrime,w*.013).r, mid=texture2D(uGrime,w*.07).r; vec3 an=abs(vWN);
      vec3 tu=two(tT,w,.31,.35+far*.4), mu=two(map,w,.33,.3+far*.4), tr=two(tG,w,.36,.3+far*.4); vec2 rq=an.x>an.z?vWP.zy:vWP.xy; vec3 ro=mix(texture2D(tR,rq*.16).rgb,texture2D(tR,rq*.043+.2).rgb,.45);
      vec3 grass=tu*mix(vec3(.74,.80,.56),vec3(.50,.68,.40),smoothstep(.3,.7,mac))*mix(.8,1.2,mid);
      float lm=lu(mu), dt=smoothstep(.3,.62,K.g+(lm-.2)*1.4+smoothstep(.56,.72,mid)*.45); float wet=smoothstep(.25,-.7,vWP.y)*step(70.,vWP.z); float path=smoothstep(.45,.8,K.g+(lu(tr)-.25)*.8);
      vec3 col=mix(grass,mu*vec3(1.05,.95,.82),dt); vec2 N2=mix(nn(nT,w*.31),nn(nM,w*.33),dt); col=mix(col,tr*1.05,path); N2=mix(N2,nn(nG,w*.36),path); col=mix(col,tr*.62,wet); gR=mix(.95,.38,wet);
      float rk=smoothstep(.83,.70,vWN.y+(lu(ro)-.22)*.55); col=mix(col,ro*vec3(.92,.90,.86)*1.15,rk);
      float pv=smoothstep(.35,.65,K.r+(lm-.2)*.5); float slab=smoothstep(.42,.5,vn(w*.045+3.)); vec3 asp=two(tS,w,.4,.3)*1.7*mix(.78,1.25,mac)*mix(.85,1.1,mid), pav=two(tV,w,.19,.0)*.82*mix(.8,1.15,mid); vec3 sc=mix(asp,pav,slab); float sand=smoothstep(.55,.85,mid*.6+mac*.5); sc=mix(sc,mu*vec3(1.1,.95,.78),sand*.55); sc=mix(sc,vec3(.62,.48,.13),smoothstep(.4,.7,K.b)*.75*smoothstep(.3,.5,mid));
      float pud=smoothstep(.66,.70,vn(w*.17)*.65+vn(w*.43+7.)*.35)*pv; sc*=1.-pud*.5; col=mix(col,sc,pv); gR=mix(gR,mix(.86,.06,pud),pv); N2=mix(N2,mix(nn(nG,w*.5)*.25,nn(nV,w*.19),slab)*(1.-pud),pv);
      gN=vec3(N2.x,rk*(1.-pv),-N2.y); float sh=texture2D(tShade,(w+vec2(170.,150.))/vec2(340.,370.)).r*smoothstep(70.,110.,length(vViewPosition)); diffuseColor.rgb*=col*(1.-sh*.62);`,
    rough: 'roughnessFactor=gR;', normal: `{ vec2 rq=abs(vWN.x)>abs(vWN.z)?vWP.zy:vWP.xy; vec2 rn=nn(nR,rq*.16); vec3 rv=abs(vWN.x)>abs(vWN.z)?vec3(0.,rn.y,rn.x):vec3(rn.x,rn.y,0.); vec3 q=mix(vec3(gN.x,0.,gN.z)*.85,rv*1.1,gN.y)*smoothstep(120.,15.,length(vViewPosition)); normal=normalize((viewMatrix*vec4(normalize(vWN+q),0.)).xyz); }`,
  });
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o);
  /* far mountains */
  const mg = new THREE.PlaneGeometry(1, 1, 160, 14), a = mg.attributes.position; for (let i = 0; i < a.count; i++) { const u = (a.getX(i) + .5) * Math.PI * 2, v = a.getY(i) + .5, r = 165 + v * v * 700; const cx = Math.cos(u), sz = Math.sin(u), rx = cx * r, rz = sz * r + 35, s = u / (Math.PI * 2); const rg = 1 - Math.abs(2 * fbm(cx * 3 + 8, sz * 3 + 8 + v * 2, 5) - 1); a.setXYZ(i, rx, v < .01 ? -30 : -22 + Math.pow(rg, 2.2) * 190 * sstep(0, .75, v) * (sz > .75 ? .5 : 1) + v * 20, rz); }
  mg.computeVertexNormals(); const u2 = mg.attributes.uv; for (let i = 0; i < u2.count; i++) u2.setXY(i, (a.getX(i) + a.getZ(i)) * .012, a.getY(i) * .016); const mm = new THREE.Mesh(mg, lit(new THREE.MeshStandardMaterial({ map: pic('rock_c'), color: 0xb7b4ac, roughness: 1, side: THREE.DoubleSide }), { key: 'far', vhead: 'varying vec3 vNw;varying float vHt;', vertex: 'vNw=normal;vHt=position.y;', fhead: 'varying vec3 vNw;varying float vHt;', map: '#include <map_fragment>\n float gs=smoothstep(.55,.8,abs(normalize(vNw).y)+(diffuseColor.g-.2)*.6)*smoothstep(110.,40.,vHt); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.135,.06),gs);' })); mm.frustumCulled = false; scene.add(mm);
  /* creek */
  const wg = new THREE.PlaneGeometry(260, 16, 130, 2), wp = wg.attributes.position; for (let i = 0; i < wp.count; i++) { const x = wp.getX(i); wp.setXYZ(i, x, -.95, creekZ(x) - wp.getY(i)); } wg.computeVertexNormals();
  const wm = lit(new THREE.MeshStandardMaterial({ color: 0x1c3029, roughness: .05, metalness: 0, transparent: true, opacity: .78 }), { key: 'water', vhead: 'varying vec3 vWP;', vertex: 'vWP=position;', fhead: 'varying vec3 vWP;', normal: `{ vec2 w=vWP.xz; vec2 f1=vec2(uTime*.045,uTime*.012); vec3 g1=texture2D(uGrime,w*.11-f1).rgb, g2=texture2D(uGrime,w.yx*.27+f1*1.7).rgb; vec2 e=vec2(.012,0.); float h0=texture2D(uGrime,w*.13-f1).r+texture2D(uGrime,w.yx*.31+f1*1.6).r*.5, hx=texture2D(uGrime,(w*.13-f1)+e.xy).r+texture2D(uGrime,(w.yx*.31+f1*1.6)+e.yx).r*.5, hz=texture2D(uGrime,(w*.13-f1)+e.yx).r+texture2D(uGrime,(w.yx*.31+f1*1.6)+e.xy).r*.5; float k=smoothstep(140.,8.,length(vViewPosition))*.9+.12; vec3 wn=normalize(vec3((h0-hx)*k,1.,(h0-hz)*k)); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }` });
  const wo = new THREE.Mesh(wg, wm); wo.receiveShadow = true; wo.renderOrder = 4; scene.add(wo);
}
export const chunks = [];
const bin = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, made = {};
function model(k) { if (made[k]) return made[k]; const d = MODELS[k], g = made[k] = new THREE.BufferGeometry(), p = Float32Array.from(new Int16Array(bin(d.p)), v => v * d.s), n = Float32Array.from(new Int8Array(bin(d.n)), v => v / 127), u = Float32Array.from(new Int16Array(bin(d.u)), v => v * d.us); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin(d.i)), 1)); return g; }
function plants(scene, q) {
  const r = rng(12);
  const spots = []; const clear = (x, z) => { const k = (z - 30) / 122; return z > 96 && z < 156 && Math.abs(x + 14 * k) < 12 + (1 - k) * 4; };
  for (let i = 0; i < 5200 && spots.length < 620; i++) { const x = lerp(-168, 168, r()), z = lerp(-148, 218, r()); if (Math.abs(x) < 80 && z < 76 && z > -94) continue; if (clear(x, z) || Math.hypot(x + 14, z - 154) < 9) continue; const h = heightAt(x, z); if (h < .1 || Math.abs(z - creekZ(x)) < 6) continue; if (z < 100 && z > -60 && Math.abs(x) < 8) continue; if (fbm(x * .03 + 5, z * .03, 3) < .47) continue; const nn = normalAt(x, z); if (nn.y < .72) continue; if (Math.abs(z - 114) < 6 && x > 0) continue; spots.push([x, h - .15, z, .8 + r() * .65, r() * 6.3]); addC(x - .24, h - 1, z - .24, x + .24, h + 9, z + .24, 'tree'); }
  const o = new THREE.Object3D(), col = new THREE.Color();
  /* pines in three levels of detail; which tree gets which is decided as you move */
  { const N = [70, 230, 700], L = [[['pine0bark', M.bark], ['pine0leaf', M.pine]], [['pine2bark', M.bark], ['pine1leaf', M.pine]], [['pine3', M.pineFar]]].map((set, k) => set.map(([g, m]) => { const im = new THREE.InstancedMesh(model(g), m, N[k]); im.castShadow = k < 2; im.receiveShadow = k < 2; im.frustumCulled = false; im.count = 0; for (let i = 0; i < N[k]; i++) im.setColorAt(i, col.set(1, 1, 1)); scene.add(im); return im; }));
    const mats = spots.map(t => { o.position.set(t[0], t[1] + .2, t[2]); o.rotation.set(0, t[4], 0); o.scale.setScalar(t[3]); o.updateMatrix(); return o.matrix.clone(); }), tint = spots.map(t => new THREE.Color().setHSL(.2 + (t[4] % .3) * .2, .12, .8 + (t[4] % 1) * .28)); const last = new V3(1e9, 0, 0), dir = new V3(), was = new V3();
    props.lod = (cam, zoom) => { cam.getWorldDirection(dir); if (cam.position.distanceTo(last) < 2.5 && dir.dot(was) > .97 && zoom === props.lz) return; last.copy(cam.position); was.copy(dir); props.lz = zoom; const n = [0, 0, 0], A = [30, 44, 54][q] * Math.min(3, zoom), B = [80, 120, 145][q] * Math.min(3, zoom); spots.map((t, i) => { const x = t[0] - last.x, z = t[2] - last.z, d = Math.hypot(x, z); return [zoom > 1 && (x * dir.x + z * dir.z) / (d + .01) < .9 && d > 20 ? d * 4 : d, i]; }).sort((a, b) => a[0] - b[0]).forEach(([d, i]) => { let k = d < A && n[0] < N[0] ? 0 : d < B && n[1] < N[1] ? 1 : 2; for (const im of L[k]) { im.setMatrixAt(n[k], mats[i]); im.setColorAt(n[k], tint[i]); } n[k]++; }); L.forEach((s2, k) => s2.forEach(im => { im.count = n[k]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; })); }; }
  /* shade cast far away, where the shadow map does not reach */
  { const c = U.shade.image.getContext('2d'), X = x => (x + 170) / 340 * 1024, Z = z => (z + 150) / 370 * 1024; c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.filter = 'blur(2px)'; c.fillStyle = '#fff'; const ex = -SUN.x / SUN.y, ez = -SUN.z / SUN.y; for (const t of spots) { const h = 7 * t[3]; c.globalAlpha = .75; c.beginPath(); c.ellipse(X(t[0] + ex * h * .75), Z(t[2] + ez * h * .75), 3.6 * t[3] * 3, 2 * t[3] * 2.8, Math.atan2(ez, ex), 0, 7); c.fill(); } c.globalAlpha = .9; for (const q2 of roofs) { c.beginPath(); const h = q2[4]; for (const [i, j, e] of [[0, 2, 0], [1, 2, 0], [1, 3, 0], [1, 3, 1], [0, 3, 1], [0, 2, 1]]) c.lineTo(X(q2[i] + ex * h * e), Z(q2[j] + ez * h * e)); c.fill(); } U.shade.needsUpdate = true; }
  /* bushes */
  { const S = [], r5 = rng(55); for (let i = 0; i < 6000 && S.length < [130, 260, 420][q]; i++) { const x = lerp(-125, 125, r5()), z = lerp(36, 170, r5()); if (heightAt(x, z) < -.3 || normalAt(x, z).y < .8 || Math.abs(x) < 6 && z < 104 || Math.abs(z - 114) < 6 && x > 0 || Math.hypot(x + 14, z - 152) < 5) continue; if (z < 66 && Math.abs(x) < 72) continue; if (fbm(x * .06 + 70, z * .06, 3) < .53) continue; if (clear(x, z) && r5() < .75) continue; S.push([x, z, 1 + r5() * 1.3, r5() * 6.3]); }
    for (const [g, m] of [['bush0bark', M.twig], ['bush0leaf', M.bush]]) { const im = new THREE.InstancedMesh(model(g), m, S.length); S.forEach((t, i) => { o.position.set(t[0], heightAt(t[0], t[1]) - .05, t[1]); o.rotation.set(0, t[3], 0); o.scale.set(t[2] * 1.5, t[2], t[2] * 1.5); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHSL(.17 + (t[3] % .1), .25, .75 + (t[3] % 1) * .25)); }); im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } }
  /* rocks */
  const rg = new THREE.IcosahedronGeometry(1, 3), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), f = .72 + .55 * fbm(x * 1.3 + 9, y * 1.3 + z * 1.7 + 9, 3); rp.setXYZ(i, x * f, y * f * .8, z * f); } rg.computeVertexNormals(); const ru = new Float32Array(rp.count * 2); for (let i = 0; i < rp.count; i++) { ru[i * 2] = (rp.getX(i) + rp.getZ(i) * .6) * .35; ru[i * 2 + 1] = (rp.getY(i) + rp.getZ(i) * .5) * .35; } rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2));
  props.rockGeo = rg; const rs = []; for (let i = 0; i < 900 && rs.length < 210; i++) { const x = lerp(-150, 150, r()), z = lerp(-140, 176, r()); if (Math.abs(x) < 76 && z < 74 && z > -92) continue; if (Math.abs(x) < 6 && z < 104) continue; const h = heightAt(x, z), cr = Math.abs(z - creekZ(x)) < 7, s = cr ? .3 + r() * .7 : .3 + Math.pow(r(), 2.5) * 2.6; if (Math.hypot(x + 14, z - 152) < 6) continue; rs.push([x, h + s * .1, z, s, r() * 6.3]); if (s > .55) addC(x - s * .68, h - 1, z - s * .68, x + s * .68, h + s * .62, z + s * .68, 'rock'); }
  for (const [x, z, s] of [[-17.5, 150.5, 1.1], [-10, 149.8, .9]]) { const h = heightAt(x, z); rs.push([x, h + .1, z, s, x]); addC(x - s * .6, h - 1, z - s * .6, x + s * .6, h + s * .6, z + s * .6, 'rock'); }
  rs.forEach((t, i) => { const n = normalAt(t[0], t[2]); put('moss' + (1 + i % 6), t[0], t[1] - t[3] * .22, t[2], t[4], [t[3] * .62, t[3] * (.62 + t[4] % .25), t[3] * .62], n.z * .5, -n.x * .5); });
  /* fallen timber, stumps and ferns under the trees */
  { const r6 = rng(77), near = [50, 110, 170][q]; let a = 0; for (let i = 0; i < 9000 && a < near; i++) { const x = lerp(-110, 110, r6()), z = lerp(60, 172, r6()); if (heightAt(x, z) < -.1 || normalAt(x, z).y < .82 || Math.abs(x) < 5 && z < 104 || fbm(x * .05 + 5, z * .05, 3) < .5) continue; const n = normalAt(x, z); put(r6() < .5 ? 'fernb' : 'fernc', x, heightAt(x, z) - .03, z, r6() * 6.3, .8 + r6() * .9, n.z * .8, -n.x * .8); a++; }
    for (let i = 0; i < 16; i++) { const t = spots[(i * 37 + 11) % spots.length], x = t[0] + 2.2, z = t[2] + 1.4, y = heightAt(x, z), n = normalAt(x, z); if (Math.hypot(x + 14, z - 152) < 5) continue; if (i % 2) { put('stump', x, y - .08, z, t[4], .8); addC(x - .4, y - 1, z - .4, x + .4, y + .4, z + .4, 'tree'); } else put('log', x, y - .04, z, 0, 1.3, n.z, -n.x); } }
  for (const [x, z] of [[-20, 148], [-36, 100], [30, 98], [-66, 60], [66, 60], [-68, -26], [68, -48], [-30, 73], [28, 73]]) { rockPiles.push({ x, z, y: heightAt(x, z) }); for (let i = 0; i < 7; i++) geo(M.rock, rg, x + (r() - .5) * .9, heightAt(x, z) + .06 + (i > 4 ? .12 : 0), z + (r() - .5) * .9, r() * 6, r() * 6, 0, .1 + r() * .1); }
  /* grass: photographed tufts, instanced per 16 m chunk so they can be culled */
  const gm = (map, key, c) => M.leaf(map, key, { color: c, vhead: 'uniform float uScoped;', uniforms: { uScoped: U.scoped }, vertex: `float hy=clamp(position.y/1.,0.,1.); vUp=hy; vec3 ip=(instanceMatrix*vec4(transformed,1.)).xyz; float gu=sin(uTime*1.5+ip.x*.35+ip.z*.22)+.5*sin(uTime*3.7+ip.x*1.3); float bk=hy*hy; transformed.x+=gu*.07*bk; transformed.z+=gu*.04*bk; vec2 aw=ip.xz-uPlayer.xz; float pd=length(aw); float ps=smoothstep(1.,.2,pd)*bk*step(abs(ip.y-uPlayer.y),2.); transformed.xz+=normalize(aw+.001)*ps*.5; transformed.y-=ps*.35; transformed.y*=mix(1.,smoothstep(5.,14.,pd),uScoped);`, vnormal: 'objectNormal=normalize(vec3(0.,1.,0.)+objectNormal*.15);', map: 'diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.33))),diffuseColor.rgb,.62)*mix(.5,1.2,sqrt(vUp));' });
  const GT = [[model('grassTall'), gm(pic('grasstall'), 'gt', 0xc9bf8e)], [model('grassTuft'), gm(pic('grass'), 'gs', 0xb4b083)], [model('grassDry'), gm(pic('grass'), 'gs', 0xb4b083)]];
  const CH = 16, dens = [.5, .85, 1.25][q]; for (let cx = -128; cx < 128; cx += CH) for (let cz = 32; cz < 176; cz += CH) {
    const L = [[], [], []]; for (let i = 0; i < CH * CH * 2.2 * dens; i++) { const x = cx + r() * CH, z = cz + r() * CH, g = grassAt(x, z), sl = normalAt(x, z).y; if (sl < .8) continue; if (g > .3) L[0].push(x, z, .9 + r() * .5); else if (r() < .8 && heightAt(x, z) > -.5 && !(z < 42 && Math.abs(x) < 70) && Math.abs(x) > 4.5 && !inTrench(x, z) && !(z > 47 && z < 65 && Math.abs(x) < 72)) L[r() < .6 ? 1 : 2].push(x, z, 1.1 + r() * 1.1); }
    L.forEach((l, k) => { if (l.length < 12) return; const n = l.length / 3, im = new THREE.InstancedMesh(GT[k][0], GT[k][1], n); for (let i = 0; i < n; i++) { const x = l[i * 3], z = l[i * 3 + 1], s = l[i * 3 + 2]; o.position.set(x, heightAt(x, z) - .03, z); o.rotation.set(0, r() * 6.3, 0); o.scale.set(s * 1.1, s, s * 1.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setRGB(.85 + r() * .4, .85 + r() * .3, .75 + r() * .35)); } im.receiveShadow = true; im.computeBoundingSphere(); im.userData.c = new V3(cx + CH / 2, 0, cz + CH / 2); im.userData.k = k ? .6 : 1; scene.add(im); chunks.push(im); });
  }
}
export function cullGrass(cam, dist) { for (const c of chunks) c.visible = Math.hypot(c.userData.c.x - cam.x, c.userData.c.z - cam.z) < dist * c.userData.k; }

export async function buildWorld(scene, q, tick) {
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) HM[j * NX + i] = rawH(X0 + i, Z0 + j);
  SCALE.set(M.concrete, 3.4).set(M.panel, 4.5).set(M.white, 4).set(M.dark, 1.6).set(M.floor, 3).set(M.wood, 1.8).set(M.hazard, 1.2).set(M.contA, 2).set(M.contB, 2).set(M.contC, 2).set(M.sand, .9).set(M.plate, 1.4).set(M.cdark, 3).set(M.olive, 1.5).set(M.black, .5).set(M.steel, 1);
  { const c = document.createElement('canvas'); c.width = c.height = 1024; const t = U.shade = new THREE.CanvasTexture(c); t.flipY = false; }
  const t = U.lamp.value = new THREE.DataTexture(LT, LW, LH); t.magFilter = t.minFilter = THREE.LinearFilter; U.lampR.value.set(LX, LZ, 1 / (LW * LS), 1 / (LH * LS));
  await tick('Raising the ridge'); buildTerrain(scene); await tick('Occupying the valley'); buildBase(scene); await tick('Growing the pines'); plants(scene, q); 
}
/* call once every device and collider exists */
export async function finishWorld(scene, tick) {
  flush(scene); flushHd(scene);
  /* breakable panes */
  const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.glass, panes.length), o = new THREE.Object3D(); panes.forEach((p, i) => { o.position.set(p.ax === 'x' ? p.c : p.fix, (p.b + p.t) / 2, p.ax === 'x' ? p.fix : p.c); o.scale.set(p.ax === 'x' ? p.w : .03, p.t - p.b, p.ax === 'x' ? .03 : p.w); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); p.col.ref = { type: 'glass', break() { p.col.dead = true; o.scale.setScalar(0); o.updateMatrix(); pm.setMatrixAt(i, o.matrix); pm.instanceMatrix.needsUpdate = true; } }; }); pm.renderOrder = 5; pm.frustumCulled = false; scene.add(pm);
  for (const r of roofs) for (let z = r[2] + .25; z < r[3]; z += LS) for (let x = r[0] + .25; x < r[1]; x += LS) LA[Math.floor((z - LZ) / LS) * LW + Math.floor((x - LX) / LS)] = (r[4] + .1) / 8 * 255 > 255 ? 255 : (r[4] + .1) / 8 * 255;
  await tick('Switching on the lamps'); for (const L of lamps) { bakeLamp(L); addLamp(L, 1); } writeLight(); buildNav(); 
}
