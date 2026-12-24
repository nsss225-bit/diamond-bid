'use strict';
/* The island of sand: height field, mesas, villages, oasis, plants, and everything bodies and bullets collide with. */
const SIZE = 1000, GN = 257, CELL = SIZE / (GN - 1), HALF = SIZE / 2, PLAY = 420;
const LAKE = { x: -20, z: 50, r: 52 };
const PLACES = [
  { n: 'القرية القديمة', x: 180, z: -120, r: 52, y: 9 }, { n: 'الحصن', x: -200, z: -180, r: 46, y: 15 }, { n: 'السوق', x: 190, z: 200, r: 50, y: 7 },
  { n: 'المزرعة', x: -240, z: 170, r: 42, y: 8 }, { n: 'المخيم', x: 0, z: -270, r: 40, y: 11 }, { n: 'الواحة', x: 58, z: 62, r: 24, y: 3.2 }, { n: 'المحطة', x: -290, z: -10, r: 30, y: 10 }, { n: 'الكسارة', x: 300, z: 30, r: 30, y: 10 },
];
const ROADS = [[0, 5], [5, 2], [0, 7], [7, 2], [0, 4], [4, 1], [1, 6], [6, 3], [3, 5]].map(([a, b]) => [PLACES[a], PLACES[b]]);
const HGT = new Float32Array(GN * GN);

function lakeD(x, z) { const a = Math.atan2(z - LAKE.z, x - LAKE.x); return Math.hypot(x - LAKE.x, z - LAKE.z) / (LAKE.r * (1 + .22 * Math.sin(a * 2 + 1) + .1 * Math.sin(a * 5))); }
function rawH(x, z) {
  const d = Math.hypot(x, z);
  let h = 8.5 + fbm(x * .0052 + 3, z * .0052 + 8, 0, 4) * 17 + (1 - Math.abs(noise(x * .013 + fbm(x * .01, z * .01) * 2, z * .013, 4)) * 2) * 2.6 + noise(x * .06, z * .06, 9) * .5;
  h = Math.max(h, 2.2 + noise(x * .03, z * .03, 5) * .5);
  h += sstep(380, 470, d) * 26;
  const L = lakeD(x, z); h = lerp(-3.4 + L * L * 2.6, lerp(1.9, h, sstep(1.25, 2.3, L)), sstep(.72, 1.32, L));
  for (const p of PLACES) { const q = Math.hypot(x - p.x, z - p.z); if (q < p.r * 1.9) h = lerp(p.y, h, sstep(p.r, p.r * 1.9, q)); }
  return h;
}
/* Signed distance to the nearest dirt road. */
function roadD(x, z) {
  let best = 99;
  for (const [a, b] of ROADS) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), t = ((x - a.x) * dx + (z - a.z) * dz) / (L * L); if (t < 0 || t > 1) continue;
    const s = ((x - a.x) * dz - (z - a.z) * dx) / L + Math.sin(t * Math.PI * 3 + a.x) * 11 * Math.sin(t * Math.PI); if (Math.abs(s) < Math.abs(best)) best = s;
  }
  return best;
}
function getH(x, z) {
  const u = clamp((x + HALF) / CELL, 0, GN - 1.001), v = clamp((z + HALF) / CELL, 0, GN - 1.001), i = u | 0, j = v | 0, fx = u - i, fz = v - j, k = j * GN + i;
  const a = HGT[k], b = HGT[k + 1], c = HGT[k + GN], d = HGT[k + GN + 1];
  return fx + fz < 1 ? a + fx * (b - a) + fz * (c - a) : d + (1 - fx) * (c - d) + (1 - fz) * (b - d);
}
/* Mesas are star-shaped: radius depends on the angle, so inside/outside is one lookup. */
const MESAS = [];
const mesaR = (m, a) => m.r * (1 + .30 * noise(Math.cos(a) * 1.3 + m.s, Math.sin(a) * 1.3, m.s) + .16 * noise(Math.cos(a) * 3.4 + m.s, Math.sin(a) * 3.4, 7));
function groundH(x, z) {
  let h = getH(x, z);
  for (const m of MESAS) {
    const dx = x - m.x, dz = z - m.z, d2 = dx * dx + dz * dz; if (d2 > m.r2) continue;
    const q = Math.sqrt(d2) / mesaR(m, Math.atan2(dz, dx));
    if (q < 1) h = Math.max(h, m.y + m.h); else if (q < 1.2) h = Math.max(h, lerp(m.y + m.h * .24, h, (q - 1) / .2));
  }
  return h;
}

/* Colliders live in a 16 m grid. */
const COLS = new Map(), CS = 16, ckey = (x, z) => (Math.floor(x / CS) + 500) * 1000 + Math.floor(z / CS) + 500;
let colStamp = 0;
function addCol(c) {
  c.st = 0; for (let x = Math.floor(c.x0 / CS); x <= Math.floor(c.x1 / CS); x++) for (let z = Math.floor(c.z0 / CS); z <= Math.floor(c.z1 / CS); z++) { const k = (x + 500) * 1000 + z + 500; (COLS.get(k) || COLS.set(k, []).get(k)).push(c); }
  return c;
}
const boxCol = (x0, y0, z0, x1, y1, z1) => addCol({ x0, y0, z0, x1, y1, z1 });
const cylCol = (x, z, r, y0, y1) => addCol({ cyl: 1, x, z, r, x0: x - r, x1: x + r, z0: z - r, z1: z + r, y0, y1 });
function near(x, z, r, fn) {
  const st = ++colStamp;
  for (let i = Math.floor((x - r) / CS); i <= Math.floor((x + r) / CS); i++) for (let j = Math.floor((z - r) / CS); j <= Math.floor((z + r) / CS); j++) { const L = COLS.get((i + 500) * 1000 + j + 500); if (L) for (const c of L) if (c.st !== st) { c.st = st; fn(c); } }
}
function rayBox(o, d, c, max) {
  let t0 = 0, t1 = max, ax = -1;
  for (const [k, a, b] of [['x', c.x0, c.x1], ['y', c.y0, c.y1], ['z', c.z0, c.z1]]) {
    const v = d[k]; if (Math.abs(v) < 1e-8) { if (o[k] < a || o[k] > b) return -1; continue; }
    let p = (a - o[k]) / v, q = (b - o[k]) / v; if (p > q) [p, q] = [q, p]; if (p > t0) { t0 = p; ax = k; } if (q < t1) t1 = q; if (t0 > t1) return -1;
  }
  rayBox.ax = ax; return t0;
}
function rayCyl(o, d, x, z, r, y0, y1, max) {
  const ox = o.x - x, oz = o.z - z, a = d.x * d.x + d.z * d.z, b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - r * r; let t = -1;
  if (c <= 0) t = 0; else if (a > 1e-9) { const D = b * b - a * c; if (D < 0) return -1; t = (-b - Math.sqrt(D)) / a; if (t < 0) return -1; } else return -1;
  let y = o.y + d.y * t;
  if (y > y1 || y < y0) { if (Math.abs(d.y) < 1e-6) return -1; const s = ((y > y1 ? y1 : y0) - o.y) / d.y; if (s < t) return -1; const px = ox + d.x * s, pz = oz + d.z * s; if (px * px + pz * pz > r * r) return -1; t = s; }
  return t <= max ? t : -1;
}
/* First solid thing along a ray: returns distance, or `max`. raycast.n is the surface normal. */
const rn = new V3();
function raycast(o, d, max, noGround) {
  let best = max; raycast.hit = null; raycast.n = rn.set(0, 1, 0);
  const st = ++colStamp; let cx = Math.floor(o.x / CS), cz = Math.floor(o.z / CS);
  const sx = d.x > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1, ix = Math.abs(d.x) < 1e-9 ? 1e9 : CS / Math.abs(d.x), iz = Math.abs(d.z) < 1e-9 ? 1e9 : CS / Math.abs(d.z);
  let tx = Math.abs(d.x) < 1e-9 ? 1e9 : ((cx + (sx > 0 ? 1 : 0)) * CS - o.x) / d.x, tz = Math.abs(d.z) < 1e-9 ? 1e9 : ((cz + (sz > 0 ? 1 : 0)) * CS - o.z) / d.z, t = 0;
  while (t < best) {
    const L = COLS.get((cx + 500) * 1000 + cz + 500);
    if (L) for (const c of L) if (c.st !== st) {
      c.st = st; const h = c.cyl ? rayCyl(o, d, c.x, c.z, c.r, c.y0, c.y1, best) : rayBox(o, d, c, best);
      if (h >= 0 && h < best) { best = h; raycast.hit = c; c.cyl ? rn.set(o.x + d.x * h - c.x, 0, o.z + d.z * h - c.z).normalize() : rn.set(rayBox.ax === 'x' ? -sx : 0, rayBox.ax === 'y' ? -Math.sign(d.y) : 0, rayBox.ax === 'z' ? -sz : 0); }
    }
    if (tx < tz) { t = tx; tx += ix; cx += sx; } else { t = tz; tz += iz; cz += sz; }
    if (t > 1200) break;
  }
  if (noGround) return best;
  let a = 0, s = .4;
  while (a < best) {
    const b = Math.min(best, a + s), y = o.y + d.y * b, g = y > 95 ? 0 : groundH(o.x + d.x * b, o.z + d.z * b);
    if (y < g) { let lo = a, hi = b; for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; o.y + d.y * m < groundH(o.x + d.x * m, o.z + d.z * m) ? hi = m : lo = m; } raycast.hit = 'ground'; rn.set(0, 1, 0); return hi; }
    a = b; if (b >= best) break; s = clamp((y - g) * .45, .5, 7); if (y > 95 && d.y >= 0) break;
  }
  return best;
}
/* Floor under a body: terrain or the top of any solid it can step onto. */
function floorAt(x, z, y, r = .22) {
  let h = groundH(x, z); const lim = y + .5;
  near(x, z, r, c => { if (c.y1 > lim || c.y1 < h) return; if (c.cyl ? Math.hypot(x - c.x, z - c.z) < c.r + r * .5 : x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) h = c.y1; });
  return h;
}
/* Pushes a round body out of walls. Returns true if it touched something. */
function pushOut(p, r, h, step = .48) {
  let hit = false;
  for (let k = 0; k < 2; k++) near(p.x, p.z, r, c => {
    if (c.y1 <= p.y + step || c.y0 >= p.y + h) return;
    if (c.cyl) { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || .01, R = r + c.r; if (d < R) { p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; hit = true; } return; }
    const qx = clamp(p.x, c.x0, c.x1), qz = clamp(p.z, c.z0, c.z1), dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d >= r) return; hit = true;
    if (d > 1e-5) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
    else { const a = [p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z], m = Math.min(...a), i = a.indexOf(m); if (i === 0) p.x = c.x0 - r; else if (i === 1) p.x = c.x1 + r; else if (i === 2) p.z = c.z0 - r; else p.z = c.z1 + r; }
  });
  return hit;
}

const WORLD = { houses: [], spots: [], cars: [], flags: [], group: new THREE.Group() };

function buildTerrain() {
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) HGT[j * GN + i] = rawH(i * CELL - HALF, j * CELL - HALF);
  const mat = surfaceMat('terrain', { surf: 'sand' }), C = 8, S = (GN - 1) / C, h = (i, j) => HGT[clamp(j, 0, GN - 1) * GN + clamp(i, 0, GN - 1)];
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const p = [], n = [], r = [], idx = [];
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
      const I = ci * S + i, J = cj * S + j, x = I * CELL - HALF, z = J * CELL - HALF; p.push(x, h(I, J), z);
      const v = new V3(h(I - 1, J) - h(I + 1, J), 2 * CELL, h(I, J - 1) - h(I, J + 1)).normalize(); n.push(v.x, v.y, v.z);
      r.push(clamp(roadD(x, z), -20, 20), clamp(1 + (h(I, J) - (h(I - 2, J) + h(I + 2, J) + h(I, J - 2) + h(I, J + 2)) / 4) * .16, .72, 1.12));
      if (i < S && j < S) { const a = j * (S + 1) + i; idx.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('road', new THREE.Float32BufferAttribute(r, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; WORLD.group.add(m);
  }
  const g = new THREE.RingGeometry(480, 4000, 48, 1); g.rotateX(-Math.PI / 2); g.translate(0, 14, 0); g.setAttribute('road', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => i % 2 ? 1 : 20), 2));
  WORLD.group.add(new THREE.Mesh(g, mat));
}
function mesaGeo(m, A, L) {
  const p = [], idx = [];
  for (let j = 0; j <= L; j++) for (let i = 0; i < A; i++) {
    const t = j / L, a = i / A * Math.PI * 2, R = mesaR(m, a); let y, r;
    if (t < .18) { const k = t / .18; y = -3 + k * (m.h * .24 + 3); r = R * lerp(1.24, 1.03, k); }
    else if (t < .9) { const k = (t - .18) / .72; y = m.h * lerp(.24, 1, k); const st = Math.floor(k * 5 + noise(Math.cos(a) * 2, Math.sin(a) * 2, m.s) * .8); r = R * (1.02 - st * .018 - k * .03); }
    else { const k = (t - .9) / .1; y = m.h * (1 + .015 * k); r = R * lerp(.88, 0, k * k); }
    const cx = Math.cos(a), cz = Math.sin(a), q = t > .15 && t < .93 ? 1 : .35;
    const cr = Math.pow(clamp(1 - Math.abs(noise(cx * r * .11 + m.s, cz * r * .11, 3)) * 2.3, 0, 1), 3);
    r += q * (fbm(cx * r * .09 + m.s, y * .13, cz * r * .09, 4) * m.h * .15 - cr * m.h * .085 + noise(cx * 2, y * .45, cz * 2) * 1.5) * (t > .95 ? 0 : 1);
    p.push(m.x + cx * r, m.y + y + (t >= .9 ? noise(cx * r * .1, cz * r * .1) * 1.6 * (t < 1 ? 1 : 0) : 0), m.z + cz * r);
    if (j < L) { const n = (i + 1) % A, b = j * A; idx.push(b + i, b + A + i, b + n, b + n, b + A + i, b + A + n); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function buildMesas() {
  const r = rng(12), mat = surfaceMat('rock', { surf: 'rock' });
  const put = (x, z, R, h, A, L, solid) => {
    const m = { x, z, r: R, h, s: r() * 60, y: solid ? 999 : 12 }; if (solid) for (let a = 0; a < 6.28; a += .4) m.y = Math.min(m.y, getH(x + Math.cos(a) * R * .8, z + Math.sin(a) * R * .8)); m.r2 = (R * 1.75) ** 2;
    const o = new THREE.Mesh(mesaGeo(m, A, L), mat); o.receiveShadow = solid; o.castShadow = solid; WORLD.group.add(o); if (solid) MESAS.push(m);
  };
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2 + r() * .1, d = 462 + r() * 22; put(Math.cos(a) * d, Math.sin(a) * d, 40 + r() * 16, 38 + r() * 44, 72, 20, true); }
  for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2 + r() * .2, d = 700 + r() * 900; put(Math.cos(a) * d, Math.sin(a) * d, 60 + r() * 110, 60 + r() * 120, 44, 14, false); }
  for (let i = 0, n = 0; i < 900 && n < 13; i++) {
    const x = (r() - .5) * 740, z = (r() - .5) * 740, R = 14 + r() * 20;
    if (Math.hypot(x, z) > 370 || lakeD(x, z) < 1.9 + R / 60 || PLACES.some(p => Math.hypot(x - p.x, z - p.z) < p.r + R * 1.4 + 8) || MESAS.some(m => Math.hypot(x - m.x, z - m.z) < (m.r + R) * 1.5 + 12)) continue;
    let ok = true; for (let a = 0; a < 6.28 && ok; a += .5) for (const q of [.5, 1.35]) if (Math.abs(roadD(x + Math.cos(a) * R * q, z + Math.sin(a) * R * q)) < 6) ok = false; if (!ok) continue;
    put(x, z, R, 18 + r() * 26, 72, 22, true); n++;
  }
}
function buildRocks() {
  const r = rng(5), mat = surfaceMat('rock', { surf: 'rock', scale: .3 }), dummy = new THREE.Object3D();
  const variants = [0, 1, 2, 3].map(k => { const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position, v = new V3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const f = 1 + fbm(v.x * 1.1 + k * 9, v.y * 1.1, v.z * 1.1, 3) * .75; v.multiplyScalar(f); for (const ax of ['x', 'y', 'z']) v[ax] = lerp(v[ax], clamp(v[ax], -.72, .72), .75); p.setXYZ(i, v.x, v.y * .85, v.z); }
    g.computeVertexNormals(); const N = g.attributes.normal, map = {}; for (let i = 0; i < p.count; i++) { const q = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; (map[q] ||= []).push(i); }
    for (const L of Object.values(map)) { v.set(0, 0, 0); L.forEach(i => v.add(new V3().fromBufferAttribute(N, i))); v.normalize(); L.forEach(i => N.setXYZ(i, v.x, v.y, v.z)); } return g; });
  const big = [[], [], [], []], small = [];
  for (let i = 0, n = 0; i < 4000 && n < 170; i++) {
    const x = (r() - .5) * 800, z = (r() - .5) * 800, s = .7 + Math.pow(r(), 2.2) * 3.2; if (Math.hypot(x, z) > 410 || lakeD(x, z) < .95 || Math.abs(roadD(x, z)) < 5 + s || PLACES.some(p => Math.hypot(x - p.x, z - p.z) < p.r * .9) || groundH(x, z) > getH(x, z) + .1) continue;
    n++; const y = getH(x, z), sy = s * (.6 + r() * .5); dummy.position.set(x, y + sy * .25, z); dummy.rotation.set(0, r() * 6.3, 0); dummy.scale.set(s, sy, s * (.8 + r() * .4)); dummy.updateMatrix(); big[n % 4].push(dummy.matrix.clone()); cylCol(x, z, s * .82, y - 2, y + sy * .95);
  }
  for (let i = 0; i < 900; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 420, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(roadD(x, z)) < 2 || lakeD(x, z) < .8) continue; const s = .06 + Math.pow(r(), 3) * .42; dummy.position.set(x, getH(x, z) + s * .2, z); dummy.rotation.set(r(), r() * 6, r()); dummy.scale.setScalar(s); dummy.updateMatrix(); small.push(dummy.matrix.clone()); }
  const inst = (g, L, sh) => { const m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = sh; m.receiveShadow = true; m.computeBoundingSphere(); WORLD.group.add(m); };
  big.forEach((L, i) => inst(variants[i], L, true)); const lo = new THREE.IcosahedronGeometry(1, 0); inst(lo, small, false);
}

/* Mud-brick buildings, all aligned to the axes so collisions stay simple. */
function buildVillages() {
  const r = rng(31), B = new Merger(), W = new Merger();
  const CL = [0xc99a6c, 0xb98556, 0xd2a87e, 0xbf8b62];
  const box = (G, c, x0, y0, z0, x1, y1, z1, solid = true, base) => { G.add(rbox(x1 - x0, y1 - y0, z1 - z0, G === B ? .05 : .015), c, at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), base === undefined ? {} : { ao: .55, y0: base, y1: base + 1.1 }); if (solid) boxCol(x0, y0, z0, x1, y1, z1); };
  function house(p, lx, lz, w, d, h, rot, o = {}) {
    const cx = p.x + lx, cz = p.z + lz, y = p.y + .06, T = .32, col = pick(CL, r), cr = [1, 0, -1, 0][rot], sr = [0, 1, 0, -1][rot];
    const tr = (x, z) => [cx + x * cr - z * sr, cz + x * sr + z * cr];
    const lb = (G, c, x0, y0, z0, x1, y1, z1, solid, ao) => { const a = tr(x0, z0), b = tr(x1, z1); box(G, c, Math.min(a[0], b[0]), y0, Math.min(a[1], b[1]), Math.max(a[0], b[0]), y1, Math.max(a[1], b[1]), solid, ao ? y : undefined); };
    const hw = w / 2, hd = d / 2;
    /* wall along x or z with holes [centre, width, from, to] */
    const wall = (ax, pos, a, b, holes) => {
      const seg = (s, e, y0, y1) => { if (e - s < .02 || y1 - y0 < .02) return; ax === 'x' ? lb(B, col, s, y0, pos - T / 2, e, y1, pos + T / 2, true, y0 <= y) : lb(B, col, pos - T / 2, y0, s, pos + T / 2, y1, e, true, y0 <= y); };
      let c = a; for (const [m, wd, lo, hi] of holes) { seg(c, m - wd / 2, y - .6, y + h); seg(m - wd / 2, m + wd / 2, y - .6, y + lo); seg(m - wd / 2, m + wd / 2, y + hi, y + h); c = m + wd / 2;
        const fr = (s, e, y0, y1) => ax === 'x' ? lb(W, 0x5a3a22, s, y0, pos - T / 2 - .05, e, y1, pos + T / 2 + .05, false) : lb(W, 0x5a3a22, pos - T / 2 - .05, y0, s, pos + T / 2 + .05, y1, e, false);
        fr(m - wd / 2 - .12, m + wd / 2 + .12, y + hi - .04, y + hi + .12); fr(m - wd / 2 - .08, m - wd / 2 + .03, y + lo, y + hi); fr(m + wd / 2 - .03, m + wd / 2 + .08, y + lo, y + hi); if (lo > .3) fr(m - wd / 2 - .12, m + wd / 2 + .12, y + lo - .06, y + lo + .04); }
      seg(c, b, y - .6, y + h);
    };
    const win = m => [m, 1.05, 1.0, 1.95], door = [0, 1.35, .02, 2.25];
    wall('x', -hd, -hw - T / 2, hw + T / 2, w > 6 ? [win(-w * .31), door, win(w * .31)] : [door]); wall('x', hd, -hw - T / 2, hw + T / 2, [win(-w * .2), win(w * .25)].slice(w > 5 ? 0 : 1));
    wall('z', -hw, -hd + T / 2, hd - T / 2, [win(0)]); wall('z', hw, -hd + T / 2, hd - T / 2, d > 6 ? [win(-d * .22), win(d * .22)] : [win(0)]);
    lb(B, 0x8d6847, -hw, y - .5, -hd, hw, y + .06, hd, true); lb(B, 0xb58a62, -hw - T / 2, y + h, -hd - T / 2, hw + T / 2, y + h + .28, hd + T / 2, true);
    const ph = .4, py = y + h + .28; for (const s of [-1, 1]) { lb(B, col, -hw - T / 2, py, s * hd - T / 2, hw + T / 2, py + ph, s * hd + T / 2, true); lb(B, col, s * hw - T / 2, py, -hd, s * hw + T / 2, py + ph, hd, true); }
    if (o.fort) for (const s of [-1, 1]) { for (let x = -hw; x <= hw + .01; x += w / Math.round(w / 1.3)) lb(B, col, x - .3, py + ph, s * hd - .16, x + .3, py + ph + .55, s * hd + .16, true); }
    for (let x = -hw + .6; x < hw; x += 1.05) { const a = tr(x, -hd - .45), b = tr(x, hd + .45); for (const q of [a, b]) W.add(cyl(.075, .09, .8, 7), 0x6b472b, at(q[0], y + h - .12, q[1], rot % 2 ? 0 : Math.PI / 2, 0, rot % 2 ? Math.PI / 2 : 0)); }
    if (o.stairs !== false) { const N = Math.ceil((h + .28) / .4), sd = .5; for (let i = 0; i < N; i++) { const z0 = hd - i * sd; if (z0 - sd < -hd - 2.5) break; lb(B, 0xa87c55, hw + T / 2, y - .5, z0 - sd, hw + T / 2 + 1.1, y + (i + 1) * .4, z0, true, false); } }
    const H = { x: cx, z: cz, x0: 0, x1: 0, z0: 0, z1: 0, y }; const a = tr(-hw, -hd), b = tr(hw, hd); H.x0 = Math.min(a[0], b[0]); H.x1 = Math.max(a[0], b[0]); H.z0 = Math.min(a[1], b[1]); H.z1 = Math.max(a[1], b[1]); H.out = tr(0, -hd - 1.4); H.in = tr(0, -hd + 1.0); WORLD.houses.push(H);
    for (const [x, z] of [[-hw + 1, hd - 1], [hw - 1, hd - 1], [hw - 1, -hd + 1.3], [-hw + 1, -hd + 1.4], [0, 0]].slice(0, w > 6 ? 5 : 3)) { const q = tr(x, z); WORLD.spots.push({ x: q[0], y: y + .06, z: q[1], in: H }); }
    if (r() < .6) { const q = tr(0, hd * .4); WORLD.spots.push({ x: q[0], y: py, z: q[1], roof: 1 }); }
  }
  const crate = (x, z, s = 1.1, y = null, n = 1) => { for (let i = 0; i < n; i++) { const b = (y ?? getH(x, z)) + i * s, h = s / 2; box(W, 0x8a5f36, x - h, b, z - h, x + h, b + s, z + h, true); for (const q of [-1, 1]) { box(W, 0x5f3f22, x - h - .03, b + (q > 0 ? s - .14 : 0), z - h - .03, x + h + .03, b + (q > 0 ? s : .14), z + h + .03, false); for (const k of [-1, 1]) box(W, 0x5f3f22, x + q * h - .06, b, z + k * h - .06, x + q * h + .06, b + s, z + k * h + .06, false); } } };
  const wallRun = (p, x0, z0, x1, z1, h) => box(B, 0xbd8f63, p.x + Math.min(x0, x1) - .25, p.y - .6, p.z + Math.min(z0, z1) - .25, p.x + Math.max(x0, x1) + .25, p.y + h, p.z + Math.max(z0, z1) + .25, true, p.y);
  const [v0, fort, souq, farm, camp, oasis, station, quarry] = PLACES;
  house(v0, -26, -20, 8, 7, 3.1, 0); house(v0, -6, -26, 7, 6, 2.9, 0); house(v0, 18, -22, 9, 7, 3.2, 1); house(v0, 27, 4, 7, 6, 3, 1); house(v0, -28, 8, 8, 6, 3, 3); house(v0, -10, 6, 7, 7, 3.4, 2); house(v0, 10, 24, 9, 6, 3, 2); house(v0, -14, 30, 7, 6, 3, 2);
  wallRun(v0, -38, -32, -38, 0, 1.7); wallRun(v0, 4, -5, 14, -5, 1.2); wallRun(v0, 36, 16, 36, 34, 1.7);
  house(fort, 0, 2, 13, 10, 4.6, 0, { fort: 1 }); for (const [x, z] of [[-24, -22], [24, -22], [-24, 24], [24, 24]]) house(fort, x, z, 5, 5, 5.4, z < 0 ? 2 : 0, { fort: 1, stairs: false });
  wallRun(fort, -21, -22, -4, -22, 3.2); wallRun(fort, 4, -22, 21, -22, 3.2); wallRun(fort, -21, 24, 21, 24, 3.2); wallRun(fort, -24, -19, -24, 21, 3.2); wallRun(fort, 24, -19, 24, -3, 3.2); wallRun(fort, 24, 4, 24, 21, 3.2);
  house(souq, -22, -22, 9, 6, 3, 2); house(souq, 0, -24, 8, 6, 3, 2); house(souq, 22, -20, 8, 7, 3.1, 1); house(souq, -26, 6, 7, 7, 3, 3); house(souq, 26, 10, 7, 6, 3, 1); house(souq, -10, 26, 9, 6, 3.1, 0); house(souq, 12, 27, 7, 6, 3, 0);
  const cloths = [0xa8321f, 0x1f7d78, 0xc98a2b, 0xd8c7a4];
  for (const [i, [x, z]] of [[-11, -7], [-3, -7], [6, -7], [-8, 8], [2, 8], [11, 7]].entries()) { const X = souq.x + x, Z = souq.z + z, y = souq.y; for (const a of [-1.6, 1.6]) for (const b of [-1.2, 1.2]) W.add(cyl(.05, .06, 2.4, 6), 0x6b472b, at(X + a, y + 1.2, Z + b)); W.add(rbox(3.7, .07, 2.9, .02, o => { o[1] -= Math.abs(o[0]) ** 2 * .12 - .1; }), cloths[i % 4], at(X, y + 2.45, Z, .12)); box(W, 0x7a5330, X - 1.5, y, Z - .5, X + 1.5, y + .9, Z + .5, true); WORLD.spots.push({ x: X, y: y + .9, z: Z }); }
  house(farm, -16, -14, 9, 7, 3, 0); house(farm, 14, -16, 7, 6, 3, 0); house(farm, 0, 18, 8, 6, 3, 2); house(farm, 24, 10, 6, 6, 2.9, 1); wallRun(farm, -30, 4, -30, 28, 1.1); wallRun(farm, -30, 28, -12, 28, 1.1);
  house(oasis, 6, -6, 7, 6, 2.9, 3); house(oasis, 10, 9, 7, 6, 2.9, 3);
  house(station, 0, 6, 10, 7, 3.2, 0); house(quarry, 2, 6, 9, 7, 3.2, 0);
  /* camp: black goat-hair tents */
  for (const [x, z, s] of [[-14, -8, 1], [6, -14, 1.2], [16, 6, 1], [-8, 14, 1.1]]) { const X = camp.x + x, Z = camp.z + z, y = camp.y; for (const a of [-3, 0, 3]) W.add(cyl(.05, .06, 2.7, 6), 0x6b472b, at(X + a * s, y + 1.35, Z)); W.add(rbox(8 * s, .06, 6 * s, .02, o => { o[1] += 2.6 - Math.abs(o[2]) * .62 - Math.abs(o[0]) * .06; }), 0x3b2a22, at(X, y, Z)); W.add(rbox(8 * s, .05, .5, .02), 0xa8321f, at(X, y + 2.62, Z)); boxCol(X - 4 * s, y + 1.9, Z - 1 * s, X + 4 * s, y + 2.6, Z + 1 * s); W.add(rbox(5, .04, 3, .01), 0x7d2418, at(X, y + .03, Z)); for (const q of [-1.6, 1.6]) WORLD.spots.push({ x: X + q, y: y + .06, z: Z }); }
  for (const [x, z] of [[-12, -4], [-9, -4.5], [10, -6], [14, -3]]) for (const p of [station, quarry]) crate(p.x + x, p.z + z, 1.5, p.y, (x & 2) ? 2 : 1);
  for (const p of PLACES) { for (let i = 0; i < 9; i++) { const a = r() * 6.3, d = p.r * (.25 + r() * .7), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (WORLD.houses.some(h => x > h.x0 - 3 && x < h.x1 + 3 && z > h.z0 - 3 && z < h.z1 + 3)) continue; crate(x, z, .9 + r() * .5, null, r() < .25 ? 2 : 1); } for (let i = 0; i < 10; i++) { const a = r() * 6.3, d = p.r * r(), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!WORLD.houses.some(h => x > h.x0 - 2.5 && x < h.x1 + 2.5 && z > h.z0 - 4 && z < h.z1 + 4)) WORLD.spots.push({ x, y: getH(x, z), z }); } }
  for (let i = 0; i < 46; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 370, x = Math.cos(a) * d, z = Math.sin(a) * d; if (groundH(x, z) < getH(x, z) + .1 && getH(x, z) > .3) WORLD.spots.push({ x, y: getH(x, z), z }); }
  const m1 = new THREE.Mesh(B.build(), surfaceMat('plaster', { surf: 'plaster', vc: 1 })), m2 = new THREE.Mesh(W.build(), surfaceMat('cloth', { surf: 'cloth', vc: 1 })); for (const m of [m1, m2]) { m.castShadow = m.receiveShadow = true; WORLD.group.add(m); }
  /* torn flags that glow when the sun is behind them */
  const fg = new THREE.PlaneGeometry(2.6, 1.5, 14, 6); fg.translate(1.3, 0, 0); const cv = document.createElement('canvas'); cv.width = 256; cv.height = 148; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, 0); c.lineTo(215, 4); for (let i = 0; i < 9; i++) c.lineTo(i % 2 ? 200 + r() * 56 : 150 + r() * 50, 10 + i * 15); c.lineTo(0, 148); c.fill(); c.globalCompositeOperation = 'destination-out'; for (const [x, y, q] of [[70, 40, 9], [120, 95, 12], [160, 50, 6]]) { c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); }
  const ft = new THREE.CanvasTexture(cv), fm = thinMat(0x96281b, 1.2, { mat: { alphaMap: null, map: ft, alphaTest: .5 }, wave: 'float w_=position.x/2.6; float ph_=modelMatrix[3].x+uT*6.; transformed.z+=sin(position.x*2.6-ph_)*.22*w_; transformed.y+=sin(position.x*1.7-ph_*.8)*.12*w_-w_*w_*.16;' }), pole = new Merger(); WORLD_FLAG.g = fg; WORLD_FLAG.m = fm;
  const flag = (x, y, z, h) => { pole.add(cyl(.045, .06, h, 7), 0x54382a, at(x, y + h / 2, z)); const f = new THREE.Mesh(fg, fm); f.position.set(x, y + h - .8, z); f.rotation.y = .5; f.castShadow = true; WORLD.group.add(f); };
  for (const p of PLACES) { flag(p.x + 3, p.y, p.z - 9 - p.r * .1, 6.5); } flag(fort.x, fort.y + 5, fort.z + 3, 5); flag(souq.x - 3, souq.y, souq.z + 2, 7);
  const pm = new THREE.Mesh(pole.build(), m2.material); pm.castShadow = true; WORLD.group.add(pm);
  for (const [i, dx, dz] of [[0, 0, -10], [2, 16, 0], [3, 2, 0], [4, 0, 2], [6, -2, -8], [7, 4, -9], [5, -4, 16], [1, 36, 0]]) WORLD.cars.push({ x: PLACES[i].x + dx, z: PLACES[i].z + dz, a: r() * 6.3 });
}

function buildPlants() {
  const r = rng(8), tr = new Merger(), D = new THREE.Object3D();
  for (let i = 0; i < 9; i++) { const t = i / 9, x = Math.pow(t, 2) * .9; tr.add(loft([[0, .20 - t * .05], [.12, .235 - t * .05], [.72, .165 - t * .045]], 8), i % 2 ? 0x7a5636 : 0x6a4a2e, at(x, i * .66, 0, 0, 0, -t * .28)); }
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d'); c.lineCap = 'round';
  for (let i = 0; i < 58; i++) { const y = 250 - i * 4.2, l = 58 * Math.sin(Math.min(1, (i + 6) / 60) * Math.PI) ** .55; for (const s of [-1, 1]) { c.strokeStyle = `hsl(${62 + r() * 22},${30 + r() * 18}%,${26 + r() * 20}%)`; c.lineWidth = 3.1; c.beginPath(); c.moveTo(64, y); c.quadraticCurveTo(64 + s * l * .6, y - 16, 64 + s * l, y - 26 + r() * 8); c.stroke(); } } c.strokeStyle = '#8a7a44'; c.lineWidth = 4; c.beginPath(); c.moveTo(64, 256); c.lineTo(64, 6); c.stroke();
  const lt = new THREE.CanvasTexture(cv); lt.colorSpace = THREE.SRGBColorSpace; const P = [], UV = [], I = [];
  for (let f = 0; f < 17; f++) { const a = f / 17 * 6.283 * 2.02 + r() * .25, up = f < 8 ? .75 : .25 - r() * .4, L = 2.9 + r() * .7, b = P.length / 3; for (let k = 0; k <= 5; k++) { const t = k / 5, d = t * L * (1 - t * .16), y = up * t * 1.7 - t * t * 2.3; for (const s of [-1, 0, 1]) { P.push(.72 + Math.cos(a) * d - Math.sin(a) * s * .52, 5.95 + y - Math.abs(s) * .2, Math.sin(a) * d + Math.cos(a) * s * .52); UV.push(.5 + s * .5, t); } if (k < 5) for (const q of [0, 1]) { const e = b + k * 3 + q; I.push(e, e + 3, e + 1, e + 1, e + 3, e + 4); } } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); lg.setIndex(I); lg.computeVertexNormals();
  const M = []; const palm = (x, z, s) => { const y = getH(x, z) - .15; D.position.set(x, y, z); D.rotation.set(0, r() * 6.3, 0); D.scale.setScalar(s); D.updateMatrix(); M.push(D.matrix.clone()); cylCol(x, z, .24 * s, y, y + 5 * s); };
  for (let i = 0; i < 400 && M.length < 58; i++) { const a = r() * 6.3, d = LAKE.r * (1.05 + r() * .75), x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, L = lakeD(x, z); if (L > 1.08 && L < 1.7 && Math.abs(roadD(x, z)) > 3 && !WORLD.houses.some(h => Math.hypot(h.x - x, h.z - z) < 8)) palm(x, z, .8 + r() * .6); }
  for (const i of [0, 2, 3, 5]) { const p = PLACES[i]; for (let k = 0; k < 9; k++) { const a = r() * 6.3, d = p.r * (.4 + r() * .7), x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (Math.abs(roadD(x, z)) > 3 && !WORLD.houses.some(h => Math.abs(h.x - x) < 8 && Math.abs(h.z - z) < 8)) palm(x, z, .85 + r() * .5); } }
  const inst = (g, m, L, sh) => { const o = new THREE.InstancedMesh(g, m, L.length); L.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = sh; o.receiveShadow = true; o.computeBoundingSphere(); WORLD.group.add(o); return o; };
  inst(tr.build(), surfaceMat('cloth', { surf: 'cloth', vc: 1, object: 1 }), M, true); const lm = thinMat(0xffffff, 1.3, { mat: { map: lt, alphaTest: .4 }, wave: 'transformed.y+=sin(uT*1.6+instanceMatrix[3].x+position.x)*.06*length(position.xz);' }); const leaves = inst(lg, lm, M, true); leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: .4, side: THREE.DoubleSide });
  /* dry grass */
  const gv = document.createElement('canvas'); gv.width = gv.height = 128; const g = gv.getContext('2d'); g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const x = 64 + (r() - .5) * 34, t = 64 + (x - 64) * 3.2 + (r() - .5) * 26, h = 20 + r() * 80; g.strokeStyle = `hsl(${34 + r() * 14},${38 + r() * 20}%,${34 + r() * 30}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x, 90, clamp(t, 3, 125), 128 - h); g.stroke(); }
  const gt = new THREE.CanvasTexture(gv); gt.colorSpace = THREE.SRGBColorSpace; const gp = [], gu = [], gi = []; for (let k = 0; k < 3; k++) { const a = k * 1.047, x = Math.cos(a) * .5, z = Math.sin(a) * .5, b = k * 4; gp.push(-x, 0, -z, x, 0, z, -x, .9, -z, x, .9, z); gu.push(0, 0, 1, 0, 0, 1, 1, 1); gi.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gp.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); gg.setIndex(gi);
  const GL = []; for (let i = 0; i < 9000 && GL.length < 1700; i++) { const x = (r() - .5) * 820, z = (r() - .5) * 820, L = lakeD(x, z), wet = L < 1.6; if (Math.hypot(x, z) > 410 || L < 1.02 || Math.abs(roadD(x, z)) < 3.4 || groundH(x, z) > getH(x, z) + .1 || (!wet && noise(x * .02, z * .02, 3) < .08) || WORLD.houses.some(h => x > h.x0 - 1.5 && x < h.x1 + 1.5 && z > h.z0 - 1.5 && z < h.z1 + 1.5)) continue; D.position.set(x, getH(x, z) - .04, z); D.rotation.set(0, r() * 6, 0); const s = .5 + r() * (wet ? 1.1 : .7); D.scale.set(s, s * (.8 + r() * .5), s); D.updateMatrix(); GL.push(D.matrix.clone()); }
  inst(gg, thinMat(0xffffff, .8, { mat: { map: gt, alphaTest: .35 } }), GL, false);
}

/* The oasis: mirror pass, ripples, fresnel. Caustics are drawn on the lake bed by the terrain shader. */
class Water {
  constructor() {
    const S = 190, N = 48, g = new THREE.PlaneGeometry(S, S, N, N); g.rotateX(-Math.PI / 2); g.translate(LAKE.x, 0, LAKE.z); const p = g.attributes.position, d = new Float32Array(p.count); for (let i = 0; i < p.count; i++) d[i] = -getH(p.getX(i), p.getZ(i)); g.setAttribute('dep', new THREE.BufferAttribute(d, 1));
    this.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType }); this.cam = new THREE.PerspectiveCamera(); this.tm = new M4(); this.mirror = { value: 0 };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, uniforms: { uSun: { value: SUN }, uT: U.time, tR: { value: this.rt.texture }, tN: { value: SURF.sand.B }, tm: { value: this.tm }, mir: this.mirror }, vertexShader: 'attribute float dep;varying float vD;varying vec3 vP;varying vec4 vS;uniform mat4 tm;void main(){vD=dep;vP=position;vS=tm*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: SKY_GLSL + `uniform float uT,mir;uniform sampler2D tR,tN;varying float vD;varying vec3 vP;varying vec4 vS;void main(){ if(vD<-.05)discard;
        vec2 a=texture2D(tN,vP.xz*.031+uT*vec2(.006,.004)).xy+texture2D(tN,vP.zx*.047-uT*vec2(.005,.007)).xy-1.; vec3 n=normalize(vec3(a.x*.16,1.,a.y*.16)); vec3 v=normalize(cameraPosition-vP);
        float f=.03+.97*pow(1.-max(dot(n,v),0.),4.); vec3 rd=reflect(-v,n); rd.y=abs(rd.y); vec3 r=skyCol(rd); if(mir>.5)r=min(texture2D(tR,vS.xy/vS.w+n.xz*.10).rgb,vec3(3.2,2.4,1.6)); else r=min(r,vec3(3.2,2.4,1.6)); r+=vec3(2.6,1.7,.9)*pow(max(dot(rd,uSun),0.),500.);
        float dp=smoothstep(0.,2.4,vD); vec3 body=vec3(.035,.075,.07); float al=mix(.10,.86,dp); al=max(al,f)*smoothstep(-.05,.12,vD); gl_FragColor=vec4(mix(body,r,clamp(f*1.15,0.,1.)),al);}` }));
    WORLD.water = this.mesh;
  }
  render(r, scene, cam, on) {
    const cp = new V3().setFromMatrixPosition(cam.matrixWorld), near_ = Math.hypot(cp.x - LAKE.x, cp.z - LAKE.z) < 170 && cp.y < 60 && cp.y > .05; this.mirror.value = on && near_ ? 1 : 0; if (!this.mirror.value) return;
    const v = this.cam, R = new M4().extractRotation(cam.matrixWorld), look = new V3(0, 0, -1).applyMatrix4(R).add(cp); v.position.set(cp.x, -cp.y, cp.z); v.up.set(0, 1, 0).applyMatrix4(R).reflect(new V3(0, 1, 0)); v.lookAt(look.x, -look.y, look.z);
    v.near = cam.near; v.far = 900; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix); this.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = new THREE.Plane(new V3(0, 1, 0), .02).applyMatrix4(v.matrixWorldInverse), c = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), e = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); c.multiplyScalar(2 / c.dot(q)); e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    this.mesh.visible = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(null); this.mesh.visible = true;
  }
}
function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uT: U.time }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_GLSL + `varying vec3 vD;uniform float uT;
    float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(vD);vec3 c=skyCol(d);float s=dot(d,uSun);
      if(d.y>.02){vec2 p=d.xz/(d.y+.12)*vec2(1.,2.2)+uT*.004;float n=vn(p*1.3)*.5+vn(p*2.9+3.)*.3+vn(p*6.3)*.2;float k=smoothstep(.52,.86,n)*smoothstep(.02,.25,d.y)*.6;c=mix(c,vec3(1.15,.78,.52)*(1.+pow(max(s,0.),6.)*1.6),k*.55);}
      c+=vec3(26.,17.,9.)*smoothstep(.99945,.99975,s);gl_FragColor=vec4(c,1.);}` }));
  m.scale.setScalar(1); m.frustumCulled = false; m.renderOrder = -1; return m;
}
