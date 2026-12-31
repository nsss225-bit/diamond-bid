// The forest after the end of the world: three stretches of it, each built once as a few 30 m sections that are then reused; the sky, the light and the weather.
import { unfilm, UNFILM, turnSun } from './film.js';
import { THREE, U, SHINY, patch, Kit, BOX, CUBE, CYL, BALL, BLOB, canvas, lerp, clamp, damp, TAU, WAY, Way } from './util.js';
import { heading } from './way.js';
import { rng } from './sim.js';
import { Wood } from './woods.js';
import { vehicle } from './cars.js';
export const LEN = 30, ZONE = 480, NAMES = ['Old Forest', 'Lost Town', 'Burnt Woods'];
const VARIANTS = 4, VIEW = 7;
// the clear-weather light of each stretch: sky top, horizon (also the haze), sun, sun strength, sky fill, ground fill, fill strength, far trees
const MOODS = [
  [0x4d86bd, 0xc9d8da, 0xffefd2, 4.2, 0xbdd3e6, 0x5e5136, 1.7, 0x5d7568], [0x6c8fb0, 0xe8cfa6, 0xffd9a0, 4.1, 0xd6d3cc, 0x64543a, 1.6, 0x7f7763], [0x8b7a6c, 0xd0a478, 0xffc288, 3.7, 0xd3bda6, 0x55452f, 1.5, 0x6d5744],
  [0x3a4668, 0xd09a78, 0xff9f62, 3.9, 0x98a2c4, 0x5a4636, 1.5, 0x56505c], [0x101a30, 0x33445c, 0xa9c4ff, 2.2, 0x6f8ab8, 0x2c3034, 1.45, 0x1d2836], [0x6d5a58, 0xc77f58, 0xff9a5c, 3.6, 0xc09a8a, 0x4d3a2c, 1.5, 0x5c4438],
];
export const zoneAt = d => Math.floor(Math.max(0, d) / ZONE);

// ---------- weather ----------
// Every level starts clear and goes through one of these: [how far into the level, cloud, rain, fog]
const FRONTS = [
  [[0, .12, 0, .05], [.24, .2, 0, .05], [.38, .95, 0, .12], [.46, 1, .7, .2], [.7, 1, .85, .3], [.8, .85, .1, .75], [.93, .6, 0, 1], [1, .3, 0, .5]],
  [[0, .3, 0, .5], [.1, .15, 0, .1], [.26, .5, 0, .5], [.38, .7, 0, 1], [.52, .85, .1, .7], [.62, 1, 1, .3], [.9, 1, 1, .3], [1, .6, .1, .3]],
  [[0, .6, .1, .3], [.12, .2, 0, .08], [.3, .3, 0, .1], [.4, 1, .1, .15], [.48, 1, 1, .3], [.66, .9, .5, .6], [.78, .7, 0, 1], [.92, .4, 0, .7], [1, .12, 0, .05]],
];
export function weatherAt(d) { const z = zoneAt(d), f = clamp(d / ZONE - z), K = FRONTS[z % 3]; let i = 1; while (i < K.length - 1 && K[i][0] < f) i++; const a = K[i - 1], b = K[i], t = clamp((f - a[0]) / (b[0] - a[0])), s = t * t * (3 - 2 * t); return { cloud: lerp(a[1], b[1], s), rain: lerp(a[2], b[2], s), fog: lerp(a[3], b[3], s) }; }

// ---------- things among the trees ----------
const pick = (r, a) => a[r() * a.length | 0], DARK = 0x15130f, STEEL = 0xa9aaa6, CONC = 0xb9b3a6;
function grass(k, r, dry) { const n = 9 + r() * 6 | 0; for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * .22, h = .22 + r() * .38; k.add(CYL(.05, 3), pick(r, dry ? [0x8a7a4a, 0x6f6238, 0x97875a] : [0x5f7030, 0x6f7d38, 0x4c5e28, 0x84804a]), { at: [Math.cos(a) * d, -.02, Math.sin(a) * d], rot: [Math.sin(a) * .5 * r(), 0, -Math.cos(a) * .5 * r()], size: [.013, h, .013], lo: 0x2c3218, sway: .12 }); } }
const boulder = (k, r, s) => k.add(BLOB(r() * 4 | 0), pick(r, [0x8b8880, 0x7c7a70, 0x96907f]), { rot: [r(), r() * 6, r()], size: [s, s * (.55 + r() * .3), s * (.8 + r() * .3)], lo: 0x4a4a38 });
function ruin(K, r, w, h, d) { // what is left of a building: concrete frame, empty windows, a broken top
  const { wall, scrap, rock } = K, f = Math.max(1, Math.round(h / 3.1)), n = Math.max(2, Math.round(w / 2.6)), cw = w / n, tone = pick(r, [0xb9b0a0, 0xa39c8e, 0xb59f88, 0x9aa09a]); let top = Array.from({ length: n }, () => f - (r() * 2.4 | 0));
  wall.add(CUBE(), 0x5b564d, { at: [-d * .25, (f - .8) * 1.55, 0], size: [d * .5, (f - .8) * 3.1, w * .94] });
  for (let j = 0; j < n; j++) for (let i = 0; i < Math.max(1, top[j]); i++) {
    const z = (j + .5) * cw - w / 2, y = i * 3.1; wall.add(CUBE(), tone, { at: [d / 2, y + .5, z], size: [.3, 1, cw], lo: 0x6c675a }); wall.add(CUBE(), tone, { at: [d / 2, y + 2.8, z], size: [.34, .6, cw] }); for (const s of [-1, 1]) wall.add(CUBE(), tone, { at: [d / 2, y + 1.55, z + s * cw * .4], size: [.3, 3.1, cw * .22] });
    wall.add(CUBE(), DARK, { at: [d / 2 - .5, y + 1.7, z], size: [.1, 1.8, cw], lo: DARK }); if (r() < .3) scrap.add(CUBE(), pick(r, [0x9a8a70, 0x7d8a8c, 0xb06a44]), { at: [d / 2 + .06, y + 1.75, z], rot: [r() * .3 - .15, 0, 0], size: [.06, 1.5, cw * .7] });
    if (i === top[j] - 1) for (let q = 0; q < 3; q++) scrap.add(CYL(1, 4), 0x9a6040, { at: [d / 2 - .05, y + 3, z + (r() - .5) * cw * .8], rot: [r() * .8 - .4, 0, r() * .8 - .4], size: [.025, .6 + r() * .9, .025] });
  }
  for (let i = 0; i < f - 1; i++) wall.add(CUBE(), CONC, { at: [0, i * 3.1 + 3.05, 0], size: [d, .28, w] }); for (const s of [-1, 1]) wall.add(CUBE(), tone, { at: [0, (f - 1) * 1.5, s * w / 2], size: [d, (f - 1) * 3, .3], lo: 0x6c675a });
  for (let i = 0; i < 10; i++) { const s = .3 + r() * .7; (r() < .6 ? wall : rock).add(r() < .5 ? BOX(.1) : BLOB(i % 4), CONC, { at: [d / 2 + .4 + r() * 1.8, s * .3, (r() - .5) * w], rot: [r() * 3, r() * 3, r() * 3], size: [s, s * .6, s * .8], lo: 0x6c675a }); }
}
function pole(k, r, lean) { const c = Math.cos(lean), s = Math.sin(lean); k.add(CYL(.75, 7), 0x5a4a3a, { at: [0, -.2, 0], rot: [0, 0, lean], size: [.15, 8.4, .15] }); for (const h of [7.3, 6.6]) { k.add(CUBE(), 0x55463a, { at: [-s * h, c * h, 0], rot: [.05, 0, lean], size: [.12, .14, 2.3] }); for (const z of [-1, -.5, .5, 1]) k.add(CYL(.7, 6), 0x8fa39c, { at: [-s * h, c * h + .05, z], size: [.05, .16, .05] }); } for (let i = 0; i < 6; i++) k.add(CYL(1, 3), 0x1c1a18, { at: [-s * 7.2 + .25 * i, 7 - i * 1.15, 1 + i * .12], rot: [.1, 0, Math.PI + .2], size: [.018, 1.2, .018] }); }
function roadSign(K, r, word) { const { scrap } = K, a = (r() - .5) * .35; for (const s of [-1, 1]) scrap.add(CYL(1, 6), STEEL, { at: [0, 0, s * .7], rot: [0, 0, a], size: [.05, 3, .05] }); scrap.add(CUBE(), word, { at: [-a * 2.5, 2.5, 0], rot: [0, 0, a], size: [.06, 1.1, 2.1] }); }
function tyres(k, r, n) { const g = tyreG(); for (let i = 0; i < n; i++) k.add(g, 0x24211e, { at: [(r() - .5) * .16, .14 + i * .27, (r() - .5) * .16], rot: [Math.PI / 2, 0, 0], size: [.42, .42, .5], lo: 0x191613 }); }
let tg; export const tyreG = () => tg ||= new THREE.TorusGeometry(.72, .28, 8, 18);
function pylon(k, r) { const h = 24, at = (t, s, q) => [s * lerp(2.6, .5, t), h * t, q * lerp(2.6, .5, t)], bar = (a, b, w) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), D = B.clone().sub(A), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize())); k.add(CYL(1, 4), STEEL, { at: a, rot: [e.x, e.y, e.z], size: [w, D.length(), w] }); }; for (const [s, q] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) bar(at(0, s, q), at(1, s, q), .13); const C = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) { const a = C[j], b = C[(j + 1) % 4]; bar(at(i / 7, ...a), at((i + 1) / 7, ...b), .06); bar(at(i / 7, ...b), at((i + 1) / 7, ...a), .06); } for (const y of [.72, .88]) k.add(CUBE(), STEEL, { at: [0, h * y, 0], size: [.3, .3, 11] }); }

// ---------- a 30 m section: d runs from 0 (near) to 30 (far), which is z = 0 to -30 ----------
const LITTER = [[[3, 2.75, 2.3], [1.7, 3.1, 1.2]], [[2.8, 2.7, 2.5], [2.2, 2.6, 1.7]], [[1.5, 1.35, 1.35], [.8, .72, .75]]]; // leaf litter's two tints; ash grey in the burnt woods
function section(zone, v) {
  const r = rng(zone * 100 + v * 7 + 5), w = new Wood(r), K = { kit: new Kit(), rock: new Kit(), wall: new Kit(), scrap: new Kit() }, W = TAU / LEN, cars = [];
  const height = (x, z) => { const a = Math.abs(x); if (a < 4.2) return 0; const t = clamp((a - 4.2) / 9); return t * t * (zone === 1 ? 1 : 2.2) + (Math.sin(z * W * 2 + x) + Math.sin(z * W * 3 - x * .7)) * .18 * t + Math.max(0, a - 15) * (zone === 1 ? .14 : .3); };
  const xs = [-60, -44, -32, -24, -18, -14, -11.5, -9.5, -7.6, -6, -5, -4.2, -2, 0, 2, 4.2, 5, 6, 7.6, 9.5, 11.5, 14, 18, 24, 32, 44, 60], zs = 15, p = [], c = [], uv = [], idx = [];
  for (let i = 0; i <= zs; i++) for (const x of xs) { const z = -i / zs * LEN, m = clamp(.5 + Math.sin(z * W * 2 + x * .9) * .4 + Math.sin(z * W * 5 - x * .5) * .35), [a, b] = LITTER[zone]; p.push(x, height(x, z), z); uv.push(x / 3.75, z / 3.75); c.push(lerp(a[0], b[0], m), lerp(a[1], b[1], m), lerp(a[2], b[2], m)); }
  for (let i = 0; i < zs; i++) for (let j = 0; j < xs.length - 1; j++) { const a = i * xs.length + j, b = a + xs.length; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); { const N = g.attributes.normal.array, n = xs.length; for (let j = 0; j < n; j++) for (let q = 0; q < 3; q++) { const e = zs * n + j, m = (N[j * 3 + q] + N[e * 3 + q]) / 2; N[j * 3 + q] = N[e * 3 + q] = m; } }
  const parts = { ground: g }, both = f => { for (const s of [-1, 1]) f(s); }, grow = (kind, x, d, s, far) => w.tree(kind, x, height(x, -d) - .08, -d, s, far), snag = (kind, x, d, s, far) => w.snag(kind, x, height(x, -d) - .08, -d, s, far, r() < .7 ? [.3, .26, .25] : [1, .95, .9]);
  const put = (k, x, d, ry, s, fn) => k.within([x, height(x, -d) - .03, -d], ry, s, fn), all = (x, d, ry, s, fn) => { const at = [x, height(x, -d) - .05, -d], M = Object.values(K), old = M.map(k => k.m.clone()); for (const k of M) k.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s))); fn(K); M.forEach((k, i) => k.m.copy(old[i])); };
  const wreck = (n, x, d, ry, roll = 0) => cars.push([n, x, height(x, -d) - .12, -d, ry, roll]);
  // whatever has settled on the trail itself: grass between the paths, small stones
  for (let i = 0; i < 16; i++) put(K.kit, (r() < .5 ? -1 : 1) * (1.2 + (r() - .5) * .34), r() * 30, 0, .55 + r() * .3, k => grass(k, r, zone === 2)); for (let i = 0; i < 9; i++) K.rock.within([(r() - .5) * 8, 0, -r() * 30], 0, 1, k => boulder(k, r, .05 + r() * .08));
  const KINDS = ['oak', 'pine', 'oak2', 'pine2', 'birch', 'oak', 'pine'];
  both(s => {
    const side = s > 0 ? 3 : 0, tree = (k, x, d, z, far) => zone === 2 && r() < .86 ? snag(k, x, d, z, far) : grow(k, x, d, z, far);
    if (zone !== 1) for (let i = 0; i < 4; i++) tree(KINDS[(i + v * 2 + side) % 7], s * (7 + r() * 3.2), i * 7.5 + r() * 4, .95 + r() * .35); else for (let i = 0; i < 2; i++) grow(KINDS[(i + v + side) % 7], s * (6.6 + r() * 1.4), 4 + i * 15 + r() * 6, .8 + r() * .3);
    for (let i = 0; i < 8; i++) tree(KINDS[r() * 7 | 0], s * ((zone === 1 ? 19 : 12.5) + r() * 7), i * 3.75 + r() * 2, 1.05 + r() * .4, true); for (let i = 0; i < 8; i++) tree(KINDS[r() * 4 | 0], s * (23 + r() * 14), i * 3.75 + r() * 2, 1.35 + r() * .45, true);
    for (let i = 0; i < (zone === 2 ? 0 : 2); i++) grow('fir', s * (6.2 + r() * 2.5), r() * 30, .4 + r() * .45); for (let i = 0; i < [18, 12, 5][zone]; i++) { const x = s * (4.7 + r() * r() * 9), d = r() * 30; w.fern(x, height(x, -d) - .04, -d, .6 + r() * .7); }
    for (let i = 0; i < (zone === 2 ? 2 : 1); i++) { const x = s * (6 + r() * 3), d = 4 + r() * 22; w.log(x, height(x, -d), -d, 1.1 + r() * .8, 3.5 + r() * 3, .2 + r() * .16); }
    for (let i = 0; i < 16; i++) put(K.kit, s * (4 + r() * 3.4), r() * 30, 0, 1 + r() * .5, k => grass(k, r, zone === 2 || r() < .3)); for (let i = 0; i < 5; i++) put(K.rock, s * (4.8 + r() * 6), r() * 30, 0, 1, k => boulder(k, r, .2 + r() * r() * .9));
  });
  const C = ['ripper', 'scout', 'quill', 'fang', 'hauler'], sd = v % 2 ? 1 : -1;
  if (zone === 0) { wreck(C[v], sd * 6.5, 11, sd * (.5 + r() * .8), sd * .14); if (v === 1) all(-sd * 5.6, 20, 0, 1, K => roadSign(K, r, 0xc7a32c)); if (v === 3) put(K.scrap, -24, 14, .3, 1, k => pylon(k, r)); if (v === 2) put(K.kit, -5.7, 14, 0, 1, k => pole(k, r, .16)); }
  if (zone === 1) {
    both(s => { let d = 0; for (const ww of s > 0 ? [13, 10] : [10, 14]) { all(s * (13.4 + r()), d + ww / 2 + 1, s > 0 ? Math.PI : 0, 1, K => ruin(K, r, ww - 1, 6.2 + (r() * 3 | 0) * 3.1, 7)); d += ww + 2; } });
    wreck(C[(v + 2) % 5], sd * 6.3, 7, sd * .3 + (r() < .5 ? Math.PI : 0), 0); wreck(C[(v + 1) % 4], -sd * 6.7, 21, .2 - sd * .5, -sd * .08); put(K.kit, -sd * 5.4, 11, 0, 1, k => pole(k, r, sd * (.06 + r() * .12))); put(K.kit, sd * 5.4, 26, 0, 1, k => pole(k, r, -sd * .05)); all(sd * 5.3, 17, 0, 1, K => roadSign(K, r, v % 2 ? 0x3f7a55 : 0xb8b4a6)); put(K.kit, -sd * 5.2, 4, 0, 1, k => tyres(k, r, 3));
  }
  if (zone === 2) { wreck('hauler', sd * 7.2, 9, sd * .7, sd * .3); wreck(C[(v + 1) % 4], -sd * 6.4, 22, -sd * (.4 + r()), 0); put(K.kit, sd * 5.2, 19, 0, 1, k => tyres(k, r, 4)); put(K.kit, sd * 5.6, 20.3, 0, 1, k => tyres(k, r, 2)); if (v === 1) put(K.scrap, 21, 14, .2, 1, k => pylon(k, r)); if (v === 2) all(-5.3, 12, 0, 1, K => roadSign(K, r, 0xb5442c)); }
  for (const n in K) if (K[n].p.length) parts[n] = K[n].build(); for (const n of ['oak', 'pine', 'leaf']) if (w[n].p.length) parts[n] = w[n].done(); for (const n in parts) parts[n].setAttribute('land', new THREE.BufferAttribute(new Uint8Array(parts[n].attributes.position.count).fill(n === 'ground' ? 1 : 2), 1)); if (zone === 2 && parts.leaf) { const c = parts.leaf.attributes.color; for (let i = 0; i < c.count; i++) { const l = c.getX(i) * .35 + c.getY(i) * .5 + c.getZ(i) * .15; c.setXYZ(i, l * .95, l * .52, l * .36); } } /* scorched brown */ return { parts, cars };
}
function gateway() { // a dead motorway gantry marks where one stretch ends
  const k = new Kit(); for (const s of [-1, 1]) { k.add(CYL(1, 8), STEEL, { at: [s * 5.6, -.2, 0], size: [.2, 7.6, .2] }); k.add(BOX(), 0x8d8a82, { at: [s * 5.6, .3, 0], size: [1, .9, 1] }); } for (const [y, z] of [[7.2, .35], [7.2, -.35], [6.4, 0]]) k.add(CYL(1, 6), STEEL, { at: [5.8, y, z], rot: [0, 0, Math.PI / 2], size: [.08, 11.6, .08] }); for (let i = 0; i < 14; i++) k.add(CUBE(), STEEL, { at: [-5.2 + i * .8, 6.8, 0], rot: [0, 0, i % 2 ? .75 : -.75], size: [.05, 1.1, .05] }); return k.build();
}
function sign(zone) { return canvas(1024, 192, (g, w, h) => { g.fillStyle = '#2c5a41'; g.fillRect(0, 0, w, h); g.strokeStyle = '#cfcdbf'; g.lineWidth = 7; g.strokeRect(14, 14, w - 28, h - 28); g.font = '700 104px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#d8d6c8'; g.fillText(NAMES[zone], w / 2, h / 2 + 6); let a = zone * 77 + 5; const r = () => (a = a * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 150; i++) { const x = r() * w, y = r() < .5 ? r() * 30 : r() * h, s = 3 + r() * r() * 34; g.fillStyle = `rgba(${90 + r() * 50},${48 + r() * 20},25,${.25 + r() * .5})`; g.beginPath(); g.ellipse(x, y, s, s * (.5 + r()), 0, 0, 7); g.fill(); if (r() < .3) g.fillRect(x, y, 2 + r() * 3, 20 + r() * 80); } }); }

export class World {
  constructor(scene, wood, cars) {
    this.root = new THREE.Group(); scene.add(this.root); this.scene = scene; this.wood = wood; this.cars = cars; this.mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { grain: .4, wet: .8 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.set(1536, 1536); Object.assign(s.camera, { left: -15, right: 15, top: 30, bottom: -14, near: 1, far: 80 }); s.bias = -.0006; s.normalBias = .05; scene.add(this.hemi, this.sun, this.sun.target); scene.fog = new THREE.Fog(0xffffff, 40, 170);
    this.geos = []; this.live = new Map(); this.pool = {}; this.now = null; this.wx = { cloud: .1, rain: 0, fog: 0 }; this.wet = 0; this.flash = 0; this.bolt = 6; this.sky(); this.motes(); this.rain();
  }
  *load() { for (let z = 0; z < 3; z++) { for (let v = 0; v < VARIANTS; v++) { this.geos.push(section(z, v)); yield; } } const G = gateway(); this.gates = [0, 1, 2].map(z => { const m = new THREE.Mesh(G, this.wood.scrap), t = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.6), patch(new THREE.MeshLambertMaterial({ map: sign(z), side: THREE.DoubleSide }), { wet: 1 })); t.position.set(0, 6.8, .45); t.rotation.z = -.025; m.add(t); m.castShadow = t.castShadow = true; m.visible = false; m.frustumCulled = t.frustumCulled = false; this.root.add(m); return m; }); }
  make(kind) {
    const G = new THREE.Group(), { parts: P, cars } = this.geos[kind]; G.userData.kind = kind; for (const n in P) { const m = new THREE.Mesh(P[n], n === 'kit' ? this.mat : this.wood[n]); m.castShadow = n !== 'ground' && !this.wood[n]?.castless; m.receiveShadow = true; m.frustumCulled = false; G.add(m); }
    G.cars = cars.map(([n, x, y, z, ry, roll]) => { const c = vehicle(this.cars, n, true); c.position.set(x, y, z); c.rotation.set(0, ry, roll); c.z = z; G.add(c); return c; }); this.root.add(G); return G;
  }
  sky() {
    this.sk = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, hill: { value: new THREE.Color() }, night: { value: 0 }, cloud: { value: 0 }, haze: { value: 0 }, flash: { value: 0 }, shift: { value: 0 }, uTime: U.uTime, uNoise: U.uNoise, uClouds: { value: this.wood.clouds } };
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.sk, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(modelViewMatrix)*position,1.);}',
      fragmentShader: `${UNFILM}uniform vec3 top,hor,sun,hill;uniform float night,cloud,haze,flash,shift,uTime;uniform sampler2D uNoise,uClouds;varying vec3 d;
      void main(){vec3 n=normalize(d);float y=n.y+.1,a=atan(n.x,-n.z),up=clamp(y*1.25,0.,1.);vec3 c=mix(hor,top,pow(up,.6));float grey=dot(mix(hor,top,.4),vec3(.33));
      vec3 sd=normalize(vec3(-.32,.27,-1.));float s=max(dot(n,sd),0.),clear=1.-smoothstep(.3,.9,cloud);c+=sun*clear*(pow(s,220.)*.5+pow(s,14.)*.22);
      vec2 q=vec2(a/6.2832+.47+uTime*.0004,clamp(asin(clamp(n.y+.06,0.,1.))/1.5708,0.02,.98));float k=texture2D(uClouds,q).r,k2=texture2D(uClouds,vec2(q.x*2.+.31,q.y)).r;k=k*.7+k2*.3;
      float w=smoothstep(mix(.62,.0,cloud),mix(.95,.35,cloud),k);vec3 cl=mix(mix(vec3(grey)*1.05,hor,.35)*(.5+.95*k),mix(hor,vec3(1.),.5)*(.65+.5*k)+sun*pow(s,6.)*.2,clear*(1.-night*.85));c=mix(c,cl,w*mix(.75,1.,cloud));
      if(night>.0){vec2 g=vec2(a*46.,y*60.);vec2 f=fract(g)-.5;vec2 h=floor(g);float r=fract(sin(dot(h,vec2(12.9,78.2)))*43758.5);c+=night*smoothstep(.10,.0,length(f))*step(.93,r)*(1.-w)*(1.-cloud)*(.5+.4*sin(uTime*2.+r*90.));}
      for(int i=0;i<3;i++){float f=float(i),b=a+shift*(.2+f*.3),e=.155-f*.036+(texture2D(uNoise,vec2(b*.35+f*.3,.2)).r-.5)*.10+(texture2D(uNoise,vec2(b*3.1+f*.7,.6)).r-.5)*.045+(texture2D(uNoise,vec2(b*14.,.1+f*.3)).r-.5)*.03;c=mix(c,mix(hor,hill,(.3+f*.3)*(1.-haze*.85)),smoothstep(.003,-.003,y-e));}
      c=mix(c,hor,max(smoothstep(.10,-.02,y),haze*smoothstep(.75,.1,y)));c+=flash*vec3(.5,.56,.66);float disc=clear*(1.-w)*step(.12,y);gl_FragColor=vec4(unfilm(c)+sun*disc*(smoothstep(.9990,.9996,s)*26.*(1.-night*.8)+pow(s,900.)*3.),1.);
      #include <colorspace_fragment>
      }` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); this.dome.frustumCulled = false; this.dome.renderOrder = -1; this.scene.add(this.dome);
  }
  motes() { // drifting leaves of dust by day, embers in the burnt woods, fireflies at night
    const n = 90, p = new Float32Array(n * 3), r = rng(3); for (let i = 0; i < n; i++) { p[i * 3] = (r() - .5) * 26; p[i * 3 + 1] = .5 + r() * 7; p[i * 3 + 2] = -r() * 60; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.moteU = { uWay: U.uWay, uDrop: U.uDrop, uTime: U.uTime, uD: { value: 0 }, uC: { value: new THREE.Color() }, uS: { value: 1 } }; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.moteU, vertexShader: WAY + 'uniform float uTime,uD,uS;varying float a;void main(){vec3 p=position;p.z=mod(p.z+uD,60.)-55.;p.x+=sin(uTime*.7+position.y*3.)*.8;p.y+=sin(uTime+position.x*2.)*.4;vec4 q=viewMatrix*vec4(way(p),1.);a=(.5+.5*sin(uTime*2.+position.x*9.))*smoothstep(-55.,-35.,p.z);gl_Position=projectionMatrix*q;gl_PointSize=uS*70./-q.z;}', fragmentShader: 'uniform vec3 uC;varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(uC,a*smoothstep(.5,.0,d)*.7);}' }); this.dots = new THREE.Points(g, m); this.dots.frustumCulled = false; this.scene.add(this.dots);
  }
  rain() { // every drop is a soft streak as long as it falls while the shutter is open, and bursts where it lands
    const n = 2600, r = rng(8), seed = new Float32Array(n * 4).map(() => r()), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('e', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n; this.showers = g;
    this.rainU = { uWay: U.uWay, uDrop: U.uDrop, uTime: U.uTime, uD: { value: 0 }, uRain: U.uRain, uV: { value: 13 }, uH: { value: 800 }, uC: { value: new THREE.Color(0xc4d2dc) } };
    // near drops are few, wide and blurred; far ones are fine, dense and faint. A gust leans them all over together.
    this.drops = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.rainU, vertexShader: `attribute vec4 e;uniform float uTime,uD,uRain,uV,uH;varying vec2 q;varying float a;
      void main(){float fall=8.5+3.5*e.w,gust=.9+1.1*sin(uTime*.43)+.6*sin(uTime*1.13+1.);float far=pow(e.z,.75);
      vec3 p=vec3((e.x-.5)*mix(8.,30.,far),mod(e.y*14.-uTime*fall,14.)-1.,-mod(e.z*41.-uD*1.,41.)+7.);p.x+=(p.y-5.)*gust*.10;
      vec3 v=vec3(gust,-fall,uV*.55);float sh=.030+.012*e.w;vec4 h=modelViewMatrix*vec4(p,1.),t=modelViewMatrix*vec4(p-v*sh,1.);float z=max(-mix(h.z,t.z,.5),.01);
      vec2 d=h.xy/max(-h.z,.05)-t.xy/max(-t.z,.05);d=normalize(d+vec2(0.,-1e-4));vec4 m=mix(h,t,position.y);
      float px=z/uH,w=.0042+.0022*e.w+.0035*smoothstep(4.,1.,z),W=max(w,px*.75);m.xy+=vec2(-d.y,d.x)*position.x*W;q=vec2(position.x,position.y);
      a=step(fract(e.x*7.31+e.w*3.7),uRain)*min(1.,w/W+.18)*smoothstep(1.1,2.8,z)*smoothstep(36.,16.,z)*mix(.42,.40,far)*(.55+.45*uRain);if(h.z>-.4||t.z>-.4)a=0.;gl_Position=projectionMatrix*m;}`,
      fragmentShader: 'uniform vec3 uC;varying vec2 q;varying float a;void main(){float s=max(0.,1.-q.x*q.x),l=smoothstep(0.,.22,q.y)*smoothstep(1.,.35,q.y),k=a*s*sqrt(s)*l;if(k<.004)discard;gl_FragColor=vec4(uC*(1.+.5*smoothstep(.35,.05,q.y)),k);}' })); this.drops.frustumCulled = false; this.drops.renderOrder = 3; this.scene.add(this.drops);
    // where they land: a thin ring that spreads and a small crown of water thrown up out of it
    const m = 340, q = new Float32Array(m * 3); for (let i = 0; i < m; i++) q.set([r(), r(), r()], i * 3); const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.BufferAttribute(q, 3));
    this.splash = new THREE.Points(h, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.rainU, vertexShader: `${WAY}uniform float uTime,uD,uRain,uH;varying float a,t,s;void main(){float T=uTime*(2.2+position.z)+position.y*7.,j=floor(T);t=fract(T);s=fract(sin(j*12.9898+position.y*78.233)*43758.5453);float s2=fract(s*91.17);
      vec3 p=vec3((s2-.5)*11.,.0,mod((position.z+s)*24.+uD,24.)-20.);float S=.055+.11*pow(fract(s*37.),2.);p.y+=S*.32;a=step(position.y,uRain*1.05)*smoothstep(1.,.55,t);vec4 v=viewMatrix*vec4(way(p),1.);a*=smoothstep(1.2,2.4,-v.z)*smoothstep(22.,12.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=uH*S*2./-v.z;}`,
      fragmentShader: `uniform vec3 uC;varying float a,t,s;void main(){vec2 p=(gl_PointCoord-.5)*2.;p.y=-p.y;vec2 g=vec2(p.x,(p.y+.32)*3.1);float d=length(g),R=.12+.62*sqrt(t),k=smoothstep(.13,.0,abs(d-R))*(1.-t)*.55;
      for(int i=0;i<6;i++){float f=float(i),h=fract(sin(f*17.3+s*91.)*4375.5),an=(f+h*.7)*1.0472;vec2 c=vec2(cos(an)*(.10+.62*t*(.5+h)),-.32+sin(an)*.10*t+(1.5+1.1*h)*t-(2.5+.6*h)*t*t);float r=.075*(1.-.5*t);k+=smoothstep(r,r*.2,length((p-c)*vec2(1.1,.7)))*step(-.36,c.y)*step(h,.62)*.6;}
      k=min(k,1.)*a;if(k<.01)discard;gl_FragColor=vec4(uC,k*.5);}` })); this.splash.frustumCulled = false; this.splash.renderOrder = 3; this.scene.add(this.splash);
  }
  update(dist, dt, back = 1, front = 0, speed = 13) { // back: sections kept behind; front: 1 while the camera looks at Kip's face
    const i0 = Math.floor(dist / LEN) - back, i1 = Math.floor(dist / LEN) + VIEW - 1; this.root.position.z = dist;
    for (const [i, m] of this.live) if (i < i0 || i > i1) { m.visible = false; (this.pool[m.userData.kind] ||= []).push(m); this.live.delete(i); }
    for (let i = i0; i <= i1; i++) { if (!this.live.has(i)) { const z = zoneAt(i * LEN + 1) % 3, kind = z * VARIANTS + ((i * 7 + (i >> 2)) % VARIANTS + VARIANTS) % VARIANTS, m = this.pool[kind]?.pop() || this.make(kind); m.position.z = -i * LEN; m.visible = true; for (const c of m.cars) c.visible = true; this.live.set(i, m); } for (const c of this.live.get(i).cars) c.far(i * LEN - c.z - dist > 38); }
    const nz = zoneAt(dist - 20) + 1; this.gates.forEach((g, z) => { g.visible = nz % 3 === z; if (g.visible) g.position.z = -nz * ZONE; });
    const m = MOODS[zoneAt(dist + 30) % MOODS.length], first = !this.now, t = first ? 1 : 1 - Math.exp(-dt * .9), n = this.now ||= m.map((v, i) => i === 3 || i === 6 ? v : new THREE.Color(v)); m.forEach((v, i) => { if (i === 3 || i === 6) n[i] = lerp(n[i], v, t); else n[i].lerp(tmp.set(v), t); });
    const night = this.sk.night.value = damp(this.sk.night.value, zoneAt(dist + 30) % MOODS.length === 4 ? 1 : 0, .9, dt), W = this.wx, w = weatherAt(dist), e = first ? 1 : 1 - Math.exp(-dt * 1.6); for (const k in W) W[k] = lerp(W[k], w[k], e); const { cloud, rain, fog } = W; this.wet = first ? 0 : damp(this.wet, rain > .15 ? 1 : 0, rain > .15 ? .7 : .11, dt);
    // lightning when it pours
    this.flash = Math.max(0, this.flash - dt * 4.5); if (rain > .75 && (this.bolt -= dt) < 0) { this.bolt = 5 + Math.random() * 7; this.flash = 1; this.onBolt?.(); } if (this.flash > .5 && this.flash < .6) this.flash = .85 * (Math.random() < .5) + .4;
    const fl = this.flash > 0 ? this.flash : 0, S = this.sk, grey = tmp2.copy(n[1]).lerp(n[0], .3), l = (grey.r + grey.g + grey.b) / 3; grey.lerp(tmp.setRGB(l * .92, l, l * 1.06), .75).multiplyScalar(lerp(1, .62, rain) * .9); air.copy(n[1]).lerp(grey, cloud * .85).lerp(tmp.setRGB(l * .98, l * 1.03, l * 1.04), fog * .5);
    S.top.value.copy(n[0]).lerp(grey, cloud * .8); S.hor.value.copy(air); S.sun.value.copy(n[2]); S.hill.value.copy(n[7]).lerp(air, .2 + .3 * cloud); S.cloud.value = cloud; S.haze.value = clamp(fog * .9 + rain * .25); S.flash.value = fl * .5; S.shift.value = Math.sin(dist * .0011) * .6;
    const F = this.scene.fog; F.color.copy(air); F.color.r += fl * .16; F.color.g += fl * .18; F.color.b += fl * .22; for (const k of ['r', 'g', 'b']) F.color[k] = unfilm(F.color[k]); const lum = clamp((air.r + air.g + air.b) / 3 * 1.5, .12, 1); this.lum = lum; this.rainU.uC.value.copy(F.color).lerp(tmp.setRGB(1, 1.04, 1.1), .25).multiplyScalar(1.25); for (const m of SHINY) m.envMapIntensity = m.userData.k * lum; F.near = lerp(lerp(34, 14, rain), 5, fog); F.far = lerp(lerp(182, 130, rain), 78, fog);
    this.sun.color.copy(n[2]).lerp(tmp.setRGB(.8, .88, 1), cloud * .6); this.sun.intensity = n[3] * lerp(1, .26, clamp(cloud * .85 + fog * .3)); this.hemi.color.copy(n[4]).lerp(tmp.setRGB(.72, .78, .84), cloud * .5); this.hemi.groundColor.copy(n[5]); this.hemi.intensity = n[6] * lerp(1, 1.12, cloud) * lerp(1, .92, rain) * (1.12 + .4 * night) + fl * 3;
    this.sun.position.set(lerp(-15, -10, front), 14, lerp(-3, -9, front)); this.sun.target.position.set(0, 0, lerp(-9, 0, front)); this.sun.target.updateMatrixWorld();
    Way.at(dist); U.uDrop.value *= 1 - front * .7; { const a = heading(dist, Way.k); this.dome.rotation.y = a; turnSun(a); } U.uWet.value = this.wet; U.uRain.value = rain; U.uAir.value.copy(air); this.rainU.uD.value = this.moteU.uD.value = dist; this.rainU.uV.value = speed; this.drops.visible = this.splash.visible = rain > .02; this.dots.visible = rain < .3;
    const burnt = zoneAt(dist + 10) % 3 === 2; this.moteU.uC.value.set(burnt ? 0xff7a2a : night > .5 ? 0xd8ff6a : 0xfff2c0).multiplyScalar((1 - rain) * (burnt || night > .5 ? 3 : .5 * (1 - cloud))); this.moteU.uS.value = burnt || night > .5 ? 1.6 : 1;
  }
}
const tmp = new THREE.Color(), tmp2 = new THREE.Color(), air = new THREE.Color();
