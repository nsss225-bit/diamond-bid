'use strict';
/* The five scrap cars; four of them are in a match. All are converted models with extra armour built here from shapes. Front of a car is -z.
   Each car has a core that dents and several parts that tear off. */
const DEFS = [
  { id: 'ripper', name: 'Ripper', col: '#ff4b2b', mass: 1.25, top: 31, acc: 25, turn: 2.7, hp: 102, circ: [[-1.45, 1.05], [0, 1.0], [1.35, 1.05]], wp: 'charge', cd: 7, eng: 44, bars: [8, 6, 6] },
  { id: 'fang', name: 'Fang', col: '#ffc400', mass: .85, top: 35, acc: 31, turn: 3.2, hp: 128, circ: [[-1.25, .95], [1.1, 1.05]], wp: 'mines', cd: 6.5, eng: 62, bars: [10, 3, 6] },
  { id: 'hauler', name: 'Hauler', col: '#35c6e0', mass: 1.8, top: 26, acc: 19, turn: 2.2, hp: 92, circ: [[-2.0, 1.25], [0, 1.2], [1.9, 1.25]], wp: 'flame', cd: 8.5, eng: 30, bars: [5, 10, 7] },
  { id: 'quill', name: 'Quill', col: '#a6e22e', mass: 1.1, top: 30, acc: 26, turn: 2.9, hp: 122, circ: [[-1.2, 1.05], [0, 1.1], [1.2, 1.05]], wp: 'harpoon', cd: 7, eng: 52, bars: [7, 5, 6] },
  { id: 'scout', name: 'Scout', col: '#c08bff', mass: 1.0, top: 32, acc: 28, turn: 3.0, hp: 112, circ: [], wp: 'gun', cd: 7.5, eng: 56, bars: [8, 4, 5] },
];
const C_ = { chrome: 0xd5d7da, steel: 0x8d8f92, dark: 0x1b1613, rubber: 0x17130f, rust: 0x7a3a1c, bone: 0xd9c8a4, glass: 0x0c0f12 };
/* Splits long edges so a dent bends the metal instead of one huge triangle. Midpoints are shared, so no cracks. */
function tessellate(P, max) {
  const out = { p: [], n: [], c: [], m: [] }, st = []; const V = i => [P.p[i * 3], P.p[i * 3 + 1], P.p[i * 3 + 2], P.n[i * 3], P.n[i * 3 + 1], P.n[i * 3 + 2], P.c[i * 3], P.c[i * 3 + 1], P.c[i * 3 + 2], P.m[i]];
  for (let i = 0; i < P.m.length; i += 3) st.push([V(i), V(i + 1), V(i + 2)]);
  const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  while (st.length) {
    const [a, b, c] = st.pop(), e = [d(a, b), d(b, c), d(c, a)], m = Math.max(...e);
    if (m > max * max) { if (m === e[0]) { const q = mid(a, b); st.push([a, q, c], [q, b, c]); } else if (m === e[1]) { const q = mid(b, c); st.push([a, b, q], [a, q, c]); } else { const q = mid(c, a); st.push([a, b, q], [q, b, c]); } continue; }
    for (const v of [a, b, c]) { out.p.push(v[0], v[1], v[2]); out.n.push(v[3], v[4], v[5]); out.c.push(v[6], v[7], v[8]); out.m.push(v[9]); }
  }
  Object.assign(P, out); return P;
}
class Kit {
  constructor() { this.core = new Merger(); this.parts = []; this.cur = this.core; }
  add(g, c, m, metal = 0) { this.cur.add(g, c, m, { metal }); return this; }
  box(w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0, metal = 0, r = .03) { return this.add(rbox(w, h, d, r), c, at(x, y, z, rx, ry, rz), metal); }
  /* bar between two points */
  rod(a, b, r, c = C_.steel, metal = 1, r2 = r, s = 8) { const A = new V3(...a), B = new V3(...b), D = B.clone().sub(A), l = D.length(), q = new Q4().setFromUnitVectors(new V3(0, 1, 0), D.normalize()); return this.add(new THREE.CylinderGeometry(r2, r, l, s), c, new M4().compose(A.add(B).multiplyScalar(.5), q, new V3(1, 1, 1)), metal); }
  spike(p, dir, l = .4, r = .055, c = C_.steel) { const d = new V3(...dir).normalize().multiplyScalar(l); return this.rod(p, [p[0] + d.x, p[1] + d.y, p[2] + d.z], r, c, 1, .004, 6); }
  /* side view outline [z, y] pushed out to a width; `t` narrows it towards the top */
  hull(pts, w, c, t = () => 1, metal = 0, x = 0) {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), b = .05, g = new THREE.ExtrudeGeometry(s, { depth: w - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const z = p.getX(i), y = p.getY(i), X = p.getZ(i) - (w / 2 - b); p.setXYZ(i, X * -t(y, z) + x, y, z); }
    /* mirrored x keeps the winding outward after swapping axes */
    const a = p.array; const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return this.add(n, c, null, metal);
  }
  arch(x, z, r, w, c) { const t = new THREE.TorusGeometry(r, .06, 6, 14, Math.PI); t.rotateY(Math.PI / 2); t.scale(w / .12, 1, 1); return this.add(t, c, at(x, r * .72, z)); }
  pipes(n, x, y, z, dz, s) { for (let i = 0; i < n; i++) { const q = z + i * dz; this.rod([x, y, q], [x + s * .3, y - .12, q + .1], .05, C_.chrome); this.rod([x + s * .3, y - .12, q + .1], [x + s * .34, y - .2, q + .55], .055, C_.chrome); } }
  blower(x, y, z, k = 1) {
    this.box(.5 * k, .24 * k, .74 * k, C_.steel, x, y, z, 0, 0, 0, 1); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) this.rod([x + s * .24 * k, y, z + (i - 1.5) * .17 * k], [x + s * .5 * k, y + .24 * k, z + (i - 1.5) * .17 * k + .1], .035 * k, C_.chrome);
    this.box(.42 * k, .22 * k, .6 * k, C_.chrome, x, y + .24 * k, z, 0, 0, 0, 1); this.box(.46 * k, .2 * k, .4 * k, C_.dark, x, y + .44 * k, z - .04, .12, 0, 0, .6); for (const i of [-1, 0, 1]) this.add(cyl(.065 * k, .065 * k, .03, 12), 0x6b1208, at(x + i * .14 * k, y + .45 * k, z - .26 * k, Math.PI / 2 + .12)); this.add(cyl(.12 * k, .12 * k, .08, 14), C_.dark, at(x, y + .1 * k, z - .42 * k, Math.PI / 2), .6);
  }
  skull(x, y, z, k = 1) { this.add(new THREE.SphereGeometry(.13 * k, 10, 8), C_.bone, at(x, y, z), .6); this.box(.14 * k, .1 * k, .1 * k, C_.bone, x, y - .12 * k, z - .06 * k, 0, 0, 0, .6); for (const s of [-1, 1]) this.add(new THREE.SphereGeometry(.036 * k, 6, 5), C_.glass, at(x + s * .05 * k, y - .005, z - .115 * k), .6); }
  driver(x, y, z, c) { this.box(.42, .5, .26, 0x3a2a1d, x, y, z, -.12, 0, 0, 0, .1); this.add(new THREE.SphereGeometry(.17, 12, 10), c, at(x, y + .42, z - .02)); this.box(.26, .09, .1, C_.glass, x, y + .43, z - .14, 0, 0, 0, .95); for (const s of [-1, 1]) this.rod([x + s * .2, y + .15, z], [x + s * .12, y + .02, z - .45], .055, 0x4a3524, 0); this.spike([x, y + .56, z], [0, 1, .3], .22, .04); }
  part(fn) { const M = this.cur = new Merger(); fn(this); this.cur = this.core; this.parts.push(M); return this; }
}
const GEO = {};
function buildCars() {
  GEO.mat = surfaceMat('paint', { surf: 'rock', vc: 1, object: 1, rim: .25 }); GEO.mat.side = THREE.DoubleSide;
  GEO.cars = [];
}
/* Ripper is a detailed model, sorted into body, wheels and tear-off parts by tools/convert_ripper.py. */
async function loadRipper() {
  const by = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, steel = await new THREE.TextureLoader().loadAsync('models/ripper-steel.jpg'); steel.flipY = false; steel.wrapS = steel.wrapT = THREE.RepeatWrapping; steel.anisotropy = 8; steel.colorSpace = THREE.SRGBColorSpace;
  /* one material for every piece: `mr` carries metalness, roughness and how much steel texture to show */
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, side: THREE.DoubleSide }); MATS.push(mat);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tS: { value: steel }, rA: { value: SURF.rough.A }, rB: { value: SURF.rough.B } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mr;varying vec3 vM,vO,vQ;varying vec2 vT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=mr;vO=position;vQ=normal;vT=uv;');
    sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tS,rA,rB;varying vec3 vM,vO,vQ;varying vec2 vT; float gG; vec3 gN;
      vec4 tr(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}`)
      .replace('#include <map_fragment>', `vec3 w_=pow(abs(normalize(vQ)),vec3(4.));w_/=w_.x+w_.y+w_.z; float g1=tr(rA,vO*.6,w_).r,g2=tr(rA,vO*2.3+.4,w_).r; vec4 gb=tr(rB,vO*2.3+.4,w_)*2.-1.;
      vec3 st=texture2D(tS,vT).rgb; diffuseColor.rgb*=mix(vec3(1.),st,vM.z)*mix(.72,1.2,g2);
      float rs=smoothstep(.58,.40,g1*.6+g2*.4)*(1.-step(.95,1.-vM.x)); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.17,.06,.025),vec3(.36,.15,.06),g2),rs*.75);
      gG=max(rs*.8,smoothstep(.95,.2,vO.y)*.30*g1*step(.3,vM.z+vM.x)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.27,.16),gG*.45);
      gN=(vec3(0.,gb.y,gb.x)*w_.x+vec3(gb.x,0.,gb.y)*w_.y+vec3(gb.x,gb.y,0.)*w_.z)*mix(.10,.45,rs);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(mix(vM.y*mix(1.1,.8,g2),1.,gG)*roughness,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.x*.75*(1.-gG);').replace('#include <normal_fragment_maps>', 'normal=normalize(normal+normalMatrix*gN);');
  };
  const G = RIPPER.parts.map(r => { const g = new THREE.BufferGeometry(), F = (T, s, m) => Float32Array.from(new T(by(s)), v => v * m), k = new Uint8Array(by(r.k)), c = new Float32Array(k.length * 3), mr = new Float32Array(k.length * 3), A = (n, a, q) => g.setAttribute(n, new THREE.BufferAttribute(a, q)); k.forEach((v, i) => { const m = RIPPER.mats[v], b = m[5] ? 1.15 : 1.7; c.set([m[0] * b, m[1] * b, m[2] * b], i * 3); mr.set([m[3], m[4], m[5]], i * 3); }); A('position', F(Int16Array, r.p, r.m / 32767), 3); A('normal', F(Int8Array, r.n, 1 / 127), 3); A('uv', F(Int16Array, r.u, r.um / 32767), 2); A('color', c, 3); A('mr', mr, 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(by(r.i)), 1)); return g; });
  /* dark insides, seen once the bonnet or a door is gone */
  const D = new Merger(), dark = 0x0b0908; D.add(rbox(1.3, .2, 1.1, .06), dark, at(0, .58, -1.0), { metal: .6 }); D.add(rbox(1.7, .5, 1.5, .06), dark, at(0, .74, .1), { metal: .6 }); const V = new Kit(); V.core = V.cur = D; V.blower(0, .72, -1.05, .5);
  GEO.cars[0] = { mat, core: G[0].toNonIndexed(), extra: D.build(), wheels: G.slice(1, 5), parts: G.slice(5).map((g, i) => { const c = new V3(...RIPPER.parts[i + 5].c); return { g: g.translate(c.x, c.y, c.z), c }; }), wh: RIPPER.parts.slice(1, 5).map((r, i) => [r.c[0], r.c[2], r.c[1] / .445, 1, i < 2 ? 1 : 0]) };
}
/* Quill is a one-piece textured model cut up by tools/split_quill.py, plus the spikes and harpoon gun built here. */
async function loadQuill() {
  const by = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, L = new THREE.TextureLoader(), [map, orm, normalMap] = await Promise.all(['color', 'orm', 'normal'].map(n => L.loadAsync(`models/quill-${n}.jpg`).then(t => { t.flipY = false; t.anisotropy = 8; return t; }))); map.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap: orm, metalnessMap: orm, metalness: .6, roughness: 1, vertexColors: true, side: THREE.DoubleSide }); MATS.push(mat);
  const G = QUILL.map(r => { const n = new Int16Array(by(r.p)), g = new THREE.BufferGeometry(), A = (k, a, q) => g.setAttribute(k, new THREE.BufferAttribute(a, q)); A('position', Float32Array.from(n, v => v / 32767 * r.m), 3); A('normal', Float32Array.from(new Int8Array(by(r.n)), v => v / 127), 3); A('uv', new Float32Array(by(r.u)), 2); A('color', new Float32Array(n.length).fill(1.3), 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(by(r.i)), 1)); return g; });
  /* dark wheel wells and tyre cores hide the cut edges */
  const D = new Merger(), T = new Merger(), dark = 0x0b0908, K = new Kit(); for (let i = 1; i < 5; i++) { const c = QUILL[i].c; D.add(cyl(.44, .44, .06, 24), dark, at(Math.sign(c[0]) * .66, c[1] + .02, c[2], 0, 0, Math.PI / 2), { metal: .6 }); } D.add(rbox(1.4, .3, 3.1, .08), dark, at(0, .56, 0), { metal: .6 }); T.add(cyl(.35, .35, .08, 28), dark, at(0, 0, 0, 0, 0, Math.PI / 2), { metal: .6 });
  K.part(k => { k.rod([0, .98, -1.2], [0, 1.24, -1.2], .08, C_.dark, .6); k.rod([0, 1.28, -.85], [0, 1.3, -1.75], .07, C_.dark, .6); k.rod([0, 1.3, -1.7], [0, 1.31, -2.15], .03, C_.chrome); k.spike([0, 1.31, -2.1], [0, 0, -1], .34, .08, C_.chrome); k.add(new THREE.TorusGeometry(.14, .05, 6, 16).rotateY(Math.PI / 2), C_.bone, at(.14, 1.24, -1.1)); });
  K.part(k => { k.rod([-.8, .6, -2.33], [.8, .6, -2.33], .06, C_.steel); for (let i = 0; i < 8; i++) k.spike([-.77 + i * .22, .6, -2.34], [(i - 3.5) * .09, .08 * (i % 2), -1], .5, .05); });
  for (const s of [-1, 1]) K.part(k => { k.rod([s * .98, .78, -.62], [s * .98, .78, .85], .04, C_.rust, .6); for (let i = 0; i < 7; i++) k.spike([s * .98, .78, -.58 + i * .23], [s, .2, 0], .38, .042); });
  const code = K.parts.map(p => { const g = p.build(); g.computeBoundingBox(); return { g, c: g.boundingBox.getCenter(new V3()), mat: GEO.mat }; });
  GEO.cars[3] = { mat, core: G[0].toNonIndexed(), extra: D.build(), tyre: T.build(), wheels: G.slice(1, 5), parts: [...G.slice(5).map((g, i) => { const c = new V3(...QUILL[i + 5].c); return { g: g.translate(c.x, c.y, c.z), c }; }), ...code], wh: QUILL.slice(1, 5).map((r, i) => [r.c[0], r.c[2], r.c[1] / .445, 1, i < 2 ? 1 : 0]) };
}
/* Material for a textured model: adds rust, dust and grime from the shared noise. */
function modelMat(o, { rust = 0, dust = .3 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o }); MATS.push(mat);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { rA: { value: SURF.rough.A }, rk: { value: new THREE.Vector2(rust, dust) } }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO,vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vQ=normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D rA;uniform vec2 rk;varying vec3 vO,vQ;float gG,gR;vec4 tr(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 w_=pow(abs(normalize(vQ)),vec3(4.));w_/=w_.x+w_.y+w_.z; float g1=tr(rA,vO*.33,w_).r,g2=tr(rA,vO*1.7+.4,w_).r; float lum=dot(diffuseColor.rgb,vec3(.33));
      gR=smoothstep(.56,.40,g1*.62+g2*.38)*rk.x*smoothstep(.02,.12,lum); float streak=smoothstep(.45,.75,texture2D(rA,vec2(vO.x+vO.z,vO.y*.12)*.9).r); diffuseColor.rgb*=mix(1.,mix(.55,1.05,streak),rk.x*.8);
      diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.15,.05,.022),vec3(.34,.14,.055),g2),gR); gG=(smoothstep(1.3,.2,vO.y)*.55+.12)*g1*1.5*rk.y; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.27,.16),clamp(gG,0.,.8));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,1.,clamp(gG+gR,0.,1.));').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-clamp(gG+gR*.8,0.,1.);');
  };
  return mat;
}
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
function modelGeo(r, gain) { const n = new Int16Array(b64(r.p)), g = new THREE.BufferGeometry(), A = (k, a, q) => g.setAttribute(k, new THREE.BufferAttribute(a, q)); A('position', Float32Array.from(n, v => v / 32767 * r.m), 3); A('normal', Float32Array.from(new Int8Array(b64(r.n)), v => v / 127), 3); if (r.u) A('uv', new Float32Array(b64(r.u)), 2); A('color', new Float32Array(n.length).fill(gain), 3); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b64(r.i)), 1)); return g; }
const kitParts = K => K.parts.map(p => { const g = p.build(); g.computeBoundingBox(); return { g, c: g.boundingBox.getCenter(new V3()), mat: GEO.mat }; });
async function modelCar(i, M, mat, gain, K, extra, tyre) { const G = M.map(r => modelGeo(r, gain)), at_ = (g, c) => ({ g: g.translate(...c), c: new V3(...c) }); GEO.cars[i] = { mat, core: G[0].toNonIndexed(), extra, tyre, wheels: G.slice(1, 5), parts: [...G.slice(5).map((g, k) => at_(g, M[k + 5].c)), ...kitParts(K)], wh: M.slice(1, 5).map((r, k) => [r.c[0], r.c[2], r.c[1] / .445, 1, k < 2 ? 1 : 0]) }; }
const carTex = (id, names) => Promise.all(names.map(n => new THREE.TextureLoader().loadAsync(`models/${id}-${n}.jpg`).then(t => { t.flipY = false; t.anisotropy = 8; if (n === 'color') t.colorSpace = THREE.SRGBColorSpace; return t; })));
const DARK = 0x0b0908, tyreCore = r => { const T = new Merger(); T.add(cyl(r * .8, r * .8, .1, 28), DARK, at(0, 0, 0, 0, 0, Math.PI / 2), { metal: .6 }); return T.build(); };
/* Fang: the dune buggy, with tusks, a skull and mines on the back */
async function loadFang() {
  const [map] = await carTex('fang', ['color']), K = new Kit(), D = new Merger(); D.add(rbox(1.15, .12, 3.2, .04), DARK, at(0, .53, -.1), { metal: .6 });
  K.part(k => { for (const s of [-1, 1]) { const t = [[.34, .62, -1.98, .11], [.56, .5, -2.4, .09], [.6, .55, -2.75, .06], [.48, .78, -3.05, .006]]; for (let i = 0; i < 3; i++) k.rod([s * t[i][0], t[i][1], t[i][2]], [s * t[i + 1][0], t[i + 1][1], t[i + 1][2]], t[i][3], C_.bone, 0, t[i + 1][3], 10); } k.rod([-.62, .58, -2.1], [.62, .58, -2.1], .06, C_.steel); k.skull(0, .82, -2.16, 1.3); });
  K.part(k => { k.box(1.0, .06, .5, C_.rust, 0, 1.46, 1.85); for (const x of [-.32, 0, .32]) { k.add(cyl(.17, .2, .16, 12), 0x2a211b, at(x, 1.57, 1.85), .6); for (let i = 0; i < 5; i++) k.spike([x + Math.cos(i * 1.26) * .12, 1.64, 1.85 + Math.sin(i * 1.26) * .12], [0, 1, 0], .16, .03); } });
  for (const s of [-1, 1]) K.part(k => { k.rod([s * .84, .58, -.7], [s * .84, .58, .75], .05, C_.steel); for (let i = 0; i < 5; i++) k.spike([s * .84, .58, -.6 + i * .3], [s, .2, 0], .42, .045); });
  await modelCar(1, FANG, modelMat({ map, roughness: .78, metalness: .18 }, { dust: .35 }), 1.25, K, D.build(), tyreCore(.55));
}
/* Hauler: the expedition truck, with a plough, wire over the glass and a flamethrower */
async function loadHauler() {
  const [map, orm, normalMap] = await carTex('hauler', ['color', 'orm', 'normal']), K = new Kit(), D = new Merger(), T = C_.dark; D.add(rbox(2.0, 2.0, 4.4, .1), DARK, at(0, 2.16, .32), { metal: .6 }); D.add(rbox(1.3, .5, 4.9, .08), DARK, at(0, 1.05, .1), { metal: .6 });
  K.part(k => { for (const s of [-1, 1]) { k.box(1.5, .95, .09, C_.steel, s * .66, .78, -3.1, -.22, -s * .4, 0, 1); k.box(1.5, .12, .12, 0xc79a18, s * .66, 1.22, -3.0, -.22, -s * .4); for (let i = 0; i < 5; i++) k.spike([s * (.12 + i * .28), .42, -3.4 + i * .12], [s * .3, -.05, -1], .5, .075); k.rod([s * .5, .9, -2.4], [s * .5, .8, -3.1], .08, T, .6); } });
  K.part(k => { for (let i = 0; i < 9; i++) k.rod([-1.0 + i * .25, 2.26, -2.3], [-1.0 + i * .25, 3.1, -1.72], .022, C_.steel); for (const y of [2.26, 2.68, 3.1]) k.rod([-1.08, y, -2.3 + (y - 2.26) * .69], [1.08, y, -2.3 + (y - 2.26) * .69], .035, T, .6); });
  for (const s of [-1, 1]) K.part(k => { k.box(.07, .75, 2.5, C_.rust, s * 1.27, 1.78, .75, 0, 0, 0); k.box(.09, .22, 2.55, 0x5d5a55, s * 1.29, 1.42, .75, 0, 0, 0, 1); for (let i = 0; i < 8; i++) k.spike([s * 1.3, 1.85, -.35 + i * .31], [s, .1, 0], .42, .06); });
  K.part(k => { k.rod([0, 1.45, -2.5], [0, 1.4, -3.2], .1, T, .6); k.add(cyl(.17, .12, .3, 14), C_.steel, at(0, 1.4, -3.3, Math.PI / 2), 1); for (const s of [-1, 1]) k.rod([s * .25, 1.35, -2.5], [s * .08, 1.38, -3.15], .035, 0xb02812, 0); k.skull(0, 1.98, -2.52, 1.7); });
  for (const s of [-1, 1]) K.part(k => { k.rod([s * 1.0, 2.6, 2.62], [s * 1.0, 4.1, 2.75], .11, C_.chrome, 1, .11, 12); k.rod([s * 1.0, 4.1, 2.75], [s * 1.06, 4.4, 2.95], .13, C_.chrome, 1, .13, 12); });
  await modelCar(2, HAULER, modelMat({ map, normalMap, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: .7 }, { rust: .9, dust: .55 }), .95, K, D.build(), tyreCore(.6));
}
/* Scout: the light 4x4, painted here like the built-on armour, with a gun on the back */
function loadScout() {
  const PAINT = [[0x7d8650, 0], [0x5a5a56, 1], [C_.rubber, .6], [0x6d6242, 0], [0x3b3324, 0], [0xf3dfae, 1], [C_.glass, .95], [0x7a2414, 0], [0xc8160a, 0]], put = (M, r) => { for (const q of r.g) M.add(modelGeo(q, 1).toNonIndexed(), PAINT[q.k][0], null, { metal: PAINT[q.k][1] }); return M; }, K = new Kit(), T = C_.dark, core = new Kit(), P = SCOUT; put(core.core, P[0]); core.cur = core.core; core.driver(-.42, 1.02, .1, 0x4d3a20);
  K.part(k => { k.rod([0, 1.15, 1.0], [0, 1.95, 1.0], .07, T, .6); k.box(.42, .26, .62, 0x33312c, 0, 2.02, .95, 0, 0, 0, 1); for (const s of [-1, 1]) { k.rod([s * .11, 2.05, .75], [s * .11, 2.07, -.55], .05, C_.steel, 1, .045, 10); k.rod([s * .11, 2.07, -.5], [s * .11, 2.07, -.72], .075, T, .6, .075, 10); k.box(.42, .62, .05, 0x5b4a30, s * .34, 2.08, .52, -.15, s * .3, 0, 0); } k.box(.26, .3, .3, 0x7d8650, .36, 1.98, 1.0); });
  K.part(k => { k.rod([-1.02, .62, -2.42], [1.02, .62, -2.42], .07, C_.steel); k.rod([-.7, .98, -2.38], [.7, .98, -2.38], .05, C_.steel); for (const s of [-1, 1]) k.rod([s * .6, .62, -2.42], [s * .6, .98, -2.38], .045, C_.steel); for (let i = 0; i < 9; i++) k.spike([-.96 + i * .24, .62, -2.45], [(i - 4) * .08, .06, -1], .46, .05); });
  for (const s of [-1, 1]) K.part(k => { k.box(.05, .5, 1.55, C_.rust, s * .97, .98, .05, 0, 0, s * .06); k.box(.06, .14, 1.6, 0x5d5a55, s * .99, .82, .05, 0, 0, 0, 1); for (let i = 0; i < 5; i++) k.spike([s * 1.0, 1.02, -.55 + i * .3], [s, .15, 0], .34, .04); });
  K.part(k => { const a = [[-.78, 1.3, -.7], [-.72, 1.95, -.5], [.72, 1.95, -.5], [.78, 1.3, -.7]]; for (let i = 0; i < 3; i++) k.rod(a[i], a[i + 1], .05, 0x2c2a26, .6); for (const x of [-.45, -.15, .15, .45]) { k.add(cyl(.12, .1, .12, 12), T, at(x, 2.06, -.52, Math.PI / 2), .6); k.add(cyl(.1, .1, .03, 12), 0xf6e2b4, at(x, 2.06, -.59, Math.PI / 2), 1); } });
  const D = new Merger(); D.add(rbox(1.2, .2, 3.6, .05), DARK, at(0, .62, 0), { metal: .6 });
  GEO.cars[4] = { core: tessellate(core.core, .5).build(), extra: D.build(), wheels: P.slice(1, 5).map(r => put(new Merger(), r).build()), parts: [...P.slice(5).map(r => ({ g: put(new Merger(), r).build().translate(...r.c), c: new V3(...r.c) })), ...kitParts(K)], wh: P.slice(1, 5).map((r, i) => [r.c[0], r.c[2], r.c[1] / .445, 1, i < 2 ? 1 : 0]) };
}
/* The same paint with road dirt over it that builds up while this car drives: dust when dry, dark mud when wet */
function dirty(base, u) {
  const m = base.clone(); MATS.push(m); m.customProgramCacheKey = () => base.customProgramCacheKey() + 'dirt' + (base.map ? 'm' : '') + (base.normalMap ? 'n' : '');
  m.onBeforeCompile = (sh, r) => {
    base.onBeforeCompile(sh, r); Object.assign(sh.uniforms, u, { dN: { value: SURF.rough.A } });
    sh.vertexShader = 'varying vec3 dP,dO;uniform vec3 dC;uniform vec4 dQ;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ndO=position; {vec3 v_=(modelMatrix*vec4(position,1.)).xyz-dC; vec4 q_i=vec4(-dQ.xyz,dQ.w); dP=v_+2.*cross(q_i.xyz,cross(q_i.xyz,v_)+q_i.w*v_);}');
    sh.fragmentShader = 'varying vec3 dP,dO;uniform vec2 dA_;uniform sampler2D dN;\n' + sh.fragmentShader.replace('#include <lights_physical_fragment>', `{ vec2 e_=vec2(dO.x+dO.z,dO.y+dO.x*.37); float n1=texture2D(dN,e_*.55+.13).r, n2=texture2D(dN,e_*2.6).r, low=smoothstep(1.55,.25,dP.y), aft=smoothstep(.6,2.3,dP.z);
        float k_=dA_.x*(low*1.25+aft*.55+.26); k_=clamp(smoothstep(.95-k_,1.5-k_,n1*.75+n2*.45)*(.35+k_*.6),0.,.92);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.40,.275,.175),vec3(.085,.058,.038),dA_.y)*(.72+n2*.5),k_); roughnessFactor=mix(roughnessFactor,mix(1.,.62,dA_.y),k_); metalnessFactor*=1.-k_; }
      #include <lights_physical_fragment>`);
  };
  return m;
}
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
class CarMesh {
  constructor(i) {
    const S = this.src = GEO.cars[i], u = this.dirt = { dC: { value: new V3() }, dQ: { value: new Q4() }, dA_: { value: new THREE.Vector2() } }, own = new Map(), D = m => { if (!own.has(m)) own.set(m, dirty(m, u)); return own.get(m); }; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.geo = S.core.clone(); this.core = new THREE.Mesh(this.geo, D(S.mat || GEO.mat)); if (S.extra) this.body.add(new THREE.Mesh(S.extra, D(GEO.mat))); this.core.castShadow = this.core.receiveShadow = true; this.core.frustumCulled = false; this.body.add(this.core);
    this.parts = S.parts.map(p => { const g = p.g.clone(); g.translate(-p.c.x, -p.c.y, -p.c.z); const m = new THREE.Mesh(g, D(p.mat || S.mat || GEO.mat)); m.castShadow = true; m.home = p.c; return m; });
    this.wh = S.wh.map(([x, z, r, w, f], k) => { const s = new THREE.Group(), m = new THREE.Mesh(S.wheels[k], D(S.mat || GEO.mat)); if (S.tyre) m.add(new THREE.Mesh(S.tyre, D(GEO.mat))); m.castShadow = true; s.add(m); s.home = [x, r * .445, z]; return { s, m, f, r: r * .445 }; });
    this.reset();
  }
  reset() { this.geo.attributes.position.copy(this.src.core.attributes.position).needsUpdate = true; this.geo.attributes.color.copy(this.src.core.attributes.color).needsUpdate = true; this.geo.attributes.normal.copy(this.src.core.attributes.normal).needsUpdate = true; for (const p of this.parts) { this.body.add(p); p.position.copy(p.home); p.quaternion.identity(); p.on = true; p.scale.setScalar(1); } for (const w of this.wh) { this.root.add(w.s); w.s.position.set(...w.s.home); w.s.rotation.set(0, 0, 0); w.on = true; } }
  /* push metal in around a point (car space) */
  dent(x, y, z, dx, dz, depth, R = 1.25) {
    const P = this.geo.attributes.position, O = this.src.core.attributes.position, C = this.geo.attributes.color, a = P.array, o = O.array, c = C.array, N = this.geo.attributes.normal, nn = N.array, hit = new Set();
    for (let i = 0; i < a.length; i += 3) { const q = Math.hypot(a[i] - x, (a[i + 1] - y) * .8, a[i + 2] - z); if (q > R) continue; const k = 1 - q / R, n = .55 + .9 * Math.abs(noise(o[i] * 2.3 + 7, o[i + 1] * 2.3, o[i + 2] * 2.3)), f = depth * k * k * (1 + k) * n;
      let X = a[i] + dx * f, Y = a[i + 1] - f * .22, Z = a[i + 2] + dz * f; const ex = X - o[i], ey = Y - o[i + 1], ez = Z - o[i + 2], L = Math.hypot(ex, ey, ez); if (L > .6) { const s = .6 / L; X = o[i] + ex * s; Y = o[i + 1] + ey * s; Z = o[i + 2] + ez * s; } a[i] = X; a[i + 1] = Math.max(.25, Y); a[i + 2] = Z; hit.add(i / 9 | 0); const m = 1 - k * .22; c[i] *= m; c[i + 1] *= m; c[i + 2] *= m; }
    /* bent faces get new normals, so the light shows the damage */
    for (const f of hit) { const i = f * 9, ax = a[i + 3] - a[i], ay = a[i + 4] - a[i + 1], az = a[i + 5] - a[i + 2], bx_ = a[i + 6] - a[i], by = a[i + 7] - a[i + 1], bz = a[i + 8] - a[i + 2], X = ay * bz - az * by, Y = az * bx_ - ax * bz, Z = ax * by - ay * bx_, l = Math.hypot(X, Y, Z); if (l > 1e-9) for (let k = 0; k < 9; k += 3) { nn[i + k] = X / l; nn[i + k + 1] = Y / l; nn[i + k + 2] = Z / l; } }
    P.needsUpdate = C.needsUpdate = N.needsUpdate = true;
  }
  burn() { const c = this.geo.attributes.color; for (let i = 0; i < c.array.length; i++) c.array[i] *= .16; c.needsUpdate = true; }
}
