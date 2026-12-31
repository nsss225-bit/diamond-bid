'use strict';
/* Match rules: drop, loot, fighting, bots, buggies, the closing storm. No drawing of menus here (see hud.js). */
const GUN = {
  ar: { n: 'صقر', t: 'بندقية هجومية', dmg: 24, rof: .1, mag: 30, rel: 2.1, spr: .0055, rec: .0095, range: 280, ammo: 'l', fov: 36, auto: 1, bot: 90 },
  smg: { n: 'زوبعة', t: 'رشاش خفيف', dmg: 17, rof: .07, mag: 35, rel: 1.7, spr: .011, rec: .0065, range: 130, ammo: 'l', fov: 46, auto: 1, bot: 45 },
  sg: { n: 'رعد', t: 'شوزن', dmg: 12, pel: 9, rof: .8, mag: 6, rel: 2.5, spr: .036, rec: .035, range: 45, ammo: 's', fov: 50, bot: 18 },
  sr: { n: 'نسر', t: 'قناصة', dmg: 88, rof: 1.35, mag: 5, rel: 2.8, spr: .0006, rec: .04, range: 600, ammo: 'h', fov: 11, scope: 1, bot: 130 },
};
const AMMO = { l: { n: 'ذخيرة رشاش', c: 240, k: 'ammoL', g: 40 }, s: { n: 'ذخيرة شوزن', c: 40, k: 'ammoS', g: 10 }, h: { n: 'ذخيرة قناصة', c: 30, k: 'ammoH', g: 8 } };
const ITEM_N = { ammoL: 'ذخيرة رشاش', ammoS: 'ذخيرة شوزن', ammoH: 'ذخيرة قناصة', med: 'إسعاف', vest: 'درع', helm: 'خوذة', nade: 'قنبلة' };
const NAMES = 'صقر الجبل,أبو راشد,ذيب البر,ولد مسقط,الهاوي,سيف,شبح الرمال,نمر,بو سالم,القناص,عنتر,كابتن ماجد,رعد,الغزال,فهد,حمد ١٢,بدر,الداهية,تركي,مشعل,الزعيم,هلال,جاسم,سهيل,ناصر,الكاسر,عاصفة,وليد,برق,خالد,راكان,زياد'.split(',');
const ZONES = [[70, 40, 235, 1], [45, 32, 130, 2], [35, 26, 68, 4], [26, 22, 32, 7], [20, 18, 12, 10], [15, 22, 0, 14]];
const LEVEL = { easy: { err: 1.75, dmg: .65, react: 1.0 }, mid: { err: 1.15, dmg: .85, react: .65 }, hard: { err: .75, dmg: 1, react: .38 } };
const GR = 14, EYE = 1.58, EYEC = 1.12;
const fwd = (yaw, o = new V3()) => o.set(-Math.sin(yaw), 0, -Math.cos(yaw));

const G = {
  mode: 'menu', ents: [], items: [], cars: [], nades: [], level: 'mid', time: 0, cam: { yaw: 0, pitch: 0, rec: 0, dist: 3 }, I: { mx: 0, my: 0, fire: false, ads: false, sprint: false, jump: false }, feed: [], ev: {},
  emit(k, ...a) { this.ev[k]?.(...a); },

  init(scene, camera) {
    this.scene = scene; this.camera = camera; this.fx = new Particles(); this.tr = new Tracers(); scene.add(this.fx.mesh, this.tr.mesh);
    this.kinds = {}; const cap = 170; for (const k of ['ar', 'smg', 'sg', 'sr', 'ammoL', 'ammoS', 'ammoH', 'med', 'vest', 'helm', 'nade', 'crate']) { const m = new THREE.InstancedMesh(GEO[k + 'Lo'] || GEO[k], GEO[k + 'M'] || GEO.gearMat, cap); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); this.kinds[k] = m; }
    const gg = new THREE.PlaneGeometry(1.3, 1.3); gg.rotateX(-Math.PI / 2); this.glow = new THREE.InstancedMesh(gg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: U.time }, vertexShader: 'varying vec2 u;varying vec3 c;varying float s;void main(){u=uv*2.-1.;c=instanceColor;s=instanceMatrix[3].x;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying vec3 c;varying float s;uniform float t;void main(){float d=length(u);float k=smoothstep(.10,0.,abs(d-.72))*.9+smoothstep(1.,.2,d)*.22;gl_FragColor=vec4(c*k*(.75+.25*sin(t*3.+s)),1.);}' }), 500); this.glow.frustumCulled = false; this.glow.count = 0; this.glow.setColorAt(0, new THREE.Color()); scene.add(this.glow);
    this.zoneMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: U.time, r: { value: 1 } }, vertexShader: 'varying vec2 u;varying vec3 w;void main(){u=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}', fragmentShader: 'varying vec2 u;varying vec3 w;uniform float t,r;void main(){float a=u.x*6.2831*r;float l=pow(abs(sin(a*.16+sin(w.y*.09+t)*.8)),18.)*.5+pow(abs(sin(w.y*.22-t*1.6+sin(a*.1)*1.2)),24.)*.5;float d=distance(w,cameraPosition);float n=smoothstep(.0,14.,d);gl_FragColor=vec4(vec3(.05,.28,1.)*(.16+l*.9)*n*smoothstep(1.,.25,u.y),1.);}' })); this.zoneMesh.visible = false; scene.add(this.zoneMesh);
    this.plane = new THREE.Mesh(GEO.plane, GEO.gearMat); this.plane.visible = false; scene.add(this.plane);
    this.nadeMesh = new THREE.InstancedMesh(GEO.nade, GEO.gearMat, 20); this.nadeMesh.count = 0; this.nadeMesh.frustumCulled = false; scene.add(this.nadeMesh);
    for (let i = 0; i < 30; i++) { const r = new Rig(i ? 1 + i % 6 : 0, i % 4), ch = new THREE.Group(); const c = new THREE.Mesh(GEO.chute, GEO.chuteMat); c.castShadow = true; ch.add(c, new THREE.LineSegments(GEO.lines, GEO.lineMat)); ch.visible = false; r.root.add(ch); scene.add(r.root); this.ents.push({ id: i, rig: r, chute: ch }); }
    WORLD.cars.forEach(s => { const m = new CarMesh(); scene.add(m.root); this.cars.push({ s, m }); });
    this.reset(); this.menuPose();
  },
  reset() {
    const names = NAMES.slice().sort(() => Math.random() - .5);
    this.ents.forEach((e, i) => Object.assign(e, { name: i ? names[i] : 'أنت', bot: i > 0, pos: new V3(0, -50, 0), vel: new V3(), vy: 0, yaw: rand(6.28), pitch: 0, mesh: 0, hp: 100, armor: 0, helm: 0, guns: [null, null], slot: 0, ammo: { l: 0, s: 0, h: 0 }, med: 0, nade: 0, st: 'plane', crouch: false, aimT: 0, cd: 0, rel: 0, relT: 0, heal: 0, kick: 0, punch: 0, kills: 0, dealt: 0, car: null, ground: false, deadT: 0, lastHit: null, sp: 0, mvx: 0, mvz: 0, spree: 0, place: 0,
      ai: { t: rand(.4), goal: null, tgt: null, seen: 0, los: false, strafe: 1, stuck: 0, lx: 0, lz: 0, sideT: 0, side: 0, burst: 0, wander: 0, jumpAt: 0, land: null, item: null } }));
    this.items = []; this.nades = []; this.alive = 30; this.time = 0; this.over = false; this.feed = []; this.spect = null;
    this.cars.forEach(c => { Object.assign(c, { pos: new V3(c.s.x, getH(c.s.x, c.s.z), c.s.z), yaw: c.s.a, sp: 0, steer: 0, hp: 400, driver: null, nitro: 100, boost: 0, rx: 0, rz: 0, rot: 0, dead: false, vy: 0 }); c.m.root.visible = true; this.carMesh(c, .016); });
    for (const s of WORLD.spots) { if (Math.random() < .12) continue; const v = Math.random(); if (v < .52) { const g = pick(['ar', 'ar', 'ar', 'smg', 'smg', 'smg', 'sg', 'sg', 'sr']); this.drop(g, s.x, s.y, s.z); this.drop(AMMO[GUN[g].ammo].k, s.x + rand(-.7, .7), s.y, s.z + .6); } else this.drop(pick(['ammoL', 'ammoL', 'med', 'med', 'vest', 'vest', 'helm', 'helm', 'nade', 'ammoH', 'ammoS']), s.x, s.y, s.z); }
    this.zone = { x: 0, z: 0, r: 440, x0: 0, z0: 0, r0: 440, i: 0, t: ZONES[0][0], shrink: false }; this.nextZone(); this.dirty = true;
  },
  nextZone() { const z = this.zone, R = ZONES[z.i][2], a = rand(6.28), d = Math.random() * Math.max(0, z.r - R) * (z.i ? .8 : .45); z.nx = z.x + Math.cos(a) * d; z.nz = z.z + Math.sin(a) * d; z.nr = R; z.x0 = z.x; z.z0 = z.z; z.r0 = z.r; },
  drop(k, x, y, z, n) { this.items.push({ k, x, y: y + (GUN[k] ? .06 : 0), z, a: rand(6.28), n, on: true, id: this.items.length }); this.dirty = true; },
  start(level) {
    this.level = level; this.reset(); this.mode = 'play'; this.me = this.ents[0]; const a = rand(6.28), off = rand(-120, 120), d = new V3(Math.cos(a), 0, Math.sin(a)); this.pl = { d, p: new V3(-d.x * 470 - d.z * off, 175, -d.z * 470 + d.x * off), t: 0 };
    this.plane.visible = true; this.plane.rotation.y = Math.atan2(-d.x, -d.z); this.cam.yaw = Math.atan2(-d.x, -d.z); this.cam.pitch = -.35;
    for (const e of this.ents) if (e.bot) { const p = Math.random() < .6 ? pick(PLACES) : null; const g = e.ai.land = p ? { x: p.x + rand(-p.r, p.r) * .8, z: p.z + rand(-p.r, p.r) * .8 } : { x: rand(-300, 300), z: rand(-300, 300) }; const t = ((g.x - this.pl.p.x) * d.x + (g.z - this.pl.p.z) * d.z) / 48; e.ai.jumpAt = clamp(t - 3 + rand(-1, 1), 1.2, 18.6); }
    this.emit('start');
  },
  menuPose() {
    this.mode = 'menu'; this.plane.visible = false; this.zoneMesh.visible = false; const s = MENU_SPOT; this.ents.forEach((e, i) => { e.st = 'dead'; e.hp = 0; e.rig.root.visible = i === 0; e.chute.visible = false; }); const e = this.ents[0]; e.st = 'ground'; e.hp = 100; e.pos.set(s.x, getH(s.x, s.z), s.z); e.guns = [{ k: 'ar', m: 30 }, null]; e.yaw = e.mesh = s.yaw;
    const c = this.cars[0]; c.pos.set(s.cx, getH(s.cx, s.cz), s.cz); c.yaw = s.cyaw; for (let i = 0; i < 30; i++) this.carMesh(c, .05);
  },
  eye(e, o = new V3()) { return o.set(e.pos.x, e.pos.y + (e.car ? 1.35 : e.crouch ? EYEC : EYE), e.pos.z); },
  gun(e) { return e.guns[e.slot]; },

  /* ------------ one tick ------------ */
  step(dt) {
    this.time += dt; if (this.mode === 'menu') { const e = this.ents[0]; e.rig.root.position.copy(e.pos); e.rig.root.rotation.y = e.mesh; e.rig.pose({ dt, sp: 0, gun: 'ar', aim: false, pitch: 0 }); return; }
    const p = this.pl; if (p.t < 26) { p.t += dt; p.p.addScaledVector(p.d, 48 * dt); this.plane.position.copy(p.p); if (p.t >= 26) this.plane.visible = false; }
    this.zoneStep(dt);
    for (const e of this.ents) { if (e.st === 'dead') { e.deadT += dt; continue; } e.cd -= dt; e.kick = Math.max(0, e.kick - dt * 9); e.punch = Math.max(0, e.punch - dt * 4); e.aimT -= dt; if (e.bot) this.think(e, dt); else this.control(e, dt); this.move(e, dt); this.timers(e, dt); }
    for (const c of this.cars) this.carStep(c, dt); this.nadeStep(dt);
    if (!this.over && this.alive <= 1) { const w = this.ents.find(e => e.st !== 'dead'); this.over = true; if (w === this.me) { this.me.place = 1; this.emit('end', true); } }
  },
  zoneStep(dt) {
    const z = this.zone, Z = ZONES[z.i]; if (Z) { z.t -= dt; if (!z.shrink && z.t <= 0) { z.shrink = true; z.t = Z[1]; this.emit('msg', 'العاصفة تضيق الحين!'); } else if (z.shrink) { const k = 1 - clamp(z.t / Z[1], 0, 1); z.x = lerp(z.x0, z.nx, k); z.z = lerp(z.z0, z.nz, k); z.r = lerp(z.r0, z.nr, k); if (z.t <= 0) { z.i++; z.shrink = false; if (ZONES[z.i]) { z.t = ZONES[z.i][0]; this.nextZone(); this.emit('msg', 'ظهرت المنطقة الآمنة الجديدة'); } } } }
    this.zoneMesh.visible = true; this.zoneMesh.position.set(z.x, 60, z.z); this.zoneMesh.scale.set(Math.max(z.r, .1), 160, Math.max(z.r, .1)); this.zoneMesh.material.uniforms.r.value = Math.max(z.r, 4);
    this.zTick = (this.zTick || 0) + dt; if (this.zTick > 1) { this.zTick = 0; const d = ZONES[Math.min(z.i, 5)][3]; for (const e of this.ents) if (e.st !== 'dead' && e.st !== 'plane' && Math.hypot(e.pos.x - z.x, e.pos.z - z.z) > z.r) this.hurt(e, d, null, 'العاصفة', false, true); }
  },
  outside(e, m = 0) { const z = this.zone; return Math.hypot(e.pos.x - z.x, e.pos.z - z.z) > z.r - m; },

  /* ------------ bodies ------------ */
  move(e, dt) {
    const P = e.pos; if (e.st === 'plane') { P.copy(this.pl.p); return; } if (e.st === 'car') { const c = e.car; P.copy(c.pos); e.mesh = c.yaw; return; }
    if (e.st === 'fall' || e.st === 'chute') {
      const ch = e.st === 'chute', g = Math.max(groundH(P.x, P.z), 0); e.vy = damp(e.vy, ch ? -7 : -40, ch ? 3 : 1, dt); const s = ch ? 12 : 17; e.vel.x = damp(e.vel.x, e.mvx * s, 1.6, dt); e.vel.z = damp(e.vel.z, e.mvz * s, 1.6, dt); P.x = clamp(P.x + e.vel.x * dt, -410, 410); P.z = clamp(P.z + e.vel.z * dt, -410, 410); P.y += e.vy * dt;
      if (!ch && P.y - g < 62) this.openChute(e); pushOut(P, .35, 1.7); const f = floorAt(P.x, P.z, P.y); if (P.y <= Math.max(f, -1.2)) { P.y = Math.max(f, -1.2); e.st = 'ground'; e.ground = true; e.vy = 0; e.chute.visible = false; this.fx.dust(P.x, P.y, P.z, 5, 1.4, 2); if (!e.bot) this.emit('landed'); } e.mesh += angDiff(e.mesh, e.yaw) * Math.min(1, dt * 5); return;
    }
    const swim = P.y < -.9; let sp = e.sp * (swim ? .5 : P.y < -.25 ? .72 : 1) * (e.heal > 0 ? .45 : 1); const k = e.ground ? 11 : 2.5; e.vel.x = damp(e.vel.x, e.mvx * sp, k, dt); e.vel.z = damp(e.vel.z, e.mvz * sp, k, dt);
    const dx = e.vel.x * dt, dz = e.vel.z * dt, L = Math.hypot(dx, dz); if (L > 1e-5) { const h0 = groundH(P.x, P.z), ok = (x, z) => groundH(x, z) - Math.max(h0, P.y - .1) < L * 1.35 + .04; if (ok(P.x + dx, P.z + dz)) { P.x += dx; P.z += dz; } else if (ok(P.x + dx, P.z)) P.x += dx; else if (ok(P.x, P.z + dz)) P.z += dz; else { e.vel.x *= .5; e.vel.z *= .5; } }
    pushOut(P, .33, e.crouch ? 1.2 : 1.75, e.ground ? .48 : .2); const D = Math.hypot(P.x, P.z); if (D > 415) { P.x *= 415 / D; P.z *= 415 / D; }
    for (const c of this.cars) if (!c.dead && Math.abs(c.pos.y - P.y) < 1.4) { const x = P.x - c.pos.x, z = P.z - c.pos.z, d = Math.hypot(x, z); if (d < 1.5 && d > .01) { P.x = c.pos.x + x / d * 1.5; P.z = c.pos.z + z / d * 1.5; } }
    const f = Math.max(floorAt(P.x, P.z, P.y), -1.2);
    if (e.ground) { if (P.y - f > .65) { e.ground = false; e.vy = 0; } else P.y = Math.abs(P.y - f) < .02 ? f : damp(P.y, f, 18, dt); } else { e.vy -= GR * dt; P.y += e.vy * dt; if (P.y <= f && e.vy <= 0) { P.y = f; e.ground = true; if (e.vy < -13) this.hurt(e, e.bot ? Math.min(e.hp - 8, 20) : (-e.vy - 13) * 9, null, 'السقوط'); e.vy = 0; } }
    const sp2 = Math.hypot(e.vel.x, e.vel.z); if (sp2 > 5 && e.ground && Math.random() < dt * 9 && P.distanceToSquared(this.camera.position) < 3600) this.fx.dust(P.x, P.y, P.z, 1, .5, .4);
    const want = e.aimT > 0 || e.ads ? e.yaw : sp2 > .6 ? Math.atan2(-e.vel.x, -e.vel.z) : e.mesh; e.mesh += angDiff(e.mesh, want) * Math.min(1, dt * 14);
    if (!e.bot && e.ground && sp2 > 1) { this.stepT = (this.stepT || 0) + dt * sp2; if (this.stepT > 2.3) { this.stepT = 0; SND.burst({ f: P.y < -.2 ? 1400 : 700, f2: 200, d: .09, g: e.crouch ? .03 : .09 }); } }
  },
  openChute(e) { if (e.st !== 'fall') return; e.st = 'chute'; e.chute.visible = true; if (!e.bot) { SND.burst({ f: 900, f2: 150, d: .5, g: .4 }); this.emit('chute'); } },
  leavePlane(e) { if (e.st !== 'plane') return; e.st = 'fall'; e.pos.copy(this.pl.p); e.pos.y -= 3; e.pos.x += rand(-3, 3); e.pos.z += rand(-3, 3); e.vel.copy(this.pl.d).multiplyScalar(25); e.vy = -6; e.rig.root.visible = true; if (!e.bot) this.emit('jumped'); },
  timers(e, dt) {
    if (e.rel > 0) { e.rel -= dt; if (e.rel <= 0) { const g = this.gun(e); if (g) { const W = GUN[g.k], n = Math.min(W.mag - g.m, e.ammo[W.ammo]); g.m += n; e.ammo[W.ammo] -= n; if (!e.bot) SND.tone(520, .05, .12, 'square'); } } }
    if (e.heal > 0) { e.heal -= dt; if (e.heal <= 0) { e.med--; e.hp = Math.min(100, e.hp + 70); if (!e.bot) SND.tone(660, .2, .15); } }
  },
  reload(e) { const g = this.gun(e); if (!g || e.rel > 0 || g.m >= GUN[g.k].mag || e.ammo[GUN[g.k].ammo] <= 0) return; e.heal = 0; e.rel = e.relT = GUN[g.k].rel; if (!e.bot) { SND.tone(300, .05, .12, 'square'); SND.tone(380, .05, .1, 'square', .5); } },
  healUp(e) { if (e.med > 0 && e.hp < 100 && e.heal <= 0 && e.st === 'ground') { e.heal = 3.2; e.rel = 0; } },
  swap(e, s) { if (e.slot === s) return; e.slot = s; e.rel = 0; e.heal = 0; e.cd = Math.max(e.cd, .35); if (!e.bot) SND.tone(240, .05, .1, 'square'); },

  /* ------------ shooting ------------ */
  rayEnts(o, d, max, self) { let best = max, hit = null, head = false; for (const t of this.ents) { if (t === self || t.st === 'dead' || t.st === 'plane') continue; const P = t.pos; const px = P.x - o.x, pz = P.z - o.z; if (px * px + pz * pz > (best + 2) ** 2) continue; const c = t.crouch ? .72 : 1, y0 = P.y + (t.st === 'car' ? .7 : 0), hy = P.y + (t.st === 'car' ? 1.35 : 1.65 * c); const v = new V3(P.x - o.x, hy - o.y, P.z - o.z), q = v.dot(d); if (q > 0 && q < best && v.lengthSq() - q * q < .165 ** 2) { best = q; hit = t; head = true; continue; } const h = rayCyl(o, d, P.x, P.z, .30, y0, P.y + (t.st === 'car' ? 1.2 : 1.46 * c), best); if (h > 0 && h < best) { best = h; hit = t; head = false; } } return { t: best, e: hit, head }; },
  rayCars(o, d, max, self) { let best = max, car = null; for (const c of this.cars) { if (c.dead || (self && self.car === c)) continue; const v = new V3(c.pos.x - o.x, c.pos.y + .8 - o.y, c.pos.z - o.z), q = v.dot(d); if (q < 0) continue; const m = v.lengthSq() - q * q; if (m < 1.05) { const h = q - Math.sqrt(1.05 - m); if (h > 0 && h < best) { best = h; car = c; } } } return { t: best, car }; },
  muzzle(e, o = new V3()) { const f = fwd(e.yaw); const h = (e.crouch ? .72 : 1) * 1.45; return o.set(e.pos.x + f.x * .75 - f.z * .12, e.pos.y + h + Math.sin(e.pitch) * .5, e.pos.z + f.z * .75 + f.x * .12); },
  fire(e, aim) { /* aim: unit direction from the shooter's eye */
    if (e.cd > 0 || e.rel > 0 || e.st !== 'ground') return false; e.heal = 0; const g = this.gun(e), o = this.eye(e); e.aimT = 1.1;
    if (!g) { e.cd = .55; e.punch = 1; const h = this.rayEnts(o, aim, 1.9, e); if (!e.bot) SND.burst({ f: 500, f2: 120, d: .1, g: .2 }); if (h.e) this.hurt(h.e, 22, e, 'لكمة', h.head); return true; }
    const W = GUN[g.k]; if (g.m <= 0) { if (e.ammo[W.ammo] > 0) this.reload(e); else if (!e.bot && this.dry !== 1) { this.dry = 1; setTimeout(() => this.dry = 0, 350); SND.tone(180, .04, .15, 'square'); } return false; }
    g.m--; e.cd = W.rof; e.kick = 1; const m = this.muzzle(e); SND.shot(g.k, m, this.camera);
    if (m.distanceToSquared(this.camera.position) < 90000) { const f = aim; this.fx.emit(m.x + f.x * .3, m.y + f.y * .3, m.z + f.z * .3, 0, 0, 0, 14, 8, 2.6, 1, .5, .75, .05, 1); this.fx.emit(m.x + f.x * .7, m.y + f.y * .7, m.z + f.z * .7, 0, 0, 0, 10, 5, 1.4, 1, .3, .4, .04, 1); this.fx.emit(m.x, m.y, m.z, f.x * 2, .5, f.z * 2, .7, .6, .5, .22, .12, .8, .5); }
    const n = W.pel || 1; let spr = W.spr; if (!e.bot) spr *= (e.ads ? 1 : W.scope ? 60 : 2.8) * (e.crouch ? .7 : 1) * (e.ground ? 1 : 2.2) + 0; if (!e.bot) spr += Math.hypot(e.vel.x, e.vel.z) * (e.ads ? .0012 : .0026) + this.cam.rec * .12; if (W.pel) spr = W.spr * (e.ads ? .75 : 1);
    for (let i = 0; i < n; i++) {
      const d = aim.clone(); d.x += gauss() * spr; d.y += gauss() * spr; d.z += gauss() * spr; d.normalize(); let t = raycast(o, d, W.range), nrm = raycast.n.clone(), solid = !!raycast.hit; const c = this.rayCars(o, d, t, e); if (c.car) t = c.t; const h = this.rayEnts(o, d, t, e); const p = o.clone().addScaledVector(d, h.t); if (i % 3 === 0) this.tr.add(m, p);
      if (h.e) { const fall = 1 - clamp((h.t - W.range * .3) / W.range, 0, .5); this.hurt(h.e, W.dmg * fall * (h.head ? (h.e.helm ? 1.45 : 2.2) : 1), e, W.n, h.head); this.fx.hit(p, d, true); }
      else if (c.car) { this.carHurt(c.car, W.dmg * .8, e); this.fx.emit(p.x, p.y, p.z, rand(-3, 3), rand(1, 4), rand(-3, 3), 9, 5, 2, 1, .07, .02, .3, 1, 9); } else if (solid && p.distanceToSquared(this.camera.position) < 40000) { this.fx.hit(p, nrm); }
      /* bots hear bullets land near them */
      if (i === 0) for (const b of this.ents) if (b.bot && b !== e && !b.ai.tgt && b.st === 'ground' && b.pos.distanceToSquared(p) < 60) { b.ai.look = e.pos.clone(); b.ai.lookT = 1.5; }
    }
    if (!e.bot) { this.cam.rec += W.rec * (e.crouch ? .7 : 1) * (e.ads ? .85 : 1.1); this.cam.yaw += gauss() * W.rec * .28; this.emit('shot'); } return true;
  },
  hurt(e, n, by, how, head, storm) {
    if (e.st === 'dead' || this.mode !== 'play') return; if (by?.bot && !e.bot) n *= LEVEL[this.level].dmg; else if (by?.bot && by !== e) n *= .2; if (e.armor > 0 && !storm && !head && how !== 'السقوط') { const a = Math.min(e.armor, n * .5); e.armor -= a; n -= a; } if (this.over && e === this.me) return;
    e.hp -= n; e.lastHit = by || e.lastHit; if (e.bot && by && by !== e) { e.ai.look = by.pos.clone(); e.ai.lookT = 2.2; if (!e.ai.tgt) { e.ai.tgt = by; e.ai.seen = this.time + LEVEL[this.level].react * .6; } }
    if (by === this.me && e !== by) { this.me.dealt += n; this.emit('mark', head, e.hp <= 0); } if (e === this.me) this.emit('hurt', n, by);
    if (e.hp <= 0) this.kill(e, by, how, head);
  },
  kill(e, by, how, head) {
    e.hp = 0; e.place = this.alive; this.alive--; if (e.car) this.exitCar(e, true); e.st = 'dead'; e.deadT = 0; e.chute.visible = false; const P = e.pos; if (by && by !== e) by.kills++; const y = Math.max(floorAt(P.x, P.z, P.y + .1), -1.1); P.y = y; let i = 0; const put = (k, n) => { const a = i++ * 1.25 + e.mesh; this.drop(k, P.x + Math.cos(a) * .95, y, P.z + Math.sin(a) * .95, n); };
    for (const g of e.guns) if (g) { put(g.k, g.m); if (e.ammo[GUN[g.k].ammo] > 0 || e.bot) put(AMMO[GUN[g.k].ammo].k); } if (e.med) put('med'); if (e.armor > 30) put('vest'); if (e.nade) put('nade'); this.fx.dust(P.x, y, P.z, 5, 1);
    this.feed.unshift({ a: by && by !== e ? by.name : null, b: e.name, how, head, me: by === this.me || e === this.me, t: this.time }); this.feed.length = Math.min(5, this.feed.length); this.emit('feed'); if (by === this.me && e !== by) this.emit('kill', e, head);
    if (e === this.me && !this.over) { this.spect = by && by !== e ? by : null; this.over = true; this.emit('end', false, by, how); }
  },

  /* ------------ loot ------------ */
  wants(e, it) { const k = it.k; if (GUN[k]) return !e.guns[0] || !e.guns[1]; if (k === 'med') return e.med < 5; if (k === 'vest') return e.armor < 70; if (k === 'helm') return !e.helm; if (k === 'nade') return e.nade < 4; const a = k === 'ammoL' ? 'l' : k === 'ammoS' ? 's' : 'h'; return e.ammo[a] < AMMO[a].c && (!e.bot || e.guns.some(g => g && GUN[g.k].ammo === a)); },
  take(e, it, force) {
    const k = it.k; if (GUN[k]) { let s = e.guns[0] ? e.guns[1] ? -1 : 1 : 0; if (s < 0) { if (!force) return false; s = e.slot; const o = e.guns[s]; this.drop(o.k, it.x, it.y - .06, it.z, o.m); e.rel = 0; } const none = !this.gun(e); e.guns[s] = { k, m: it.n ?? GUN[k].mag }; if (none) e.slot = s; if (it.n === undefined) e.ammo[GUN[k].ammo] = Math.min(AMMO[GUN[k].ammo].c, e.ammo[GUN[k].ammo] + Math.ceil(GUN[k].mag / 2)); }
    else if (k === 'med') e.med++; else if (k === 'vest') e.armor = 100; else if (k === 'helm') e.helm = 1; else if (k === 'nade') e.nade++; else { const a = k === 'ammoL' ? 'l' : k === 'ammoS' ? 's' : 'h'; e.ammo[a] = Math.min(AMMO[a].c, e.ammo[a] + AMMO[a].g); }
    it.on = false; this.dirty = true; if (!e.bot) { SND.tone(GUN[k] ? 440 : 620, .07, .14); SND.tone(GUN[k] ? 660 : 820, .09, .12, 'triangle', .06); this.emit('took', GUN[k] ? GUN[k].n : ITEM_N[k]); } return true;
  },
  loot(e) { let near_ = null, bd = 5; const P = e.pos; for (const it of this.items) { if (!it.on) continue; const dx = it.x - P.x, dz = it.z - P.z, d = dx * dx + dz * dz; if (d > 5 || Math.abs(it.y - P.y) > 1.5) continue; if (d < 2.4 && this.wants(e, it)) { this.take(e, it); continue; } if (GUN[it.k] && d < bd && !e.guns.some(g => g?.k === it.k)) { bd = d; near_ = it; } } return near_; },
  drawItems() { this.dirty = false; const n = {}, O = new THREE.Object3D(), C = new THREE.Color(); let gl = 0; for (const it of this.items) { if (!it.on) continue; const m = this.kinds[it.k], i = n[it.k] = (n[it.k] || 0) + 1; if (i > 170) continue; O.position.set(it.x, it.y, it.z); O.rotation.set(0, it.a, GUN[it.k] ? Math.PI / 2 : 0); O.scale.setScalar(GUN[it.k] ? 1.25 : 1.15); O.updateMatrix(); m.setMatrixAt(i - 1, O.matrix); if (gl < 500) { O.rotation.set(0, 0, 0); O.scale.setScalar(GUN[it.k] ? 1.1 : .75); O.position.y += .05; O.updateMatrix(); this.glow.setMatrixAt(gl, O.matrix); this.glow.setColorAt(gl++, C.set(GUN[it.k] ? 0xff9a3a : it.k === 'med' ? 0xff5a4a : it.k.startsWith('ammo') ? 0xcfae62 : 0x3fd0c4)); } } for (const k in this.kinds) { this.kinds[k].count = Math.min(170, n[k] || 0); this.kinds[k].instanceMatrix.needsUpdate = true; } this.glow.count = gl; this.glow.instanceMatrix.needsUpdate = true; this.glow.instanceColor.needsUpdate = true; },

  /* ------------ grenades ------------ */
  throwNade(e, d) { if (e.nade < 1 || e.st !== 'ground' || e.cd > 0) return; e.nade--; e.cd = .7; e.aimT = .8; const p = this.eye(e).addScaledVector(d, .5); this.nades.push({ p, v: d.clone().multiplyScalar(19).add(new V3(0, 4.5, 0)), t: 2.6, by: e }); if (!e.bot) SND.tone(300, .08, .12); },
  nadeStep(dt) { this.nades = this.nades.filter(n => { n.t -= dt; n.v.y -= 16 * dt; const L = n.v.length() * dt, d = n.v.clone().normalize(); if (L > .001) { const h = raycast(n.p, d, L + .06); if (h < L + .06) { n.v.reflect(raycast.n).multiplyScalar(.42); n.p.addScaledVector(raycast.n, .03); } else n.p.addScaledVector(d, L); } if (n.t > 0) return true; this.boom(n.p, 115, 8, n.by, 'قنبلة'); return false; }); const O = new THREE.Object3D(); this.nadeMesh.count = this.nades.length; this.nades.forEach((n, i) => { O.position.copy(n.p); O.rotation.set(n.t * 9, 0, n.t * 6); O.updateMatrix(); this.nadeMesh.setMatrixAt(i, O.matrix); }); this.nadeMesh.instanceMatrix.needsUpdate = true; },
  boom(p, dmg, R, by, how) { this.fx.boom(p.x, p.y, p.z); const w = SND.where(p, this.camera); SND.burst({ f: 1500, f2: 40, d: 1.3, g: Math.max(.05, 1.1 * Math.min(1, w.a * 2)), tone: 70, tg: 1, pan: w.pan, delay: Math.min(1, w.d / 340) }); this.shake = Math.max(this.shake || 0, 1.2 / (1 + w.d * .06)); const o = p.clone(); o.y += .4; for (const e of this.ents) { if (e.st === 'dead' || e.st === 'plane') continue; const c = new V3(e.pos.x, e.pos.y + 1, e.pos.z), d = c.distanceTo(o); if (d > R) continue; const v = c.sub(o).normalize(); if (d > 1 && raycast(o, v, d - .4, true) < d - .4) continue; this.hurt(e, dmg * (1 - d / R * .85), by, how); } for (const c of this.cars) if (!c.dead && c.pos.distanceTo(p) < R) this.carHurt(c, 260 * (1 - c.pos.distanceTo(p) / R), by); },

  /* ------------ buggies ------------ */
  nearCar(e) { let b = null, bd = 3.2; for (const c of this.cars) { if (c.dead || c.driver) continue; const d = c.pos.distanceTo(e.pos); if (d < bd) { bd = d; b = c; } } return b; },
  enterCar(e, c) { e.st = 'car'; e.car = c; c.driver = e; e.rel = e.heal = 0; e.ads = false; e.crouch = false; if (!e.bot) { this.cam.yaw = c.yaw; this.emit('car', true); } },
  exitCar(e) { const c = e.car; if (!c) return; c.driver = null; e.car = null; e.st = 'ground'; e.ground = false; e.vy = 0; const r = new V3(Math.cos(c.yaw), 0, -Math.sin(c.yaw)); e.pos.set(c.pos.x - r.x * 1.8, c.pos.y + .4, c.pos.z - r.z * 1.8); pushOut(e.pos, .33, 1.7); e.vel.copy(fwd(c.yaw)).multiplyScalar(c.sp * .5); if (!e.bot) this.emit('car', false); },
  carHurt(c, n, by) { if (c.dead) return; c.hp -= n; if (c.hp <= 0) { c.dead = true; const d = c.driver; if (d) this.exitCar(d); c.m.root.visible = false; this.boom(c.pos.clone().add(new V3(0, .5, 0)), 130, 8, by, 'انفجار عربة'); } },
  carStep(c, dt) {
    if (c.dead) return; const d = c.driver; let th = 0, st = 0, bo = false; if (d && !d.bot) { th = this.I.my; st = this.I.mx; bo = (this.I.sprint || this.I.jump) && c.nitro > 0 && th > .1; } if (Math.abs(c.sp) < .05 && !d) { c.sp = 0; if (this.settled?.has(c)) return; (this.settled ||= new Set()).add(c); } else this.settled?.delete(c);
    c.boost = damp(c.boost, bo ? 1 : 0, 9, dt); c.nitro = clamp(c.nitro + (bo ? -26 : 9) * dt, 0, 100); const wet = c.pos.y < -.35, mx = (wet ? 8 : 24) + c.boost * 13; if (th > 0) c.sp += (mx * th - c.sp) * dt * (c.boost > .3 ? 1.5 : .75); else if (th < 0) c.sp += (c.sp > .5 ? -26 : -8 - c.sp) * dt * (c.sp > .5 ? 1 : 1.5); else c.sp = damp(c.sp, 0, d ? .55 : 2.4, dt); c.steer = damp(c.steer, st, 7, dt);
    c.yaw -= c.steer * clamp(c.sp / 7, -1, 1) * (1.75 - Math.min(Math.abs(c.sp), 30) * .026) * dt; const f = fwd(c.yaw), r = new V3(Math.cos(c.yaw), 0, -Math.sin(c.yaw)), nx = c.pos.x + f.x * c.sp * dt, nz = c.pos.z + f.z * c.sp * dt, s = Math.sign(c.sp) * 1.7, gh = groundH(nx + f.x * s, nz + f.z * s);
    if (gh - c.pos.y > 2.1 || Math.hypot(nx, nz) > 412) { if (Math.abs(c.sp) > 9) { this.carHurt(c, Math.abs(c.sp) * 2.5, null); this.shake = .5; } c.sp *= -.3; } else { c.pos.x = nx; c.pos.z = nz; }
    const pr = c.pos.clone(); let hit = false; for (const k of [1.0, -1.0]) { const q = new V3(c.pos.x + f.x * k, c.pos.y + .15, c.pos.z + f.z * k), a = q.clone(); if (pushOut(q, 1.0, 1.3, .35)) { c.pos.x += q.x - a.x; c.pos.z += q.z - a.z; hit = true; } } if (hit) { if (Math.abs(c.sp) > 10) { this.carHurt(c, Math.abs(c.sp) * 3, null); this.shake = .6; SND.burst({ f: 900, f2: 80, d: .35, g: .5 }); } c.sp *= Math.pow(.02, dt * 4); } if (c.dead) return;
    const H = (a, b) => Math.max(groundH(c.pos.x + f.x * a + r.x * b, c.pos.z + f.z * a + r.z * b), -1.1), h = [H(1.2, -.8), H(1.2, .8), H(-1.2, -.8), H(-1.2, .8)], g = (h[0] + h[1] + h[2] + h[3]) / 4; if (c.pos.y > g + .12) { c.vy -= 16 * dt; c.pos.y = Math.max(g, c.pos.y + c.vy * dt); } else { const ny = damp(c.pos.y, g, 16, dt); c.vy = clamp((ny - c.pos.y) / dt, -8, 7); c.pos.y = ny; if (!d) c.pos.y = g; }
    c.rx = damp(c.rx, Math.atan2((h[0] + h[1] - h[2] - h[3]) / 2, 2.4), 10, dt); c.rz = damp(c.rz, Math.atan2((h[1] + h[3] - h[0] - h[2]) / 2, 1.6), 10, dt); c.th = th; this.carMesh(c, dt);
    const a = Math.abs(c.sp); if (a > 5 && c.pos.distanceToSquared(this.camera.position) < 40000 && Math.random() < dt * 42) for (const k of [-.9, .9]) this.fx.dust(c.pos.x - f.x * 1.5 + r.x * k, c.pos.y, c.pos.z - f.z * 1.5 + r.z * k, 1, wet ? .8 : 1.3 + a * .035, 1); if (c.hp < 160 && Math.random() < dt * 14) this.fx.emit(c.pos.x + f.x, c.pos.y + 1.2, c.pos.z + f.z, 0, 2, 0, .1, .08, .07, .6, .3, 1.6, 1.4);
    if (a > 6) for (const e of this.ents) if (e.st === 'ground' && e !== d && Math.abs(e.pos.y - c.pos.y) < 1.5) { const x = e.pos.x - c.pos.x, z = e.pos.z - c.pos.z, u = x * f.x + z * f.z, v = x * r.x + z * r.z; if (Math.abs(u) < 2.3 && Math.abs(v) < 1.25 && !(e.runT > this.time)) { e.runT = this.time + .7; this.hurt(e, a * 6, d, 'دهس'); this.fx.hit(e.pos.clone().add(new V3(0, 1, 0)), f, true); c.sp *= .86; } }
  },
  carMesh(c, dt) { const m = c.m; m.root.position.copy(c.pos); m.root.rotation.set(c.rx, c.yaw, c.rz, 'YXZ'); c.rot -= c.sp * dt / .44; m.body.rotation.set((c.th || 0) * .025 + c.boost * .03, 0, clamp(c.steer * c.sp * .004, -.09, .09)); m.body.position.y = Math.sin(this.time * 31) * .006 * (c.driver ? 1 : 0); m.wh.forEach((w, i) => { w.w.rotation.x = c.rot; w.s.rotation.y = i < 2 ? -c.steer * .45 : 0; }); m.flame.visible = c.boost > .04; m.flame.material.uniforms.k.value = c.boost; m.tail.material.color.setRGB(c.th < 0 ? 7 : 2, .1, .05); },
};
