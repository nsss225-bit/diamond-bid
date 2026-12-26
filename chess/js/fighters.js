// The 3D fighters: loading them, and making one strike another. Used by the duel scene (duel3d.js) and the 3D board (board3d.js).
// The figures come from blender/build_set.py.
// The beats are those of blender/strike.py, in frames at 24 a second: wind-up 10, clash 18, hit-stop to 22, settle 42.
// On the clash the struck piece turns into toy bricks in its own shape and colours, which then scatter over the floor.
export const FPS = 24, HIT = 18;
const CELL = .165, FLOOR = -.17, G = 11;
const NAME = { k: "king", q: "queen", b: "bishop", n: "knight", r: "rook", p: "pawn" };
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
const rad = Math.PI / 180;
const file = k => new URL(`../models/${k[0] === "w" ? "white" : "dark"}_${NAME[k[1]]}.json`, import.meta.url).href;
export let T; // three.js, once it is loaded
let kitP = null, K = null;

// Joint angles in degrees, by beat: [ready, wound up, clash, after]. Minus swings an arm forward and up; w tips the weapon.
const SWING = {
  slash: { ArmR: [-25, -165, -62, -48], ForeR: [-45, -45, -12, -30], Weapon: [40, 15, 88, 60], Torso: [0, -10, 16, 4], twist: [0, -30, 26, 6], ArmL: [-10, -35, 40, 10], ForeL: [-35, -50, -30, -35] },
  thrust: { ArmR: [10, 48, -78, -40], ForeR: [-60, -105, -6, -40], Weapon: [50, 57, 86, 80], Torso: [0, -6, 18, 4], twist: [0, -34, 30, 6], ArmL: [-20, -50, 30, -10], ForeL: [-50, -40, -40, -40] },
  charge: { ArmR: [-8, 25, -42, -20], ForeR: [-40, -60, -14, -30], Weapon: [30, 28, 58, 40], Torso: [0, -12, 20, 4], twist: [0, -12, 14, 2], ArmL: [-35, -45, -30, -35], ForeL: [-45, -50, -50, -45] },
  cast: { ArmR: [-20, -130, -80, -45], ForeR: [-40, -30, -6, -30], Weapon: [20, 60, 86, 40], Torso: [0, -12, 12, 2], twist: [0, -20, 22, 4], ArmL: [-10, -60, 35, 5], ForeL: [-30, -60, -20, -30] },
  pray: { ArmR: [-20, -45, -140, -60], ForeR: [-45, -70, -20, -40], Weapon: [25, 30, 70, 40], Torso: [0, 12, -10, 2], twist: [0, 0, 8, 0], ArmL: [-10, -45, -120, -20], ForeL: [-30, -90, -25, -40] },
  smash: { ArmR: [5, -170, -52, -15], ForeR: [-35, -40, -8, -30], Weapon: [0, 0, 0, 0], Torso: [0, -16, 30, 6], twist: [0, 0, 0, 0], ArmL: [5, -170, -52, -15], ForeL: [-35, -40, -8, -30] },
};
// reach: how close to the victim the taker stops.
export const STYLE = {
  k: ["slash", 1.75, "arc"], p: ["slash", 1.35, "arc"], P: ["thrust", 1.45, "arc"], n: ["charge", 2.0, "arc"],
  q: ["cast", 2.7, "beam"], b: ["pray", 2.7, "pillar"], r: ["smash", 1.7, "quake"],
};

export const clamp = x => Math.max(0, Math.min(1, x)), mix = (a, b, t) => a + (b - a) * t;
export const ease = t => t * t * (3 - 2 * t), quick = t => 1 - (1 - t) ** 3, slam = t => t ** 3;
// Value at frame f of [[frame, value, easing into it], …].
export function track(f, keys) {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (f <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, e = ease] = keys[i];
    return mix(x, y, e((f - a) / (b - a)));
  }
  return keys.at(-1)[1];
}

// three.js, the materials and the shapes, made once.
export const kit = () => kitP ||= (async () => {
  T = await import("../lib/three/three.module.min.js");
  const ramp = new T.DataTexture(new Uint8Array([70, 150, 255, 255]), 4, 1, T.RedFormat); ramp.needsUpdate = true;
  // The ink: every mesh again, inside out, a little fatter and set back so it stays behind thin plates.
  const ink = w => new T.ShaderMaterial({ side: T.BackSide, uniforms: { w: { value: w } },
    vertexShader: `uniform float w; void main(){ vec4 q = vec4(position, 1.); vec3 n = normal;
#ifdef USE_INSTANCING
q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
#endif
vec4 p = modelViewMatrix * q; p.xyz += normalize(normalMatrix * n) * w; p.z -= .05; gl_Position = projectionMatrix * p; }`,
    fragmentShader: "void main(){ gl_FragColor = vec4(.075, .055, .11, 1.); }" });
  const glow = c => new T.MeshBasicMaterial({ color: c, transparent: true, side: T.DoubleSide, depthWrite: false });
  return K = { ramp, ink, thin: ink(.016), bold: ink(.026), toon: new Map(),
    FX: { w: [glow(0xffe08a), glow(0xffffff)], b: [glow(0x9a4dff), glow(0xf0dcff)] },
    shade: new T.MeshBasicMaterial({ color: 0x1b1430, transparent: true, opacity: .28, depthWrite: false }) };
})();
export function lights(scene, dim = 1) {
  const sun = new T.DirectionalLight(0xfff1dc, 1.9 * dim), rim = new T.DirectionalLight(0xbfa8ff, 1.6); sun.position.set(-3, 6, 7); rim.position.set(4, 3, -5);
  scene.add(sun, rim, new T.HemisphereLight(0xffffff, 0x8a86a8, 1.15 * dim));
}
// On the board the white side is seen from behind, where white robes on white armour would blur together: they turn blue.
const convert = (m, field) => {
  const key = m.name + field, side = m.double ? T.DoubleSide : T.FrontSide, c = field && m.name === "White_Cloth" ? [.36, .45, .72] : m.color;
  if (!K.toon.has(key)) K.toon.set(key, m.name.endsWith("_FX") || m.name === "Dark_Violet" ? new T.MeshBasicMaterial({ color: m.name === "White_FX" ? 0xfff0b8 : 0xb067ff, side: T.DoubleSide })
    : new T.MeshToonMaterial({ color: new T.Color(...c), gradientMap: K.ramp, emissive: new T.Color(...m.glow), emissiveIntensity: .8, side }));
  return K.toon.get(key);
};
// A figure from its file: joints as groups, each with its meshes. solid is all of it but the strike arc.
function build(d, field) {
  const joints = {}, solid = [], root = new T.Group(), all = d.joints.map(j => { const g = joints[j.name] = new T.Group(); g.position.set(...j.at); return g; });
  d.joints.forEach((j, i) => (j.parent < 0 ? root : all[j.parent]).add(all[i]));
  for (const m of d.meshes) {
    const g = new T.BufferGeometry(), at = (a, k) => new T.BufferAttribute(Float32Array.from(a, v => v / k), 3); g.setAttribute("position", at(m.pos, 1000)); g.setAttribute("normal", at(m.nor, 99)); g.setIndex(m.idx);
    const o = new T.Mesh(g, convert(d.materials[m.material], field)); all[m.joint].add(o); if (d.joints[m.joint].name !== "StrikeArc") solid.push(o);
  }
  return { root, joints, solid };
}
// Loads every fighter into parent, two at a time so the page stays smooth. field: they are for the 3D board. each(key, figure) is called as they arrive.
export async function loadFigures(parent, field, each) {
  const queue = ["wp", "bp", "wn", "bn", "wb", "bb", "wq", "bq", "wr", "br", "wk", "bk"], ink = field ? K.bold : K.thin;
  await Promise.all([0, 1].map(async () => {
    for (let k; (k = queue.shift());) {
      const res = await fetch(file(k)); if (!res.ok) throw new Error("no figure " + k);
      const { root, joints, solid } = build(await res.json(), field);
      const lean = new T.Group(), top = new T.Group(); lean.add(root); top.add(lean); top.visible = false;
      const fig = { top, lean, joints, solid }; fig.bricks = split(fig, solid);
      for (const o of solid) o.add(new T.Mesh(o.geometry, ink));
      parent.add(top); each(k, fig);
    }
  }));
}
// The figure at ease, as one mesh with its colours baked in.
export function statue(k, fig) {
  rest(fig); const J = fig.joints, turn = (n, x, y = 0, z = 0) => { if (J[n]) J[n].rotation.set(x * rad, y * rad, z * rad); };
  if (k[1] !== "r") { turn("ArmR", -14); turn("ForeR", -52); turn("Weapon", -22); turn("ArmL", -8); turn("ForeL", -28); }
  turn("WingR", 0, -52, -28); turn("WingL", 0, 52, 28);
  fig.top.position.set(0, 0, 0); fig.top.rotation.set(0, 0, 0); fig.lean.rotation.set(0, 0, 0); fig.lean.scale.set(1, 1, 1); fig.top.updateMatrixWorld(true);
  const inv = fig.top.matrixWorld.clone().invert(), M = new T.Matrix4(), N = new T.Matrix3(), v = new T.Vector3(), pos = [], nor = [], col = [], idx = [];
  for (const o of fig.solid) {
    M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M); const g = o.geometry, at = pos.length / 3, c = o.material.color;
    for (let i = 0; i < g.attributes.position.count; i++) { v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(N).normalize(); nor.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < g.index.count; i++) idx.push(at + g.index.getX(i));
  }
  const g = new T.BufferGeometry(); for (const [n, a] of [["position", pos], ["normal", nor], ["color", col]]) g.setAttribute(n, new T.Float32BufferAttribute(a, 3)); g.setIndex(idx); g.computeBoundingBox(); return g;
}
// A brick n studs long.
function brick(n) {
  const pos = [], nor = [], add = (g, x, y) => { g = g.toNonIndexed(); g.translate(x, y, 0); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); };
  add(new T.BoxGeometry(CELL * n * .97, CELL * .97, CELL * .97), 0, 0);
  for (let i = 0; i < n; i++) add(new T.CylinderGeometry(CELL * .29, CELL * .29, CELL * .24, 9), (i - (n - 1) / 2) * CELL, CELL * .6);
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); return g;
}
// Builds a figure out of bricks: samples its surface on a grid, takes each cell's commonest colour and joins like neighbours in twos.
function split(fig, meshes) {
  brace(fig, 0); fig.top.updateMatrixWorld(true);
  const cells = new Map(), P = [0, 1, 2].map(() => new T.Vector3()), q = new T.Vector3(), e = new T.Vector3(), g = new T.Vector3();
  for (const o of meshes) {
    const at = o.geometry.attributes.position, ix = o.geometry.index, c = o.material.color.getHex();
    for (let i = 0; i < ix.count; i += 3) {
      P.forEach((p, k) => p.fromBufferAttribute(at, ix.getX(i + k)).applyMatrix4(o.matrixWorld));
      const area = e.subVectors(P[1], P[0]).cross(g.subVectors(P[2], P[0])).length() / 2, n = Math.max(1, Math.min(60, Math.ceil(area / (CELL * CELL * .15))));
      for (let s = 0; s < n; s++) {
        let u = (s + .5) / n, v = (s * .618 + .31) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; }
        q.copy(P[0]).addScaledVector(e.subVectors(P[1], P[0]), u).addScaledVector(g.subVectors(P[2], P[0]), v).divideScalar(CELL);
        const key = [Math.round(q.x), Math.round(q.y), Math.round(q.z)].join(), t = cells.get(key) || cells.set(key, new Map()).get(key); t.set(c, (t.get(c) || 0) + area / n);
      }
    }
  }
  const hue = new Map([...cells].map(([k, t]) => [k, [...t].sort((a, b) => b[1] - a[1])[0][0]])), out = [];
  for (const [k, c] of hue) {
    if (c === null) continue; const [x, y, z] = k.split(",").map(Number), side = y & 1, mate = side ? `${x + 1},${y},${z}` : `${x},${y},${z + 1}`, two = hue.get(mate) === c;
    hue.set(k, null); if (two) hue.set(mate, null);
    out.push({ n: two ? 1 : 0, side, c: new T.Color(c), p: new T.Vector3(x + (two && side ? .5 : 0), y, z + (two && !side ? .5 : 0)).multiplyScalar(CELL) });
  }
  return out;
}
function star() {
  const s = new T.Shape(); for (let i = 0; i < 20; i++) { const r = i % 2 ? .42 : i % 4 ? .8 : 1.1, a = i / 20 * Math.PI * 2; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
  return new T.ShapeGeometry(s);
}

// Where every brick is at frame f: still in the piece's shape, then thrown, bouncing once and lying flat.
function scatter(f, v, there, d, deg, fade, bricks) {
  const on = f >= HIT, count = [0, 0]; for (const b of bricks) b.visible = on; if (!on) return;
  const M = new T.Matrix4(), p = new T.Vector3(), q = new T.Quaternion(), r = new T.Quaternion(), E = new T.Euler(), big = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0), yaw = -d * deg * rad;
  const rnd = (i, k) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  v.bricks.forEach((b, i) => {
    p.copy(b.p).applyAxisAngle(up, yaw); const [a, c, e, g] = [0, 1, 2, 3].map(k => rnd(i + 1, k));
    // The blow lands on the near side at chest height; what is further away leaves later.
    const hx = p.x + d * .5, hy = p.y - .95, hz = p.z - .2, far = Math.hypot(hx, hy, hz) || 1, t = (f - HIT - 1.5 - far * 1.7) / FPS;
    q.setFromAxisAngle(up, yaw + (b.side ? 0 : Math.PI / 2)); p.x += there;
    if (t > 0) {
      const vx = d * (.3 + 3 * a * a) + hx / far * 1.5 + (c - .5) * 1.6, vy = 1.2 + 3.2 * e + hy / far * 1.4, vz = hz / far * 1.5 + (g - .35) * 2.2, low = FLOOR + CELL / 2, h = Math.max(0, p.y - low);
      const t1 = (vy + Math.sqrt(vy * vy + 2 * G * h)) / G, v2 = (G * t1 - vy) * .34, t2 = 2 * v2 / G, s = t - t1, go = s < 0 ? t : t1 + .45 * Math.min(s, t2) + (s > t2 ? .06 * (1 - Math.exp(-(s - t2) * 9)) : 0);
      p.x += vx * go; p.z += vz * go; p.y = s < 0 ? p.y + vy * t - G * t * t / 2 : s < t2 ? low + v2 * s - G * s * s / 2 : low;
      const turn = clamp(t / (t1 + t2)), k = n => Math.round(n * 6 - 3) * Math.PI / 2; r.setFromEuler(E.set(k(a) * turn, (e - .5) * 5 * turn, k(g) * turn)); q.premultiply(r);
    }
    if (fade) big.setScalar(1 - ease(clamp((f - fade - a * 5) / 5)) * .999);
    const o = bricks[b.n], n = count[b.n]++; o.setMatrixAt(n, M.compose(p, q, big)); o.setColorAt(n, b.c);
  });
  bricks.forEach((o, i) => { o.count = o.children[0].count = count[i]; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; });
}
// The stage for a strike: flashes, bricks and shadows, all inside this.group.
export class Arena {
  constructor(parent) {
    const G = this.group = new T.Group(); parent.add(G);
    const mk = (g, m) => { const o = new T.Mesh(g, m); o.visible = false; G.add(o); return o; }, [c1, c2] = K.FX.w, cyl = new T.CylinderGeometry(1, 1, 1, 24, 1, true);
    this.fx = { beam: mk(cyl, c1), core: mk(cyl, c2), quake: mk(new T.RingGeometry(.8, 1, 40), c1), burst: mk(star(), c2), burst2: mk(star(), c1) };
    this.shadows = [0, 1].map(() => { const o = mk(new T.CircleGeometry(.85, 32), K.shade); o.rotation.x = -Math.PI / 2; o.position.y = -.16; return o; });
    // One mesh per brick size, big enough for the largest piece; each has its ink.
    const plastic = new T.MeshToonMaterial({ gradientMap: K.ramp });
    this.bricks = [1, 2].map(n => {
      const o = new T.InstancedMesh(brick(n), plastic, 900), k = new T.InstancedMesh(o.geometry, K.thin, 900); k.instanceMatrix = o.instanceMatrix;
      o.setColorAt(0, new T.Color()); o.frustumCulled = k.frustumCulled = o.visible = false; o.add(k); G.add(o); return o;
    });
  }
  hide() { for (const o of [...Object.values(this.fx), ...this.shadows, ...this.bricks]) o.visible = false; }
  // Puts everything where it belongs at frame f. a strikes v along the x axis, towards d. Of o:
  // path and vpath are where each stands by frame, there is where the blow lands, clash where the taker stops,
  // cam a camera the flash should face, yaw how far each is turned to the other, fade the frame the bricks start to vanish.
  pose(f, a, v, m, { d, path, vpath, there, clash, yaw, fade = 0, cam = null }) {
    const { fx, shadows, bricks } = this, FX = K.FX;
    const [swing, , effect] = styleOf(m), S = SWING[swing];
    const bounce = m.piece === "n" || m.piece === "r" ? .75 : .18;
    const set = (g, x, y, lean, yaw, sc) => { g.top.position.set(x, y, 0); g.top.rotation.y = yaw; g.lean.rotation.x = lean * rad; g.lean.scale.set(...sc); };
    // The taker.
    const x = track(f, path);
    const y = track(f, [[10, 0], [14, bounce, quick], [HIT, 0, slam]]);
    const sq = i => track(f, [[0, 1], [10, [1.08, .88, 1.08][i]], [HIT, [.92, .96, 1.18][i], slam], [22, 1]]);
    set(a, x, y, track(f, [[4, 0], [10, -10], [HIT, 13, slam], [22, 13], [30, 4], [42, 0]]), d * yaw[0] * rad, [sq(0), sq(1), sq(2)]);
    const beat = k => track(f, [[3, S[k][0]], [10, S[k][1]], [14, S[k][1]], [HIT, S[k][2], slam], [23, S[k][2]], [34, S[k][3]]]) * rad;
    rest(a);
    for (const k of ["ArmR", "ForeR", "Weapon", "ArmL", "ForeL", "Torso"]) if (a.joints[k]) a.joints[k].rotation.x = beat(k);
    a.joints.Torso.rotation.y = beat("twist"); a.joints.Head.rotation.y = -beat("twist") * .8;
    if (m.piece === "n") {
      const rear = track(f, [[3, 0], [10, -24], [HIT, 6, slam], [30, 0]]) * rad, g = f < 22 ? Math.sin(f * 1.1) : 0;
      a.joints.Mount.rotation.x = rear; a.joints.Neck.rotation.x = -rear * .6;
      for (const [k, s] of [["HoofFR", 1], ["HoofFL", -1], ["HoofBR", -1], ["HoofBL", 1]]) a.joints[k].rotation.x = (s * g * 28 + (k[4] === "F" && f > 5 && f < HIT ? -35 : 0)) * rad;
      for (const [k, s] of [["WingR", 1], ["WingL", -1]]) if (a.joints[k]) a.joints[k].rotation.z = s * (Math.sin(f * .55) * 26 - 8) * rad;
    } else if (a.joints.LegR) { const st = track(f, [[6, 0], [10, -10], [HIT, 26, slam], [23, 26], [34, 0]]) * rad; a.joints.LegR.rotation.x = st; a.joints.LegL.rotation.x = -st; }
    // The taken: slides in, braces, and is bricks from the clash on.
    set(v, track(f, vpath), 0, 0, -d * yaw[1] * rad, [1, 1, 1]); v.top.visible = f < HIT;
    brace(v, track(f, [[5, 0], [12, 1]])); scatter(f, v, there, d, yaw[1], fade, bricks);
    const vs = track(f, [[21, 1], [27, 0]]);
    [a, v].forEach((g, i) => { shadows[i].visible = true; shadows[i].position.x = g.top.position.x; shadows[i].scale.setScalar((1 - g.top.position.y * .3) * (i ? vs : 1)); });

    // The blow.
    const [c1, c2] = FX[m.color], show = (o, on, mt) => { o.visible = on; if (mt) o.material = mt; return on; };
    const arc = a.joints.StrikeArc; arc.scale.setScalar(.001);
    if (effect === "arc") { const s = track(f, [[16, .001], [HIT + 1, 1.65, quick], [25, 2.1], [27, .001]]); arc.scale.set(s, s, s); arc.rotation.x = track(f, [[16, -60], [21, 25, quick]]) * rad; }
    const cy = .95, thick = track(f, [[15, 0], [HIT, 1, quick], [24, .85], [28, 0]]);
    for (const [o, k, mt] of [[fx.beam, 1, c1], [fx.core, .55, c2]]) {
      if (!show(o, thick > .01 && (effect === "beam" || effect === "pillar"), mt)) continue;
      o.renderOrder = k < 1 ? 3 : 2;
      if (effect === "beam") { const from = clash + d * 1.25, to = mix(from, there + d * .2, clamp((f - 15) / 3)); o.rotation.z = Math.PI / 2; o.position.set((from + to) / 2, 1.2, .35); o.scale.set(.2 * k * thick, Math.max(.01, Math.abs(to - from)), .2 * k * thick); }
      else { o.rotation.z = 0; const h = 5 * clamp((f - 14) / 4); o.position.set(there, 4.8 - h / 2, 0); o.scale.set(.72 * k * thick, Math.max(.01, h), .72 * k * thick); }
    }
    c1.opacity = .8; c2.opacity = .92;
    const qk = (f - HIT) / 9; if (show(fx.quake, effect === "quake" && qk > 0 && qk < 1, c1)) { fx.quake.rotation.x = -Math.PI / 2; fx.quake.position.set(there - d * .5, -.1, 0); fx.quake.scale.setScalar(.4 + quick(qk) * 2.6); }
    const b = track(f, [[HIT - .5, 0], [HIT + 1, 1, quick], [22, .85], [25, 0]]);
    if (show(fx.burst, b > .01, c2)) { fx.burst.position.set(there - d * .35, cy, 1.25); fx.burst.scale.setScalar(b * .5); fx.burst.rotation.set(0, 0, f * .06); }
    if (show(fx.burst2, b > .01, c1)) { fx.burst2.position.set(there - d * .35, cy, 1.2); fx.burst2.scale.setScalar(b * .74); fx.burst2.rotation.set(0, 0, -f * .06); }
    if (cam && b > .01) { // the flash faces the camera, in front of the struck piece
      const G = this.group; G.updateMatrixWorld(); const q = G.quaternion.clone().invert().multiply(cam.quaternion), at = new T.Vector3(there - d * .35, cy, 0), to = G.worldToLocal(cam.position.clone()).sub(at).normalize();
      for (const [o, k] of [[fx.burst, 1.25], [fx.burst2, 1.2]]) { const z = o.rotation.z; o.position.copy(at).addScaledVector(to, k); o.quaternion.copy(q); o.rotateZ(z); }
    }
    fx.burst.renderOrder = 5; fx.burst2.renderOrder = 4;
  }
}
export const styleOf = m => STYLE[m.piece === "p" && m.color === "b" ? "P" : m.piece];
// Guard up; t adds the last of the flinch, which the bricks leave out.
function brace(g, t) {
  rest(g); for (const [k, r] of [["ArmR", -20], ["ArmL", -24], ["ForeR", -40], ["ForeL", -40], ["Weapon", 50]]) if (g.joints[k]) g.joints[k].rotation.x = r * rad;
  g.joints.Head.rotation.x = Math.sin(t * Math.PI) * -.12;
}
function rest(g) { for (const k in g.joints) if (k !== "StrikeArc") g.joints[k].rotation.set(0, 0, 0); g.joints.StrikeArc.scale.setScalar(.001); }

