/* A soldier: motion-captured legs, a procedural aiming layer on top, and both hands solved onto the rifle */
import * as THREE from 'three';
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), q1 = Q(), q2 = Q(), q3 = Q(), q4 = Q(), ID = Q(), m1 = new THREE.Matrix4();
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
export const GUN = { s: 1.16, grip: V().set(0, -.062, -.088), fore: V().set(0, -.03, .15), mag: V().set(0, -.12, .035), muzzle: V().set(0, 0, .36), eject: V().set(-.03, .005, -.01) };
export const LONG = { s: 1.05, grip: V().set(0, -.108, -.285), fore: V().set(0, -.04, .02), mag: V().set(0, -.13, -.13), muzzle: V().set(0, 0, .73), eject: V().set(-.03, .01, -.16), bolt: V().set(-.066, -.03, -.218), eye: V().set(0, .062, -.46) };
GUN.eye = V().set(0, .098, -.2);

export function unpack(m) { if (m.ready) return m; for (const k in m.clips) { const c = m.clips[k]; c.q = new Int16Array(bytes(c.q)); c.h = new Float32Array(bytes(c.h)); } m.ready = true; return m; }

export class Body {
  constructor(model, moves, gun) {
    this.mv = unpack(moves); this.root = new THREE.Group(); this.model = model; this.root.add(model); this.gun = gun; this.spec = GUN; this.act = null; this.ak = 0; this.nb = moves.bones.length; this.b = moves.bones.map(n => model.getObjectByName(n)); this.ix = Object.fromEntries(moves.names.map((n, i) => [n, i]));
    this.root.updateMatrixWorld(true); const pm = this.b[0].parent.matrixWorld; this.pmi = pm.clone().invert(); this.pq = pm.decompose(V(), Q(), V()) && Q(); { const s = V(); pm.decompose(V(), this.pq, s); } this.pqi = this.pq.clone().invert();
    this.L = new Float32Array(this.nb * 4); this.A = new Float32Array(this.nb * 4); this.H = V(); this.HA = V(); this.ph = Math.random(); this.t = Math.random() * 9; this.th = 0; this.dir = 1; this.w = { still: 1, walk: 0, run: 0 }; this.cr = 0; this.aw = 0; this.spd = 0; this.rec = 0; this.recV = 0; this.kick = 0; this.fl = V(); this.flV = V(); this.rel = 0; this.gq = Q(); this.gp = V(); this.air = 0; this.lean = V(); this.dead = null; this.snap = null;
    this.up = {}; for (const s of ['Left', 'Right']) this.up[s] = [this.b[this.ix[s + 'Arm']], this.b[this.ix[s + 'ForeArm']], this.b[this.ix[s + 'Hand']], this.b[this.ix[s + 'HandMiddle1']]];
    for (const s of ['Left', 'Right']) this.up[s + 'Leg'] = [this.b[this.ix[s + 'UpLeg']], this.b[this.ix[s + 'Leg']], this.b[this.ix[s + 'Foot']]]; this.soles(); this.drop = 0;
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
  /* find heel, ball and toe under each boot in the rest pose, then how high every clip must sit for those to touch the floor */
  soles() { if (this.mv.sole) { this.sole = {}; for (const s in this.mv.sole) this.sole[s] = this.mv.sole[s].map(([i, p]) => [this.b[i], p]); return; } this.findSoles(); this.mv.sole = {}; for (const s in this.sole) this.mv.sole[s] = this.sole[s].map(([b, p]) => [this.b.indexOf(b), p]); this.lift(); }
  findSoles() {
    const at = n => this.pos(this.b[this.ix[n]], V()), hip = at('Hips'), up = at('Head').sub(hip).normalize(), x = at('LeftArm').sub(at('RightArm')); x.addScaledVector(up, -x.dot(up)).normalize(); const f = x.clone().cross(up); let lo = 1e9; const v = V();
    this.model.traverse(o => { if (o.isSkinnedMesh) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) lo = Math.min(lo, v.fromBufferAttribute(p, i).dot(up)); } }); this.sole = {};
    this.model.updateMatrixWorld(true); const best = {}; this.model.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const g = o.geometry.attributes, B = o.skeleton.bones; for (let i = 0; i < g.position.count; i++) { let w = 0, n = 0; for (let k = 0; k < 4; k++) { const x = g.skinWeight.getComponent(i, k); if (x > w) { w = x; n = g.skinIndex.getComponent(i, k); } } const b = B[n]; let key = null; for (const s of ['Left', 'Right']) { if (b === this.b[this.ix[s + 'Foot']]) key = s + 'F'; if (b === this.b[this.ix[s + 'ToeBase']]) key = s + 'T'; } if (!key || w < .6) continue; o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); (best[key] ||= []).push([v.dot(f), v.dot(up), v.clone(), b]); } });
    for (const s of ['Left', 'Right']) { this.sole[s] = []; for (const [k, N] of [['F', 4], ['T', 6]]) { const L = best[s + k] || []; let a = 1e9, z = -1e9; for (const x of L) { a = Math.min(a, x[0]); z = Math.max(z, x[0]); } const bin = []; for (const x of L) { const n = Math.min(N - 1, (x[0] - a) / (z - a + 1e-6) * N | 0); if (!bin[n] || x[1] < bin[n][1]) bin[n] = x; } for (const x of bin) if (x) this.sole[s].push([x[3], x[3].worldToLocal(x[2].clone())]); } }
  }
  lift() {
    if (!this.mv.lift) { const h = V(), q = new Float32Array(this.nb * 4), rest = this.b.map(b => b.quaternion.clone()), rp = this.b[0].position.clone(); this.mv.lift = {}; for (const n in this.mv.clips) { if (/^(top|hop|hang|leap|climb)$/.test(n)) { this.mv.lift[n] = 0; continue; } let m = 1e9; const N = /^(d\d|death)$/.test(n) ? 1 : 20; for (let i = 0; i < N; i++) { q.fill(0); h.set(0, 0, 0); this.sample(n, i / N, 1, q, h); Body.norm(q); this.apply(q, h); this.root.updateMatrixWorld(true); m = Math.min(m, this.low('Left'), this.low('Right')); } this.mv.lift[n] = -m; } this.b.forEach((b, i) => b.quaternion.copy(rest[i])); this.b[0].position.copy(rp); this.root.updateMatrixWorld(true); for (const n in this.mv.clips) { const c = this.mv.clips[n]; for (let i = 1; i < c.h.length; i += 3) c.h[i] += this.mv.lift[n]; } }
  }
  low(s) { let m = 1e9; for (const [b, p] of this.sole[s]) m = Math.min(m, t4.copy(p).applyMatrix4(b.matrixWorld).y); return m; }
  /* feet: send the stride in the direction of travel while the hips stay square, and never let a boot pass through the floor */
  legs(dt, slip, k, air) {
    const gy = this.root.position.y, rq = this.root.quaternion, w = 1 - clamp(air * 1.6, 0, 1); this.root.updateMatrixWorld(true); const l = this.low('Left') - gy, r = this.low('Right') - gy; this.drop = damp(this.drop, clamp(Math.min(l, r), -.06, .24) * w, 7, dt); const hip = this.b[0], hp = this.pos(hip, V()); hp.y -= this.drop; hip.position.copy(hip.parent.worldToLocal(hp.clone())); this.root.updateMatrixWorld(true);
    const gap = clamp(Math.min(this.low('Left'), this.low('Right')) - gy, 0, .12) * w; const d0 = V().set(Math.sin(this.tp), 0, Math.cos(this.tp)).applyQuaternion(rq), d1 = V().set(Math.sin(this.tp + slip), 0, Math.cos(this.tp + slip)).applyQuaternion(rq);
    for (const s of ['Left', 'Right']) { const ft = this.up[s + 'Leg'][2], a = this.pos(ft, V()), q = this.mq(ft, Q()), low = this.low(s) - gy, along = V().copy(a).sub(hp).dot(d0); if (Math.abs(slip) < .02 && low * w > -.002 && gap < .002) continue; a.addScaledVector(d0, -along).addScaledVector(d1, along * k); a.y -= Math.min(gap, low) * w; q.premultiply(q1.setFromAxisAngle(Y, slip * .3)); this.ik(s + 'Leg', a, Q().copy(q), 1); const again = this.low(s) - gy; if (again * w < -.004) { const b = this.pos(ft, V()); b.y -= again; this.ik(s + 'Leg', b, q, 1); } }
  }
  /* read how the mocap actor holds the rifle, so that ours sits in the same hands */
  calibrate() {
    this.A.fill(0); this.HA.set(0, 0, 0); this.sample('aim', 0, 1, this.A, this.HA); Body.norm(this.A); this.apply(this.A, this.HA); this.root.updateMatrixWorld(true); this.hold = {};
    for (const s of ['Left', 'Right']) { const [, , h, f] = this.up[s], q = this.mq(h, Q()), palm = this.pos(f, V()).sub(this.pos(h, t1)).multiplyScalar(.82).applyQuaternion(q.clone().invert()); this.hold[s] = { q, palm, at: this.pos(h, V()).add(palm.clone().applyQuaternion(q)) }; }
    const d = this.hold.Left.at.clone().sub(this.hold.Right.at), g = GUN.fore.clone().sub(GUN.grip); const G = Q().setFromUnitVectors(g.normalize(), d.clone().normalize()); this.g0 = d.length(); const gi = G.clone().invert(); this.G0 = G;
    for (const s in this.hold) this.hold[s].q.premultiply(gi); const cq = this.mq(this.chest, Q()); this.off = this.hold.Right.at.clone().sub(this.pos(this.chest, V())).applyQuaternion(cq.clone().invert()); this.hq = this.mq(this.head, Q()); this.chest0 = this.mq(this.chest, Q());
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
    if (sp > .3) { let a = Math.atan2(p.vx, p.vz); /* he stands with his left side forward, so a step to the right is the left step run backwards: that keeps his waist nearly straight both ways */ const e = this.dir > 0 ? .15 : -.15; if (a > 1.1 + e || a < -2 - e) { this.dir = -1; a = wrap(a + Math.PI); } else this.dir = 1; this.th += wrap(a - this.th) * (1 - Math.exp(-11 * dt)); } else this.th = damp(this.th, 0, 7, dt);
    const walkV = C.walk.v, runV = C.run.v, mw = clamp(s / (walkV * .85), 0, 1), rw = clamp((s - walkV * 1.15) / (runV * .72 - walkV * 1.15), 0, 1), W = [];
    const still = aw > .5 ? 'aim' : (this.guard || 'idle'); if (this.still !== still) { this.stillP = this.still; this.still = still; this.sx = this.stillP ? 1 : 0; } this.sx = Math.max(0, (this.sx || 0) - dt * 4);
    this.tp = clamp(this.th * .5, -.22, .14 - cr * .14) * (1 - Math.exp(-s * 3)); const slip = this.th - this.tp, side = 1 - .32 * Math.min(1, Math.abs(Math.sin(slip))); this.fast = rw * mw;
    const T = n => (this.t / C[n].d) % 1, S = (1 - cr) * (1 - mw); W.push([still, T(still), S * (1 - this.sx)]); if (this.sx) W.push([this.stillP, T(this.stillP), S * this.sx]); W.push(['cidle', T('cidle'), cr * (1 - mw)]);
    const mv = [['walk', (1 - cr) * mw * (1 - rw)], ['run', (1 - cr) * mw * rw], ['cwalk', cr * mw]]; let st = 0, sw = 0; for (const [n, w] of mv) { st += C[n].v * C[n].d * w; sw += w; } if (sw > .001) this.ph = (this.ph + this.dir * dt * s / (st / sw * side) + 4) % 1; for (const [n, w] of mv) if (w > .001) W.push([n, (this.ph + C[n].ph) % 1, w]);
    for (const [n, u, w] of W) if (w > .001) this.sample(n, u, w, L, H); if (p.air > .01 && C.jump) { const k = p.air; for (let i = 0; i < L.length; i++) L[i] *= 1 - k; H.multiplyScalar(1 - k); this.sample('jump', .45, k, L, H); }
    const ac = p.act; this.ak = damp(this.ak, ac ? 1 : 0, ac ? 20 : 13, dt); if (ac) { if (this.act && this.act.n !== ac.n) { this.actP = this.act; this.ax = this.ak > .3 ? 1 : 0; } this.act = { n: ac.n, u: ac.u }; } this.ax = Math.max(0, (this.ax || 0) - dt * 7); const A0 = this.act, k0 = this.ak; if (A0 && k0 > .02 && C[A0.n]) { for (let i = 0; i < L.length; i++) L[i] *= 1 - k0; H.multiplyScalar(1 - k0); this.sample(A0.n, A0.u, k0 * (1 - this.ax), L, H); if (this.ax) this.sample(this.actP.n, this.actP.u, k0 * this.ax, L, H); this.tp *= 1 - k0; }
    Body.norm(L); H.applyAxisAngle(Y, this.tp); this.apply(L, H); const hips = this.b[0]; const lc = this.mq(this.chest, Q()); this.turn(hips, q1.setFromAxisAngle(Y, this.tp));
    /* lean into speed changes */
    this.lean.x = damp(this.lean.x, clamp((p.az || 0) * .018, -.16, .2) + s * .016 * this.dir, 7, dt) * (1 - k0 * .6); this.lean.z = damp(this.lean.z, clamp(-(p.ax || 0) * .016, -.18, .18), 7, dt); this.turn(hips, q1.setFromEuler(new THREE.Euler(this.lean.x * .45, 0, this.lean.z * .6))); this.legs(dt, slip * (1 - k0), side, Math.max(p.air, k0));
    this.flV.addScaledVector(this.fl, -160 * dt).multiplyScalar(Math.exp(-13 * dt)); this.fl.addScaledVector(this.flV, dt); this.recV += (-this.rec * 420 - this.recV * 24) * dt; this.rec += this.recV * dt; this.kick = damp(this.kick, 0, 22, dt);
    if (aw > .01) {
      const A = this.A; A.fill(0); this.HA.set(0, 0, 0); this.sample('aim', T('aim'), 1, A, this.HA); Body.norm(A);
      const keep = this.b.map(b => b.quaternion.clone()), kp = hips.position.clone(); this.apply(A, this.HA); const ac = this.mq(this.chest, Q()); this.b.forEach((b, i) => b.quaternion.copy(keep[i])); hips.position.copy(kp);
      const pitch = q4.setFromAxisAngle(X, -p.pitch * .72 + this.lean.x * .55 + cr * .12 + .05); const want = ac.slerp(lc, .16 + .1 * mw).premultiply(pitch); const cur = this.mq(this.chest, Q()), D = want.multiply(cur.invert()), d3 = Q().slerp(D, aw / 3); for (const n of ['Spine', 'Spine1', 'Spine2']) this.turn(this.b[this.ix[n]], q1.copy(d3));
      for (const s of ['Left', 'Right']) for (const n of ['Shoulder', 'Arm', 'ForeArm', 'Hand']) { const i = this.ix[s + n]; this.b[i].quaternion.slerp(q1.fromArray(A, i * 4), aw); } for (let i = this.ix.LeftHand; i < this.nb; i++) if (/Hand./.test(this.mv.names[i])) this.b[i].quaternion.slerp(q1.fromArray(A, i * 4), aw);
      const hw = Q().copy(this.hq).premultiply(q1.setFromAxisAngle(X, -p.pitch * .85 + .04)), hp = this.mq(this.head.parent, q2).invert(); this.head.quaternion.slerp(hp.multiply(hw), aw * .85);
    }
    if (this.fl.lengthSq() > 1e-6) this.turn(this.b[this.ix.Spine1], q1.setFromEuler(new THREE.Euler(this.fl.x, 0, this.fl.z)));
    this.root.updateMatrixWorld(true); this.carryGun(1 - aw); if (aw > .01) this.aimGun(p, aw); if (p.pin) for (const s of ['Left', 'Right']) this.ik(s, V().copy(p.pin[s]), this.mq(this.up[s][2], Q()), p.pin.w);
  }
  carryGun(w) { const [, , h] = this.up.Right, H = this.hold.Right, q = this.mq(h, q1), at = this.pos(h, t1); t2.copy(H.palm).applyQuaternion(q).applyQuaternion(this.root.quaternion).add(at); const gq = q.multiply(q2.copy(H.q).invert()).premultiply(this.root.quaternion); this.gq.copy(gq); this.gp.copy(t2).sub(t3.copy(this.spec.grip).multiplyScalar(this.spec.s).applyQuaternion(gq)); this.gun.quaternion.copy(this.gq); this.gun.position.copy(this.gp); this.gun.updateMatrixWorld(true); }
  aimGun(p, aw) {
    const rq = this.root.quaternion, cq = this.mq(this.chest, Q()), grip = V().copy(this.off).applyQuaternion(cq).applyQuaternion(rq).add(this.pos(this.chest, t1)); const sw = this.t, mvb = clamp(this.spd / 4, 0, 1), c = p.carry || 0;
    const e = new THREE.Euler(-p.pitch - this.rec * .5 + Math.sin(sw * 1.3) * .004 + Math.sin(this.ph * 12.57) * .012 * mvb + c * .42, (p.yawOff || 0) + Math.sin(sw * .9) * .004 + Math.sin(this.ph * 6.28) * .014 * mvb + c * .75, c * -.35, 'YXZ'); let r = p.reload || 0, rk = r > 0 ? Math.sin(Math.min(1, Math.min(r, 1 - r) * 6) * 1.57) : 0; const bk = p.bolt > 0 ? Math.sin(p.bolt * 3.14) : 0; e.x -= rk * .28 + bk * .05; e.z += rk * .38 + bk * .16; const gq = Q().setFromEuler(e);
    if (c) grip.add(t2.set(.05 * c, -.1 * c, -.04 * c).applyQuaternion(rq)); const wq = Q().copy(rq).multiply(gq); if (p.fpv) grip.add(t2.set(.015, -.075, .1).multiplyScalar(1 - c * .6).applyQuaternion(rq)); grip.add(t2.set(0, 0, -this.kick * .032).applyQuaternion(wq)); this.gun.quaternion.slerp(wq, aw); this.gun.position.lerp(t2.copy(grip).sub(t3.copy(this.spec.grip).multiplyScalar(this.spec.s).applyQuaternion(wq)), aw); this.gun.updateMatrixWorld(true); const gl = Q().copy(rq).invert().multiply(this.gun.quaternion);
    for (const s of ['Right', 'Left']) { const h = this.hold[s], pt = V().copy(s === 'Right' ? this.spec.grip : this.spec.fore), hq = Q().copy(gl).multiply(h.q); this.gun.localToWorld(pt); if (s === 'Left' && r > 0) { /* down to the belt and back with a magazine */ const m = this.gun.localToWorld(V().copy(this.spec.mag)), belt = this.pos(this.b[0], V()).add(t2.set(.2, .06, .16).applyQuaternion(rq)), k = (a, b) => { const x = clamp((r - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }; pt.lerp(m, k(.05, .2)).lerp(belt, k(.24, .42)).lerp(m, k(.5, .68)).lerp(this.gun.localToWorld(V().copy(this.spec.fore)), k(.8, .95)); } if (s === 'Right' && p.bolt > 0 && this.spec.bolt) { const b = p.bolt, k = (a, c) => { const x = clamp((b - a) / (c - a), 0, 1); return x * x * (3 - 2 * x); }; pt.lerp(this.gun.localToWorld(V().copy(this.spec.bolt).add(t4.set(-.02, .02 * k(.2, .35), -.09 * (k(.3, .45) - k(.5, .65))))), k(.04, .2) - k(.78, .97)); } pt.sub(t2.copy(h.palm).applyQuaternion(hq).applyQuaternion(rq)); this.ik(s, pt, hq, aw); }
  }
  /* sling a rifle across the back; w eases it there from the hands */
  sling(gun, spec, w, side) { const c = this.mq(this.chest, Q()).multiply(q2.copy(this.chest0).invert()), rq = this.root.quaternion, q = Q().copy(rq).multiply(c).multiply(q1.setFromEuler(new THREE.Euler(-1.57, 0, side * .5, 'ZXY'))), at = V().set(side * .02, .06, -.27 - (side > 0 ? 0 : .05)).applyQuaternion(c).applyQuaternion(rq).add(this.pos(this.chest, t1)); if (w >= 1) { gun.quaternion.copy(q); gun.position.copy(at); } else { gun.quaternion.slerp(q, w); gun.position.lerp(at, w); } gun.updateMatrixWorld(true); }
}
