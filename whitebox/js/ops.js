/* The command post: three jobs of which you do two, the war room that opens when they are done, the commander's fight, and both tanks */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ray, RH, ground, gate, lit } from './world.js';
import { JOBS, SHUT } from './level.js';
import { kit } from './gear.js';
import { mark, cloakFoe } from './units.js';
import { blast, smoke, spark, muzzle, tracer, impact, dust, play } from './fx.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const X = {}, tanks = [], shuts = []; let sight, charge, led, panel, rim;
export const ops = { done: { power: false, free: false, dish: false }, s: 'shut', t: 0, shut: 1, want: 1, side: 0, waves: 0, fuse: 0, fall: 0 };
export const count = () => Object.values(ops.done).filter(Boolean).length, over = () => count() >= 2;
const inside = p => Math.abs(p.x) < 13.8 && p.z < -114.2 && p.z > -124.9 && p.y < 3, boss = () => X.G.foes.find(f => f.kind === 'c');
export const NAMES = { power: 'Cut the power', free: 'Free the prisoner', dish: 'Blow up the dish' };

export function initOps(ctx) {
  Object.assign(X, ctx); const { scene, world } = X, iron = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: .5, metalness: .6 }); iron.onBeforeCompile = s => lit(s); rim = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, .5, .2) });
  for (const [x0, x1, y0, y1] of SHUT) { const w = x1 - x0, h = y1 - y0, g = new THREE.Group(); const parts = [new THREE.BoxGeometry(w, h, .1).translate(0, -h / 2, 0)]; for (let y = .3; y < h; y += .36) parts.push(new THREE.BoxGeometry(w, .05, .15).translate(0, -y, 0)); const slab = new THREE.Mesh(mergeGeometries(parts), iron); slab.castShadow = slab.receiveShadow = true; g.add(slab); const s = new THREE.Mesh(new THREE.BoxGeometry(w * .8, .035, .17), rim); s.position.y = -h * .45; g.add(s); g.position.set((x0 + x1) / 2, y1, -114.15); scene.add(g); shuts.push({ g, k: 1, box: { step: 0, x: (x0 + x1) / 2, z: -114.15, w: w / 2, d: .09, h: y1, y: y0, m: 'none' } }); }
  for (const T of world.camp.turrets) tanks.push({ ...T, p: T.m.position, yaw: T.base, s: 'idle', shells: 0, cool: 0, k: 0, pit: 0, hp: 3, side: 1, vent: V(T.x - Math.sin(T.base) * 3.5, 1.05, T.z - Math.cos(T.base) * 3.5) });
  sight = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, .5), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, .5, .3), transparent: true, opacity: .6, depthWrite: false })); sight.visible = false; sight.frustumCulled = false; scene.add(sight);
  /* the box at the foot of the dish's building, and the charge you leave on it */
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, .5, .2) }); panel = new THREE.Group(); const a = new THREE.Mesh(new THREE.BoxGeometry(.8, 1.1, .22), iron); a.castShadow = true; a.position.y = 1.15; const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 5.4, 10), iron); pipe.position.set(.2, 4.3, 0); const pl = new THREE.Mesh(new THREE.BoxGeometry(.5, .03, .24), red); pl.position.y = 1.45; panel.add(a, pipe, pl); panel.position.set(-25, 0, -97.86); scene.add(panel);
  charge = new THREE.Group(); const c = new THREE.Mesh(new THREE.BoxGeometry(.24, .16, .09), new THREE.MeshStandardMaterial({ color: 0x6b6a4a, roughness: .8 })); led = new THREE.Mesh(new THREE.SphereGeometry(.018, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, .3, .2) })); led.position.set(.06, .03, .05); charge.add(c, led); charge.position.set(-25, 1.1, -97.7); charge.visible = false; scene.add(charge);
  ops.dish = { m: world.camp.dish, p: world.camp.dish.position.clone(), r: world.camp.dish.rotation.clone() };
}
/* all: a new game; otherwise you have died and the jobs you did stay done */
export function resetOps(all) {
  const { G } = X; if (all) { Object.assign(ops.done, { power: false, free: false, dish: false }); ops.fuse = ops.fall = 0; kit.cut = kit.mute = false; kit.quiet = 0; X.world.camp.power(true); X.world.U.uOff.value = 0; const d = ops.dish; d.m.position.copy(d.p); d.m.rotation.copy(d.r); charge.visible = false; X.pal.reset(JOBS.free[0], -69.2, Math.PI); for (const T of tanks) Object.assign(T, { s: 'idle', shells: 0, yaw: T.base, hp: 3, pit: 0 }); }
  else { const T = tanks[1]; if (T.s === 'enemy' || T.s === 'mine') Object.assign(T, { s: 'idle', hp: 3 }); if (X.pal.free) X.pal.p.copy(X.me.p).add(V(1.3, 0, 1)); }
  for (const T of tanks) T.k = T.cool = 0; sight.visible = false; ops.started = false; ops.s = over() ? 'open' : 'shut'; ops.want = over() ? 0 : 1; ops.side = 0; ops.waves = 0; ops.t = 0; for (const s of shuts) { s.k = ops.want; gate(s.box, !!ops.want); } const b = boss(); Object.assign(b, { ward: false, wards: 0, warm0: 0, ck: 0, drive: null, aboard: false }); b.b.root.visible = true; cloakFoe(b, 0); board();
}
/* how far back you go when you die once the fight for the war room has begun */
export const again = () => ops.fought ? [0, -94] : null;

/* ---- the jobs ---- */
export function jobAt(p) {
  if (X.G.part < 4 || p.y > 2) return null; const at = k => Math.hypot(p.x - JOBS[k][0], p.z - JOBS[k][2]) < 2.1, stay = k => q => Math.hypot(q.x - JOBS[k][0], q.z - JOBS[k][2]) > 2.6; if (over()) return null;
  if (!ops.done.power && at('power')) return { k: 'job', label: 'cut the power', short: 'Power', doing: 'Overloading the console', at: V(20.5, 1, -73.6), d: 2, stay: stay('power'), run: () => finish('power') };
  if (!ops.done.free && at('free')) return { k: 'job', label: 'break the cuffs', short: 'Free', doing: 'Breaking the cuffs', at: X.pal.cuffs.position, d: 1.6, stay: stay('free'), run: () => finish('free') };
  if (!ops.done.dish && !ops.fuse && at('dish')) return { k: 'job', label: 'plant the charge', short: 'Plant', doing: 'Planting the charge', at: V(-25, 1.1, -97.7), d: 1.4, stay: stay('dish'), run: () => { ops.fuse = 7; charge.visible = true; X.say('Seven seconds. Get clear', 2.5); } };
  return null;
}
function finish(k) {
  ops.done[k] = true; X.scored('job'); const two = over();
  if (k === 'power') { kit.cut = true; X.world.U.uOff.value = 1; X.world.camp.power(false); X.say('Power out: no cameras, no lasers, and they see badly in the dark', 4); X.hear(V(JOBS.power[0], 0, JOBS.power[2]), 16); }
  if (k === 'free') { X.pal.free = true; X.say('The prisoner takes a rifle and follows you', 3.5); }
  if (k === 'dish') { kit.mute = true; X.say('The dish is down: nobody here can call for help', 4); }
  if (two) { ops.s = 'open'; ops.want = 0; setTimeout(() => X.G.on && ops.s === 'open' && X.say('The war room is open', 4), 4200); } board();
}
function board() { const e = document.getElementById('jobs'); e.hidden = X.G.part < 4 || ops.s !== 'shut'; e.innerHTML = '<em>Two of these open the war room</em>' + Object.keys(NAMES).map(k => `<span class="${ops.done[k] ? 'ok' : ''}">${NAMES[k]}</span>`).join(''); }
/* where the marker points: the jobs still to do, or the commander */
export function goals() { if (ops.s === 'shut') return Object.keys(JOBS).filter(k => !ops.done[k] && !(k === 'dish' && ops.fuse)).map(k => [V(JOBS[k][0], k === 'dish' ? 3 : 2.6, JOBS[k][2]), NAMES[k]]); const b = boss(); return b.hp <= 0 ? [] : [[b.aboard ? tanks[1].p.clone().setY(3.4) : V(b.p.x, b.p.y + 2.4, b.p.z), ops.s === 'open' ? 'War room' : 'Commander']]; }

/* ---- the commander ---- */
/* a hit on him while his shield is up breaks the shield and does nothing else. Returns true if it was stopped */
export function onBoss(f, d, at, dir) {
  if (f.kind !== 'c' || f.hp <= 0) return false; if (ops.s === 'open' || ops.s === 'shut') { /* never by surprise: the shield wakes first */ ops.s === 'open' && inside(X.me.p) ? lock() : run(f, 'He is running for the tank'); f.ward = false; f.ck = 0; f.wards = 1; crack(f, at); X.spot(f, X.me.p, .1); return true; }
  if (f.ward) { f.ward = false; f.next = X.G.t + 9; crack(f, at); X.say('You broke his shield', 1.4); return true; } return false;
}
const crack = (f, at) => { for (let i = 0; i < 3; i++) spark(at, V(Math.random() - .5, .5, Math.random() - .5), 9); mark(f, 1.5); };
export function pulsed(f) { if (f.kind === 'c' && f.ward) { f.ward = false; f.next = X.G.t + 9; crack(f, f.b.pos(f.b.chest, V())); X.say('The pulse broke his shield', 1.6); } }
function lock() { ops.s = 'fight'; ops.fought = true; ops.t = 0; const f = boss(); X.spot(f, X.me.p, .6); if (kit.cut) X.say('No power: he cannot lock the doors', 3); else { ops.want = 1; X.say('The commander has locked you in', 3); } f.next = X.G.t + 2.2; board(); }
function run(f, why) { if (ops.s === 'run' || ops.s === 'tank' || ops.s === 'out') return; ops.s = 'run'; ops.fought = true; ops.want = 0; ops.t = 0; X.say(why, 3); f.ward = true; f.tok = false; f.spot = null; f.role = null; f.path = []; f.rep = 0; f.charge = 0; const T = tanks[1], goal = { x: 0, z: -86.2 }; board();
  f.drive = () => { f.st = 'script'; if (f.stun > 0) return { sp: 0, goal, aim: 0 }; const l = Math.hypot(goal.x - f.p.x, goal.z - f.p.z); if (l < 1.6) { aboard(f, T); return { sp: 0, goal, aim: 0 }; } return { sp: 4.9, goal, aim: 0 }; }; }
function aboard(f, T) { f.drive = null; f.ward = false; f.aboard = f.off = true; f.b.root.visible = f.b.gun.visible = false; f.ck = 0; cloakFoe(f, 0); if (T.s === 'wired' || T.s === 'mine') { X.say('He climbed into your trap', 3); ops.s = 'trap'; ops.t = 1.5; return; } if (T.s === 'dead') { out(f, T, 0); return; } ops.s = 'tank'; T.s = 'enemy'; T.hp = 3; T.cool = 2.2; T.k = 0; T.last = X.me.p.clone(); X.say('He is in the tank. Your hand can open it up close, or shoot the vent at its back', 5); }
function out(f, T, hurt) { T.s = 'dead'; sight.visible = false; blast(V(T.vent.x, 1.5, T.vent.z), .9); f.off = f.aboard = false; f.b.gun.visible = true; f.p.set(0, 0, -86.4); f.yaw = f.face = Math.PI; f.hp = Math.min(f.hp, 150); f.ward = false; f.wards = 9; f.next = 1e9; f.b.stagger('leg'); f.stun = 3; f.st = 'combat'; f.react = 3; f.last.copy(X.me.p); f.lost = 0; ops.s = 'out'; X.say('He is out, and his shield is gone. Finish it', 4); }

/* ---- tanks ---- */
const mz = T => { const c = Math.cos(T.pit); return V(T.p.x + Math.sin(T.yaw) * 4.45 * c + Math.cos(T.yaw) * .44 * T.side, 1.96 + Math.sin(T.pit) * 4.45, T.p.z + Math.cos(T.yaw) * 4.45 * c - Math.sin(T.yaw) * .44 * T.side); }, clear = (a, b) => { const d = b.clone().sub(a), l = d.length(); return ray(a, d.divideScalar(l), l) > l - .4; };
export function tankAt(aim, far) { let best = null, bs = 1; for (const T of tanks) { if (T.s === 'dead' || T.s === 'mine' || T.s === 'wired') continue; const l = Math.hypot(T.x - X.me.p.x, T.z - X.me.p.z); if (l > (T.s === 'enemy' ? 8.5 : 15) * far) continue; const s = aim(V(T.x, 1.3, T.z), 2.4); if (s >= bs) continue; bs = s; const foe = T.s === 'enemy'; best = { k: 'hack', label: foe ? 'tear the tank open' : 'take over the tank', short: 'Hack', doing: foe ? 'Opening the hatch' : 'Taking over the tank', at: V(T.x, 1.7, T.z), d: foe ? 2.2 : 1.2, stay: p => Math.hypot(T.x - p.x, T.z - p.z) > (foe ? 10 : 18) * far, run: () => { if (foe) out(boss(), T); else { T.s = 'mine'; T.shells = 3; T.cool = .9; T.idle = 0; X.scored('hack'); X.say('The tank is yours: three shells', 2.4); } } }; } return best; }
/* a bullet in the vent at the back of his tank */
export function ventAt(o, d, max) { const T = tanks[1]; if (T.s !== 'enemy') return null; const e = T.vent.clone().sub(o), k = e.dot(d); if (k < 0 || k > max + 1.2 || e.lengthSq() - k * k > .42) return null; return { t: Math.min(k, max), hit: () => { T.hp -= X.me.wp ? 1 : .11; spark(T.vent, d.clone().negate(), 14, [9, 5, 2]); if (T.hp <= 0) out(boss(), T); else if (X.me.wp) X.say(T.hp > 1 ? 'Two more in the vent' : 'One more', 1.3); } }; }
/* everyone near an explosion */
export function boom(p, r, who, k = 1) { blast(p, k); const { G, me } = X; G.shake = Math.min(1.6, G.shake + clamp(1.6 - me.p.distanceTo(p) / 22, 0, 1.4)); const c = p.clone().setY(p.y + .5); for (const f of G.foes) { if (f.hp <= 0 || f.off) continue; const q = V(f.p.x, f.p.y + 1, f.p.z), l = q.distanceTo(p); if (l > r || !clear(c, q)) continue; if (f.kind === 'c' && onBoss(f, 99, q, UP)) continue; const d = q.sub(p).setY(0).normalize(); X.hurtFoe(f, 420 * (1.15 - l / r), d.setY(.5).normalize(), f.b.pos(f.b.chest, V()), false, true, false, true); } if (who !== 'me' && me.p.distanceTo(p) < r && !me.dead) { const q = me.p.clone().setY(me.p.y + .9), l = q.distanceTo(p); if (clear(c, q)) X.harm({ p }, 62 * (1.2 - l / r), q.sub(p).normalize()); } }
function tank(T, dt) {
  const { G, me } = X; T.m.rotation.y = T.yaw; T.m.rotation.order = 'YXZ'; if (T.s === 'dead') { if (Math.random() < dt * 7) smoke(V(T.p.x + Math.random() - .5, 2.1, T.p.z + Math.random() - .5), 1.2); return; } if (T.s === 'idle' || T.s === 'wired') { T.yaw += clamp(wrap(T.base - T.yaw), -dt * .5, dt * .5); return; }
  const mine = T.s === 'mine', from = V(T.p.x, 2.3, T.p.z); let to = null; if (mine) { let bd = 75; for (const f of G.foes) { if (f.hp <= 0 || f.off || f.kind === 'c') continue; const q = V(f.p.x, f.p.y + 1, f.p.z), d = q.distanceTo(from); if (d > bd || d < 5 || !clear(from, q)) continue; bd = d; to = q; } if (!to && (T.idle += dt) > 7 || !T.shells && T.cool < 0) { T.s = T === tanks[1] ? 'wired' : 'dead'; if (T.s === 'wired') X.say('Out of shells. You leave a surprise inside', 3); else blast(V(T.vent.x, 1.6, T.vent.z), .7); return; } }
  else { const q = V(me.p.x, me.p.y + (X.inp.crouch ? .6 : 1.1), me.p.z), s = !me.dead && kit.cloak <= 0 && !(me.veil && q.distanceTo(from) > 10) && clear(from, q); if (s) { T.last.copy(q); T.lost = 0; } else T.lost = (T.lost || 0) + dt; to = T.lost < 2.5 || T.k > 0 ? T.last.clone() : null; if (!to) { T.yaw += Math.sin(G.t * .5) * dt * .35; } }
  T.cool -= dt; if (!to) { T.k = 0; sight.visible = false; return; } const dx = to.x - T.p.x, dz = to.z - T.p.z, l = Math.hypot(dx, dz), dy = wrap(Math.atan2(dx, dz) - T.yaw), sp = mine ? 1.5 : .95, locked = T.k > .62; if (!locked) { T.yaw += clamp(dy, -sp * dt, sp * dt); T.pit = clamp(Math.atan2(to.y - 1.96, l), -.12, .35); T.m.rotation.x = -T.pit * .3; }
  const near = l < 5.6; if (!mine && near) { T.k = 0; sight.visible = false; return; } if (Math.abs(dy) < .05 && T.cool < 0 && (!mine || T.shells > 0) || T.k > 0) T.k += dt / (mine ? .5 : 1.5);
  const m = mz(T), dir = locked && T.aim ? T.aim : to.clone().sub(m).normalize(); if (!locked) T.aim = dir.clone(); if (!mine) { const t = ray(m, dir, 120); sight.visible = T.k > 0; sight.position.copy(m); sight.lookAt(m.clone().add(dir)); sight.scale.set(.012 + T.k * .03, .012 + T.k * .03, t); sight.material.opacity = .25 + T.k * .6; }
  if (T.k >= 1) { T.k = 0; T.cool = mine ? 1.5 : 2.3; T.side *= -1; sight.visible = false; muzzle(m, dir, 4); let t = Math.min(ray(m, dir, 120), mine ? m.distanceTo(to) : 999), hit = m.clone().addScaledVector(dir, t - .25); tracer(m, hit); boom(hit, mine ? 4.2 : 3.6, mine ? 'mine' : 'enemy'); if (mine) { T.shells--; for (const f of G.foes) if (f.hp > 0 && !f.off && f.st !== 'combat' && f.p.distanceTo(T.p) < 30) { f.st = 'search'; f.last.copy(T.p).setY(0); f.react = .6; f.lost = 0; f.rep = 0; f.path = []; f.looks = 1; } } dust(V(T.p.x, .2, T.p.z), 12, 2); } }

/* ---- every frame ---- */
export function updateOps(dt) {
  const { G, me } = X; for (const T of tanks) if (T.s !== 'idle' || Math.abs(wrap(T.base - T.yaw)) > .01) tank(T, dt);
  for (const s of shuts) { const i = shuts.indexOf(s), want = ops.side > 0 && (i === 1 || i === 2) ? 0 : ops.want, k = s.k; s.k += clamp(want - s.k, -dt * 1.5, dt * 2.6); if (s.k !== k) { s.g.scale.y = Math.max(.03, s.k); if (want && s.k >= .5 && k < .5) gate(s.box, true); if (!want && s.k < .5 && k >= .5) gate(s.box, false); if (s.k >= 1) dust(V(s.box.x, .1, -114), 5); } } rim.color.setRGB(...(kit.cut ? [.03, .03, .03] : ops.s === 'shut' || ops.want ? [4, .5, .2] : [.3, 2.5, 3.5])); if (ops.side > 0) ops.side -= dt;
  if (G.part === 4 && document.getElementById('jobs').hidden === (ops.s === 'shut')) board();
  if (ops.fuse > 0) { ops.fuse -= dt; led.visible = ops.fuse % .4 < .2; if (ops.fuse <= 0) { ops.fall = 1e-3; charge.visible = false; boom(V(-25, 1.2, -97.4), 4, 'enemy', .7); const p = ops.dish.p.clone(); p.y += 1; blast(p, 1.5); X.hear(V(-25, 0, -97), 42); finish('dish'); } }
  if (ops.fall > 0 && ops.fall < 9) { ops.fall += dt; const m = ops.dish.m, u = Math.min(1, ops.fall / 1.5), k = u * u; m.rotation.z = ops.dish.r.z + k * 1.15; m.position.y = ops.dish.p.y - k * .3; if (Math.random() < dt * 14) smoke(V(ops.dish.p.x, ops.dish.p.y + .8, ops.dish.p.z), 2); }
  const f = boss(); if (ops.s === 'open' && inside(me.p) && !me.dead) lock();
  if (ops.s === 'fight' && f.hp > 0) { ops.t += dt; if (!kit.mute) { if (ops.waves === 0 && ops.t > 7 || ops.waves === 1 && ops.t > 30) { const L = G.foes.filter(q => q.part === 9 && q.off).slice(0, 2); if (L.length) { ops.side = 8; for (const q of L) { const to = { x: Math.sign(q.home.x) * (q.kind === 'r' ? 8.2 : 11.4), z: -116.6 }, t0 = G.t; /* straight in through the side door before anything else */ q.drive = () => { if (Math.hypot(to.x - q.p.x, to.z - q.p.z) < .9 || G.t > t0 + 7) { q.drive = null; q.st = 'combat'; q.last.copy(me.p); q.react = .2; q.lost = 0; if (!G.foes.some(o => o !== q && o.drive)) ops.side = .2; return { sp: 0, goal: to, aim: 1 }; } return { sp: 4.2, goal: q.p.z > -114.6 ? { x: q.home.x, z: -115.6 } : to, aim: 0 }; }; q.off = false; q.dead = false; q.hp = q.kind === 'r' ? 90 : 100; q.part = 4; q.p.copy(q.home); q.st = 'combat'; q.last.copy(me.p); q.react = .9; q.lost = 0; q.seen = true; } X.say('He has called two guards in', 2.4); X.hud(); } ops.waves++; } } if (f.hp < 210) run(f, 'He is running for the tank'); }
  if (ops.s === 'trap' && (ops.t -= dt) <= 0) { const T = tanks[1]; T.s = 'dead'; f.off = f.aboard = false; f.p.set(0, 0, -86.4); f.b.gun.visible = true; ops.s = 'out'; boom(V(0, 1.6, -81), 3.4, 'enemy', 1.5); X.scored('trap'); if (f.hp > 0) X.hurtFoe(f, 9999, V(0, .5, -1).normalize(), f.p.clone().setY(1.2), false, true, true); }
  /* his shield: he goes unseen each time he is not shooting, until it is broken; then it must recharge, and without power it cannot */
  if (f.hp > 0) { if (ops.s === 'fight' && !f.ward && G.t > f.next && f.wards < (kit.cut ? 1 : 9)) { f.ward = true; f.wards++; f.spot = null; f.tok = false; X.say(kit.cut ? 'His shield is up. It is his last' : 'His shield is up. A pulse or a hit will break it', 2.6); } const to = f.ward && !(f.tok && f.mode === 'up' && ops.s === 'fight') ? 1 : 0; f.ck = (f.ck || 0) + (to - (f.ck || 0)) * (1 - Math.exp(-(to ? 5 : 11) * dt)); cloakFoe(f, f.ck); } else if (f.ck) { f.ck = 0; cloakFoe(f, 0); }
}
export { tanks };
