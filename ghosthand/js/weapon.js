/* Your two weapons: handling, recoil, the smart scope and ballistics. */
import { THREE, V3, G, clamp, lerp, damp, rand, v3 } from './core.js';
import { M } from './gfx.js';
import { ray, heightAt } from './world.js';
import { FX, Snd } from './fx.js';
import { noise } from './ai.js';
import { hitDevice, birdShot } from './devices.js';
import { gunMats } from './guns.js';

const GRAV = 9.8;
const SLOTS = [
  { name: 'LR-9 Hush', mag: 5, size: 5, reserve: 45, cd: .95, dmg: 110, speed: 460, scope: true, auto: false, reload: 2.3, kick: 1, punch: .013, punchHip: .022, spread: .010, heat: .30, loud: 13, snd: 'sniper', box: 15, cap: 90 },
  { name: 'K-2 Wren', mag: 30, size: 30, reserve: 90, cd: .088, dmg: 36, speed: 420, scope: false, auto: true, reload: 1.9, kick: .38, punch: .0052, punchHip: .0062, spread: .011, heat: .05, loud: 11, snd: 'rifle', box: 60, cap: 240 },
];
export const W = { slots: SLOTS, i: 0, last: 1, cd: 0, reload: 0, ads: 0, adsOn: false, zoom: 6, heat: 0, kick: 0, bob: 0, mode: 0, breath: 1, hold: false, range: 0, drop: 0, act: null, actT: 0, raise: 0, bloom: 0, swap: 0, want: 0, holster: false, magDip: 0, rl: 0, boltQ: 0, get cur() { return SLOTS[this.i]; }, get mag() { return this.cur.mag; }, set mag(v) { this.cur.mag = v; }, get size() { return this.cur.size; }, get reserve() { return this.cur.reserve; }, set reserve(v) { this.cur.reserve = v; } };
const START = SLOTS.map(s => [s.mag, s.reserve]);
export function resetGuns(full) { SLOTS.forEach((s, i) => { s.mag = s.size; s.reserve = full ? START[i][1] : Math.max(s.reserve, START[i][1] >> 1); }); W.reload = W.heat = W.kick = W.ads = W.bloom = 0; W.holster = false; W.act = null; }
export function act(n, t) { W.act = n; W.actT = W.actM = t; }
export function select(i) { if (W.act) return; if (i === W.i) { if (W.holster) { W.holster = false; Snd.play('swap'); } return; } W.last = W.i; W.i = i; W.reload = 0; W.swap = .45; W.holster = false; W.cd = .4; W.ads = 0; Snd.play('swap'); }
export function holster() { if (W.act || W.reload) return; W.holster = !W.holster; Snd.play('swap'); }
const ez = t => t * t * (3 - 2 * t), tp = new V3();
const ready = () => !W.reload && !G.player.busy && !W.act && W.swap <= 0;
export function updateWeapon(dt, inp) {
  const P = G.player, S = W.cur; W.cd -= dt; W.swap = Math.max(0, W.swap - dt); W.raise = Math.max(0, W.raise - dt); W.heat = Math.max(0, W.heat - dt * .16); gunMats().heat.emissiveIntensity = W.heat * W.heat * 6; W.kick = damp(W.kick, 0, S.auto ? 14 : 7, dt); W.bloom = damp(W.bloom, 0, 5, dt); if (W.actT > 0) W.actT -= dt; else W.act = null;
  if (inp.ads && W.holster) W.holster = false; const can = ready() && !W.holster && P.sprintT < .3; W.adsOn = inp.ads && can; W.ads = clamp(W.ads + (W.adsOn ? dt / .22 : -dt / .16)); G.scoped = S.scope && W.ads > .9;
  if (W.want > 0) { W.want -= dt; if (ready() && P.sprintT < .3) { W.want = 0; shoot(); } } if (S.auto && inp.fire && !inp.aimThrow) shoot();
  if (W.reload > 0) { const was = W.reload; W.reload -= dt; const q = 1 - W.reload / S.reload, wq = 1 - was / S.reload; if (wq < .55 && q >= .55) Snd.play('magin'); if (W.reload <= 0) { const n = Math.min(S.size - S.mag, S.reserve); S.mag += n; S.reserve -= n; W.reload = 0; Snd.play('bolt', null, .8); } }
  const rq = W.reload > 0 ? 1 - W.reload / S.reload : 0; W.rl = rq ? Math.sin(clamp(rq) * Math.PI) : 0; W.magDip = rq ? Math.sin(clamp((rq - .12) / .5) * Math.PI) : 0; const bt = W.i === 0 && W.cd > 0 && W.boltT ? clamp(1 - W.cd / W.boltT) : 1; W.boltQ = bt < 1 ? Math.sin(clamp((bt - .25) / .6) * Math.PI) : 0;
  /* breath */
  W.hold = inp.hold && G.scoped && W.breath > .02 && !W.winded; if (W.hold && !W.hb) Snd.play('breath', null, .7); W.hb = W.hold; if (W.hold) W.breath = Math.max(0, W.breath - dt / 5); else W.breath = Math.min(1, W.breath + dt / 4); if (W.breath <= .02) W.winded = true; if (W.breath > .4) W.winded = false;
  W.st = damp(W.st || 1, (W.hold ? .06 : (P.h > 1.5 ? 1 : P.h > .9 ? .5 : .2) * (1 + P.speed * .5) * (P.hp < 40 ? 1.5 : 1) * (W.winded ? 2 : 1)) * (S.scope ? 1 : .6), 6, dt); const t = G.time; W.swayX = (Math.sin(t * .83) + .5 * Math.sin(t * 1.9 + 1)) * .0026 * W.st; W.swayY = (Math.sin(t * 1.13 + 2) + .4 * Math.sin(t * 2.3)) * .0024 * W.st;
  W.lx = damp(W.lx || 0, clamp(inp.lx * .0016, -.05, .05), 9, dt); W.ly = damp(W.ly || 0, clamp(inp.ly * .0016, -.05, .05), 9, dt); W.bob += dt * (3 + (P.grounded ? P.speed : 0) * 1.75); W.low = damp(W.low || 0, P.busy || W.act === 'tak' || G.scripted || W.swap > .2 ? 1 : 0, 12, dt);
  /* scope computer: range, drop, tagging */
  G.cam.getWorldDirection(tp); if (G.scoped) { if (!W.hold) { tp.y -= W.drop; tp.normalize(); } const r = aimRay(G.cam.position, tp); W.range = r.t; W.drop = .5 * GRAV * (r.t / S.speed) ** 2 / Math.max(r.t, 1); see(r.g); }
  else { const r = aim(); W.block = null; if (r.g && r.t < 140) see(r.g); else W.on = null; if (!P.fpp && !P.busy && W.raise + W.ads > 0 || inp.sh) { const m = muzzle(); _d.subVectors(r.p, m); const l = _d.length(); _d.divideScalar(l || 1); const w = ray(m, _d, Math.max(0, l - .6), 0); if (w) W.block = w.p.clone(); } }
}
function see(g) { W.on = g || null; if (!g) return; g.tag = Math.max(g.tag, 60); if (!g.known) { g.known = true; Snd.play('ui', null, .7); } }
/* the point under the crosshair, ignoring anything between the camera and you */
export function aim() { const c = G.cam, P = G.player, d = c.getWorldDirection(new V3()), o = c.position.clone(); if (!P.fpp) { const t = Math.max(0, (P.pos.x - o.x) * d.x + (P.pos.y + P.h * .8 - o.y) * d.y + (P.pos.z - o.z) * d.z) + .35; o.addScaledVector(d, t); } const r = aimRay(o, d); return { ...r, p: o.addScaledVector(d, Math.min(r.t, 300)) }; }
/* where rounds leave the gun, pulled back to the chest if the barrel is through a wall */
export function muzzle() { const P = G.player, m = new V3(), c = v3(P.pos.x, P.pos.y + P.h * .82, P.pos.z); G.me.muzzle(m); if (!isFinite(m.x)) return c; const d = m.clone().sub(c), l = d.length(); d.divideScalar(l || 1); return ray(c, d, l, 0) ? c : m; }

/* ---------- hit tests ---------- */
const j0 = new V3(), j1 = new V3(), ab = new V3(), ao = new V3();
function capsule(o, d, max, p, q, r) { /* closest approach of a ray to a segment */ ab.subVectors(q, p); ao.subVectors(o, p); const A = ab.dot(ab), B2 = ab.dot(d), C2 = ab.dot(ao), D2 = d.dot(ao), den = A - B2 * B2; let t = den > 1e-6 ? (B2 * C2 - A * D2) / den : -D2, s = clamp((C2 + t * B2) / (A || 1)); t = s * B2 - D2; if (t < 0 || t > max) return -1; const x = o.x + d.x * t - p.x - ab.x * s, y = o.y + d.y * t - p.y - ab.y * s, z = o.z + d.z * t - p.z - ab.z * s; return x * x + y * y + z * z < r * r ? Math.max(0, t - r * .6) : -1; }
export function hitGuard(o, d, max) {
  let best = max, res = null; for (const g of G.guards) { if (!g.alive) continue; ao.set(g.pos.x - o.x, g.pos.y + 1 - o.y, g.pos.z - o.z); const al = ao.dot(d); if (al < -1 || al > best + 1.5 || ao.lengthSq() - al * al > 1.8) continue; const R = g.rig; const T = (a, b, r, part) => { R.joint(a, j0); R.joint(b, j1); const t = capsule(o, d, best, j0, j1, r); if (t >= 0) { best = t; res = { g, part, t }; } }; T('Head', 'HeadTop_End', .13, 'head'); T('Hips', 'Neck', .21, 'torso'); T('LeftUpLeg', 'LeftLeg', .11, 'legs'); T('LeftLeg', 'LeftFoot', .1, 'legs'); T('RightUpLeg', 'RightLeg', .11, 'legs'); T('RightLeg', 'RightFoot', .1, 'legs'); T('LeftArm', 'LeftForeArm', .08, 'torso'); T('RightArm', 'RightForeArm', .08, 'torso'); } return res;
}
function aimRay(o, d) { const w = ray(o, d, 420, 0), t = w ? w.t : 420, h = hitGuard(o, d, t); return h || { t }; }

/* ---------- shooting ---------- */
export const bullets = []; const _o = new V3(), _d = new V3();
/* returns what the round will hit if nothing moves; used to decide on a bullet camera */
function predict(p, v) { p = p.clone(); v = v.clone(); for (let i = 0; i < 90; i++) { const dt = 1 / 90, l = v.length() * dt; _d.copy(v).normalize(); const w = ray(p, _d, l, 0), h = hitGuard(p, _d, w ? w.t : l); if (h) return h; if (w) return null; p.addScaledVector(v, dt); v.y -= GRAV * dt; } return null; }
export function shoot() {
  const P = G.player, S = W.cur; if (W.cd > 0 || W.reload > 0 || P.busy || W.act || W.swap > 0) return; if (W.holster) { W.holster = false; W.cd = .3; Snd.play('swap'); return; } P.noRun = .5; if (P.sprintT > .3) { W.want = .35; return; } if (S.mag <= 0) { Snd.play('dry'); W.cd = .3; startReload(); return; }
  S.mag--; W.boltT = W.cd = S.cd; W.kick = Math.min(1, W.kick + S.kick); W.raise = 1.5; G.stats.shots++; Snd.play(S.snd); if (!S.auto) G.after(.26, () => Snd.play('bolt', null, .8)); const c = G.cam, sc = G.scoped, first = P.fpp; let o, d;
  if (sc) { d = c.getWorldDirection(new V3()); if (W.hold) { d.y += W.drop; d.normalize(); } o = c.position.clone(); } else { const a = aim(); o = first ? c.position.clone() : muzzle(); d = a.p.clone().sub(o); const l = d.length(); d.y += .5 * GRAV * (l / S.speed) ** 2; d.normalize(); const q = S.spread * (W.ads > .8 ? .12 : W.shoulder ? .45 : 1) * (P.stance === 2 ? .5 : P.stance ? .75 : 1) * (1 + P.speed * .35 + (P.grounded ? 0 : 3)) + W.bloom * (W.ads > .8 ? .003 : .012); d.add(v3(rand(-q, q), rand(-q, q), rand(-q, q))).normalize(); } W.bloom = Math.min(1, W.bloom + (S.auto ? .16 : .5));
  const v = d.clone().multiplyScalar(S.speed); W.punch = (W.punch || 0) + (W.ads > .8 ? S.punch : S.punchHip) * (P.stance === 2 ? .55 : P.stance ? .8 : 1); FX.shake = Math.max(FX.shake, S.auto ? .04 : .1);
  const mz = first ? o.clone().addScaledVector(d, 1.1) : muzzle(); for (let i = 0; i < (S.auto ? 2 : 6); i++) FX.smoke.add(mz.x, mz.y - .02, mz.z, d.x * 3 + rand(-.4, .4), rand(.1, .5), d.z * 3 + rand(-.4, .4), .6, .04, .4, .5, .52, .55, .14, 0, 3); if (!sc) { for (let i = 0; i < 3; i++) FX.glow.add(mz.x, mz.y, mz.z, d.x * 2, d.y * 2, d.z * 2, .035, .12, .05, 4, 2.2, .9); FX.tracer(mz, o.clone().addScaledVector(d, 60), 420); }
  G.me.eject?.(S.auto); /* a cool suppressor is nearly silent; rapid fire is not */
  const loud = S.loud + W.heat * 46; W.heat = clamp(W.heat + S.heat); noise(P.pos, loud, 2, .5); if (W.heat > .85) G.hint('Suppressor is hot. Let it cool or they will hear you.');
  const b = { p: o, v, t: 0, from: o.clone(), hits: 0, scoped: sc, dmg: S.dmg }; bullets.push(b); const pr = sc && predict(o, v); if (pr && G.set.killcam) { const g = pr.g, lethal = pr.part === 'head' || (pr.part === 'torso' && g.hp <= 110), left = G.guards.filter(x => x.alive).length; if (lethal && !g.shield && pr.g.pos.distanceTo(o) > 35 && (g.boss || left === 1 || (pr.part === 'head' && pr.g.pos.distanceTo(o) > 70 && Math.random() < .4))) { b.cine = true; b.goal = g; G.startCine(b, pr); } }
}
export function startReload() { const S = W.cur; if (W.reload > 0 || S.mag >= S.size || S.reserve <= 0 || W.act || W.swap > 0) return; W.holster = false; W.reload = S.reload; Snd.play('mag'); }
export function stepBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; b.t += dt; let left = b.v.length() * dt, end = false; _d.copy(b.v).normalize(); while (left > 0 && !end) {
      const w = ray(b.p, _d, left, 1), wt = w ? w.t : left, wk = w && { t: w.t, p: w.p.clone(), n: w.n.clone(), k: w.k, c: w.c }, h = hitGuard(b.p, _d, wt);
      if (h) { const pt = b.p.clone().addScaledVector(_d, h.t), dist = pt.distanceTo(b.from), had = h.g.shield; G.stats.hits++; Snd.play(h.part === 'head' ? 'headshot' : 'flesh', null, .5); Snd.play('flesh', pt, .8); if (!had) FX.blood(pt, _d, h.part === 'head' ? 1.6 : 1); const dead = h.g.damage(b.dmg, h.part, _d, pt, 'shot'); G.onHit(dead, h.part, dist); if (dead) { G.stats.longest = Math.max(G.stats.longest, dist); if (h.part === 'head') G.stats.heads++; } if (b.cine) G.endCine(h.g, pt); end = true; break; }
      if (!w) { b.p.addScaledVector(_d, left); break; }
      b.p.copy(wk.p); if (wk.c && wk.c.ref) hitDevice(wk.c.ref, wk.p.clone()); FX.impact(wk.p, wk.n, wk.k); Snd.play(wk.k === 'lamp' ? 'metal' : wk.k === 'tree' ? 'wood' : wk.k, wk.p, .8); birdShot(wk.p); if (wk.k !== 'glass') noise(wk.p, wk.k === 'metal' ? 15 : 10, 2, .45); else noise(wk.p, 16, 2, .5);
      if (wk.k === 'glass' || (wk.c && wk.c.ghost)) { b.p.addScaledVector(_d, .05); left -= wt + .05; if (++b.hits > 5) end = true; } else end = true;
    } b.v.y -= GRAV * dt; if (end || b.t > 2.5) { if (b.cine) G.endCine(null); bullets.splice(i, 1); }
  }
}
const from = () => { const P = G.player, f = G.cam.getWorldDirection(new V3()); return v3(P.pos.x + f.x * .4 + f.z * .25, P.pos.y + P.h + .05, P.pos.z + f.z * .4 - f.x * .25); };
/* rocks thrown to draw guards away */
const stones = []; let sg;
export function throwStone() { const c = G.cam, d = c.getWorldDirection(new V3()); const m = new THREE.Mesh(sg = sg || new THREE.IcosahedronGeometry(.055, 2), M.rock); m.position.copy(from()); m.castShadow = true; G.scene.add(m); stones.push({ m, v: d.multiplyScalar(17).add(v3(0, 3.6, 0)), n: 0, t: 0 }); Snd.play('throw'); }
export function stepStones(dt) { for (let i = stones.length - 1; i >= 0; i--) { const s = stones[i]; s.t += dt; s.v.y -= 9.8 * dt; const l = s.v.length() * dt; if (s.rest) { if (s.t > 25) { G.scene.remove(s.m); stones.splice(i, 1); } continue; } _d.copy(s.v).normalize(); const w = ray(s.m.position, _d, l + .06, 0); if (w) { const p = w.p.clone(), n = w.n.clone(); if (s.n < 3 && s.v.length() > 2) Snd.play(w.k === 'water' ? 'water' : 'rock', p, s.n ? .5 : 1.3); if (!s.n) { noise(p, 24, 2, .45); FX.dust(p, n, [.2, .18, .15], 4, .5); G.stats.env++; } s.n++; s.m.position.copy(p).addScaledVector(n, .06); s.v.addScaledVector(n, -1.45 * s.v.dot(n)).multiplyScalar(.5); if (s.v.length() < .9 || s.n > 8) { s.rest = true; } } else s.m.position.addScaledVector(s.v, dt); s.m.rotation.x += dt * 9; s.m.rotation.y += dt * 6; } }
export function arc(out) { const c = G.cam, d = c.getWorldDirection(new V3()), p = from(), v = d.multiplyScalar(17).add(v3(0, 3.6, 0)); out.length = 0; for (let i = 0; i < 70; i++) { out.push(p.clone()); v.y -= 9.8 / 30; p.addScaledVector(v, 1 / 30); if (p.y < heightAt(p.x, p.z) || (i % 2 && ray(out[out.length - 1], _d.copy(v).normalize(), v.length() / 30, 0))) break; } out.push(p); return out; }
