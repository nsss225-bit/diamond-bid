'use strict';
/* Match rules, driving, collisions, weapons, pickups and the cameras. */
const LEVEL = { easy: { aim: .45, react: .5, nitro: .25, dmg: .7 }, mid: { aim: .2, react: .25, nitro: .6, dmg: 1 }, hard: { aim: .06, react: .1, nitro: 1, dmg: 1.12 } };
const SET = Object.assign({ n: 1, pick: [0, 1, 2, 3, 4], wins: 2, mode: 'arena', laps: 1, sky: 'storm', sens: 'mid', cam: 'near', voice: true, lvl: 'mid', snd: true, lang: 'en' }, (() => { try { return JSON.parse(localStorage.getItem('rustbowl') || '{}'); } catch (e) { return {}; } })());
if (!Array.isArray(SET.pick) || DEFS.some((d, i) => !SET.pick.includes(i)) || SET.pick.length !== DEFS.length) SET.pick = DEFS.map((d, i) => i);
const saveSet = () => { try { localStorage.setItem('rustbowl', JSON.stringify(SET)); } catch (e) { } };
const RING_T = 40, RING_D = 50;
const fwd = c => [-Math.sin(c.yaw), -Math.cos(c.yaw)];
const G = {
  state: 'menu', t: 0, cars: [], mines: [], hooks: [], barrels: [], boxes: [], debris: [], shake: 0, slow: 0, round: 0, camYaw: 0, fov: 60, ringR: 60, spot: 0,
  init(scene) {
    this.scene = scene; this.fx = new Particles(6500); scene.add(this.fx.mesh); PHY.init(); this.marks = new Marks(); scene.add(this.marks.mesh); this.ring = buildRing(); scene.add(this.ring);
    this.all = DEFS.map((d, i) => { const m = new CarMesh(i); scene.add(m.root); const disc = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: d.col, transparent: true, opacity: .75, depthWrite: false })); disc.scale.set(1, 1, 1.45); disc.position.y = .12; m.root.add(disc); const c = { i, def: d, m, disc, wins: 0, wrecks: 0, dealt: 0, human: -1, in: { th: 0, st: 0, nit: false, fire: false }, ai: {} }; PHY.car(c); return c; }); this.lineup();
    const bg = new Merger(); bg.add(cyl(.5, .5, 1.3, 14), 0xb02812, at(0, .65, 0)); for (const y of [.1, .65, 1.2]) bg.add(new THREE.TorusGeometry(.5, .05, 6, 16).rotateX(Math.PI / 2), C_.dark, at(0, y, 0), { metal: .6 }); this.barrelG = bg.build();
    const mg = new Merger(); mg.add(cyl(.42, .5, .2, 12), 0x2a211b, at(0, .12, 0), { metal: .6 }); for (let i = 0; i < 7; i++) { const a = i * 1.047, k = i ? 1 : 0; mg.add(new THREE.ConeGeometry(.07, .3, 6), C_.steel, at(Math.cos(a) * .34 * k, .32, Math.sin(a) * .34 * k), { metal: 1 }); } this.mineG = mg.build(); this.mineL = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, .5, .1) });
    const crate = c => { const k = new Merger(); k.add(rbox(1.3, 1.3, 1.3, .08), c, at()); for (const s of [-1, 1]) for (const q of [-1, 1]) { k.add(rbox(1.42, .14, .14, .02), C_.dark, at(0, s * .62, q * .62), { metal: .6 }); k.add(rbox(.14, .14, 1.42, .02), C_.dark, at(q * .62, s * .62, 0), { metal: .6 }); k.add(rbox(.14, 1.42, .14, .02), C_.dark, at(q * .62, 0, s * .62), { metal: .6 }); } return k.build(); };
    const sym = f => { const k = new Merger(); for (let i = 0; i < 4; i++) f(k, at(0, 0, 0, 0, i * Math.PI / 2)); return k.build(); }, on = (k, m, w, h, x, y, rz = 0) => k.add(bx(w, h, .06), 0xffffff, m.clone().multiply(at(x, y, .68, 0, 0, rz)));
    this.boxG = { fix: crate(0x2f3b36), nit: crate(0x3a2f22) }; this.boxS = { fix: sym((k, m) => { on(k, m, .8, .26, 0, 0); on(k, m, .26, .8, 0, 0); }), nit: sym((k, m) => { on(k, m, .2, .6, -.1, .18, -.5); on(k, m, .2, .6, .1, -.18, -.5); on(k, m, .5, .16, 0, 0); }) };
    this.boxM = { fix: new THREE.MeshBasicMaterial({ color: new THREE.Color(.4, 4, .9) }), nit: new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, 2.2, 5) }) };
    this.cable = new THREE.MeshStandardMaterial({ color: 0x3a332c, metalness: .8, roughness: .4 }); this.shardG = rbox(.4, .06, .25, .01); this.shardM = [0x6b3a22, 0x2b2622, 0x8d8f92].map(c => new THREE.MeshStandardMaterial({ color: c, metalness: .7, roughness: .5 }));
    this.menuPose();
  },
  /* the first four picks are in the match, the fifth car waits outside */
  lineup() { const L = SET.pick.slice(0, 4); this.cars = this.all.filter(c => L.includes(c.i)); for (const c of this.all) { const on = L.includes(c.i); c.m.root.visible = on; if (!on) { this.reset(c); c.human = -1; if (c.body.world) PHY.w.removeBody(c.body); } else if (!c.body.world) PHY.w.addBody(c.body); } },
  menuPose() { this.snap = true; this.lineup(); this.state = 'menu'; this.race = false; this.clear(); RACE.show(false); this.ringR = 60; this.cars.forEach((c, i) => { this.reset(c); c.x = (i - 1.5) * 11; c.z = 30.5 - Math.abs(i - 1.5) * 1.1; c.yaw = Math.PI + .5 - i * .16; PHY.place(c); c.disc.visible = false; }); },
  clear() { this.marks.clear(); for (const L of [this.mines, this.hooks, this.barrels, this.boxes, this.debris]) { for (const q of L) PHY.drop(q.body); for (const q of L) for (const m of [q.o, q.line]) if (m && !q.part) this.scene.remove(m); L.length = 0; } },
  reset(c) { for (const w of c.m.wh) this.scene.remove(w.s); for (const p of c.m.parts) this.scene.remove(p); c.m.reset(); Object.assign(c, { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, w: 0, hp: c.def.hp, nit: .6, cd: 1.5, stun: 0, hit: 0, ram: 0, flame: 0, gun: 0, alive: true, air: false, steer: 0, roll: 0, by: null, byT: 0, spin: 0, th: 0, rev: 0, slide: 0, pulled: 0, seen: 0 }); c.in = { th: 0, st: 0, nit: false, fire: false }; c.ai = { t: 0, mode: 'hunt', stuck: 0, err: 0, foe: null }; },
  start() {
    this.lineup(); this.cars.forEach(c => { c.wins = c.wrecks = c.dealt = 0; c.human = SET.pick.indexOf(c.i); if (c.human >= SET.n) c.human = -1; }); this.humans = this.cars.filter(c => c.human >= 0).sort((a, b) => a.human - b.human); this.shared = this.humans.length > 1; this.round = 0; this.race = SET.mode !== 'arena'; if (this.race) this.startRace(); else { this.clear(); RACE.show(false); this.nextRound(); }
  },
  nextRound() {
    this.clear(); this.round++; this.state = 'count'; this.t = 0; this.slow = 0; this.lastN = 4; this.ringR = 60;
    this.cars.forEach((c, i) => { this.reset(c); const a = (i + this.round) * Math.PI / 2 ; c.x = Math.cos(a) * 31; c.z = Math.sin(a) * 31; c.yaw = Math.atan2(c.x, c.z); c.disc.visible = true; PHY.place(c); });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8 + rand(-.12, .12), r = i % 2 ? 12.5 : 36; this.addBarrel(Math.cos(a) * r, Math.sin(a) * r); }
    this.boxT = 6; const me = this.humans[0]; this.camYaw = me.yaw; UI.round(this.round);
  },
  startRace() {
    RACE.build(this.scene); this.clear(); RACE.show(true); this.state = 'count'; this.t = -1; this.slow = 0; this.lastN = 4; this.ringR = 60; this.ring.visible = false; RACE.grid(); this.jet = false;
    /* one camera each; the fourth quarter of a three-player screen follows the computer's car */
    const L = this.humans.length === 3 ? [...this.humans, this.cars.find(c => c.human < 0)] : this.humans; this.views = this.shared ? L.map(c => ({ c, cam: new THREE.PerspectiveCamera(62, 1, .3, 2600), camYaw: c.yaw, fov: 62, snap: true })) : null; this.camYaw = this.humans[0].yaw; this.snap = true; UI.race();
  },
  addBox(k, x, z, y) { const o = new THREE.Group(), b = new THREE.Mesh(this.boxG[k], GEO.mat); b.castShadow = true; o.add(b, new THREE.Mesh(this.boxS[k], this.boxM[k])); this.scene.add(o); const q = { o, x, z, k, y }; this.boxes.push(q); return q; },
  addBarrel(x, z) { const o = new THREE.Mesh(this.barrelG, GEO.mat); o.castShadow = true; o.position.set(x, groundH(x, z), z); this.scene.add(o); const b = { o, x, z }; this.barrels.push(b); PHY.barrel(b); },
  step(dt) {
    this.t += dt; this.shake = damp(this.shake, 0, 5, dt); ARENA.excite.value = damp(ARENA.excite.value, this.state === 'over' ? 1 : .15, .7, dt);
    if (this.state === 'count') { const n = 3 - Math.floor(this.t / .8); if (n !== this.lastN) { this.lastN = n; if (n > 0) { UI.big(String(n)); SND.tone(220, .25, .25, 'square'); } else { this.state = 'fight'; this.t = 0; UI.big('go', 1); SND.tone(440, .6, .3, 'square'); SND.burst({ f: 900, f2: 700, d: 1.4, g: .3, type: 'bandpass' }); } } }
    if (this.state === 'menu') { this.ambient(dt); return; }
    const live = this.state === 'fight';
    if (this.race) { for (const c of this.cars) { if (c.human >= 0) INPUT.read(c); if (this.state === 'count') c.in = { th: 0, st: 0, nit: false, fire: false }; else if (c.alive && (c.human < 0 || c.r.fin)) RACER.think(c, dt); c.r.safe = Math.max(0, (c.r.safe || 0) - dt); } }
    else for (const c of this.cars) { if (c.human >= 0) INPUT.read(c); else if (live && c.alive) BOT.think(c, dt); if (!live) c.in = { th: this.state === 'count' ? 0 : c.in.th * .6, st: this.state === 'count' ? 0 : c.in.st, nit: false, fire: false }; }
    PHY.step(dt); for (const c of this.cars) { this.weapon(c, dt); this.effects(c, dt); PHY.draw(c, dt); } this.marks.flush();
    this.world(dt); this.ambient(dt);
    if (this.race) { RACE.step(dt); if (this.state === 'over' && this.t > 3.5) { this.state = 'end'; UI.endRace(); } }
    else if (live) { const A = this.cars.filter(c => c.alive); if (A.length < 2) this.endRound(A[0]); }
    else if (this.state === 'over' && this.t > 4) { const w = this.cars.find(c => c.wins >= SET.wins); if (w) { this.state = 'end'; UI.end(w); } else this.nextRound(); }
  },
  endRound(w) { this.state = 'over'; this.t = 0; this.slow = 1.1; if (w) { w.wins++; UI.big('win', 3.4, w); } else UI.big('draw', 3); UI.plates(); },
  landed(c) { this.shake = Math.max(this.shake, this.mine(c) ? .25 : .05); const g = groundH(c.x, c.z); for (let i = 0; i < 10; i++) this.fx.dust(c.x + rand(-1, 1), g, c.z + rand(-1.6, 1.6), 1, 1.8, 2.4); SND.crash(.25, c.x, c.z, GFX.cam); },
  /* two cars met at speed s; n points from b to a */
  clash(a, b, nx, ny, nz, px, pz, s) {
    if (Math.abs(ny) > .65) { const up = ny > 0 ? a : b, lo = ny > 0 ? b : a; if (s > 4 && lo.alive && lo.hit <= 0) { lo.hit = .4; up.vy = Math.max(up.vy, 5.5); this.impact(lo, px, pz, 13 + up.def.mass * 5, up, true); this.credit(up); if (this.mine(up)) UI.toast('stomp'); } return; }
    const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; const fa = fwd(a), fb = fwd(b), ma = a.def.mass * (a.alive ? 1 : 1.6), mb = b.def.mass * (b.alive ? 1 : 1.6), pa = a.body.pv, pb = b.body.pv, va = -(pa.x * nx + pa.z * nz), vb = pb.x * nx + pb.z * nz;
    if (s < 6 || (a.hit > 0 && b.hit > 0)) return; const P = Math.pow(s - 4, 1.12) * .92;
    /* nose-first hits hurt the other car; your own nose is armoured */
    const na = -(fa[0] * nx + fa[1] * nz), nb = fb[0] * nx + fb[1] * nz, arm = n => n > .72 ? .32 : n < -.72 ? 1.0 : 1.25, pow = (c, n, v) => (n > .72 ? 1 : .5) * (.45 + .75 * clamp(v / Math.max(s, 1), 0, 1)) * (c.ram > 0 && n > .5 ? 1.9 : 1);
    let da = P * arm(na) * pow(b, nb, vb) * clamp(mb / ma, .6, 1.5), db = P * arm(nb) * pow(a, na, va) * clamp(ma / mb, .6, 1.5); if (a.def.id === 'quill') db += s * .12; if (b.def.id === 'quill') da += s * .12; if (a.ram > 0) da *= .25; if (b.ram > 0) db *= .25;
    a.hit = b.hit = .28; const st = clamp(s / 45, .1, .7); a.stun = Math.max(a.stun, na > .72 ? st * .35 : st); b.stun = Math.max(b.stun, nb > .72 ? st * .35 : st);
    /* a hard hit in the side can put a car on its roof */
    const tip = (c, n, x, z, m) => { if (s > 17 && Math.abs(n) < .6) { const k = clamp((s - 15) / 16, 0, 1) * m; c.loose = .5 + k * .5; c.vy += 5.5 * k; c.body.angularVelocity.x += z * 5.5 * k; c.body.angularVelocity.z -= x * 5.5 * k; } }; tip(a, na, nx, nz, clamp(mb / ma, .6, 1.5)); tip(b, nb, -nx, -nz, clamp(ma / mb, .6, 1.5));
    if (a.alive) this.impact(a, px, pz, da, b); if (b.alive) this.impact(b, px, pz, db, a); if (da > db * 1.6) this.credit(b); else if (db > da * 1.6) this.credit(a);
    const big = db > 17 && this.mine(a) && b.alive ? b : da > 17 && this.mine(b) && a.alive ? a : null; if (big) UI.toast('crunch');
  },
  credit(c) { if (c.alive) c.nit = Math.min(1, c.nit + .16); },
  mine(c) { return c.human >= 0; },
  /* sparks, dents, noise and damage at one place */
  impact(c, px, pz, amt, by, sharp) {
    const y = c.y + .8, p = clamp(amt / 26, .08, 1), n = 4 + p * 26 | 0; for (let i = 0; i < n; i++) this.fx.emit(px, y, pz, rand(-9, 9) * (.4 + p), rand(1, 9) * (.4 + p), rand(-9, 9) * (.4 + p), 12, 6, 1.6, 1, .13, .03, rand(.25, .8), 1, 16, .6);
    for (let i = 0; i < 2 + p * 7; i++) this.fx.emit(px, y, pz, rand(-3, 3), rand(.5, 3), rand(-3, 3), .75, .48, .3, .5, .6, 3, rand(.5, 1.3), 0, 0, 2);
    const L = this.toLocal(c, px, pz), l = Math.hypot(L[0], L[1]) || 1; c.m.dent(L[0], .85, L[1], -L[0] / l, -L[1] / l, .16 + p * .55, 1.1 + p * .7); SND.crash(p, px, pz, GFX.cam); if (p > .35) for (let i = 0; i < p * 5; i++) this.shard(px, y, pz);
    if (this.humans.some(h => Math.hypot(h.x - px, h.z - pz) < 9)) this.shake = Math.max(this.shake, p * (this.shared ? .5 : 1)); if (amt > 13) ARENA.excite.value = Math.min(1, ARENA.excite.value + .5); this.damage(c, amt, by, L);
  },
  toLocal(c, x, z) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [dx * k - dz * s, dx * s + dz * k]; },
  damage(c, amt, by, L) {
    if (!c.alive || this.state !== 'fight' || this.race && (c.r.safe > 0 || c.r.fin)) return; if (by && by.human < 0 && c.human >= 0) amt *= LEVEL[SET.lvl].dmg; amt *= this.race ? .95 : .52; if (by === c) by = null; if (by) { c.by = by; c.byT = 5; by.dealt += Math.min(amt, c.hp); }
    const q = c.hp / c.def.hp; c.hp -= amt; c.seen = 1; const n = Math.max(0, c.hp) / c.def.hp; for (const t of [.82, .64, .46, .28, .14]) if (q > t && n <= t) this.tear(c, L);
    if (c.hp <= 0) this.wreck(c, by || (c.byT > 0 ? c.by : null));
  },
  /* the armour nearest the hit comes off and stays in the ring */
  tear(c, L = [0, 0]) { let b = null, bd = 1e9; for (const p of c.m.parts) if (p.on) { const d = Math.hypot(p.home.x - L[0], p.home.z - L[1]); if (d < bd) { bd = d; b = p; } } if (b) { b.on = false; this.fling(b, c, 7); SND.tone(320, .4, .12, 'square'); } },
  fling(o, c, v, r) { this.scene.attach(o); o.updateMatrixWorld(); const d = Math.atan2(o.position.x - c.x, o.position.z - c.z), b = PHY.part(o, r, !!r); b.velocity.set(c.vx * .6 + Math.sin(d) * rand(.4, 1) * v, rand(4, 9), c.vz * .6 + Math.cos(d) * rand(.4, 1) * v); b.angularVelocity.set(rand(-9, 9), rand(-5, 5), rand(-9, 9)); this.debris.push({ o, part: true, body: b, t: 0 }); },
  shard(x, y, z) { if (this.debris.length > 90) return; const o = new THREE.Mesh(this.shardG, pick(this.shardM)); o.position.set(x, y, z); o.scale.set(rand(.5, 1.6), 1, rand(.5, 1.8)); this.scene.add(o); this.debris.push({ o, vx: rand(-9, 9), vy: rand(3, 10), vz: rand(-9, 9), ax: rand(-14, 14), az: rand(-14, 14), r: .06, t: 0 }); },
  wreck(c, by) {
    c.alive = false; c.hp = 0; c.vy = 9; c.air = true; c.w += rand(-4, 4); c.body.angularVelocity.x += rand(-4, 4); c.body.angularVelocity.z += rand(-4, 4); c.disc.visible = false; if (by && by !== c) { by.wrecks++; by.nit = 1; by.hp = Math.min(by.def.hp, by.hp + 15); } c.m.burn(); for (const p of c.m.parts) if (p.on) { p.on = false; this.fling(p, c, 10); } c.m.wh.forEach((w, i) => { if (i % 2 === (c.i & 1)) { w.on = false; this.fling(w.s, c, 11, w.r); } });
    this.fx.boom(c.x, c.y + .5, c.z); this.fx.boom(c.x, c.y + 1.4, c.z); for (let i = 0; i < 10; i++) this.shard(c.x, c.y + 1, c.z); SND.boom(1); if (!this.race) { this.shake = 1; this.slow = Math.max(this.slow, .55); } else if (c.human >= 0) this.shake = 1; ARENA.excite.value = 1; UI.wrecked(c, by); UI.plates();
  },
  blast(x, z, R, dmg, by, safe) { const y = groundH(x, z); this.fx.boom(x, y, z); SND.boom(this.race ? .4 : .8); if (!this.race || this.humans.some(h => Math.hypot(h.x - x, h.z - z) < 25)) this.shake = Math.max(this.shake, .5); for (let i = 0; i < 5; i++) this.shard(x, y + .5, z); for (const c of this.cars) { const d = Math.hypot(c.x - x, c.z - z); if (d > R + 1 || c === safe) continue; const k = 1 - d / (R + 1), nx = (c.x - x) / (d || 1), nz = (c.z - z) / (d || 1); c.vx += nx * 13 * k / c.def.mass; c.vz += nz * 13 * k / c.def.mass; c.vy = 4 + 6 * k / c.def.mass; c.air = true; c.w += rand(-4, 4) * k; c.stun = Math.max(c.stun, .5 * k + .15); if (c.alive) this.impact(c, c.x - nx * 1.4, c.z - nz * 1.4, dmg * (.35 + .65 * k), by, true); } for (const q of this.debris) if (q.body) { const p = q.body.position, d = Math.hypot(p.x - x, p.z - z); if (d < R + 2) { q.body.wakeUp(); q.t = 1; const k = 1 - d / (R + 2); q.body.velocity.set((p.x - x) / (d || 1) * 14 * k, 9 * k, (p.z - z) / (d || 1) * 14 * k); q.body.angularVelocity.set(rand(-8, 8), rand(-8, 8), rand(-8, 8)); } } c_tumble(this.cars, x, z, R, safe); for (const b of [...this.barrels]) if (Math.hypot(b.x - x, b.z - z) < R) this.popBarrel(b, by, .12); },
  popBarrel(b, by, wait = 0) { if (b.dead) return; b.dead = true; b.wait = wait; b.by = by; },
  weapon(c, dt) {
    c.cd = Math.max(0, c.cd - dt); if (!c.alive || this.state !== 'fight') { c.flame = c.gun = 0; return; }
    if (c.in.fire && c.cd <= 0) {
      c.cd = c.def.cd; const f = fwd(c), k = c.def.wp;
      if (k === 'charge') { c.ram = 1.15; c.vx += f[0] * 9; c.vz += f[1] * 9; SND.burst({ f: 500, f2: 3800, d: .7, g: .5, type: 'bandpass', tone: 90 }); }
      if (k === 'mines') { for (let i = 0; i < 3; i++) { const a = (i - 1) * .5, x = c.x - (f[0] * Math.cos(a) - f[1] * Math.sin(a)) * 3.6, z = c.z - (f[1] * Math.cos(a) + f[0] * Math.sin(a)) * 3.6, o = new THREE.Mesh(this.mineG, GEO.mat), l = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), this.mineL); l.position.y = .5; o.add(l); if (!this.race && Math.hypot(x, z) > R_WALL - 1) continue; o.position.set(x, groundH(x, z), z); this.scene.add(o); this.mines.push({ o, x, z, by: c, t: 0, l }); } SND.tone(620, .1, .2, 'square'); SND.tone(880, .16, .12, 'square'); }
      if (k === 'flame') { c.flame = 2.1; SND.burst({ f: 900, f2: 300, d: 1.9, g: .5 }); }
      if (k === 'gun') { c.gun = 1.7; c.gt = 0; }
      if (k === 'harpoon') { const o = new THREE.Mesh(new THREE.ConeGeometry(.16, 1.3, 6).rotateX(-Math.PI / 2), this.cable), l = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 1, 6).rotateX(Math.PI / 2), this.cable); let dx = f[0], dz = f[1], bs = .5, hit = null; for (const e of this.cars) { if (e === c || !e.alive) continue; const ex = e.x + e.vx * .18 - c.x, ez = e.z + e.vz * .18 - c.z, d = Math.hypot(ex, ez), a = Math.acos(clamp((ex * f[0] + ez * f[1]) / d, -1, 1)); if (d < 28 && a < bs) { bs = a; dx = ex / d; dz = ez / d; } } this.scene.add(o, l); this.hooks.push({ o, line: l, by: c, x: c.x + dx * 2, y: c.y + 1.3, z: c.z + dz * 2, dx, dz, t: 0, hit }); SND.burst({ f: 3200, f2: 400, d: .25, g: .6, tone: 240 }); }
    }
    if (c.gun > 0) { c.gun -= dt; c.gt -= dt; if (c.gt <= 0) { c.gt = .07; this.shot(c); } }
    if (c.flame > 0) {
      c.flame -= dt; const f = fwd(c), sx = c.x + f[0] * 3.1, sz = c.z + f[1] * 3.1; for (let i = 0; i < 3; i++) { const a = rand(-.24, .24), dx = f[0] * Math.cos(a) - f[1] * Math.sin(a), dz = f[1] * Math.cos(a) + f[0] * Math.sin(a), v = rand(17, 24); this.fx.emit(sx, c.y + 1.1, sz, dx * v + c.vx, rand(-.8, 1.6), dz * v + c.vz, 9, 3, .55, .9, .5, 2.6, rand(.3, .55), .92, -2, 1.4); }
      this.burnCone(sx, sz, f[0], f[1], 11.5, .36, 25 * dt, c);
    }
  },
  /* one bullet from the roof gun: helps the aim a little, stops at the first thing in the way */
  shot(c) {
    const f = fwd(c), sx = c.x + f[0] * .8, sz = c.z + f[1] * .8, y = c.y + 2.05; let a = rand(-.035, .035), d = 40, hit = null, bs = .2; const see = (x, z, r) => { const ex = x - sx, ez = z - sz, l = Math.hypot(ex, ez), al = ex * f[0] + ez * f[1], q = Math.atan2(ex * -f[1] + ez * f[0], al); return al > 1 && l < d && Math.abs(q) < Math.max(bs, r / l) ? [l, q] : null; };
    for (const e of this.cars) if (e !== c && e.alive && Math.abs(e.y - c.y) < 4) { const q = see(e.x, e.z, 1.2); if (q) { hit = e; [d] = q; a = q[1] + rand(-.04, .04); } } bs = .03; for (const b of this.barrels) { const q = see(b.x, b.z, .6); if (q) { hit = b; [d] = q; a = q[1]; } }
    const dx = f[0] * Math.cos(a) - f[1] * Math.sin(a), dz = f[1] * Math.cos(a) + f[0] * Math.sin(a), ty = hit ? hit.def ? hit.y + .9 : groundH(hit.x, hit.z) + .6 : y - 1, n = Math.max(4, d * 1.1 | 0); for (let i = 0; i < n; i++) { const t = i / n; this.fx.emit(sx + dx * d * t, lerp(y, ty, t), sz + dz * d * t, dx * 30, 0, dz * 30, 9, 5, 1.2, .5 + .5 * t, .10, .03, .045 + t * .05, 1); } this.fx.emit(sx + f[0] * 1.1 + c.vx * .02, y, sz + f[1] * 1.1 + c.vz * .02, c.vx, 0, c.vz, 12, 6, 1.4, 1, .55, .2, .05, 1); SND.burst({ f: 2300, f2: 260, d: .09, g: this.mine(c) ? .22 : .22 / (1 + Math.hypot(c.x - GFX.cam.position.x, c.z - GFX.cam.position.z) / 14) });
    if (!hit) return; if (!hit.def) { if (Math.random() < .3) this.popBarrel(hit, c); return; } if (Math.random() > 1 - d / 90) return; const px = hit.x - dx * 1.1, pz = hit.z - dz * 1.1; for (let i = 0; i < 4; i++) this.fx.emit(px, hit.y + rand(.5, 1.5), pz, rand(-6, 6), rand(1, 6), rand(-6, 6), 12, 6, 1.6, 1, .08, .02, rand(.15, .4), 1, 16, .6); this.damage(hit, 2.7, c, this.toLocal(hit, px, pz));
  },
  burnCone(x, z, dx, dz, len, half, dmg, by) { for (const e of this.cars) { if (e === by || !e.alive || Math.abs(e.y - groundH(e.x, e.z)) > 2.6) continue; const ex = e.x - x, ez = e.z - z, d = Math.hypot(ex, ez); if (d < len && (ex * dx + ez * dz) / (d || 1) > Math.cos(half + 1.1 / Math.max(d, 1.5))) { this.damage(e, dmg, by, this.toLocal(e, x, z)); if (Math.random() < .3) this.fx.emit(e.x + rand(-1, 1), e.y + 1, e.z + rand(-1, 1), 0, 2.5, 0, 8, 2.6, .5, .8, .5, 1.3, .4, 1); } } for (const b of [...this.barrels]) { const d = Math.hypot(b.x - x, b.z - z); if (d < len && ((b.x - x) * dx + (b.z - z) * dz) / d > Math.cos(half)) this.popBarrel(b, by, .3); } },
  world(dt) {
    const live = this.state === 'fight';
    for (const b of [...this.barrels]) { if (b.dead) { b.wait -= dt; if (b.wait <= 0) { this.barrels.splice(this.barrels.indexOf(b), 1); this.scene.remove(b.o); PHY.drop(b.body); this.blast(b.x, b.z, 7, 21, b.by); } continue; } b.x = b.body.position.x; b.z = b.body.position.z; b.v ||= new V3(); b.o.quaternion.copy(b.body.quaternion); b.o.position.copy(b.body.position).add(b.v.set(0, -.65, 0).applyQuaternion(b.o.quaternion)); }
    for (const m of [...this.mines]) { m.t += dt; m.l.visible = m.t > .6 && Math.sin(m.t * 14) > 0; if (m.t > 16) { this.mines.splice(this.mines.indexOf(m), 1); this.scene.remove(m.o); continue; } if (m.t < .6) continue; for (const c of this.cars) if ((c !== m.by || m.t > 2) && c.alive && c.y < 1.6 + m.o.position.y && Math.hypot(c.x - m.x, c.z - m.z) < 2.1) { this.mines.splice(this.mines.indexOf(m), 1); this.scene.remove(m.o); this.blast(m.x, m.z, 5, c === m.by ? 12 : 23, m.by); break; } }
    for (const h of [...this.hooks]) {
      h.t += dt; const c = h.by; let end = h.t > 1.7 || !c.alive;
      if (!h.hit) { h.x += h.dx * 58 * dt; h.z += h.dz * 58 * dt; if (h.t > .55 || !this.race && Math.hypot(h.x, h.z) > R_WALL) end = true; for (const e of this.cars) if (e !== c && e.alive && Math.abs(e.y - c.y) < 2.5 && Math.hypot(e.x - h.x, e.z - h.z) < 2) { h.hit = e; h.t = 0; this.impact(e, h.x, h.z, 12, c, true); if (this.mine(c)) UI.toast('hooked'); break; } }
      else { const e = h.hit; h.x = e.x; h.y = e.y + 1; h.z = e.z; const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz) || 1; if (d > 3.5) { e.vx += dx / d * 62 * dt / e.def.mass; e.vz += dz / d * 62 * dt / e.def.mass; e.stun = Math.max(e.stun, .15); e.pulled = .2; } if (!e.alive || d < 3.6 || h.t > 1) end = true; }
      if (end) { this.scene.remove(h.o, h.line); this.hooks.splice(this.hooks.indexOf(h), 1); continue; }
      const A = new V3(c.x + fwd(c)[0] * 1.6, c.y + 1.3, c.z + fwd(c)[1] * 1.6), B = new V3(h.x, h.y, h.z); h.o.position.copy(B); h.o.lookAt(A); h.line.position.copy(A).add(B).multiplyScalar(.5); h.line.lookAt(B); h.line.scale.set(1, 1, A.distanceTo(B));
    }
    /* supply crates */
    if (live && !this.race) { this.boxT -= dt; if (this.boxT <= 0 && this.boxes.length < 3) { this.boxT = 7; for (let i = 0; i < 20; i++) { const a = rand(6.283), r = rand(8, Math.min(32, this.ringR - 3)), x = Math.cos(a) * r, z = Math.sin(a) * r; if (this.cars.some(c => Math.hypot(c.x - x, c.z - z) < 7) || groundH(x, z) > .05 && groundH(x, z) < 1.7) continue; const k = Math.random() < .55 ? 'fix' : 'nit'; this.addBox(k, x, z, 26); break; } } }
    for (const b of [...this.boxes]) { b.y = damp(b.y, 1.5, 2.2, dt); b.o.position.set(b.x, groundH(b.x, b.z) + b.y + Math.sin(U.time.value * 3) * .15, b.z); b.o.rotation.y += dt * 1.4; for (const c of this.cars) if (c.alive && b.y < 4 && Math.hypot(c.x - b.x, c.z - b.z) < 2.6) { if (b.k === 'fix') c.hp = Math.min(c.def.hp, c.hp + c.def.hp * .32); else { c.nit = 1; c.cd = 0; } if (this.mine(c)) UI.toast(b.k); SND.tone(520, .12, .2); SND.tone(780, .25, .2); this.scene.remove(b.o); this.boxes.splice(this.boxes.indexOf(b), 1); break; } }
    for (const q of this.debris) { q.t += dt; const o = q.o; if (q.body) { if (q.body.sleepState !== 2) { o.position.copy(q.body.position); o.quaternion.copy(q.body.quaternion); if (q.t < 2.2 && Math.random() < dt * 14) this.fx.emit(o.position.x, o.position.y, o.position.z, 0, .6, 0, .13, .10, .09, .4, .3, 1.3, .9, 0, -.4, 1); } continue; } if (q.rest) continue; q.vy -= 22 * dt; o.position.x += q.vx * dt; o.position.y += q.vy * dt; o.position.z += q.vz * dt; o.rotation.x += q.ax * dt; o.rotation.z += q.az * dt; const g = groundH(o.position.x, o.position.z) + q.r, R = Math.hypot(o.position.x, o.position.z); if (!this.race && R > R_WALL - .5) { const n = (q.vx * o.position.x + q.vz * o.position.z) / R; if (n > 0) { q.vx -= 1.6 * n * o.position.x / R; q.vz -= 1.6 * n * o.position.z / R; } } if (o.position.y < g) { o.position.y = g; q.vy = Math.abs(q.vy) * .35; q.vx *= .6; q.vz *= .6; q.ax *= .5; q.az *= .5; if (q.vy < 1 && q.t > .8) q.rest = true; } }
    if (this.race) return;
    /* tower jets: a second of sparks, then fire */
    const T = this.t % 9, on = live && this.t > 4 && T > 4, warn = live && T > 3 && T <= 4 && this.t > 4; ARENA.nozzle.rotation.y += dt * (on ? .85 : .35); this.jet = on; for (const s of [-1, 1]) { const a = ARENA.nozzle.rotation.y + (s < 0 ? Math.PI : 0), dx = Math.sin(a), dz = Math.cos(a); if (warn) this.fx.emit(dx * 3.4, 1.2, dz * 3.4, dx * 4 + rand(-2, 2), rand(1, 4), dz * 4 + rand(-2, 2), 12, 6, 1.4, 1, .12, .03, .5, 1, 9, 1); if (on) { for (let i = 0; i < 2; i++) { const b = a + rand(-.12, .12), v = rand(17, 23); this.fx.emit(dx * 3.4, 1.2, dz * 3.4, Math.sin(b) * v, rand(-.6, 1.4), Math.cos(b) * v, 9, 3, .5, .9, .5, 2.8, rand(.4, .7), .92, -1.5, 1.2); } this.burnCone(dx * 3, dz * 3, dx, dz, 14, .16, 17 * dt, null); } }
    /* closing ring */
    if (live) { const k = this.t - RING_T; if (k > 0) { if (!this.ring.visible) { UI.big('ring', 1.6); SND.burst({ f: 300, f2: 1400, d: 1.4, g: .5, tone: 60 }); } this.ringR = lerp(44, 9.5, clamp(k / RING_D, 0, 1)); } } const on2 = this.ringR < 45; this.ring.visible = on2;
    if (on2) { this.ring.scale.set(this.ringR, 4.4, this.ringR); this.ring.position.y = groundH(this.ringR, 0) - .1; this.ring.material.uniforms.k.value = clamp((this.t - RING_T) * .7, 0, 1); this.ring.material.uniforms.R.value = 40; if (live) for (const c of this.cars) if (c.alive && Math.hypot(c.x, c.z) > this.ringR) { this.damage(c, 13 * dt, c.byT > 0 ? c.by : null, [0, 1]); if (Math.random() < .5) this.fx.emit(c.x + rand(-1, 1), c.y + 1, c.z + rand(-1.5, 1.5), 0, 3, 0, 9, 3, .6, .8, .5, 1.4, .5, 1); } }
  },
  ambient(dt) { for (const [x, y, z, k = 1] of this.race ? RACE.torches : ARENA.torches) if (!this.race || this.humans.some(h => Math.hypot(h.x - x, h.z - z) < 110)) if (Math.random() < dt * 34) this.fx.emit(x + rand(-.25, .25) * k, y, z + rand(-.25, .25) * k, rand(-.3, .3), rand(2, 3.6), rand(-.3, .3), 8, 2.9, .55, .9, .9 * k, .3 * k, rand(.5, .9), .95, -2, .6); },
  effects(c, dt) {
    const f = fwd(c), s = Math.hypot(c.vx, c.vz), q = c.hp / c.def.hp, h = c.def.id === 'hauler', skid = Math.max(clamp((c.slide - 2.5) / 7, 0, 1), c.lock ? .7 : 0, c.boost || c.ram > 0 ? .45 : 0), cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    /* every wheel on the ground leaves a track; sliding wheels leave dark ones and throw smoke */
    const wet = U.wet.value, wd = U.wood.value, S_ = wd ? [.34, .32, .285] : wet ? [.50, .54, .57] : [.74, .62, .48];
    for (const w of c.m.wh) { if (!w.on || !w.down || c.up.y < .7) { w.mark = null; continue; } const [hx, , hz] = w.s.home, x = c.x + hx * cs + hz * sn, z = c.z - hx * sn + hz * cs; if (!w.f || skid > .15) this.marks.roll(w, x, z, h ? .27 : .19, w.f ? skid * .8 : .20 + skid * .8); else w.mark = null; if (w.f) continue;
      if (wet) { if (s > 7 && Math.random() < dt * 3) this.fx.emit(x, groundH(x, z) + .25, z, c.vx * .2 + rand(-.8, .8), rand(.5, 1.6), c.vz * .2 + rand(-.8, .8), ...S_, .22, .5, 2.9, rand(.8, 1.7), 0, .1, 1); }
      /* dry road: a long plume that hangs in the sun, and stones thrown back by the wheels */
      else if (s > 5) { const own = this.mine(c), n = dt * Math.min(34, s * 1.0) * (own ? .8 : 1), g_ = groundH(x, z), out = Math.sign(hx); for (let e = n; e > 0; e--) if (Math.random() < e) { const b = rand(.86, 1.08), k = rand(.6, 1.5); this.fx.emit(x - c.vx * dt * e, g_ + .2, z - c.vz * dt * e, c.vx * .16 + cs * out * k + rand(-.6, .6), rand(.4, 1.5), c.vz * .16 - sn * out * k + rand(-.6, .6), S_[0] * b, S_[1] * b, S_[2] * b, own ? .15 : .21, .45, rand(3.4, 6.2), rand(1.4, 3.6), 0, -.05, 1.1); } }
      if (s > 6 && Math.random() < dt * (6 + wd * 16 + 26 * skid + (c.in.th > 0 ? 7 : 0))) { const a = rand(.18, .32) * (1 - wd * .55); this.fx.emit(x, groundH(x, z) + .12, z, c.vx * rand(.2, .75) + rand(-1.6, 1.6), rand(1.2, 4.2 + wd * 1.8), c.vz * rand(.2, .75) + rand(-1.6, 1.6), a, a * .72, a * .5, 1, rand(.05, .12 + wd * .07), .05, rand(.5, .9), 0, 13, .3); }
      /* wet road: a thick curtain of spray hangs behind the wheels */
      if (wet && s > 6 && Math.random() < dt * Math.min(30, s * 1.1)) { const own = this.mine(c); this.fx.emit(x + rand(-.3, .3), groundH(x, z) + .25, z + rand(-.3, .3), c.vx * .5 + rand(-1.3, 1.3), rand(.6, own ? 1.3 : 2.4) * Math.min(1.3, s / 22), c.vz * .5 + rand(-1.3, 1.3), .60 - wd * .22, .64 - wd * .28, .67 - wd * .34, own ? .10 : .17, .5, own ? 2.7 : 4, rand(.6, own ? 1 : 1.5), 0, 1.2, .9); }
      if (skid > .3 && s > 5 && Math.random() < dt * 34 * skid) this.fx.emit(x, groundH(x, z) + .2, z, c.vx * .28 + rand(-1, 1), rand(.5, 1.7), c.vz * .28 + rand(-1, 1), .74 - wd * .38, .66 - wd * .33, .58 - wd * .29, .34 - wd * .1, .5, 3.4 - wd * 1.2, rand(1, 2.1) * (1 - wd * .4), 0, -.15, 1.3); }
    if (c.boost || c.ram > 0) for (const k of [-1, 1]) for (const j of [0, .5]) this.fx.emit(c.x + c.vx * dt * j - f[0] * (h ? -.4 : 2.3) - f[1] * k * (h ? .9 : .6), c.y + (h ? 3.6 : .7), c.z + c.vz * dt * j - f[1] * (h ? -.4 : 2.3) + f[0] * k * (h ? .9 : .6), c.vx * .75 - f[0] * 6, h ? 7 : rand(0, 1), c.vz * .75 - f[1] * 6, c.ram > 0 ? 12 : 3, c.ram > 0 ? 3 : 5, c.ram > 0 ? .5 : 11, .6, .6, .12, .2, 1);
    if (q < .5 && Math.random() < dt * (!c.alive ? 20 : q < .25 ? 26 : 13)) { const y = c.y + 1.2, x = c.x + f[0] * 1.2, z = c.z + f[1] * 1.2, D = (c.alive ? (q < .25 ? .10 : .30) : .06) * (Math.random() < .3 ? 2.6 : rand(.5, 1.3)); this.fx.emit(x, y, z, c.vx * .25 + rand(-.5, .5), rand(2, 3.6), c.vz * .25 + rand(-.5, .5), D, D * .92, D * .86, c.alive ? .5 : .62, .7, c.alive ? 2.8 : 5, rand(1.2, 2.2) * (c.alive ? 1 : 2.1), 0, -1.1, .7); if (q < .25) this.fx.emit(x + rand(-.4, .4), y, z + rand(-.4, .4), c.vx * .5, rand(1.5, 3), c.vz * .5, 8, 2.6, .5, .9, .8, .2, .45, 1); }
  },
  /* the driver's camera; V holds that camera's own state. near: low and close behind, turning into the slide. far: higher. hood: on the bonnet */
  HOOD: { ripper: [1.54, -.85], fang: [1.52, -.55], hauler: [2.75, -2.25], quill: [1.52, -.85], scout: [1.62, -.70] },
  follow(V, me, asp, dt) {
    const P = V.cp ||= new V3(0, 20, 40), T = V.ct ||= new V3(), g = V.snap ? 99 : 1, v = Math.hypot(me.vx, me.vz), near = this.race && SET.cam !== 'far', hood = SET.cam === 'hood' && me.alive; V.hood = hood; V.spd = v;
    /* in a slide the car points into the bend and the camera looks between the nose and where the car is going */
    let want = me.yaw; if (near && v > 6 && me.sp > 4) want += clamp(angDiff(me.yaw, Math.atan2(-me.vx, -me.vz)), -.7, .7) * .45; if (V.snap) V.camYaw = me.yaw; if (me.up.y > .4) V.camYaw += angDiff(V.camYaw, want) * (1 - Math.exp(-(me.stun > 0 ? 2 : 4.2) * dt));
    const fast = me.boost || me.ram > 0 ? 12 : 0, f = [-Math.sin(V.camYaw), -Math.cos(V.camYaw)];
    if (hood) { const [y, z] = this.HOOD[me.def.id] || [1.5, -.7], q = V.hq ||= new Q4(); if (V.snap) q.copy(me.m.root.quaternion); q.slerp(me.m.root.quaternion, 1 - Math.exp(-22 * dt)); V.cq ||= new Q4(); V.cq.copy(q).multiply(V.dn ||= new Q4().setFromAxisAngle(new V3(1, 0, 0), -.045)); P.set(0, y + me.m.body.position.y * .8, z).applyQuaternion(q).add(me.m.root.position); T.set(me.x + f[0] * 5, me.y + 1, me.z + f[1] * 5); V.fov = damp(V.fov, (asp < 1 ? 82 : 70) + fast * .6 + v * .08, 5 * g, dt); V.snap = false; return; }
    const big = me.def.id === 'hauler' ? 1.6 : 0, r = near ? (asp < 1 ? 8.6 : 6.3) + v * .038 + big : (asp < 1 ? 10.5 : 8.4) + v * .06 + big; let x = me.x + Math.sin(V.camYaw) * r, z = me.z + Math.cos(V.camYaw) * r, y = me.y + (near ? (asp < 1 ? 3.5 : 2.15) : asp < 1 ? 4.8 : this.race ? 3.0 : 3.6) + big * .6; const R = Math.hypot(x, z), m = 41.6;
    if (this.race) y = Math.max(y, groundH(x, z) + (near ? 1.35 : 1.6)); else if (R > m) { x *= m / R; z *= m / R; y += Math.min(4, (R - m) * .55); }
    P.x = damp(P.x, x, 14 * g, dt); P.z = damp(P.z, z, 14 * g, dt); P.y = damp(P.y, y, 7 * g, dt); T.x = damp(T.x, me.x + f[0] * (near ? 5 : 4), 18 * g, dt); T.z = damp(T.z, me.z + f[1] * (near ? 5 : 4), 18 * g, dt); T.y = damp(T.y, me.y + (near ? 1.05 + big * .5 : 1.3), 9 * g, dt); V.fov = damp(V.fov, (asp < 1 ? 70 : near ? 60 : 62) + fast * .6 + v * .10, 5, dt); V.snap = false;
  },
  aim(cam, V) { const sh = this.shake * this.shake; cam.position.copy(V.cp); if (sh > .001) cam.position.add(new V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(sh * .55)); if (V.hood && this.state !== 'menu') cam.quaternion.copy(V.cq); else cam.lookAt(V.ct); if (this.state !== 'menu' && V.spd > 4 && !GFX.post.still) { const t = U.time.value, k = clamp(V.spd / 45, 0, 1) * .0055; cam.rotateZ((Math.sin(t * 7.3) + Math.sin(t * 12.1 + 1)) * k * .8); cam.rotateX((Math.sin(t * 10.7) + Math.sin(t * 17.3 + 2)) * k * .5); } if (Math.abs(cam.fov - V.fov) > .02) { cam.fov = V.fov; cam.updateProjectionMatrix(); } },
  nextCam() { const L = ['near', 'far', 'hood']; SET.cam = L[(L.indexOf(SET.cam) + 1) % 3]; saveSet(); UI.toast('c_' + SET.cam); UI.menu(); },
  camera(cam, dt) {
    if (this.race && this.views) { for (const V of this.views) { this.follow(V, V.c, V.cam.aspect, dt); this.aim(V.cam, V); } cam.position.copy(this.views[0].cam.position); cam.quaternion.copy(this.views[0].cam.quaternion); return; }
    const asp = cam.aspect, P = this.cp ||= new V3(0, 20, 40), T = this.ct ||= new V3();
    if (this.state === 'menu') { const c = this.all[SET.pick[this.spot % SET.n]], tall = asp < 1, big = c.def.id === 'hauler', a = c.yaw + Math.PI - .78 + Math.sin(U.time.value * .2) * .16, r = (tall ? 13 : innerHeight < 520 ? 12.5 : 9.8) + (big ? 5 : 0); let r1 = r; while (r1 > 5 && Math.hypot(c.x + Math.sin(a) * r1, c.z + Math.cos(a) * r1) > 35) r1 -= .1; /* never inside the stands: come closer and use a wider lens. */ /* low and long-lensed, like a car advert */ const k = this.snap ? 99 : 4; P.x = damp(P.x, c.x + Math.sin(a) * r1, k, dt); P.y = damp(P.y, Math.max(tall ? 2.2 : 1.35, groundH(c.x + Math.sin(a) * r1, c.z + Math.cos(a) * r1) + 1.15), k, dt); P.z = damp(P.z, c.z + Math.cos(a) * r1, k, dt); T.x = damp(T.x, c.x, k, dt); T.y = damp(T.y, tall ? (big ? -1.2 : -1.9) : big ? 1.5 : .55, k, dt); T.z = damp(T.z, c.z, k, dt); this.focus = r1 + (big ? 4 : 2.6); this.fov = damp(this.fov, 2 * Math.atan(Math.tan((tall ? 50 : 40) * Math.PI / 360) * r / r1) * 180 / Math.PI, k, dt); this.snap = false; }
    else {
      const me = this.humans[0], solo = !this.shared && (this.race || me.alive || this.t < 1.2 && this.state === 'fight' || SET.stay);
      if (solo && (this.race || !(this.state === 'over' && this.t > 1.2))) {
        this.follow(this, me, asp, dt);
      } else {
        const A = this.cars.filter(c => c.alive), L = A.length ? A : this.cars; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const c of L) { x0 = Math.min(x0, c.x); x1 = Math.max(x1, c.x); z0 = Math.min(z0, c.z); z1 = Math.max(z1, c.z); } const s = Math.max((x1 - x0) / Math.min(asp, 1.9) * 1.05, (z1 - z0) * 1.1, 13) + 10, tx = (x0 + x1) / 2, tz = (z0 + z1) / 2; T.x = damp(T.x, tx, 3, dt); T.y = damp(T.y, .5, 3, dt); T.z = damp(T.z, tz - 1, 3, dt); P.x = damp(P.x, tx, 3, dt); P.y = damp(P.y, s * .98, 3, dt); P.z = damp(P.z, tz + s * .78, 3, dt); this.fov = damp(this.fov, 45, 4, dt);
      }
    }
    this.aim(cam, this);
  },
};
/* the side of a car nearest a blast lifts first */
const c_tumble = (cars, x, z, R, safe) => { for (const c of cars) { const d = Math.hypot(c.x - x, c.z - z); if (d > R + 1 || c === safe) continue; const k = (1 - d / (R + 1)) * 3.6 / c.def.mass; c.loose = Math.max(c.loose, k * .22); c.body.angularVelocity.x += (c.z - z) / (d || 1) * k; c.body.angularVelocity.z -= (c.x - x) / (d || 1) * k; } };
/* Computer drivers */
const BOT = {
  think(c, dt) {
    const A = c.ai, L = LEVEL[SET.lvl], I = c.in, f = fwd(c), sp = c.sp || 0; A.t -= dt; const D = (x, z) => Math.hypot(x - c.x, z - c.z), foes = G.cars.filter(e => e !== c && e.alive); I.fire = I.nit = false; if (!foes.length) return;
    if (!A.foe || !A.foe.alive || A.t <= 0) { A.t = rand(2.2, 4.5); A.err = rand(-1, 1) * L.aim; A.foe = foes.map(e => [D(e.x, e.z) + e.hp * .12 + rand(16) + (e.ai.foe === c ? -4 : 0) + (c.by === e && c.byT > 0 ? -9 : 0) + G.cars.filter(o => o !== c && o.ai.foe === e).length * 11, e]).sort((a, b) => a[0] - b[0])[0][1]; if (A.mode === 'run') A.mode = 'hunt'; }
    const e = A.foe, d = D(e.x, e.z); let tx, tz, box = null; const need = c.hp / c.def.hp; for (const b of G.boxes) { const q = D(b.x, b.z); if (q < (b.k === 'fix' ? need < .7 ? 40 : 9 : 14) && q < d + 12) box = b; }
    /* turn away after a clash, build speed, come back */
    if (c.hit > .2 && A.mode === 'hunt' && Math.abs(sp) < 12) { A.mode = 'run'; A.rt = rand(.7, 1.5); const a = rand(6.283); A.rx = Math.cos(a) * 24; A.rz = Math.sin(a) * 24; }
    if (A.mode === 'run') { A.rt -= dt; if (A.rt <= 0) A.mode = 'hunt'; tx = A.rx; tz = A.rz; } else if (box) { tx = box.x; tz = box.z; } else { const t = clamp(d / Math.max(12, Math.hypot(c.vx, c.vz) + 6), 0, 1.3) * (1 - L.react); tx = e.x + e.vx * t; tz = e.z + e.vz * t; }
    const lim = Math.min(G.ringR - 3.5, 38); if (Math.hypot(tx, tz) > lim) { const k = lim / Math.hypot(tx, tz); tx *= k; tz *= k; } if (Math.hypot(c.x, c.z) > lim + 1.5 && G.ringR < 44) { tx *= .4; tz *= .4; }
    /* go round the tower, its fire, barrels and mines */
    let dx = tx - c.x, dz = tz - c.z, l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const dodge = (x, z, r) => { const ox = x - c.x, oz = z - c.z, al = ox * dx + oz * dz; if (al < 0 || al > Math.min(l, 17)) return; const si = ox * -dz + oz * dx; if (Math.abs(si) < r) { const s = si > 0 ? -1 : 1, k = (1 - al / 17) * 1.3; dx += -dz * s * k; dz += dx * s * k; const n = Math.hypot(dx, dz); dx /= n; dz /= n; } };
    dodge(0, 0, G.jet ? 8 : 5.4); for (const b of G.barrels) if (SET.lvl !== 'easy') dodge(b.x, b.z, 2.4); for (const m of G.mines) if (m.by !== c && SET.lvl === 'hard') dodge(m.x, m.z, 2.6); for (const w of G.cars) if (!w.alive) dodge(w.x, w.z, 3);
    let a = angDiff(c.yaw, Math.atan2(-dx, -dz)) + (d > 9 ? A.err * .5 : 0); if (Math.abs(sp) < 2.2 && G.t > 1.5) A.stuck += dt; else A.stuck = Math.max(0, A.stuck - dt * 2); if (A.stuck > .55) { A.back = .85; A.stuck = 0; } if (A.back > 0) { A.back -= dt; I.th = -1; I.st = a > 0 ? 1 : -1; I.st *= sp < 0 ? -1 : 1; return; }
    I.st = clamp(a * 2.3, -1, 1); I.th = 1; if (Math.abs(a) > 1.5 && l < 13 && A.mode === 'hunt') { if (sp > 15) I.th = -.7; else I.th = .75; } if (Math.abs(a) > 2.6 && l < 9 && sp < 9) { I.th = -1; I.st *= -1; }
    const aim = Math.abs(angDiff(c.yaw, Math.atan2(-(e.x - c.x), -(e.z - c.z)))); if (aim < .22 && d < 24 && d > 5 && c.nit > .3 && Math.sin(G.t * 1.7 + c.i * 2) < L.nitro * 2 - 1.0 + .3) A.nb = .7; if (A.nb > 0) { A.nb -= dt; I.nit = Math.abs(a) < .5; }
    if (c.cd <= 0 && G.t > 2) { const w = c.def.wp; let ok = w === 'charge' ? aim < .16 && d < 21 : w === 'mines' ? foes.some(q => { const x = q.x - c.x, z = q.z - c.z, m = Math.hypot(x, z); return m < 17 && (x * f[0] + z * f[1]) / m < -.55; }) : w === 'flame' ? aim < .5 && d < 12 : w === 'gun' ? aim < .16 && d < 28 : aim < .3 && d < 23 && d > 6; if (ok && Math.random() < dt * (2 + (1 - L.react) * 6)) I.fire = true; }
  },
};
