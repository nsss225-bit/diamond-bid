/* A soldier: motion-captured legs, a procedural aiming layer on top, and both hands solved onto the rifle */
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), ID = Q(), m1 = new THREE.Matrix4();
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export const GUN = { s: 1.16, grip: V().set(0, -.062, -.088), fore: V().set(0, -.03, .15), mag: V().set(0, -.12, .035), muzzle: V().set(0, 0, .36), eject: V().set(-.03, .005, -.01) };

export function unpack(m) { if (m.ready) return m; for (const k in m.clips) { const c = m.clips[k]; c.q = new Int16Array(bytes(c.q)); c.h = new Float32Array(bytes(c.h)); } m.ready = true; return m; }

export class Body {
  constructor(model, moves, gun) {
    this.mv = unpack(moves); this.root = new THREE.Group(); this.model = model; this.root.add(model); this.gun = gun; this.nb = moves.bones.length; this.b = moves.bones.map(n => model.getObjectByName(n)); this.ix = Object.fromEntries(moves.names.map((n, i) => [n, i]));
    this.root.updateMatrixWorld(true); const pm = this.b[0].parent.matrixWorld; this.pmi = pm.clone().invert(); this.pq = pm.decompose(V(), Q(), V()) && Q(); { const s = V(); pm.decompose(V(), this.pq, s); } this.pqi = this.pq.clone().invert();
    this.L = new Float32Array(this.nb * 4); this.A = new Float32Array(this.nb * 4); this.H = V(); this.HA = V(); this.ph = Math.random(); this.t = Math.random() * 9; this.th = 0; this.dir = 1; this.w = { still: 1, walk: 0, run: 0 }; this.cr = 0; this.aw = 0; this.spd = 0; this.rec = 0; this.recV = 0; this.kick = 0; this.fl = V(); this.flV = V(); this.rel = 0; this.gq = Q(); this.gp = V(); this.air = 0; this.lean = V(); this.dead = null; this.snap = null;
    this.up = {}; for (const s of ['Left', 'Right']) this.up[s] = [this.b[this.ix[s + 'Arm']], this.b[this.ix[s + 'ForeArm']], this.b[this.ix[s + 'Hand']], this.b[this.ix[s + 'HandMiddle1']]];
    this.head = this.b[this.ix.Head]; this.chest = this.b[this.ix.Spine2]; this.calibrate();
  }
  sample(name, u, w, out, h) { const c = this.mv.clips[name], n = c.f, x = clamp(u, 0, .99999) * n, i = Math.floor(x), f = x - i, q = c.q, nb = this.nb; let a = i * nb * 4, b = a + nb * 4;
    for (let k = 0; k < nb * 4; k += 4, a += 4, b += 4) { const s = q[a] * q[b] + q[a + 1] * q[b + 1] + q[a + 2] * q[b + 2] + q[a + 3] * q[b + 3] < 0 ? -f : f, g = 1 - f; let x0 = (q[a] * g + q[b] * s) / 32767, y0 = (q[a + 1] * g + q[b + 1] * s) / 32767, z0 = (q[a + 2] * g + q[b + 2] * s) / 32767, w0 = (q[a + 3] * g + q[b + 3] * s) / 32767; const ww = out[k] * x0 + out[k + 1] * y0 + out[k + 2] * z0 + out[k + 3] * w0 < 0 ? -w : w; out[k] += x0 * ww; out[k + 1] += y0 * ww; out[k + 2] += z0 * ww; out[k + 3] += w0 * ww; }
    const j = i * 3; h.x += (c.h[j] * (1 - f) + c.h[j + 3] * f) * w; h.y += (c.h[j + 1] * (1 - f) + c.h[j + 4] * f) * w; h.z += (c.h[j + 2] * (1 - f) + c.h[j + 5] * f) * w; }
  static norm(o) { for (let k = 0; k < o.length; k += 4) { const l = 1 / (Math.hypot(o[k], o[k + 1], o[k + 2], o[k + 3]) || 1); o[k] *= l; o[k + 1] *= l; o[k + 2] *= l; o[k + 3] *= l; } }
  apply(o, h) { for (let i = 0; i < this.nb; i++) this.b[i].quaternion.fromArray(o, i * 4); this.b[0].position.copy(h).applyMatrix4(this.pmi); }
  /* orientation of a bone inside the model, from the local rotations now set */
  mq(b, out) { out.copy(b.quaternion); for (let p = b.parent; p && p !== this.root; p = p.parent) out.premultiply(p.quaternion); return out; }
  turn(b, q) { this.mq(b.parent, q3); b.quaternion.premultiply(q3).premultiply(q).premultiply(q3.invert()); }
  pos(b, v) { return v.setFromMatrixPosition(b.matrixWorld); }
  /* read how the mocap actor holds the rifle, so that ours sits in the same hands */
  calibrate() {
    this.A.fill(0); this.HA.set(0, 0, 0); this.sample('aim', 0, 1, this.A, this.HA); Body.norm(this.A); this.apply(this.A, this.HA); this.root.updateMatrixWorld(true); this.hold = {};
    for (const s of ['Left', 'Right']) { const [, , h, f] = this.up[s], q = this.mq(h, Q()), palm = this.pos(f, V()).sub(this.pos(h, t1)).multiplyScalar(.82).applyQuaternion(q.clone().invert()); this.hold[s] = { q, palm, at: this.pos(h, V()).add(palm.clone().applyQuaternion(q)) }; }
    const d = this.hold.Left.at.clone().sub(this.hold.Right.at), g = GUN.fore.clone().sub(GUN.grip); const G = Q().setFromUnitVectors(g.normalize(), d.clone().normalize()); this.g0 = d.length(); const gi = G.clone().invert(); this.G0 = G;
    for (const s in this.hold) this.hold[s].q.premultiply(gi); const cq = this.mq(this.chest, Q()); this.off = this.hold.Right.at.clone().sub(this.pos(this.chest, V())).applyQuaternion(cq.clone().invert()); this.hq = this.mq(this.head, Q());
  }
  ik(s, target, quat, w) {
    const [a, b, c] = this.up[s]; a.updateWorldMatrix(true, true); const A = this.pos(a, t1), B = this.pos(b, t2), C = this.pos(c, t3), rq = this.root.quaternion; if (w < 1) target.lerp(C, 1 - w);
    const ab = A.distanceTo(B), bc = B.distanceTo(C), at = clamp(A.distanceTo(target), .06, (ab + bc) * .998), ax = t4.copy(B).sub(A).cross(V().copy(C).sub(B)).normalize(); const now = V().copy(A).sub(B).angleTo(V().copy(C).sub(B)), want = Math.acos(clamp((ab * ab + bc * bc - at * at) / (2 * ab * bc), -1, 1));
    const ri = q4.copy(rq).invert(); ax.applyQuaternion(ri); this.turn(b, q1.setFromAxisAngle(ax, now - want)); a.updateWorldMatrix(false, true); this.pos(c, C).sub(A).normalize().applyQuaternion(ri); const T = V().copy(target).sub(A).normalize().applyQuaternion(ri); this.turn(a, q1.setFromUnitVectors(C, T));
    this.mq(c.parent, q2).invert(); q1.copy(quat); c.quaternion.slerp(q2.multiply(q1), w); a.updateWorldMatrix(false, true);
  }
  shoot() { this.recV += 1.5; this.kick = 1; }
  flinch(d) { this.flV.x += d.z * 5; this.flV.z -= d.x * 5; }
  die(name) { this.dead = { n: name, t: 0 }; this.snap = { q: this.b.map(b => b.quaternion.clone()), p: this.b[0].position.clone(), w: 1 }; }
  /* p: vx,vz local velocity (left, forward), crouch, aim 0..1, pitch, yawOff, air, carry (sprint) */
  update(dt, p) {
    const C = this.mv.clips, L = this.L, H = this.H; this.t += dt; L.fill(0); H.set(0, 0, 0);
    if (this.dead) { const d = this.dead, c = C[d.n]; d.t += dt; this.sample(d.n, d.t / c.d, 1, L, H); Body.norm(L); this.apply(L, H); if (this.snap.w > 0) { this.snap.w -= dt / .18; const k = clamp(this.snap.w, 0, 1); this.b.forEach((b, i) => b.quaternion.slerp(this.snap.q[i], k)); this.b[0].position.lerp(this.snap.p, k); } this.root.updateMatrixWorld(true); this.carryGun(1); return; }
    const sp = Math.hypot(p.vx, p.vz); this.spd = damp(this.spd, sp, 12, dt); this.cr = damp(this.cr, p.crouch, 9, dt); this.aw = damp(this.aw, p.aim, 9, dt); const s = this.spd, cr = this.cr, aw = this.aw;
    /* which way the feet go, and whether they run in reverse */
    if (sp > .3) { let a = Math.atan2(p.vx, p.vz); if (Math.abs(a) > (this.dir > 0 ? 1.95 : 1.5)) { this.dir = -1; a = wrap(a + Math.PI); } else this.dir = 1; this.th += wrap(a - this.th) * (1 - Math.exp(-11 * dt)); } else this.th = damp(this.th, 0, 7, dt);
    const walkV = C.walk.v, runV = C.run.v, mw = clamp(s / (walkV * .85), 0, 1), rw = clamp((s - walkV * 1.15) / (runV * .72 - walkV * 1.15), 0, 1), W = [];
    const still = aw > .5 ? 'aim' : (this.guard || 'idle'); if (this.still !== still) { this.stillP = this.still; this.still = still; this.sx = this.stillP ? 1 : 0; } this.sx = Math.max(0, (this.sx || 0) - dt * 4);
    const T = n => (this.t / C[n].d) % 1, S = (1 - cr) * (1 - mw); W.push([still, T(still), S * (1 - this.sx)]); if (this.sx) W.push([this.stillP, T(this.stillP), S * this.sx]); W.push(['cidle', T('cidle'), cr * (1 - mw)]);
    const mv = [['walk', (1 - cr) * mw * (1 - rw)], ['run', (1 - cr) * mw * rw], ['cwalk', cr * mw]]; let st = 0, sw = 0; for (const [n, w] of mv) { st += C[n].v * C[n].d * w; sw += w; } if (sw > .001) this.ph = (this.ph + this.dir * dt * s / (st / sw) + 4) % 1; for (const [n, w] of mv) if (w > .001) W.push([n, (this.ph + C[n].ph) % 1, w]);
    for (const [n, u, w] of W) if (w > .001) this.sample(n, u, w, L, H); if (p.air > .01 && C.jump) { const k = p.air; for (let i = 0; i < L.length; i++) L[i] *= 1 - k; H.multiplyScalar(1 - k); this.sample('jump', .45, k, L, H); }
    Body.norm(L); H.applyAxisAngle(Y, this.th); this.apply(L, H); const hips = this.b[0]; const lc = this.mq(this.chest, Q()); this.turn(hips, q1.setFromAxisAngle(Y, this.th));
    /* lean into speed changes */
    this.lean.x = damp(this.lean.x, clamp((p.az || 0) * .018, -.16, .2) + s * .016 * this.dir, 7, dt); this.lean.z = damp(this.lean.z, clamp(-(p.ax || 0) * .016, -.18, .18), 7, dt); this.turn(hips, q1.setFromEuler(new THREE.Euler(this.lean.x * .45, 0, this.lean.z)));
    this.flV.addScaledVector(this.fl, -160 * dt).multiplyScalar(Math.exp(-13 * dt)); this.fl.addScaledVector(this.flV, dt); this.recV += (-this.rec * 420 - this.recV * 24) * dt; this.rec += this.recV * dt; this.kick = damp(this.kick, 0, 22, dt);
    if (aw > .01) {
      const A = this.A; A.fill(0); this.HA.set(0, 0, 0); this.sample('aim', T('aim'), 1, A, this.HA); Body.norm(A);
      const keep = this.b.map(b => b.quaternion.clone()); this.apply(A, this.HA); const ac = this.mq(this.chest, Q()); this.b.forEach((b, i) => b.quaternion.copy(keep[i])); this.b[0].position.copy(H).applyMatrix4(this.pmi);
      const pitch = q4.setFromAxisAngle(X, -p.pitch * .72 + this.lean.x * .55 + cr * .12 + .05); const want = ac.slerp(lc, .16 + .1 * mw).premultiply(pitch); const cur = this.mq(this.chest, Q()), D = want.multiply(cur.invert()), d3 = Q().slerp(D, aw / 3); for (const n of ['Spine', 'Spine1', 'Spine2']) this.turn(this.b[this.ix[n]], q1.copy(d3));
      for (const s of ['Left', 'Right']) for (const n of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) { const i = this.ix[s + n]; this.b[i].quaternion.slerp(q1.fromArray(A, i * 4), aw); } for (let i = this.ix.LeftHand; i < this.nb; i++) if (/Hand./.test(this.mv.names[i])) this.b[i].quaternion.slerp(q1.fromArray(A, i * 4), aw);
      const hw = Q().copy(this.hq).premultiply(q1.setFromAxisAngle(X, -p.pitch * .85 + .04)), hp = this.mq(this.head.parent, q2).invert(); this.head.quaternion.slerp(hp.multiply(hw), aw * .85);
    }
    if (this.fl.lengthSq() > 1e-6) this.turn(this.b[this.ix.Spine1], q1.setFromEuler(new THREE.Euler(this.fl.x, 0, this.fl.z)));
    this.root.updateMatrixWorld(true); this.carryGun(1 - aw); if (aw > .01) this.aimGun(p, aw);
  }
  carryGun(w) { const [, , h] = this.up.Right, H = this.hold.Right, q = this.mq(h, q1), at = this.pos(h, t1); t2.copy(H.palm).applyQuaternion(q).applyQuaternion(this.root.quaternion).add(at); const gq = q.multiply(q2.copy(H.q).invert()).premultiply(this.root.quaternion); this.gq.copy(gq); this.gp.copy(t2).sub(t3.copy(GUN.grip).multiplyScalar(GUN.s).applyQuaternion(gq)); this.gun.quaternion.copy(this.gq); this.gun.position.copy(this.gp); this.gun.updateMatrixWorld(true); }
  aimGun(p, aw) {
    const rq = this.root.quaternion, cq = this.mq(this.chest, Q()), grip = V().copy(this.off).applyQuaternion(cq).applyQuaternion(rq).add(this.pos(this.chest, t1)); const sw = this.t, mvb = clamp(this.spd / 4, 0, 1), c = p.carry || 0;
    const e = new THREE.Euler(-p.pitch - this.rec * .5 + Math.sin(sw * 1.3) * .004 + Math.sin(this.ph * 12.57) * .012 * mvb + c * .42, (p.yawOff || 0) + Math.sin(sw * .9) * .004 + Math.sin(this.ph * 6.28) * .014 * mvb + c * .75, c * -.35, 'YXZ'); let r = p.reload || 0, rk = r > 0 ? Math.sin(Math.min(1, Math.min(r, 1 - r) * 6) * 1.57) : 0; e.x -= rk * .28; e.z += rk * .38; const gq = Q().setFromEuler(e);
    if (c) grip.add(t2.set(.05 * c, -.1 * c, -.04 * c).applyQuaternion(rq)); const wq = Q().copy(rq).multiply(gq); grip.add(t2.set(0, 0, -this.kick * .032).applyQuaternion(wq)); this.gun.quaternion.slerp(wq, aw); this.gun.position.lerp(t2.copy(grip).sub(t3.copy(GUN.grip).multiplyScalar(GUN.s).applyQuaternion(wq)), aw); this.gun.updateMatrixWorld(true); const gl = Q().copy(rq).invert().multiply(this.gun.quaternion);
    for (const s of ['Right', 'Left']) { const h = this.hold[s], pt = V().copy(s === 'Right' ? GUN.grip : GUN.fore), hq = Q().copy(gl).multiply(h.q); this.gun.localToWorld(pt); if (s === 'Left' && r > 0) { /* down to the belt and back with a magazine */ const m = this.gun.localToWorld(V().copy(GUN.mag)), belt = this.pos(this.b[0], V()).add(t2.set(.2, .06, .16).applyQuaternion(rq)), k = (a, b) => { const x = clamp((r - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }; pt.lerp(m, k(.05, .2)).lerp(belt, k(.24, .42)).lerp(m, k(.5, .68)).lerp(this.gun.localToWorld(V().copy(GUN.fore)), k(.8, .95)); } pt.sub(t2.copy(h.palm).applyQuaternion(hq).applyQuaternion(rq)); this.ik(s, pt, hq, aw); }
  }
}
