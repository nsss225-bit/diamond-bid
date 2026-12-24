'use strict';
/* What each bot decides: where to land, what to pick up, who to shoot, how to get around walls. */
const houseAt = (x, z, m = 0) => WORLD.houses.find(h => x > h.x0 - m && x < h.x1 + m && z > h.z0 - m && z < h.z1 + m);
Object.assign(G, {
  think(e, dt) {
    const A = e.ai, P = e.pos;
    if (e.st === 'plane') { if (this.pl.t > A.jumpAt) this.leavePlane(e); return; }
    if (e.st === 'fall' || e.st === 'chute') { const dx = A.land.x - P.x, dz = A.land.z - P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, d / 12); e.mvx = dx / d * k; e.mvz = dz / d * k; if (d > 3) e.yaw = Math.atan2(-dx, -dz); return; }
    A.t -= dt; A.lookT = (A.lookT || 0) - dt; if (A.t <= 0) { A.t = rand(.22, .4); this.decide(e); }
    const g = this.gun(e), T = A.tgt; e.crouch = false; let sp = 5.3;
    if (T && T.st !== 'dead' && A.los && (g || T.pos.distanceToSquared(P) < 16)) {
      const o = this.eye(e), a = new V3(T.pos.x, T.pos.y + (T.st === 'car' ? 1 : T.crouch ? .75 : 1.12), T.pos.z), d = a.distanceTo(o), v = a.sub(o).normalize(), W = g && GUN[g.k]; e.yaw += angDiff(e.yaw, Math.atan2(-v.x, -v.z)) * Math.min(1, dt * 9); e.pitch = damp(e.pitch, Math.asin(clamp(v.y, -1, 1)), 9, dt); e.aimT = .6;
      if (this.time > A.seen && Math.abs(angDiff(e.yaw, Math.atan2(-v.x, -v.z))) < .16) {
        A.burst -= dt; if (A.burst < -rand(.25, .9)) A.burst = rand(.35, .9);
        if (!g) { if (d < 1.8) this.fire(e, v); } else if ((A.burst > 0 || d < 14) && d < W.bot * 1.5) { const L = LEVEL[this.level], settle = clamp(1.5 - (this.time - A.seen) * .28, .7, 1.5), er = (.26 + d * .0155) * L.err * (T.bot ? 2 : 1) * settle * (g.k === 'sr' ? .62 : 1) * (Math.hypot(T.vel.x, T.vel.z) > 5 ? 1.3 : 1) / Math.max(d, 2); v.x += gauss() * er; v.y += gauss() * er * .7; v.z += gauss() * er; this.fire(e, v.normalize()); }
      }
      if (g && d > 25 && e.id % 3 === 0 && A.burst > 0) e.crouch = true;
      A.sideT -= dt; if (A.sideT <= 0) { A.sideT = rand(.7, 1.9); A.strafe = pick([-1, 1, 1, -1, 0]); } const want = g ? W.bot * .45 : 0, f = d > want + 8 ? 1 : d < want * .4 ? -.7 : 0, F = fwd(e.yaw); this.steer(e, F.x * f - F.z * A.strafe, F.z * f + F.x * A.strafe, dt); sp = e.crouch ? 1.8 : g ? 3.4 : 5.8;
    } else {
      if (A.lookT > 0 && A.look) { const dx = A.look.x - P.x, dz = A.look.z - P.z; e.yaw += angDiff(e.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 7); e.aimT = Math.max(e.aimT, .2); } else e.pitch = damp(e.pitch, 0, 4, dt);
      let gl = A.goal; if (gl) { const w = this.route(e, gl), dx = w.x - P.x, dz = w.z - P.z, d = Math.hypot(dx, dz); if (Math.hypot(gl.x - P.x, gl.z - P.z) < .8) { A.goal = null; e.mvx = e.mvz = 0; } else { this.steer(e, dx / (d || 1), dz / (d || 1), dt); if (!(A.lookT > 0)) e.yaw += angDiff(e.yaw, Math.atan2(-e.mvx, -e.mvz)) * Math.min(1, dt * 7); } } else e.mvx = e.mvz = 0; if (e.heal > 0) { e.mvx = e.mvz = 0; e.crouch = true; }
    }
    e.sp = sp;
  },
  decide(e) {
    const A = e.ai, P = e.pos, g = this.gun(e), W = g && GUN[g.k]; this.loot(e);
    /* pick the gun that has bullets */
    if (g && g.m <= 0 && !e.ammo[W.ammo]) { const o = e.guns[1 - e.slot]; if (o && (o.m > 0 || e.ammo[GUN[o.k].ammo] > 0)) this.swap(e, 1 - e.slot); else e.ammo[W.ammo] += W.mag * 2; }
    /* see */
    const o = this.eye(e), F = fwd(e.yaw); let best = null, bd = 1e9; const C = []; for (const t of this.ents) { if (t === e || t.st === 'dead' || t.st === 'plane' || t.st === 'fall') continue; const dx = t.pos.x - P.x, dz = t.pos.z - P.z, d = Math.hypot(dx, dz), far = t.bot ? (this.time < 130 ? 20 : this.time < 240 ? 34 : 70) : Math.min(this.time < 80 ? 50 : 200, t.crouch ? 55 : 95); if (d > far) continue; if (d > 13 && (dx * F.x + dz * F.z) / d < .1 && t !== e.lastHit) continue; C.push([d, t]); }
    C.sort((a, b) => a[0] - b[0]); for (const [d, t] of C.slice(0, 3)) { const v = new V3(t.pos.x, t.pos.y + (t.crouch ? .8 : 1.3), t.pos.z).sub(o), L = v.length(); v.normalize(); if (raycast(o, v, L) >= L - .5) { best = t; bd = d; break; } }
    if (best) { if (A.tgt !== best || !A.los) A.seen = this.time + LEVEL[this.level].react * rand(.7, 1.5) + bd * .004; A.tgt = best; A.los = true; A.last = best.pos.clone(); A.lostT = this.time; } else { A.los = false; if (A.tgt && this.time - (A.lostT || 0) > 5) A.tgt = null; }
    if (A.los && g) return; if (g && g.m < W.mag * .5) this.reload(e); if (e.hp < 62 && e.med > 0 && !A.los) this.healUp(e);
    const z = this.zone, need = z.shrink || z.t < 28, out = Math.hypot(P.x - z.nx, P.z - z.nz) > Math.max(z.nr * .85, 3) && need || this.outside(e, 4);
    if (out) { if (!A.zg || A.zi !== z.i) { const a = rand(6.28), r = z.nr * Math.sqrt(Math.random()) * .7; A.zg = { x: z.nx + Math.cos(a) * r, z: z.nz + Math.sin(a) * r }; A.zi = z.i; for (let i = 0; i < 6 && groundH(A.zg.x, A.zg.z) > getH(A.zg.x, A.zg.z) + 1; i++) { A.zg.x = lerp(A.zg.x, z.nx, .3) + rand(-3, 3); A.zg.z = lerp(A.zg.z, z.nz, .3) + rand(-3, 3); } } A.goal = A.zg; return; }
    if (A.item && A.item.on && A.goal && this.wants(e, A.item)) return;
    let it = null, bs = 1e9; if (!g || e.guns[1] === null || e.armor < 50 || !e.helm || e.med < 2) for (const i of this.items) { if (!i.on || i.bad?.has(e.id) || !this.wants(e, i)) continue; const d = Math.hypot(i.x - P.x, i.z - P.z); if (d > (g || !GUN[i.k] ? 45 : 200) || Math.abs(i.y - groundH(i.x, i.z)) > 1.3) continue; const s = d * (GUN[i.k] ? (g ? 1 : .35) : 1.1) * (i.k === 'vest' ? .8 : 1); if (s < bs) { bs = s; it = i; } }
    if (it) { A.item = it; A.goal = { x: it.x, z: it.z }; return; } A.item = null;
    if (A.tgt && A.last && g) { A.goal = { x: A.last.x, z: A.last.z }; return; }
    if (!A.goal || this.time > A.wander) { A.wander = this.time + rand(9, 20); const p = Math.random() < .55 ? pick(PLACES) : null; let x, zz; for (let i = 0; i < 12; i++) { x = p ? p.x + rand(-p.r, p.r) : P.x + rand(-70, 70); zz = p ? p.z + rand(-p.r, p.r) : P.z + rand(-70, 70); if (Math.hypot(x - z.nx, zz - z.nz) < Math.max(z.nr, 4) && groundH(x, zz) < getH(x, zz) + 1) break; x = z.nx + rand(-1, 1) * z.nr * .6; zz = z.nz + rand(-1, 1) * z.nr * .6; } A.goal = { x, z: zz }; }
  },
  /* go through the door when the goal and the bot are on different sides of a wall */
  route(e, g) { const P = e.pos, a = houseAt(P.x, P.z), b = houseAt(g.x, g.z); if (a === b) return g; if (a && P.y < a.y + 1.5) { const dx = a.out[0] - a.in[0], dz = a.out[1] - a.in[1], L = Math.hypot(dx, dz), side = Math.abs((P.x - a.in[0]) * dz - (P.z - a.in[1]) * dx) / L; return side > .35 ? { x: a.in[0], z: a.in[1] } : { x: a.out[0], z: a.out[1] }; } if (b) { const dx = b.in[0] - b.out[0], dz = b.in[1] - b.out[1], L = Math.hypot(dx, dz), side = Math.abs((P.x - b.out[0]) * dz - (P.z - b.out[1]) * dx) / L, along = ((P.x - b.out[0]) * dx + (P.z - b.out[1]) * dz) / L; return side < .4 && along > -.9 && along < L + .5 ? { x: b.in[0], z: b.in[1] } : { x: b.out[0], z: b.out[1] }; } return g; },
  steer(e, x, z, dt) {
    const A = e.ai, P = e.pos, L = Math.hypot(x, z); if (L < .05) { e.mvx = e.mvz = 0; return; } const want = Math.atan2(x, z); A.navT = (A.navT || 0) - dt;
    if (A.navT <= 0) { const mv = Math.hypot(P.x - A.lx, P.z - A.lz); A.lx = P.x; A.lz = P.z; if (mv < .12) A.stuck++; else A.stuck = Math.max(0, A.stuck - 1); A.navT = .2; if (A.stuck > 4) { A.stuck = 0; A.det = this.time + rand(.6, 1.6); A.side = rand(1, 2.6) * pick([-1, 1]); A.jam = (A.jam || 0) + 1; if (e.ground) { e.vy = 5; e.ground = false; } if (A.jam > 3) { A.jam = 0; if (A.item) (A.item.bad ||= new Set()).add(e.id); A.item = null; A.goal = null; A.zg = null; } }
      const o = new V3(P.x, P.y + .62, P.z), d = new V3(); let off = 0; for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3]) { const s = a * (e.id % 2 ? 1 : -1); d.set(Math.sin(want + s), 0, Math.cos(want + s)); off = s; if (raycast(o, d, 2.2, true) >= 2.2 && groundH(P.x + d.x * 2, P.z + d.z * 2) - P.y < 2.1) break; } const inside = houseAt(P.x, P.z, 1.9); A.off = inside ? off * (Math.abs(off) < 1.1 ? 1 : .4) : off; }
    const h = want + (this.time < (A.det || 0) ? A.side : A.off || 0); e.mvx = damp(e.mvx, Math.sin(h), 12, dt); e.mvz = damp(e.mvz, Math.cos(h), 12, dt);
  },
});
