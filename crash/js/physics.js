'use strict';
/* Rigid bodies. cannon-es solves cars, barrels, ramps, tower and loose parts against each other;
   the suspension, tyres, ground and round wall are worked out here from groundH(), so ramps and banks are perfectly smooth. */
const GRAV = 25, CV = CANNON.Vec3, CAT = { car: 1, fixed: 2, part: 4, barrel: 8 };
/* box [half width, bottom, top, front, back], cabin [half width, top, front, back], com = centre of mass height */
const HULL = {
  ripper: { b: [1.0, .48, 1.1, -2.35, 2.1], k: [.75, 1.75, -.5, 1.2], com: .66 },
  fang: { b: [.95, .5, 1.25, -2.2, 2.2], k: [.62, 2.1, -.45, 1.1], com: .64 },
  hauler: { b: [1.15, .75, 2.0, -2.9, 2.7], k: [1.05, 3.35, -1.9, 2.5], com: .95 },
  scout: { b: [.98, .5, 1.25, -2.4, 2.2], k: [.75, 1.9, -.8, .9], com: .64 },
  quill: { b: [1.0, .48, 1.05, -2.35, 2.2], k: [.75, 1.7, -.5, 1.4], com: .64 },
};
const PACE = .74; /* how fast every car is, in all modes: 1 was the old, too hectic speed */
const SENS = { low: .72, mid: 1, high: 1.4 };
const PHY = {
  a: new CV(), b_: new CV(), c_: new CV(), d_: new CV(), e_: new CV(),
  init() {
    const w = this.w = new CANNON.World({ gravity: new CV(0, -GRAV, 0), allowSleep: true }); w.solver.iterations = 9; w.defaultContactMaterial.friction = .04; w.defaultContactMaterial.restitution = .22;
    const fixed = (shape, x, y, z, ry = 0) => { const b = new CANNON.Body({ mass: 0, shape, collisionFilterGroup: CAT.fixed, collisionFilterMask: 13 }); b.position.set(x, y, z); b.quaternion.setFromEuler(0, ry, 0); w.addBody(b); return b; };
    this.tower = fixed(new CANNON.Cylinder(TOWER - .15, TOWER - .1, 6, 14), 0, 2.4, 0);
    const v = []; for (const z of [-3.05, 3.05]) for (const [x, y] of [[-6.6, 0], [-2, 1.62], [2, 1.62], [6.6, 0]]) v.push(new CV(x, y, z));
    for (const q of RAMPS) fixed(new CANNON.ConvexPolyhedron({ vertices: v, faces: [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [5, 6, 2, 1], [6, 7, 3, 2], [7, 4, 0, 3]] }), q.x, 0, q.z, -Math.atan2(q.tz, q.tx));
  },
  car(c) {
    const H = HULL[c.def.id], [w, y0, y1, z0, z1] = H.b, [kw, ky, k0, k1] = H.k, m = c.def.mass * 100, b = new CANNON.Body({ mass: m, collisionFilterGroup: CAT.car, collisionFilterMask: 15, linearDamping: 0, angularDamping: .08, allowSleep: false }), box = (w, a, e, f, g) => b.addShape(new CANNON.Box(new CV(w, (e - a) / 2, (g - f) / 2)), new CV(0, (a + e) / 2 - H.com, (f + g) / 2));
    box(w, y0, y1, z0, z1); box(kw, y1, ky, k0, k1); b.updateMassProperties(); c.pts = []; for (const s of [-1, 1]) { for (const z of [z0, z1]) for (const y of [y0, y1]) c.pts.push(new CV(s * w, y - H.com, z)); for (const z of [k0, k1]) c.pts.push(new CV(s * kw, ky - H.com, z)); }
    b.car = c; c.body = b; c.com = H.com; c.up = new CV(0, 1, 0); this.w.addBody(b);
  },
  /* put a car on the ground at c.x, c.z, c.yaw */
  place(c) { const b = c.body; c.y = groundH(c.x, c.z); b.position.set(c.x, c.y + c.com, c.z); b.quaternion.setFromEuler(0, c.yaw, 0); b.velocity.setZero(); b.angularVelocity.setZero(); c.up.set(0, 1, 0); c.wp = 0; c.tip = 0; c.loose = 0; c.jam = 0; c.righting = false; for (const w of c.m.wh) { w.off = 0; w.down = true; w.mark = null; } this.draw(c, 0); },
  /* the body hangs on springs: it leans out of bends, dives under braking, squats on the gas and works over every bump. For the eye only; the driving does not change */
  lean(c, dt) {
    const L = c.m.lean ||= { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, az: 0, ay: 0, d: rand(99) }, B = c.m.body, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw), v = Math.hypot(c.vx, c.vz);
    if (!(dt > 0)) { Object.assign(L, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ax: 0, az: 0, ay: 0, px: c.vx, py: c.vy || 0, pz: c.vz }); B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); for (const w of c.m.wh) w.bump = 0; return; }
    const gx = (c.vx - L.px) / dt, gz = (c.vz - L.pz) / dt, gy = ((c.vy || 0) - L.py) / dt, k = 1 - Math.exp(-11 * dt), heavy = c.def.mass; L.px = c.vx; L.pz = c.vz; L.py = c.vy || 0;
    L.ax += (clamp(gx * cs - gz * sn, -34, 34) - L.ax) * k; L.az += (clamp(-gx * sn - gz * cs, -34, 34) - L.az) * k; L.ay += (clamp(gy, -90, 90) - L.ay) * (1 - Math.exp(-20 * dt)); L.d += v * dt;
    /* loose stones and washboard under each wheel */
    let hv = 0, rl = 0, pt = 0; const rough = c.air ? 0 : clamp(v / 16, 0, 1) * (RACE.on ? .062 + .03 * sstep(5, 9, Math.abs(c.r?.l || 0)) : .034); c.m.wh.forEach((w, i) => { if (!w.on) return; const [x, , z] = w.s.home; w.bump = c.alive && w.down ? (noise(L.d * .52 - z * .52, x * 3 + 7, 3) + .6 * noise(L.d * 1.9 - z * 1.9, x * 3, 9)) * rough : 0; hv += w.bump * .25; rl += w.bump * Math.sign(x) * .25; pt -= w.bump * Math.sign(z) * .25; });
    const K = 130 / Math.sqrt(heavy), D = 9.5 / Math.sqrt(heavy), sp = (p, vel, to) => { for (let n = 0; n < 2; n++) { L[vel] += ((to - L[p]) * K - L[vel] * D) * dt * .5; L[p] += L[vel] * dt * .5; } }, tall = c.def.id === 'hauler' ? 1.25 : 1;
    sp('x', 'vx', clamp(L.az * .0034, -.075, .06) + pt * .55); sp('z', 'vz', clamp(L.ax * .0046 * tall, -.13, .13) + rl * .55); sp('y', 'vy', clamp(-L.ay * .0022, -.13, .09) + (c.air ? .07 : 0) + hv * .6);
    L.x = clamp(L.x, -.13, .13); L.z = clamp(L.z, -.17, .17); L.y = clamp(L.y, -.15, .12); B.rotation.set(L.x, 0, L.z); B.position.set(-L.z * .35, L.y + (c.alive ? Math.sin(U.time.value * 40 + c.i) * .005 * (1 + (c.rev || 0)) : 0), 0);
  },
  draw(c, dt) {
    const m = c.m, b = c.body; m.root.position.set(c.x, c.y, c.z); m.root.quaternion.copy(b.quaternion); { const D = m.dirt, a = D.dA_.value; D.dC.value.copy(m.root.position); D.dQ.value.copy(m.root.quaternion); if (G.state === 'menu') a.x = 0; else if (!c.air) a.x = Math.min(1, a.x + Math.abs(c.sp || 0) * dt * (RACE.on ? .0003 : .0011)); a.y = U.wet.value; } this.lean(c, dt); c.spin -= (c.sp || 0) * dt * (c.lock ? .12 : c.boost ? 1.15 : c.in.th > 0 && c.sp < 9 && !c.air ? 2.2 : 1);
    for (const w of m.wh) if (w.on) { w.m.rotation.x = c.spin / w.r; if (w.f) w.s.rotation.y = c.steer * .45; w.vis = damp(w.vis || 0, clamp(w.off + (w.bump || 0), -.2, .19), w.down ? 30 : 9, dt); w.s.position.y = w.s.home[1] + w.vis; }
    c.disc.visible = c.alive && c.up.y > .5 && G.shared && !G.race && G.state !== 'menu'; /* coloured rings only where everyone shares one far camera */
  },
  part(o, r, wheel) {
    let shape, pts; if (wheel) { shape = new CANNON.Sphere(r); pts = []; for (let i = 0; i < 8; i++) for (const s of [-1, 1]) pts.push(new CV(s * .15, Math.cos(i * .785) * r, Math.sin(i * .785) * r)); }
    else { const g = o.geometry; g.boundingBox || g.computeBoundingBox(); const h = g.boundingBox.getSize(new V3()).multiplyScalar(.5); shape = new CANNON.Box(new CV(Math.max(.06, h.x * .9), Math.max(.06, h.y * .9), Math.max(.06, h.z * .9))); pts = []; for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push(new CV(x * h.x * .9, y * h.y * .85, z * h.z * .9)); }
    const b = new CANNON.Body({ mass: wheel ? 5 : 7, shape, collisionFilterGroup: CAT.part, collisionFilterMask: CAT.car | CAT.fixed, linearDamping: .06, angularDamping: wheel ? .05 : .25, sleepSpeedLimit: .7, sleepTimeLimit: .5 }); b.position.copy(o.position); b.quaternion.copy(o.quaternion); b.pts = pts; b.mu = wheel ? .25 : .55; this.w.addBody(b); return b;
  },
  barrel(q) { const b = new CANNON.Body({ mass: 14, shape: new CANNON.Cylinder(.5, .5, 1.3, 10), collisionFilterGroup: CAT.barrel, collisionFilterMask: 11, angularDamping: .2, linearDamping: .1, sleepSpeedLimit: .7, sleepTimeLimit: .4 }); b.position.set(q.x, groundH(q.x, q.z) + .65, q.z); b.pts = []; for (let i = 0; i < 6; i++) for (const y of [-.65, .65]) b.pts.push(new CV(Math.cos(i * 1.047) * .5, y, Math.sin(i * 1.047) * .5)); b.mu = .5; b.barrel = q; q.body = b; this.w.addBody(b); },
  drop(b) { if (b) this.w.removeBody(b); },
  /* impulse J at offset r from the centre of mass */
  kick(b, r, jx, jy, jz, turn = 1) { const v = b.velocity, i = b.invMass, t = this.d_, o = this.e_; v.x += jx * i; v.y += jy * i; v.z += jz * i; t.set((r.y * jz - r.z * jy) * turn, (r.z * jx - r.x * jz) * turn, (r.x * jy - r.y * jx) * turn); b.invInertiaWorld.vmult(t, o); b.angularVelocity.vadd(o, b.angularVelocity); },
  /* stop one point going through a surface with normal n; returns how hard it hit */
  stop(b, r, nx, ny, nz, pen, e, mu) {
    const w = b.angularVelocity, v = b.velocity, vx = v.x + w.y * r.z - w.z * r.y, vy = v.y + w.z * r.x - w.x * r.z, vz = v.z + w.x * r.y - w.y * r.x, vn = vx * nx + vy * ny + vz * nz, push = Math.min(3, pen * 9), want = Math.max(push, vn < -3 ? -vn * e : 0); if (vn >= want) return 0;
    const mass = (ax, ay, az) => { const t = this.d_, o = this.e_; t.set(r.y * az - r.z * ay, r.z * ax - r.x * az, r.x * ay - r.y * ax); b.invInertiaWorld.vmult(t, o); return b.invMass + t.dot(o); }, j = (want - vn) / mass(nx, ny, nz); this.kick(b, r, nx * j, ny * j, nz * j);
    let tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn; const l = Math.hypot(tx, ty, tz); if (l > .01) { tx /= l; ty /= l; tz /= l; const f = Math.min(mu * j, l / mass(tx, ty, tz)); this.kick(b, r, -tx * f, -ty * f, -tz * f); } return -vn;
  },
  /* ground and outer wall against a body's corner points */
  hold(b, pts, mu, c) {
    const r = this.a, p = b.position; let top = 0; for (const q of pts) {
      b.quaternion.vmult(q, r); const x = p.x + r.x, y = p.y + r.y, z = p.z + r.z, g = groundH(x, z), pen = g - y;
      if (pen > 0 && (pen < .55 || !c)) { const e = .15, gx = clamp((groundH(x + e, z) - groundH(x - e, z)) / .3, -1.2, 1.2), gz = clamp((groundH(x, z + e) - groundH(x, z - e)) / .3, -1.2, 1.2), l = Math.hypot(gx, 1, gz), s = this.stop(b, r, -gx / l, 1 / l, -gz / l, pen, .18, mu); if (s > top) { top = s; if (c) c.gp = [x, z]; } }
      const R = Math.hypot(x, z); if (RACE.on) { if (R < 80 && y < 16) this.stop(b, r, x / R, 0, z / R, 80 - R, .3, .12); } else if (R > R_WALL && y < 9) { const nx = -x / R, nz = -z / R, s = this.stop(b, r, nx, 0, nz, R - R_WALL, .3, c ? .12 : .3); if (c && s > 7 && c.hit <= 0 && G.state !== 'count') { const sp = isSpiked(Math.atan2(z, x)); c.hit = .3; c.stun = Math.max(c.stun, .25); G.impact(c, x, z, (s - 5) * .62 * (sp ? 2 : .55), c.byT > 0 ? c.by : null, sp); } }
    } return top;
  },
  /* suspension, tyres, steering and self-righting for one car */
  drive(c, dt) {
    const d = c.def, b = c.body, I = c.in, q = b.quaternion, F = this.b_, R = this.c_, r = this.a, up = c.up, v = b.velocity, w = b.angularVelocity, n = c.m.wh.length, om = 12.5, m = b.mass; b.updateInertiaWorld();
    q.vmult(new CV(0, 0, -1), F); q.vmult(new CV(1, 0, 0), R); q.vmult(new CV(0, 1, 0), up); c.stun = Math.max(0, c.stun - dt); c.hit = Math.max(0, c.hit - dt); c.byT -= dt; c.pulled = Math.max(0, c.pulled - dt); c.ram = Math.max(0, c.ram - dt);
    const th = c.alive ? clamp(I.th, -1, 1) : 0; c.th = th; const man = c.human >= 0 && c.alive, S_ = man ? SENS[SET.sens] || 1 : 1;
    /* people get a real steering feel: the wheel takes time to turn, comes back to the middle by itself, and gives less lock the faster you go. The computer's drivers keep their own quick hands. */
    if (man) { const a = Math.abs(c.sp || 0), full = d.turn * (1 - .32 * clamp((a - 15) / 25, 0, 1)), lim = clamp((I.th < 0 ? 40 : 30) * S_ / (Math.max(a, 6) * full), 0, 1), t = I.st * lim, back = t * c.steer <= 0 || Math.abs(t) < Math.abs(c.steer), rate = lim * (back ? 6.5 : lerp(4.6, 2.9, clamp(a / 30, 0, 1)) * S_); c.steer += clamp(t - c.steer, -rate * dt, rate * dt); }
    else c.steer = damp(c.steer, c.alive ? I.st : 0, 11, dt); c.boost = c.alive && I.nit && c.nit > .02 && th > 0; if (c.boost) c.nit = Math.max(0, c.nit - dt * .42); else if (G.state === 'fight') c.nit = Math.min(1, c.nit + dt * .045);
    /* springs: one per wheel, straight down to the ground */
    let down = 0; const sag = GRAV / (om * om);
    for (const h of c.m.wh) { h.down = false; if (!h.on || up.y < .3) { h.off = -.16; continue; } r.set(h.s.home[0], -c.com, h.s.home[2]); q.vmult(r, r); const x = b.position.x + r.x, z = b.position.z + r.z, y = b.position.y + r.y, off = groundH(x, z) - y; h.off = off; if (off < -sag || off > .8) { h.off = -.16; continue; } down++; h.down = true; const vy = v.y + w.z * r.x - w.x * r.z, e = .25, slope = clamp(((groundH(x + v.x * .02, z + v.z * .02) - groundH(x, z)) / .02), -12, 12), f = Math.max(0, m / n * (om * om * (off + sag) + (off > .14 ? 420 * (off - .14) : 0) - 1.05 * om * (vy - slope))); this.kick(b, r, 0, f * dt, 0, .9); }
    const grip = Math.min(1, down / n * 1.35); c.air = down === 0; let sp = v.dot(F), la = v.dot(R);
    if (grip > 0) {
      const s0 = sp, l0 = la, top = (RACE.on ? lerp(31.5, d.top, .22) * c.r.tow : d.top) * PACE * (c.boost ? 1.25 : 1) * (c.ram > 0 ? 1.45 : 1), ac = (RACE.on ? lerp(26, d.acc, .35) : d.acc) * PACE * (c.boost ? 1.5 : 1) * (c.ram > 0 ? 2.4 : 1), ctl = c.stun > 0 ? .35 : 1;
      const hb = man && I.hb && sp > 3; if (hb) sp -= Math.min(sp, 5 * dt) * grip; if (th > 0) sp += ac * (hb ? .35 : 1) * th * Math.max(0, 1 - Math.max(0, sp) / top) * dt * 1.5 * ctl + (sp < 0 ? 26 * dt : 0); else if (th < 0) sp += (sp > .5 ? -38 : -16 * Math.max(0, 1 + sp / 13)) * -th * dt * ctl;
      sp *= Math.exp(-(c.alive ? (th ? .12 : .7) + (RACE.on ? .8 * sstep(9, 13, Math.abs(c.r.l)) : 0) : 1.6) * dt); const la0 = Math.abs(la), slide = hb || th < 0 && sp > 8 && Math.abs(man ? I.st : c.steer) > .4; la *= Math.exp(-(c.stun > 0 ? 1.3 : hb ? .9 : slide ? 1.9 : c.boost ? 4.2 : 6.5) * dt); if (man && sp > 3 && la0 > 2) sp += (la0 - Math.abs(la)) * .55; /* the tyres turn part of a slide back into speed */ c.slide = Math.abs(la); c.lock = (th < 0 || hb) && sp > 6;
      /* tyre force acts below the centre of mass: the nose lifts, dives and leans */
      const js = (sp - s0) * grip * m, jl = (la - l0) * grip * m; r.set(-up.x * .5, -up.y * .5, -up.z * .5); this.kick(b, r, F.x * js, F.y * js, F.z * js, .8); this.kick(b, r, R.x * jl, R.y * jl, R.z * jl, .42);
      const yw = w.dot(up), tw = c.steer * d.turn * clamp(sp / 9, -1, 1) * (1 - .32 * clamp((Math.abs(sp) - 15) / 25, 0, 1)) * (hb ? 1.45 : slide ? 1.5 : 1), k = (damp(yw, c.alive ? tw : 0, c.stun > 0 ? 1.6 : man ? 6.5 : 9, dt) - yw) * grip; w.x += up.x * k; w.y += up.y * k; w.z += up.z * k;
    } else { c.slide = 0; c.lock = false; w.y += (c.steer * 1.2 - w.y) * dt * (c.alive && up.y > .5 ? 1 : 0); }
    /* anti-roll bar: keeps normal driving on its wheels and lets go after a hard hit */
    if (c.alive && up.y > .3 && !c.righting) { const hold = c.loose > 0 ? .12 : 1, k = (c.air ? 26 : 60) * hold * dt, dm = Math.exp(-(c.air ? 3 : 2) * hold * dt), yw = w.dot(up); w.x -= up.x * yw; w.y -= up.y * yw; w.z -= up.z * yw; w.scale(dm, w); w.x += up.x * yw - up.z * k; w.y += up.y * yw; w.z += up.z * yw + up.x * k; } c.loose = Math.max(0, (c.loose || 0) - dt);
    c.sp = sp; c.rev = damp(c.rev, clamp(Math.abs(sp) / (d.top * PACE) + (c.boost ? .25 : 0) + (th > 0 ? .12 : 0), 0, 1.4), 6, dt);
    /* on its side or roof: wait a moment, then roll back onto the wheels */
    if (c.alive && up.y < .55 && Math.hypot(v.x, v.y, v.z) < 9) c.tip += dt; else if (up.y > .8) { c.tip = 0; c.righting = false; } if (c.tip > .8 && !c.righting) { c.righting = true; c.rt = .9; v.y = 7.5; c.flips = (c.flips || 0) + 1; }
    if (c.righting) { c.rt -= dt; let ax = -up.z, az = up.x; const l = Math.hypot(ax, az); if (l < .15) { ax = F.x; az = F.z; } else { ax /= l; az /= l; } const a = Math.acos(clamp(up.y, -1, 1)), k = Math.min(9, a * 7), g = Math.min(1, dt * 14); w.x += (ax * k - w.x) * g; w.z += (az * k - w.z) * g; if (c.rt <= 0) { c.righting = false; c.tip = up.y < .55 ? .4 : 0; } }
    /* hung up on a ramp edge or another car with the throttle on: hop clear */
    if (c.alive && Math.abs(th) > .3 && up.y > .5 && Math.hypot(v.x, v.z) < 2) c.jam += dt * (down < n ? 1 : .45); else c.jam = Math.max(0, c.jam - dt * 3);
    if (c.jam > .8) { c.jam = 0; let dx = 0, dz = 0, near = 7; for (const q of RAMPS) { const x = b.position.x - q.x, z = b.position.z - q.z; if (Math.hypot(x, z) < 8.5) { const k = Math.sign(-x * q.tz + z * q.tx) || 1; dx = -q.tz * k; dz = q.tx * k; near = 0; } } for (const o of G.cars) if (o !== c) { const x = c.x - o.x, z = c.z - o.z, l = Math.hypot(x, z); if (l < near) { near = l; dx = x / (l || 1); dz = z / (l || 1); } } const k = Math.sign(th); v.x = dx * 5 + F.x * k * 3; v.z = dz * 5 + F.z * k * 3; v.y = 5; }
    v.y = Math.min(v.y, 13); const L = w.length(); if (L > 9) w.scale(9 / L, w);
  },
  /* game code changes c.vx, c.vy, c.vz and c.w directly; carry that into the body and back */
  into(c) { c.body.velocity.set(c.vx, c.vy, c.vz); c.body.angularVelocity.y += c.w - c.wp; c.wp = c.w; },
  back(c) { const b = c.body, v = b.velocity, q = b.quaternion, F = this.b_, up = c.up; q.vmult(new CV(0, 1, 0), up); q.vmult(new CV(0, 0, -1), F); c.x = b.position.x - up.x * c.com; c.y = b.position.y - up.y * c.com; c.z = b.position.z - up.z * c.com; c.vx = v.x; c.vy = v.y; c.vz = v.z; c.w = c.wp = b.angularVelocity.y; if (Math.hypot(F.x, F.z) > .35) c.yaw = Math.atan2(-F.x, -F.z); },
  step(dt) {
    const n = Math.max(1, Math.ceil(dt / .0112)), h = dt / n, cars = G.cars, W = this.w;
    for (let k = 0; k < n; k++) {
      for (const c of cars) { this.into(c); c.was = c.air; this.drive(c, h); }
      for (const b of W.bodies) if (b.mass) { (b.pv ||= new CV()).copy(b.velocity); (b.pw ||= new CV()).copy(b.angularVelocity); }
      W.step(h);
      for (const b of W.bodies) if (b.pts && b.sleepState !== 2) { b.updateInertiaWorld(); this.hold(b, b.pts, b.mu); }
      for (const c of cars) { const vy = c.body.velocity.y; c.body.updateInertiaWorld(); const s = this.hold(c.body, c.pts, c.alive ? .3 : .6, c); if (RACE.on) RACE.bump(c); this.back(c); if (c.was && !c.air && vy < -7) G.landed(c); if (s > 9 && c.hit <= 0 && c.up.y < .6) { c.hit = .3; G.impact(c, c.gp[0], c.gp[1], (s - 7) * .8, c.byT > 0 ? c.by : null); } }
      this.hits();
    }
  },
  /* find the hardest contact of every touching pair, using speeds from just before the solver ran */
  hits() {
    const best = new Map(); for (const q of this.w.contacts) { const { bi, bj, ri, rj, ni } = q; if (!(bi.car || bj.car)) continue; const V = (b, r) => b.mass && b.pv ? [b.pv.x + b.pw.y * r.z - b.pw.z * r.y, b.pv.y + b.pw.z * r.x - b.pw.x * r.z, b.pv.z + b.pw.x * r.y - b.pw.y * r.x] : [0, 0, 0], A = V(bi, ri), B = V(bj, rj), s = (A[0] - B[0]) * ni.x + (A[1] - B[1]) * ni.y + (A[2] - B[2]) * ni.z, k = bi.id * 4096 + bj.id, o = best.get(k); if (s > 0 && (!o || s > o.s)) best.set(k, { s, bi, bj, x: bi.position.x + ri.x, z: bi.position.z + ri.z, n: [ni.x, ni.y, ni.z] }); }
    for (const { s: s0, bi, bj, x, z, n } of best.values()) {
      const s = s0 / PACE; /* crashes hurt as much as they did at the old speed */ if (bi.car && bj.car) G.clash(bi.car, bj.car, -n[0], -n[1], -n[2], x, z, s); else { const c = bi.car || bj.car, o = bi.car ? bj : bi; if (o.barrel) { c.body.wakeUp(); if (s > 8) G.popBarrel(o.barrel, c.byT > 0 ? c.by : c); } else if (!o.mass && s > 7 && c.hit <= 0 && Math.abs(n[1]) < .6) { c.hit = .3; c.stun = Math.max(c.stun, .25); G.impact(c, x, z, (s - 5) * .62 * (o === this.tower ? 1.5 : .8), c.byT > 0 ? c.by : null, o === this.tower); } }
    }
  },
};
/* Tyre marks: a long ribbon of quads that darken the sand; the oldest are reused first. */
class Marks {
  constructor(n = 16000) {
    this.n = n; this.i = 0; const g = this.g = new THREE.BufferGeometry(), ix = new Uint32Array(n * 6); this.p = new Float32Array(n * 12); this.a = new Float32Array(n * 12); for (let i = 0; i < n; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('a', new THREE.BufferAttribute(this.a, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    /* a = across, along (metres), strength */
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { t: { value: SURF.rough.A } }, vertexShader: 'attribute vec3 a;varying vec3 v;varying vec2 w;void main(){v=a;w=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 v;varying vec2 w;uniform sampler2D t;void main(){float x=abs(v.x);float e=smoothstep(1.,.72,x);float tread=.55+.45*smoothstep(-.25,.25,sin(v.y*26.+x*5.));float n=.55+.6*texture2D(t,w*.9).r;float k=clamp(e*mix(tread,1.,smoothstep(.45,.8,v.z))*n*v.z,0.,.85);gl_FragColor=vec4(mix(vec3(1.),vec3(.20,.17,.16),k),1.);}' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
  }
  clear() { this.i = 0; this.full = false; this.g.setDrawRange(0, 0); }
  /* one wheel: extend its mark when it has rolled far enough */
  roll(h, x, z, w, k) {
    const o = h.mark; if (!o) { h.mark = { x, z, d: 0 }; return; } const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz); if (l < .4) return; if (l > 3) { h.mark = { x, z, d: 0 }; return; }
    const nx = -dz / l * w, nz = dx / l * w, L = [x - nx, z - nz], R = [x + nx, z + nz], A = o.L || [o.x - nx, o.z - nz], B = o.R || [o.x + nx, o.z + nz], i = this.i * 12, d = o.d + l; [A, B, L, R].forEach((q, j) => { this.p.set([q[0], groundH(q[0], q[1]) + .035, q[1]], i + j * 3); this.a.set([j % 2 ? 1 : -1, j < 2 ? o.d : d, j < 2 ? o.k ?? 0 : k], i + j * 3); });
    h.mark = { x, z, L, R, d, k }; this.lo = Math.min(this.lo ?? 1e9, this.i); this.hi = Math.max(this.hi ?? 0, this.i); if (++this.i >= this.n) { this.i = 0; this.full = true; }
  }
  flush() { if (this.lo === undefined) return; for (const k of ['position', 'a']) { const t = this.g.attributes[k]; t.addUpdateRange(this.lo * 12, (this.hi - this.lo + 1) * 12); t.needsUpdate = true; } this.g.setDrawRange(0, (this.full ? this.n : this.i) * 6); this.lo = this.hi = undefined; }
}
