/* Dropship, scout truck and warship, built from lofted hulls. Forward is -z, units are metres. */
import { THREE, V3 } from './core.js';
import { M, lit, pic, canvasTex } from './gfx.js';
import { Kit } from './guns.js';

const PI = Math.PI, mix = (a, b, t) => a + (b - a) * t;
let set;
const paint = c => lit(new THREE.MeshStandardMaterial({ map: pic('metal_c'), normalMap: pic('metal_n'), color: c, metalness: .12, roughness: .62 }), { key: 'paint' });
const mats = () => set = set || { hull: paint(0x979d7a), dark: paint(0x6f757a), black: M.black, steel: M.steel, amber: M.eAmber, red: M.eRedB, warm: M.eWarm, hazard: M.hazard, fabric: M.sand, rubber: M.black, metal: M.dark, glass: lit(new THREE.MeshStandardMaterial({ color: 0x10191d, roughness: .06, metalness: .75 }), { key: 'canopy' }) };

/* a hull described by cross-sections: [forward, centre height, half width, half height, squareness] */
class Hull {
  constructor(k, S, x = 0) { this.k = k; this.S = S; this.x = x; }
  at(f) { const S = this.S; let i = 0; while (i < S.length - 2 && f > S[i + 1][0]) i++; const a = S[i], b = S[i + 1], p = S[Math.max(0, i - 1)], n = S[Math.min(S.length - 1, i + 2)], t = Math.min(1, Math.max(0, (f - a[0]) / (b[0] - a[0]))), o = []; for (let c = 1; c < 5; c++) { const m0 = (b[c] - p[c]) / Math.max(.01, b[0] - p[0]) * (b[0] - a[0]), m1 = (n[c] - a[c]) / Math.max(.01, n[0] - a[0]) * (b[0] - a[0]), t2 = t * t, t3 = t2 * t; o.push((2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * m1); } return o; }
  /* angle 0 is starboard, a quarter turn is up */
  pt(f, a, g = 0, o = new V3()) { const [y, w, h, e] = this.at(f), c = Math.cos(a), s = Math.sin(a), q = 2 / e; return o.set(this.x + Math.sign(c) * Math.pow(Math.abs(c), q) * (w + g), y + Math.sign(s) * Math.pow(Math.abs(s), q) * (h + g), -f); }
  skin(m, f0, f1, a0 = 0, a1 = PI * 2, g = 0, nf = 24, na = 40) { const P = [], I = [], v = new V3(); for (let i = 0; i <= nf; i++) for (let j = 0; j <= na; j++) { this.pt(mix(f0, f1, i / nf), mix(a0, a1, j / na), g, v); P.push(v.x, v.y, v.z); } for (let i = 0; i < nf; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j, b = a + 1, c = a + na + 1, d = c + 1; I.push(a, c, b, b, c, d); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); G.setIndex(I); G.computeVertexNormals(); this.k.put(m, G); return this; }
  seam(f, a0 = 0, a1 = PI * 2, w = .012) { return this.skin('black', f - w, f + w, a0, a1, .004, 1, 40); }
  line(a, f0, f1, w = .008) { return this.skin('black', f0, f1, a - w, a + w, .005, 20, 1); }
  /* a raised plate with bolts round its edge */
  plate(m, f0, f1, a0, a1, g = .03) { this.skin(m, f0, f1, a0, a1, g, 6, 8); this.skin('black', f0 - .03, f1 + .03, a0 - .02, a1 + .02, g * .4, 6, 8); const v = new V3(); for (const f of [f0 + .07, f1 - .07]) for (const a of [a0 + .03, a1 - .03]) { this.pt(f, a, g, v); this.k.put('steel', new THREE.SphereGeometry(.018, 6, 5), v.x, v.y, v.z); } return this; }
  cap(m, f, dir) { const n = 40, P = [], c = this.at(f), v = new V3(); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; P.push(this.x, c[0], -f); for (const q of dir > 0 ? [a, b] : [b, a]) { this.pt(f, q, 0, v); P.push(v.x, v.y, v.z); } } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); G.computeVertexNormals(); this.k.put(m, G); return this; }
}
/* tapered aerofoil between two stations: {x,y,f (leading edge), c chord, t thickness} */
function wing(k, m, r, t, g = 0) {
  const n = 14, A = []; for (let i = 0; i <= n; i++) { const u = (1 - Math.cos(i / n * PI)) / 2; A.push([u, .5 * Math.sqrt(Math.max(0, u)) * (1 - u) * 2.1]); } const ring = A.concat(A.slice(1, -1).reverse().map(([u, h]) => [u, -h])), N = ring.length, P = [], I = [], st = 6, L = Math.hypot(t.x - r.x, t.y - r.y) || 1, nx = -(t.y - r.y) / L * Math.sign(t.x - r.x || 1), ny = Math.abs(t.x - r.x) / L;
  for (let s = 0; s <= st; s++) { const q = s / st; for (const [u, h] of ring) { const th = mix(r.t, t.t, q) * h + Math.sign(h) * g, f = mix(r.f, t.f, q) - u * mix(r.c, t.c, q); P.push(mix(r.x, t.x, q) + nx * th, mix(r.y, t.y, q) + ny * th, -f); } }
  const flip = t.x < r.x; for (let s = 0; s < st; s++) for (let i = 0; i < N; i++) { const a = s * N + i, b = s * N + (i + 1) % N, c = a + N, d = b + N; flip ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); } for (let i = 1; i < N - 1; i++) { const o = st * N; flip ? I.push(o, o + i + 1, o + i) : I.push(o, o + i, o + i + 1); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); G.setIndex(I); G.computeVertexNormals(); k.put(m, G);
}
const pipe = (k, m, pts, r) => k.put(m, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), pts.length * 8, r, 8));
const block = (k, m, w, h, d, x, y, z, b = .03) => k.side(m, [[-d / 2 - z, y - h / 2], [d / 2 - z, y - h / 2], [d / 2 - z, y + h / 2], [-d / 2 - z, y + h / 2]], w, { x, bev: b });

export function makeDropship() {
  const k = new Kit(mats(), .32), h = new Hull(k, [[-6.9, 2.95, .55, .35, 3], [-5.6, 2.75, 1.15, .8, 3.4], [-3.5, 2.35, 1.6, 1.3, 4], [0, 2.2, 1.75, 1.5, 4.4], [2.6, 2.15, 1.7, 1.45, 4], [4.2, 1.95, 1.4, 1.2, 3], [5.8, 1.65, .9, .75, 2.5], [6.8, 1.45, .38, .34, 2.2], [7.05, 1.42, .1, .1, 2]]);
  h.skin('hull', -6.9, 7.05, 0, PI * 2, 0, 60, 56); h.cap('black', -6.9, 1);
  for (const f of [-5.2, -3.6, -1.9, -.2, 1.5, 2.9]) h.seam(f); h.seam(6.0, 0, PI * 2, .02); for (const a of [.32, PI - .32, 1.05, PI - 1.05, -.45, PI + .45]) h.line(a, -5.2, 2.9);
  /* canopy: framed panes */
  for (const [a0, a1] of [[.42, 1.02], [1.08, 1.545], [1.597, 2.06], [2.12, 2.72]]) { h.skin('glass', 3.35, 4.35, a0, a1, .012, 10, 10); h.skin('glass', 4.43, 5.35, a0, a1, .012, 10, 10); } h.skin('black', 3.27, 5.43, .36, 2.78, .004, 16, 24);
  for (const s of [0, 1]) { const m = a => s ? PI - a : a; const pl = (n, f0, f1, a, b) => h.plate(n, f0, f1, Math.min(m(a), m(b)), Math.max(m(a), m(b))); pl('hull', -1.7, -.45, .5, .95); pl('dark', -3.4, -2.1, .5, .95); pl('dark', 1.7, 2.75, -.34, .22); pl('hull', -5, -3.8, .1, .8); }
  for (const f of [-3.2, -2.9, -2.6, -2.3, -2]) h.skin('black', f, f + .16, 1.25, PI - 1.25, .02, 1, 14); block(k, 'dark', .7, .28, 1.9, 0, 3.78, 1, .06); k.put('black', new THREE.SphereGeometry(.26, 18, 12), 0, 3.86, -1.6); pipe(k, 'steel', [[.35, 3.65, 3], [.36, 4.5, 3.2], [.36, 4.9, 3.25]], .015);
  for (const s of [-1, 1]) {
    /* side door, steps, running lights */
    block(k, 'dark', .06, 1.9, 1.7, s * 1.735, 2.2, .7, .02); block(k, 'black', .05, .5, .5, s * 1.765, 2.7, .7, .02); block(k, 'steel', .08, .06, .4, s * 1.78, 2, 1.2, .01); for (const z of [-.18, 1.58]) k.box('steel', .1, .12, .1, s * 1.74, 3.1, z); k.box('red', .02, .04, 4.4, s * 1.77, 1.32, .4); k.box('hazard', .02, .18, 1.6, s * 1.775, 1.12, .7);
    /* shoulder wing, strut and tilting engine */
    wing(k, 'hull', { x: s * 1.2, y: 3.2, f: 1.1, c: 4.2, t: .62 }, { x: s * 5.1, y: 3.3, f: -1.9, c: 2.8, t: .4 }); wing(k, 'dark', { x: s * 1.6, y: 3.17, f: -2.3, c: .85, t: .3 }, { x: s * 4.6, y: 3.27, f: -3.6, c: .9, t: .24 }); pipe(k, 'steel', [[s * 1.7, 2.3, 1.8], [s * 3, 2.75, 2.5], [s * 4.7, 3.05, 3]], .09);
    const ex = s * 5.9, ey = 3.05, X = -4; /* engine centre is 4 m behind the middle */
    k.turn('hull', [[-1.75, .72], [-1.6, .86], [-.9, 1.04], [.1, 1.12], [1.1, 1.1], [1.62, 1.0], [1.78, .93]], ex, ey, -X, 48); k.turn('steel', [[1.76, .95], [1.9, .92], [1.94, .86], [1.86, .8], [1.4, .78], [.9, .76]], ex, ey, -X, 48); k.turn('dark', [[-2.5, .46], [-2.45, .5], [-1.9, .66], [-1.6, .74]], ex, ey, -X, 40); k.turn('black', [[-2.45, .47], [-1.5, .62], [-1.3, .3], [-1.9, .02]], ex, ey, -X, 40); k.turn('steel', [[.95, .02], [1.35, .2], [1.52, .1], [1.58, 0]], ex, ey, -X, 24);
    for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2, b = new THREE.BoxGeometry(.58, .16, .014); b.rotateX(.75); b.translate(.48, 0, 0); b.rotateZ(a); k.put('dark', b, ex, ey, -X - 1.12); } k.put('black', new THREE.CircleGeometry(.78, 32), ex, ey, -X - .86, 0, PI, 0); k.put('amber', new THREE.RingGeometry(.34, .5, 32), ex, ey, -X + 1.72);
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; k.box('steel', .1, .018, .62, ex + Math.cos(a) * .62, ey + Math.sin(a) * .62, -X + 2.05, 0, 0, a); } for (const f of [-.7, .55]) k.turn('black', [[f - .012, 1.0], [f - .012, f > 0 ? 1.122 : 1.082], [f + .012, f > 0 ? 1.122 : 1.09], [f + .012, 1.0]], ex, ey, -X, 48); block(k, 'dark', .5, .3, 1.9, ex, ey + 1.02, -X, .07); block(k, 'dark', .9, .52, 1.5, s * 4.9, 3.2, -X - .1, .12); pipe(k, 'black', [[s * 4.6, 3.5, 3.1], [s * 5.2, 3.95, 3.4], [ex, 4.15, 3.7]], .045);
    /* tail fins */
    wing(k, 'hull', { x: s * .75, y: 3.2, f: -4.2, c: 2.3, t: .3 }, { x: s * 1.75, y: 5.35, f: -5.7, c: 1.25, t: .14 }); wing(k, 'dark', { x: s * .8, y: 3.25, f: -6.15, c: .55, t: .16 }, { x: s * 1.78, y: 5.25, f: -6.8, c: .4, t: .1 }); k.box('red', .06, .06, .3, s * 1.77, 5.4, 6.2);
    /* landing gear */
    pipe(k, 'steel', [[s * 1.15, 1.1, 2.6], [s * 1.75, .6, 2.6], [s * 1.85, .14, 2.6]], .085); pipe(k, 'dark', [[s * 1.1, 1.2, 1.7], [s * 1.75, .6, 2.45]], .05); block(k, 'dark', .55, .12, 1.05, s * 1.85, .07, 2.6, .03); block(k, 'hull', .5, .5, 1.5, s * 1.3, 1.02, 2.5, .1);
    /* chin gun and landing lights */
    k.put('warm', new THREE.CircleGeometry(.11, 18), s * .42, 1.2, -6.35, 0, PI + s * .2, 0); k.put('steel', new THREE.TorusGeometry(.125, .025, 8, 20), s * .42, 1.2, -6.34);
  }
  pipe(k, 'steel', [[0, 1, -4.6], [0, .55, -4.75], [0, .14, -4.8]], .085); block(k, 'dark', .5, .12, .95, 0, .07, -4.8, .03);
  k.put('dark', new THREE.SphereGeometry(.34, 20, 14), 0, .86, -5.3); for (const x of [-.09, .09]) { k.cyl('metal', .035, .045, 1.2, x, .82, -6, 14); k.cyl('black', .055, .055, .16, x, .82, -6.6, 14); }
  /* open ramp */
  k.put('dark', new THREE.BoxGeometry(2.1, .1, 3), 0, .72, 7.2, .42, 0, 0); for (let i = 0; i < 7; i++) k.put('steel', new THREE.BoxGeometry(1.9, .04, .05), 0, 1.25 - i * .172 + .06, 6 + i * .38, .42, 0, 0); for (const s of [-1, 1]) { k.put('hazard', new THREE.BoxGeometry(.1, .14, 3), s * 1.05, .75, 7.2, .42, 0, 0); pipe(k, 'steel', [[s * 1.0, 2.7, 5.9], [s * 1.02, .95, 6.7]], .03); }
  return k.build();
}

export function makeTruck() {
  const k = new Kit(mats(), .5); const W = 1.98;
  /* tub, bonnet, cab: real slopes and wheel arches */
  const arch = c => Array.from({ length: 9 }, (_, i) => { const a = PI - i / 8 * PI; return [c + Math.cos(a) * .60, .56 + Math.sin(a) * .52]; });
  k.side('hull', [[-2.08, .56], ...arch(-1.3), ...arch(1.3), [2.05, .56], [2.12, .74], [2.06, 1.12], [.78, 1.27], [-2.02, 1.27], [-2.1, 1.1]], W, { bev: .035 });
  k.side('hull', [[-1.0, 1.24], [.86, 1.24], [.16, 1.92], [-.86, 1.96], [-1.0, 1.88]], 1.72, { bev: .05 }); k.side('black', [[-.08, 1.3], [.70, 1.3], [.16, 1.82], [-.08, 1.83]], 1.835, { bev: .008 }); k.side('black', [[-.84, 1.3], [-.18, 1.3], [-.18, 1.84], [-.84, 1.86]], 1.835, { bev: .008 }); k.side('glass', [[-.05, 1.33], [.66, 1.33], [.15, 1.8], [-.05, 1.81]], 1.845, { bev: .004 }); k.side('glass', [[-.81, 1.33], [-.21, 1.33], [-.21, 1.81], [-.81, 1.83]], 1.845, { bev: .004 });
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(.74, .76); k.put('glass', g, s * .42, 1.622, -.555, -PI + .80, 0, 0); const q = new THREE.PlaneGeometry(.74, .5); k.put('glass', q, s * .42, 1.6, 1.055, 0, 0, 0); }
  block(k, 'dark', 1.5, .07, 1.1, 0, 1.97, .32, .025); k.box('warm', 1.1, .06, .05, 0, 2.04, -.2); block(k, 'black', 1.2, .09, .1, 0, 2.03, -.16, .02);
  k.side('dark', [[.98, 1.25], [1.96, 1.13], [1.96, 1.17], [.98, 1.31]], 1.3, { bev: .012 }); for (let i = 0; i < 5; i++) k.put('black', new THREE.BoxGeometry(.8, .03, .05), 0, 1.285 - i * .012, -1.2 - i * .11, -.12, 0, 0);
  /* face: grille, lamps, bumper, winch */
  block(k, 'black', 1.0, .34, .08, 0, .9, -2.1, .02); for (let i = 0; i < 9; i++) k.box('dark', .03, .3, .05, -.4 + i * .1, .9, -2.15); block(k, 'dark', 2.02, .22, .24, 0, .56, -2.2, .05); k.put('steel', new THREE.CylinderGeometry(.06, .06, .5, 16).rotateZ(PI / 2), 0, .56, -2.36); for (const s of [-1, 1]) { pipe(k, 'steel', [[s * .5, .6, -2.3], [s * .52, .62, -2.44], [s * .6, .62, -2.44], [s * .62, .6, -2.3]], .022); k.put('black', new THREE.CylinderGeometry(.16, .16, .1, 24).rotateX(PI / 2), s * .74, .92, -2.1); k.put('warm', new THREE.CircleGeometry(.11, 20), s * .74, .92, -2.156, 0, PI, 0); k.put('steel', new THREE.TorusGeometry(.13, .018, 8, 24), s * .74, .92, -2.155); k.box('amber', .14, .05, .03, s * .88, .72, -2.13); }
  pipe(k, 'dark', [[-.72, .6, -2.32], [-.7, 1.18, -2.32], [-.6, 1.24, -2.3], [.6, 1.24, -2.3], [.7, 1.18, -2.32], [.72, .6, -2.32]], .035);
  for (const s of [-1, 1]) {
    for (const [z0, z1] of [[.88, 1], [-.12, -.08], [-.72, -.68]]) k.box('black', .012, .6, .014, s * (W / 2 + .003), .95, z0); k.box('steel', .03, .035, .16, s * 1.0, 1.12, .72); k.box('steel', .03, .035, .16, s * 1.0, 1.12, -.02); pipe(k, 'dark', [[s * .98, .5, -.66], [s * 1.1, .4, -.6], [s * 1.1, .4, .6], [s * .98, .5, .66]], .035); pipe(k, 'dark', [[s * .9, 1.36, -.5], [s * 1.1, 1.42, -.54]], .02); block(k, 'black', .06, .26, .18, s * 1.14, 1.5, -.55, .02);
    for (const f of [-1.3, 1.3]) { k.put('black', new THREE.TorusGeometry(.57, .045, 8, 20, PI).rotateY(PI / 2), s * .99, .57, -f); wheel(k, s * .93, .46, -f, s); } k.put('dark', new THREE.CylinderGeometry(.05, .05, 1.8, 10).rotateZ(PI / 2), 0, .46, s * 1.3); k.box('red', .16, .1, .03, s * .84, .98, 2.12);
  }
  /* load bed */
  for (const s of [-1, 1]) block(k, 'dark', .06, .16, 1.0, s * .93, 1.34, 1.55, .02); block(k, 'dark', 1.8, .16, .06, 0, 1.34, 2.05, .02); block(k, 'fabric', 1.2, .42, .55, -.1, 1.5, 1.4, .12); block(k, 'dark', .3, .46, .2, .72, 1.5, 1.35, .03); block(k, 'dark', .3, .46, .2, .72, 1.5, 1.6, .03); for (const x of [-.45, .25]) k.box('black', .05, .45, .58, x, 1.5, 1.4); wheel(k, .1, 1.05, 2.2, 1, true); pipe(k, 'steel', [[-.85, 1.4, 1.1], [-.86, 2.4, 1.15], [-.84, 3, 1.3]], .008); block(k, 'dark', 1.9, .16, .16, 0, .56, 2.16, .03);
  return k.build();
}
function wheel(k, x, y, z, s, flat) {
  const P = [], put = (m, g) => { if (flat) g.rotateY(-PI / 2); k.put(m, g, x, y, z); }, R = .46, w = .15;
  put('black', new THREE.LatheGeometry([[.27, -w + .02], [.36, -w - .01], [.42, -w + .01], [R - .01, -w + .05], [R, 0], [R - .01, w - .05], [.42, w - .01], [.36, w + .01], [.27, w - .02]].map(p => new THREE.Vector2(...p)), 36).rotateZ(-PI / 2)); for (let i = 0; i < 26; i++) for (const q of [-1, 1]) { const b = new THREE.BoxGeometry(.13, .035, .05); b.rotateY(q * .45); b.translate(q * .075, R, 0); b.rotateX((i + (q > 0 ? .5 : 0)) / 26 * PI * 2); put('black', b); }
  put('steel', new THREE.LatheGeometry([[.27, -.1], [.275, .1], [.25, .12], [.235, .09], [.13, .05], [.11, .09], [0, .1]].map(p => new THREE.Vector2(p[0], p[1] * s)), 28).rotateZ(-PI / 2)); for (let i = 0; i < 6; i++) { const b = new THREE.CylinderGeometry(.016, .016, .03, 6).rotateZ(PI / 2), a = i / 6 * PI * 2; b.translate(s * .075, Math.cos(a) * .17, Math.sin(a) * .17); put('black', b); }
}

export function makeWarship() {
  let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const win = canvasTex(512, 256, c => { c.fillStyle = '#000'; c.fillRect(0, 0, 512, 256); for (let i = 0; i < 900; i++) { c.fillStyle = r() < .1 ? '#ff5a3a' : '#ffe2b4'; c.globalAlpha = .25 + r() * .75; c.fillRect(r() * 512 | 0, (r() * 20 | 0) * 12 + 4, 2, 1); } }, true);
  const m = lit(new THREE.MeshStandardMaterial({ map: pic('metal_c'), normalMap: pic('metal_n'), color: 0x8e979f, roughness: .75, metalness: .2, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: .35 }), { key: 'ship' }), d = lit(new THREE.MeshStandardMaterial({ map: pic('metal_c'), color: 0x555c64, roughness: .85, metalness: .2 }), { key: 'ship2' }), e = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.4, .7) });
  const k = new Kit({ hull: m, dark: d, black: d, steel: d, glow: e, red: M.eRedB }, .02), h = new Hull(k, [[-140, 2, 24, 13, 5], [-110, 2, 40, 19, 5], [-60, 0, 36, 21, 4.5], [0, -2, 27, 18, 4], [60, -3, 20, 14, 3.6], [120, -4, 13, 9, 3.2], [160, -5, 5, 4, 3], [168, -5, 1, 1, 2]]);
  h.skin('hull', -140, 168, 0, PI * 2, 0, 80, 48); h.cap('dark', -140, 1); for (const f of [-118, -92, -64, -36, -8, 24, 52, 84, 118]) h.skin('dark', f - .7, f + .7, 0, PI * 2, .5, 1, 48); for (const a of [.2, PI - .2, -.5, PI + .5]) h.skin('dark', -130, 130, a - .05, a + .05, .8, 40, 1);
  const v = new V3(); for (let i = 0; i < 800; i++) { const f = -132 + r() * 270, a = r() * PI * 2, s = .4 + r() * r() * 2; h.pt(f, a, .3, v); k.box(r() < .5 ? 'hull' : 'dark', s * (1 + r() * 2), s * (.6 + r()), s * (1.5 + r() * 4), v.x, v.y, v.z, 0, 0, a + PI / 2); }
  /* bridge tower, hangar slots, engines */
  const T = (n, w, y0, y1, f0, f1, sl) => k.side(n, [[f0, y0], [f1, y0], [f1 - sl, y1], [f0 + sl * .3, y1]], w, { bev: 1 }); T('hull', 34, 14, 32, -112, -46, 14); T('hull', 24, 32, 46, -104, -66, 10); T('dark', 44, 46, 51, -98, -76, 4); T('hull', 12, 51, 62, -96, -84, 3); T('dark', 26, -30, -12, -90, -10, 18); T('hull', 14, 10, 20, -30, 40, 12); for (const [x, y, z, l] of [[-4, 62, 88, 30], [4, 62, 90, 22], [0, 62, 93, 38]]) k.put('dark', new THREE.CylinderGeometry(.25, .5, l, 6), x, y + l / 2, z); k.box('glow', 26, .7, .5, 0, 48.6, 75);
  for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const f = 20 - i * 26, w = h.at(f)[1]; k.box('dark', 3, 7, 16, s * w, -4, -f); k.box('glow', 1, .5, 13, s * (w + 1.4), -1.4, -f); } for (let i = 0; i < 4; i++) { const f = 100 - i * 38; h.pt(f, PI / 2 - s * .45, 0, v); k.put('dark', new THREE.CylinderGeometry(3, 3.6, 3, 16), v.x, v.y + 1, v.z); for (const o of [-1, 1]) k.cyl('dark', .5, .6, 14, v.x + o, v.y + 2.6, v.z - 8, 10); } wing(k, 'hull', { x: s * 30, y: -2, f: -58, c: 62, t: 9 }, { x: s * 66, y: -16, f: -104, c: 34, t: 4 }); }
  for (const [x, y, R] of [[-24, 2, 8], [0, 6, 10], [24, 2, 8], [-11, -8, 5], [11, -8, 5]]) { k.turn('dark', [[-10, R * .92], [-9, R], [6, R * 1.05]], x, y, 140, 32); k.put('glow', new THREE.CircleGeometry(R * .8, 28), x, y, 147); }
  const g = k.build(); g.traverse(o => o.castShadow = o.receiveShadow = false); return g;
}
