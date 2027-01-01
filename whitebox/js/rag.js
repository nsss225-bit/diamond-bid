/* Falling bodies: a captured fall drives a set of joints with weight, which bump into the level, slump and tumble off edges. And the rifle they let go of */
import * as THREE from 'three';
import { BOX, ground } from './world.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), ID = Q(), M = new THREE.Matrix4(), SOLID = BOX.filter(b => !b.bar);
const J = ['Hips', 'Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const FAR = [4, 5, 7, 8, 10, 11, 12, 14, 15, 16], LIMP = J.map((_, i) => FAR.includes(i) ? 1 : 0);
const SIZE = [.15, .17, .15, .1, .07, .06, .1, .07, .06, .11, .08, .07, .06, .11, .08, .07, .06];
const LIMB = [[3, 4], [4, 5], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16]], TORSO = [[0, 9], [0, 13], [9, 13], [0, 1], [1, 3], [1, 6], [3, 6], [1, 2], [2, 3], [2, 6], [3, 9], [6, 13], [3, 13], [6, 9], [0, 2]], STICKS = [...LIMB, ...TORSO];
export const JOINT = Object.fromEntries(J.map((n, i) => [n, i]));
/* push a ball out of the blocks; returns the normal's height if it touched */
function out(p, r, c, near, y0) {
  let hit = 0; if (p.y < c) { p.y = c; hit = 1; }
  for (const b of near) { const lo = b.y || -1, dx = p.x - b.x, dz = p.z - b.z, ax = b.w + r - Math.abs(dx), az = b.d + r - Math.abs(dz); if (ax <= 0 || az <= 0 || p.y >= b.h + c || p.y <= lo - r) continue; const up = b.h + c - p.y, dn = b.y ? p.y - lo + r : 9, m = Math.min(ax, az, up, dn); if (m === up || y0 > b.h - .02 && up < .35) { p.y = b.h + c; hit = 1; } else if (m === dn) p.y = lo - r; else if (m === ax) p.x = b.x + Math.sign(dx || 1) * (b.w + r); else p.z = b.z + Math.sign(dz || 1) * (b.d + r); }
  return hit;
}
const b2 = (p, c, w) => Math.abs(p - c) - w;
const around = (p, r) => SOLID.filter(b => Math.abs(p.x - b.x) < b.w + r && Math.abs(p.z - b.z) < b.d + r);
const basis = (a, b, c, o) => { const x = a.clone().sub(b).normalize(), y = c.clone().sub(a.clone().add(b).multiplyScalar(.5)); y.addScaledVector(x, -y.dot(x)).normalize(); return o.setFromRotationMatrix(M.makeBasis(x, y, x.clone().cross(y))); };

export class Rag {
  /* v: how the man was moving; push: a shove from the round on one joint */
  constructor(body, v, joint = 1, push = null) {
    this.b = body; this.at = J.map(n => body.b[body.ix[n]]); this.x = this.at.map(b => body.pos(b, V())); this.v = this.x.map(() => v.clone()); this.T = this.x.map(p => p.clone()); this.T0 = null; this.c = SIZE.slice(); this.off = V(); this.loose = 0; this.slack = 0; this.t = 0; this.rest = 0; this.lax = 0; this.done = false; this.base = body.root.position.y; this.near = around(this.x[0], 4); this.nc = this.x[0].clone();
    if (push) { const o = this.x[joint]; this.x.forEach((p, i) => { const k = Math.exp(-p.distanceToSquared(o) * 9); this.v[i].addScaledVector(push, k); }); }
  }
  step(dt, over) {
    if (this.done) return; const { b, x, v, T, c } = this; this.t += dt; if (this.nc.distanceToSquared(x[0]) > 1) { this.near = around(x[0], 4); this.nc.copy(x[0]); }
    this.at.forEach((o, i) => { b.pos(o, T[i]); c[i] = Math.min(SIZE[i], Math.max(.025, T[i].y - this.base)); }); const F = this.T0 || T.map(p => p.clone()), n = Math.max(1, Math.ceil(dt / .0168)), h = dt / n, p0 = V(), a = V();
    for (let s = 1; s <= n; s++) {
      /* nothing underneath: the fall becomes a real one */ const floor = ground(x[0].x, x[0].z, x[0].y); if (!this.loose && floor < this.base - .45 && ground(x[1].x, x[1].z, x[1].y) < this.base - .45) this.loose = 1;
      /* folded over something waist high when he should be down: he slides back off it */ if (!this.loose && T[0].y - this.base < .45 && x[0].y - floor > .42) { this.prop = (this.prop || 0) + h; if (this.prop > .12) { let m = .8, W = null; for (const o of this.near) { if (o.h - floor < .5 || (o.y || 0) > x[0].y) continue; const ax = b2(x[0].x, o.x, o.w), az = b2(x[0].z, o.z, o.d), q = Math.hypot(Math.max(0, ax), Math.max(0, az)); if (q < m) { m = q; W = ax > az ? [Math.sign(x[0].x - o.x), 0] : [0, Math.sign(x[0].z - o.z)]; } } if (W) { this.loose = 1; this.way = W; } } } else this.prop = 0;
      /* held off by a wall: let the captured motion slide along with the body, and let it sag */ a.copy(x[0]).sub(T[0]).sub(this.off); const e = Math.hypot(a.x, a.z); if (this.loose) this.off.copy(x[0]).sub(T[0]); else { if (e > .16) { const k = (e - .16) / e; this.off.x += a.x * k; this.off.z += a.z * k; this.slack = Math.min(1, this.slack + e * k * 3); } if (floor > this.base + .1) this.slack = Math.min(1, this.slack + h * 3); }
      if (over && !this.loose) { /* the last of his strength goes: raised arms and feet drop */ if (!this.lax) for (const [k, f, t] of [[9, 11, 12], [13, 15, 16]]) if (x[f].y > this.base + .28) { a.copy(x[k + 1]).sub(x[k]).setY(0).normalize().multiplyScalar(.9); v[f].add(a); v[t].add(a); } this.lax = Math.min(1, this.lax + h * 3); }
      const w = this.loose ? 7 : 20 - 9 * this.slack, g = this.loose ? 1 : this.slack * .75, zt = this.loose ? .25 : .85;
      for (let i = 0; i < x.length; i++) { const lx = this.lax * LIMP[i], W = w * (1 - .97 * lx), G = Math.max(g, lx), f = s / n, tx = F[i].x + (T[i].x - F[i].x) * f + this.off.x, ty = F[i].y + (T[i].y - F[i].y) * f + this.off.y, tz = F[i].z + (T[i].z - F[i].z) * f + this.off.z, V0 = v[i], k = Math.exp(-2 * zt * w * (1 - .9 * lx) * h), L = this.loose; const ux = L ? v[0].x : (T[i].x - F[i].x) / dt, uy = L ? v[0].y : (T[i].y - F[i].y) / dt, uz = L ? v[0].z : (T[i].z - F[i].z) / dt;
        V0.x = ux + (V0.x - ux) * k + (tx - x[i].x) * W * W * h; V0.y = uy + (V0.y - uy) * k + (ty - x[i].y) * W * W * h - 9.8 * G * h; V0.z = uz + (V0.z - uz) * k + (tz - x[i].z) * W * W * h; }
      /* hooked on an edge: slide off it */ let hung = false; if (this.loose) { const d = Math.exp(-.3 * h); for (const q of v) q.multiplyScalar(d); hung = x[0].y - floor > .55; if (hung) { this.rest = 0; if (!this.way) { let m = 9, W = null; for (const o of this.near) { if (Math.abs(o.h - this.base) > .2) continue; const ax = b2(x[0].x, o.x, o.w), az = b2(x[0].z, o.z, o.d), q = Math.hypot(Math.max(0, ax), Math.max(0, az)); if (q < m) { m = q; W = ax > az ? [Math.sign(x[0].x - o.x), 0] : [0, Math.sign(x[0].z - o.z)]; } } this.way = W || [0, 0]; } for (const q of v) { q.x += this.way[0] * 5 * h; q.z += this.way[1] * 5 * h; } } }
      const old = x.map(p => p.clone()); for (let i = 0; i < x.length; i++) x[i].addScaledVector(v[i], h);
      for (let k = 0; k < 7; k++) { for (const [i, j] of STICKS) { const l = T[i].distanceTo(T[j]); p0.copy(x[j]).sub(x[i]); const d = p0.length() || 1e-5; p0.multiplyScalar((d - l) / d * .5); x[i].add(p0); x[j].sub(p0); } if (k > 1) for (let i = 0; i < x.length; i++) if (out(x[i], SIZE[i], c[i], this.near, old[i].y)) { const f = hung ? 0 : this.loose || this.slack ? .35 : 0; x[i].x += (old[i].x - x[i].x) * f; x[i].z += (old[i].z - x[i].z) * f; } }
      let m = 0; for (let i = 0; i < x.length; i++) { v[i].copy(x[i]).sub(old[i]).divideScalar(h); const s = v[i].length(); if (s > 14) v[i].multiplyScalar(14 / s); m = Math.max(m, s); } this.rest = over && (this.loose || this.lax === 1) && m < (this.loose ? .5 : .25) ? this.rest + h : 0;
    }
    this.T0 = T.map(p => p.clone()); this.pose(); if (this.rest > .35 || this.t > 12) this.done = true;
  }
  /* turn the bones so that they run through the joints */
  pose() {
    const { b, x, at, T } = this, rq = b.root.quaternion, ri = rq.clone().invert(), d = Q(), a = Q(), c = Q(), rel = q => ri.clone().multiply(q).multiply(rq); let same = 0; for (let i = 0; i < x.length; i++) same = Math.max(same, x[i].distanceToSquared(T[i])); if (same < 4e-6) return;
    const hips = at[0]; d.copy(basis(x[9], x[13], x[1], a)).multiply(basis(T[9], T[13], T[1], c).invert()); b.turn(hips, rel(d)); hips.position.copy(hips.parent.worldToLocal(x[0].clone())); hips.updateWorldMatrix(false, true);
    const P = i => b.pos(at[i], V()); d.copy(basis(x[3], x[6], x[0], a)).multiply(basis(P(3), P(6), P(0), c).invert()); const q = rel(d), third = Q().slerp(q, 1 / 3); for (const n of ['Spine', 'Spine1', 'Spine2']) b.turn(b.b[b.ix[n]], third.clone()); hips.updateWorldMatrix(false, true);
    const aim = (bone, i, j, k = 1) => { const u = P(j).sub(b.pos(bone, V())).normalize(), w = x[j].clone().sub(x[i] || b.pos(bone, V())).normalize(); if (!isFinite(u.x) || !isFinite(w.x)) return; d.setFromUnitVectors(u, w); if (k < 1) d.slerp(ID, 1 - k); b.turn(bone, rel(d)); bone.updateWorldMatrix(false, true); };
    aim(b.b[b.ix.Neck], -1, 2, .8); for (const [i, j] of LIMB) aim(at[i], i, j);
  }
}
/* a rifle let go: two ends on a stick, rolling flat */
export class Drop {
  constructor(gun, spec, v) { this.g = gun; const s = spec.s, z1 = spec.muzzle.z * .9, z0 = -(spec.muzzle.z * .45 + .18); this.z = (z1 + z0) / 2 * s; this.x = [V(0, 0, z1), V(0, 0, z0)].map(p => gun.localToWorld(p)); this.l = this.x[0].distanceTo(this.x[1]); this.v = [v.clone().add(V((Math.random() - .5) * 1.2, .5, (Math.random() - .5) * 1.2)), v.clone().add(V(0, .2, 0))]; this.u = V(0, 1, 0).applyQuaternion(gun.quaternion); this.near = around(this.x[0], 4); this.t = 0; this.side = Math.random() < .5 ? 1 : -1; this.done = false; }
  step(dt) {
    if (this.done) return; const n = Math.ceil(dt / .0168), h = dt / n, d = V(), { x, v } = this; this.t += dt; for (let s = 0; s < n; s++) { const o = x.map(p => p.clone()); let on = 0; x.forEach((p, i) => { v[i].y -= 9.8 * h; p.addScaledVector(v[i], h); }); for (let k = 0; k < 4; k++) { d.copy(x[1]).sub(x[0]); const l = d.length(); d.multiplyScalar((l - this.l) / l * .5); x[0].add(d); x[1].sub(d); x.forEach((p, i) => { if (out(p, .04, .035, this.near, o[i].y)) on |= 1 << i; }); } x.forEach((p, i) => { const vy = v[i].y; v[i].copy(p).sub(o[i]).divideScalar(h); if (on >> i & 1 && on !== 3 && p.y > x[1 - i].y + .22) { /* propped on an edge: let it slip off */ const q = x[1 - i], l = Math.hypot(q.x - p.x, q.z - p.z) || 1; let wx = (q.x - p.x) / l, wz = (q.z - p.z) / l; for (const b of this.near) if (Math.abs(p.y - b.h - .035) < .05 && b2(p.x, b.x, b.w) < .05 && b2(p.z, b.z, b.d) < .05) { const ax = b2(q.x, b.x, b.w), az = b2(q.z, b.z, b.d); wx = ax > az ? Math.sign(q.x - b.x) : 0; wz = ax > az ? 0 : Math.sign(q.z - b.z); } v[i].x += wx * 9 * h; v[i].z += wz * 9 * h; } else if (on >> i & 1) { v[i].x *= .8; v[i].z *= .8; if (vy < -1.4) v[i].y = -vy * .22; } }); const z = d.copy(x[0]).sub(x[1]).normalize(); if (on) { const f = V(0, 1, 0).cross(z).normalize().multiplyScalar(this.side).addScaledVector(V(0, 1, 0), .06); this.u.lerp(f, 1 - Math.exp(-11 * h)); } }
    const z = x[0].clone().sub(x[1]).normalize(), X = this.u.clone().cross(z).normalize(); this.u.copy(z).cross(X); this.g.quaternion.setFromRotationMatrix(M.makeBasis(X, this.u, z)); this.g.position.copy(x[0]).add(x[1]).multiplyScalar(.5).addScaledVector(z, -this.z); this.g.updateMatrixWorld(true);
    if (this.t > .8 && v[0].lengthSq() + v[1].lengthSq() < .01 || this.t > 9) this.done = true;
  }
}
