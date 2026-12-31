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
/* Where wheel tracks show: near a road, fading out inside villages. */
const roadMask = (x, z, d) => PLACES.reduce((m, p) => m * sstep(p.r * .7, p.r * 1.1, Math.hypot(x - p.x, z - p.z)), sstep(11, 7, Math.abs(d)));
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

const WORLD = { houses: [], spots: [], cars: [], fires: [], lamps: [], lod: [], crops: [], group: new THREE.Group() };

function buildTerrain() {
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) HGT[j * GN + i] = rawH(i * CELL - HALF, j * CELL - HALF);
  const mat = surfaceMat('terrain', { surf: 'sand' }), C = 8, S = (GN - 1) / C, h = (i, j) => HGT[clamp(j, 0, GN - 1) * GN + clamp(i, 0, GN - 1)];
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {
    const p = [], n = [], r = [], idx = [];
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) {
      const I = ci * S + i, J = cj * S + j, x = I * CELL - HALF, z = J * CELL - HALF; p.push(x, h(I, J), z);
      const v = new V3(h(I - 1, J) - h(I + 1, J), 2 * CELL, h(I, J - 1) - h(I, J + 1)).normalize(); n.push(v.x, v.y, v.z);
      { const d = roadD(x, z); r.push(clamp(d, -20, 20), clamp(1 + (h(I, J) - (h(I - 2, J) + h(I + 2, J) + h(I, J - 2) + h(I, J + 2)) / 4) * .16, .72, 1.12), roadMask(x, z, d)); }
      if (i < S && j < S) { const a = j * (S + 1) + i; idx.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('road', new THREE.Float32BufferAttribute(r, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; WORLD.group.add(m);
  }
  const g = new THREE.RingGeometry(480, 4000, 48, 1); g.rotateX(-Math.PI / 2); g.translate(0, 14, 0); g.setAttribute('road', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [20, 1, 0][i % 3]), 3));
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
  if (SCAN.ok) ['bould1', 'bould2', 'bould3', 'bould2'].forEach((k, i) => { const g = SCAN.geom(k); g.scale(1, i === 1 ? 1.25 : 1, i % 2 ? 1.55 : i ? 1.45 : 1); g.translate(0, -.25, 0); variants[i] = g; });
  const big = [[], [], [], []], small = [];
  for (let i = 0, n = 0; i < 4000 && n < 170; i++) {
    const x = (r() - .5) * 800, z = (r() - .5) * 800, s = .7 + Math.pow(r(), 2.2) * 3.2; if (Math.hypot(x, z) > 410 || lakeD(x, z) < .95 || Math.abs(roadD(x, z)) < 5 + s || PLACES.some(p => Math.hypot(x - p.x, z - p.z) < p.r * .9) || groundH(x, z) > getH(x, z) + .1) continue;
    n++; const y = getH(x, z), sy = s * (.6 + r() * .5); dummy.position.set(x, y + sy * .25, z); dummy.rotation.set(0, r() * 6.3, 0); dummy.scale.set(s, sy, s * (.8 + r() * .4)); dummy.updateMatrix(); big[n % 4].push(dummy.matrix.clone()); cylCol(x, z, s * .82, y - 2, y + sy * .95);
  }
  for (const m of MESAS) for (let i = 0, n = m.r > 36 ? 16 : 20; i < n; i++) { const a = r() * 6.3, R = mesaR(m, a) * (1.14 + r() * .32), x = m.x + Math.cos(a) * R, z = m.z + Math.sin(a) * R; if (Math.hypot(x, z) > 432 || Math.abs(roadD(x, z)) < 5) continue; const s = .3 + Math.pow(r(), 2) * 1.9, y = groundH(x, z); dummy.position.set(x, y + s * .15, z); dummy.rotation.set(r() * .6, r() * 6.3, r() * .6); dummy.scale.set(s, s * (.6 + r() * .5), s * (.7 + r() * .5)); dummy.updateMatrix(); big[i % 4].push(dummy.matrix.clone()); if (s > .8 && Math.hypot(x, z) < 418) cylCol(x, z, s * .75, y - 2, y + s * .75); }
  for (let i = 0; i < 1500; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 420, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(roadD(x, z)) < 2 || lakeD(x, z) < .8) continue; const s = .06 + Math.pow(r(), 3) * .42; dummy.position.set(x, getH(x, z) + s * .2, z); dummy.rotation.set(r(), r() * 6, r()); dummy.scale.setScalar(s); dummy.updateMatrix(); small.push(dummy.matrix.clone()); }
  const inst = (g, L, sh) => { const m = new THREE.InstancedMesh(g, mat, L.length); L.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = sh; m.receiveShadow = true; m.computeBoundingSphere(); WORLD.group.add(m); };
  big.forEach((L, i) => inst(variants[i], L, true)); const lo = new THREE.IcosahedronGeometry(1, 0); inst(lo, small, false);
  if (SCAN.ok) { const L = []; for (let i = 0, n = 0; i < 900 && n < 16; i++) { const a = r() * 6.3, d = 60 + r() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(roadD(x, z)) < 7 || lakeD(x, z) < 1.1 || PLACES.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 4) || groundH(x, z) > getH(x, z) + .1) continue; n++; const s = .8 + r() * .7; L.push(at(x, getH(x, z) - .05, z, 0, r() * 6.3, 0, s)); cylCol(x, z, .7 * s, getH(x, z) - 1, getH(x, z) + .55 * s); } const g = SCAN.geom('trunk'); g.setAttribute('metal', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); const m = new THREE.InstancedMesh(g, SCAN.mat, L.length); L.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); WORLD.group.add(m); }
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
  buildTrees(r);
  const inst = (g, m, L, sh) => { const o = new THREE.InstancedMesh(g, m, L.length); L.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = sh; o.receiveShadow = true; o.computeBoundingSphere(); WORLD.group.add(o); return o; };
  inst(tr.build(), surfaceMat('cloth', { surf: 'cloth', vc: 1, object: 1 }), M, true); const lm = thinMat(0xffffff, 1.3, { mat: { map: lt, alphaTest: .4 }, wave: 'transformed.y+=sin(uT*1.6+instanceMatrix[3].x+position.x)*.06*length(position.xz);' }); const leaves = inst(lg, lm, M, true); leaves.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: .4, side: THREE.DoubleSide });
  /* dry grass */
  const gv = document.createElement('canvas'); gv.width = gv.height = 128; const g = gv.getContext('2d'); g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const x = 64 + (r() - .5) * 34, t = 64 + (x - 64) * 3.2 + (r() - .5) * 26, h = 20 + r() * 80; g.strokeStyle = `hsl(${34 + r() * 14},${38 + r() * 20}%,${34 + r() * 30}%)`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x, 90, clamp(t, 3, 125), 128 - h); g.stroke(); }
  const gt = new THREE.CanvasTexture(gv); gt.colorSpace = THREE.SRGBColorSpace; const gp = [], gu = [], gi = []; for (let k = 0; k < 3; k++) { const a = k * 1.047, x = Math.cos(a) * .5, z = Math.sin(a) * .5, b = k * 4; gp.push(-x, 0, -z, x, 0, z, -x, .9, -z, x, .9, z); gu.push(0, 0, 1, 0, 0, 1, 1, 1); gi.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(gu, 2)); gg.setAttribute('normal', new THREE.Float32BufferAttribute(gp.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); gg.setIndex(gi);
  const GL = []; for (let i = 0; i < 9000 && GL.length < 1700; i++) { const x = (r() - .5) * 820, z = (r() - .5) * 820, L = lakeD(x, z), wet = L < 1.6; if (Math.hypot(x, z) > 410 || L < 1.02 || Math.abs(roadD(x, z)) < 3.4 || groundH(x, z) > getH(x, z) + .1 || (!wet && noise(x * .02, z * .02, 3) < .08) || WORLD.houses.some(h => x > h.x0 - 1.5 && x < h.x1 + 1.5 && z > h.z0 - 1.5 && z < h.z1 + 1.5)) continue; D.position.set(x, getH(x, z) - .04, z); D.rotation.set(0, r() * 6, 0); const s = .5 + r() * (wet ? 1.1 : .7); D.scale.set(s, s * (.8 + r() * .5), s); D.updateMatrix(); GL.push(D.matrix.clone()); }
  inst(gg, thinMat(0xffffff, .8, { mat: { map: gt, alphaTest: .35 } }), GL, false);
}

/* Ghaf trees, desert shrubs, lakeside reeds and the farm's crops. */
function buildTrees(r) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'); c.lineCap = 'round';
  for (let i = 0; i < 46; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 88, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, b = r() * 6.3; c.strokeStyle = 'rgba(84,62,40,.95)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - Math.cos(b) * 18, y - Math.sin(b) * 18); c.lineTo(x + Math.cos(b) * 18, y + Math.sin(b) * 18); c.stroke(); for (let k = -5; k <= 5; k++) for (const s of [-1, 1]) { const px = x + Math.cos(b) * k * 3.6, py = y + Math.sin(b) * k * 3.6; c.strokeStyle = `hsl(${54 + r() * 28},${12 + r() * 14}%,${32 + r() * 28}%)`; c.lineWidth = 2.4; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b + s * 1.1) * 11, py + Math.sin(b + s * 1.1) * 11); c.stroke(); } }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  /* leaf cards, lit as if they formed one rounded crown */
  const cards = (n, place) => { const P = [], N = [], T = [], I = [], q = new Q4(); for (let i = 0; i < n; i++) { const { p, s, up } = place(i, n), b = P.length / 3; q.setFromEuler(new THREE.Euler((r() - .5) * 1.5 - 1.2, r() * 6.3, 0, 'YXZ')); for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const e = new V3(u * s, v * s, 0).applyQuaternion(q).add(p), m = e.clone().sub(up).normalize(); P.push(e.x, e.y, e.z); N.push(m.x, m.y, m.z); T.push(u * .5 + .5, v * .5 + .5); } I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); return g; };
  const D = new THREE.Object3D(), dep = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: .4, side: THREE.DoubleSide }), leaf = col => thinMat(col, .5, { mat: { map: t, alphaTest: .4 }, wave: 'transformed.x+=sin(uT*1.4+instanceMatrix[3].x+position.y*2.)*.035*position.y;' });
  const inst = (g, m, L, sh, alpha) => { if (!L.length) return; const o = new THREE.InstancedMesh(g, m, L.length); L.forEach((q, i) => o.setMatrixAt(i, q)); o.castShadow = sh; o.receiveShadow = true; if (alpha) o.customDepthMaterial = dep; o.computeBoundingSphere(); WORLD.group.add(o); };
  const free = (x, z, m) => getH(x, z) > .5 && groundH(x, z) < getH(x, z) + .1 && Math.abs(roadD(x, z)) > 4 && !WORLD.houses.some(h => x > h.x0 - m && x < h.x1 + m && z > h.z0 - m && z < h.z1 + m), M = (x, z, s, sy = s, dy = 0) => { D.position.set(x, getH(x, z) + dy, z); D.rotation.set(0, r() * 6.3, 0); D.scale.set(s, sy, s); D.updateMatrix(); return D.matrix.clone(); };
  for (let v = 0; v < 2; v++) {
    const tr = new Merger(), tips = [], br = (a, d, len, r1, dep) => { const mid = a.clone().addScaledVector(d, len * .5).add(new V3((r() - .5) * .3, .1, (r() - .5) * .3)), b = a.clone().addScaledVector(d, len); tr.add(stick(a, mid, r1, r1 * .8, 7), 0x5e4531); tr.add(stick(mid, b, r1 * .8, r1 * .55, 7), 0x664c36); if (dep === 0) { tips.push(b); return; } for (let i = 0, n = dep > 1 ? 4 : 3; i < n; i++) { const q = i / n * 6.28 + r(), e = d.clone().multiplyScalar(.5).add(new V3(Math.cos(q) * .95, .5 + r() * .25, Math.sin(q) * .95)).normalize(); br(b, e, len * (.62 + r() * .25), r1 * .55, dep - 1); } }; br(new V3(0, -.2, 0), new V3(.12 - v * .3, 1, .1).normalize(), 1.9, .21, 2);
    const c0 = tips.reduce((a, b) => a.add(b), new V3()).multiplyScalar(1 / tips.length), g = cards(66, i => { const b = tips[i % tips.length]; return { p: new V3(b.x + (r() - .5) * 1.3, b.y + r() * .5, b.z + (r() - .5) * 1.3), s: .55 + r() * .35, up: new V3(c0.x, c0.y - 1.4, c0.z) }; }), L = [];
    for (let i = 0; i < 1200 && L.length < 34; i++) { const pl = i % 3 === 0 ? pick(PLACES, r) : null, x = pl ? pl.x + (r() - .5) * pl.r * 2.1 : (r() - .5) * 760, z = pl ? pl.z + (r() - .5) * pl.r * 2.1 : (r() - .5) * 760; if (Math.hypot(x, z) > 395 || !free(x, z, 4.5) || lakeD(x, z) < 1.15) continue; const s = .95 + r() * .75; L.push(M(x, z, s)); cylCol(x, z, .24 * s, getH(x, z) - 1, getH(x, z) + 2.4 * s); }
    inst(tr.build(), surfaceMat('cloth', { surf: 'cloth', vc: 1, object: 1 }), L, true); inst(g, leaf(0xd8d8b8), L, true, true);
  }
  const sg = cards(15, () => { const a = r() * 6.3; return { p: new V3(Math.cos(a) * .32, .2 + r() * .42, Math.sin(a) * .32), s: .27, up: new V3(0, -.3, 0) }; }), SL = []; for (let i = 0; i < 3000 && SL.length < 300; i++) { const x = (r() - .5) * 810, z = (r() - .5) * 810; if (Math.hypot(x, z) < 408 && free(x, z, 1.5) && noise(x * .017 + 9, z * .017) > .02) { const s = .7 + r() * 1.1; SL.push(M(x, z, s, s * (.7 + r() * .4))); } } inst(sg, leaf(0xd9c9a4), SL, false);
  const CLs = WORLD.crops.map(([x, y, z]) => { D.position.set(x + (r() - .5) * .2, y, z + (r() - .5) * .2); D.rotation.set(0, r() * 6.3, 0); const s = .75 + r() * .4; D.scale.set(s, s * 1.15, s); D.updateMatrix(); return D.matrix.clone(); }); inst(sg, leaf(0xa4d070), CLs, false);
  /* reeds */
  const rp = [], rn_ = [], rc = [], ri = []; for (let i = 0; i < 22; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * .45, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 1 + r() * 1.1, l = (r() - .5) * .7, m = (r() - .5) * .7, w = .022, q = r() * 3.1, b = rp.length / 3, k = .6 + r() * .5; for (const [t2, ww] of [[0, 1], [.55, .8], [1, .05]]) for (const s of [-1, 1]) { rp.push(x + l * t2 * t2 + Math.cos(q) * w * ww * s, h * t2, z + m * t2 * t2 + Math.sin(q) * w * ww * s); rn_.push(0, 1, 0); rc.push(.30 * k + t2 * .16, .36 * k + t2 * .1, .10 * k); } ri.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4, b + 4, b + 3, b + 5); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.Float32BufferAttribute(rn_, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3)); rg.setIndex(ri); const RL = []; for (let i = 0; i < 3000 && RL.length < 240; i++) { const a = r() * 6.3, d = LAKE.r * (.7 + r() * .6), x = LAKE.x + Math.cos(a) * d, z = LAKE.z + Math.sin(a) * d, h = getH(x, z); if (h > -.45 && h < .3 && noise(x * .06, z * .06, 2) > -.02) RL.push(M(x, z, .9 + r() * .5, .8 + r() * .5, -.05)); } inst(rg, thinMat(0xffffff, 1, { mat: { vertexColors: true }, wave: 'transformed.x+=sin(uT*2.+instanceMatrix[3].x*.7+instanceMatrix[3].z)*.07*position.y*position.y;' }), RL, false);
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
