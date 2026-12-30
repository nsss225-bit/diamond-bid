/* The garrison: sight, hearing, patrols, searching, fighting, and the base-wide alarm. */
import { THREE, V3, G, DIFF, clamp, lerp, damp, rand, pick, v3, wrap, yawTo, fwd, sstep } from './core.js';
import { Rig } from './soldier.js';
import { FX, Snd } from './fx.js';
import { coneGeo, coneMat, findPath, grassAt, groundAt, inTrench, lightAt, los, heightAt, blocked } from './world.js';

const D = () => DIFF[G.diff], a = new V3(), b = new V3(), c = new V3(), fw = new V3();
/* Who stands where. t: tower post, p: fixed post [x,z,yaw], r: patrol route */
const ROSTER = [
  { k: 'trooper', t: [-56, 24], look: Math.PI }, { k: 'trooper', t: [56, 24], look: Math.PI }, { k: 'trooper', t: [-56, -74], look: .6 }, { k: 'trooper', t: [56, -74], look: -.6 },
  { k: 'trooper', r: [[-56, 52], [-30, 52], [-22, 53], [-22, 60], [-8, 60]] }, { k: 'trooper', r: [[56, 52], [30, 52], [22, 53], [22, 60], [8, 60]] }, { k: 'trooper', r: [[-40, 57], [-12, 66], [14, 66], [42, 57]] },
  { k: 'guard', p: [-6, 33, Math.PI] }, { k: 'guard', p: [6.5, 33, Math.PI] }, { k: 'trooper', r: [[-52, 74], [-20, 78], [10, 77], [48, 73], [10, 74], [-20, 74]] },
  { k: 'trooper', r: [[-16, 0], [16, 0], [18, -30], [-18, -30]] }, { k: 'trooper', r: [[24, -32], [14, -36], [-12, -38], [-20, -14], [-2, 6]] },
  { k: 'guard', r: [[-41, 2], [-36, 4.5], [-36, 11], [-32, 14], [-25, 11.5], [-23, 3]] }, { k: 'guard', p: [-41, 11, .8] },
  { k: 'guard', p: [28.5, 5, .3] }, { k: 'guard', r: [[28, 9], [40, 9.5], [44, 3], [40, 9.5]] },
  { k: 'trooper', r: [[-24, -48], [-38, -48], [-44, -40], [-38, -56]] }, { k: 'guard', p: [-40, -51, -1.5] }, { k: 'trooper', r: [[34, -22], [54, -22], [55, -36], [35, -35]] },
  { k: 'trooper', r: [[56, -48], [52, -57], [22, -56], [36, -56]] }, { k: 'elite', p: [-4, -42.5, Math.PI] }, { k: 'elite', p: [4, -42.5, Math.PI] }, { k: 'elite', r: [[-6, -58.5], [6, -58.5], [12, -49], [-12, -49]] },
  { k: 'guard', r: [[-18, -76], [20, -77], [21, -60], [-19, -60]] },
];
const MARSHAL = { k: 'marshal', r: [[4, -65, 14], [0, -57, 8], [0, -40, 6], [3, -28, 12], [-14, -28, 5], [0, -40, 4], [0, -50, 6]] };
const BARK = { sus: ['You hear that?', 'Something moved.', 'Hold on. Eyes up.'], invest: ['Checking it out.', 'Moving to look.', 'Stay sharp, I am going in.'], spot: ['Contact! Contact!', 'There! Open fire!', 'Intruder!'], lost: ['Where did he go?', 'Lost visual!', 'He just vanished!'], body: ['Man down! Man down!', 'We have a body here!'], calm: ['Nothing. Back to post.', 'All clear. Probably an animal.'], cloak: ['He cloaked! Watch for shimmer!'] };
export let bark = () => { }; export const setBark = f => bark = f;

/* how much of the player can be seen from a point, 0-1 */
export function visible(eye) { const P = G.player; if (P.cloak > 0 || P.dead) return 0; let v = 0; a.set(P.pos.x, P.pos.y + P.h - .12, P.pos.z); if (los(eye, a)) v += .55; a.y = P.pos.y + P.h * .5; if (los(eye, a)) v += .45; return v; }
export function stealth() {
  const P = G.player, g = P.h < 1.5 ? grassAt(P.pos.x, P.pos.z) : 0; let l = lightAt(P.pos.x, P.pos.z); if (P.lit > 0) l = 1; const mv = clamp(P.speed / 4.5);
  return { stance: P.h > 1.5 ? 1 : P.h > .9 ? .55 : .28, light: lerp(.35, 1.05, l), l, grass: g > .4 ? (P.h > .9 ? .22 : .06) : 1, move: lerp(.7, 1.35, mv), hidden: g > .4 };
}

class Guard {
  constructor(scene, o, i) {
    this.o = o; this.i = i; this.kind = o.k; this.boss = o.k === 'marshal'; this.pos = new V3(); this.yaw = 0; this.home = 0; this.alive = true; this.hp = { trooper: 100, guard: 100, elite: 165, marshal: 130 }[o.k]; this.shield = this.boss ? 1 : 0;
    this.state = 'patrol'; this.m = 0; this.path = null; this.wi = 0; this.wait = rand(3); this.sense = rand(.12); this.speed = 0; this.target = v3(); this.fire = 0; this.burst = 0; this.react = 0; this.tag = 0; this.sees = 0; this.seenAt = -99; this.stuck = 0; this.shout = 0; this.spin = rand(9); this.found = false; this.heardCd = 0;
    this.rig = new Rig(scene, o.k, !!o.t);
    if (o.t) { this.pos.set(o.t[0], 9.02, o.t[1]); this.yaw = this.home = o.look; this.static = true; this.range = 125; if (o.t[1] > 0) { this.beam = new THREE.Mesh(coneGeo(60, 5.5), coneMat(0xcfe6ff, .22)); this.beam.renderOrder = 8; scene.add(this.beam); this.spot = v3(); } }
    else if (o.p) { this.pos.set(o.p[0], 0, o.p[1]); this.yaw = this.home = o.p[2]; this.range = 78; } else { this.pos.set(o.r[0][0], 0, o.r[0][1]); this.range = 78; }
    this.pos.y = groundAt(this.pos.x, this.pos.z, this.pos.y + .4);
  }
  eye(o) { return o.set(this.pos.x, this.pos.y + 1.66, this.pos.z); }
  say(k) { if (!this.alive || G.time - (this.said || -9) < 2.5) return; this.said = G.time; const d = this.pos.distanceTo(G.player.pos); Snd.play('voice', this.pos, .9); if (d < 60) bark(pick(BARK[k]), this); }
  go(to, run) { this.target.copy(to); this.path = null; this.need = true; this.run = !!run; }
  /* paths are worked out one per frame, in turn */
  plan() { if (!this.need) return false; this.need = false; this.path = findPath(this.pos, this.target); this.pi = 0; this.stuck = 0; return true; }
  set(s) { if (this.state === s) return; this.state = s; this.st = 0; }
  spotted(sure) { if (this.state !== 'combat') { this.set('combat'); this.react = .45 / D().aim + rand(.25); this.say('spot'); Snd.play('spot'); if (!G.alarm && G.stats) G.stats.alarms++; if (G.alarm < 2 && !this.shout) this.shout = D().shout + rand(.3); } G.lastKnown.copy(G.player.pos); this.last = v3().copy(G.player.pos); this.seenAt = G.time; this.m = 1; }
  suspect(p, k = .4, go = false) { if (!this.alive || this.state === 'combat') return; this.m = Math.max(this.m, k); this.last = v3().copy(p); if (go && !this.static && !this.boss) { if (this.state !== 'invest') { this.say('invest'); } this.set('invest'); this.go(p, G.alarm > 0); this.wait = 0; } else if (this.state === 'patrol') { this.set('sus'); this.say('sus'); Snd.play('sus'); } }
  look(dt) {
    this.sense -= dt; if (this.sense > 0) return; const step = .1 + rand(.04); this.sense = step; const P = G.player; this.eye(b); const dx = P.pos.x - b.x, dy = P.pos.y + .9 - b.y, dz = P.pos.z - b.z, d = Math.hypot(dx, dy, dz), hot = this.state === 'combat', R = this.range * (hot ? 1.5 : G.alarm ? 1.25 : 1) * (this.wary ? 1.1 : 1); this.sees = 0; this.d = d;
    if (d < R && !P.dead) {
      fwd(this.yaw + (this.rig.look || 0), fw); const cs = (fw.x * dx + fw.z * dz) / (Math.hypot(dx, dz) + .001), lim = hot ? -.1 : d < 12 ? .3 : .52;
      if (cs > lim || (d < 1.6 && P.speed > 1.2)) { const v = visible(b); if (v > 0) { const s = stealth(); let q = v * s.stance * s.light * s.grass * s.move * Math.pow(1 - d / R, 1.25) * lerp(.55, 1, clamp((cs - lim) / (1 - lim) * 1.6)) * D().see; if (d < 9) q += .35 * v * (s.grass < .3 && d > 2.5 ? .15 : 1); if (hot) q = Math.max(q * 3, s.grass < .1 && d > 8 ? 0 : .3 * v); this.sees = q; this.m = clamp(this.m + q * 2.6 * step, 0, 1); if (q > .02) { this.last = v3().copy(P.pos); if (hot && q > .05) { this.seenAt = G.time; G.lastKnown.copy(P.pos); G.alarmT = Math.max(G.alarmT, 16); } } } }
    }
    if (this.sees < .02 && this.state !== 'combat') this.m = Math.max(0, this.m - step * (this.state === 'patrol' ? .16 : .06));
    if (this.m >= 1 && !hot) this.spotted(); else if (this.m > .62 && (this.state === 'sus' || this.state === 'patrol') && this.last) { this.static ? this.set('sus') : (this.set('invest'), this.say('invest'), this.go(this.last, false), this.wait = 0); } else if (this.m > .3 && this.state === 'patrol') { this.set('sus'); this.say('sus'); Snd.play('sus'); }
    /* bodies */
    if (this.state !== 'combat') for (const q of G.bodies) { if (q.found || q === this) continue; const bx = q.pos.x - b.x, bz = q.pos.z - b.z, bd = Math.hypot(bx, bz); if (bd > (lightAt(q.pos.x, q.pos.z) > .4 ? 34 : 18) || (fw.x * bx + fw.z * bz) / bd < .5 || grassAt(q.pos.x, q.pos.z) > .4 && bd > 4) continue; a.set(q.pos.x, q.pos.y + .35, q.pos.z); if (!los(b, a)) continue; q.found = true; this.say('body'); this.bodyT = D().shout + .5; this.last = q.pos.clone(); this.set('invest'); if (!this.static && !this.boss) this.go(q.pos, true); this.m = Math.max(this.m, .5); break; }
  }
  walk(dt, sp) {
    if (this.static || !this.path) { this.speed = 0; return true; } const p = this.path[this.pi]; if (!p) { this.speed = 0; return true; } const dx = p.x - this.pos.x, dz = p.z - this.pos.z, d = Math.hypot(dx, dz), last = this.pi === this.path.length - 1; if (d < (last ? .3 : .55)) { this.pi++; return this.pi >= this.path.length && (this.speed = 0, true); }
    this.face(yawTo(dx, dz), dt, 7); let vx = dx / d, vz = dz / d; for (const g of G.guards) if (g !== this && g.alive) { const ex = this.pos.x - g.pos.x, ez = this.pos.z - g.pos.z, l = ex * ex + ez * ez; if (l < 1.1 && l > 1e-4) { vx += ex / l * .5; vz += ez / l * .5; } } const l = Math.hypot(vx, vz) || 1, s = Math.min(sp, d / dt) * dt; const nx = this.pos.x + vx / l * s, nz = this.pos.z + vz / l * s, y0 = this.pos.y; let mv = false;
    if (!blocked(nx, this.pos.z, y0 + .45, y0 + 1.6, .24)) { this.pos.x = nx; mv = true; } if (!blocked(this.pos.x, nz, y0 + .45, y0 + 1.6, .24)) { this.pos.z = nz; mv = true; }
    this.speed = sp; this.stuck = mv && d < (this.pd ?? 1e9) - .002 ? 0 : this.stuck + dt; this.pd = d; if (this.stuck > 1.2) { this.stuck = 0; this.need = true; } return false;
  }
  face(y, dt, k = 5) { this.yaw += clamp(wrap(y - this.yaw), -k * dt, k * dt); }
  faceP(p, dt, k) { this.face(yawTo(p.x - this.pos.x, p.z - this.pos.z), dt, k); }
  update(dt) {
    if (!this.alive) { this.rig.update(dt); if (this.beam) this.beam.visible = false; return; } this.st = (this.st || 0) + dt; this.look(dt); this.tag = Math.max(0, this.tag - dt); if (this.stun > 0) { this.stun -= dt; }
    if (this.shout > 0 && this.state === 'combat') { this.shout -= dt; if (this.shout <= 0) raiseAlarm(this.last || this.pos, 2); } if (this.bodyT > 0) { this.bodyT -= dt; if (this.bodyT <= 0) raiseAlarm(this.last, 1); }
    let aim = 0, pitch = 0, lk = 0; const o = this.o;
    if (this.state === 'patrol') {
      if (o.r) { if (this.wait > 0) { this.wait -= dt; this.speed = 0; lk = Math.sin(this.st * .9 + this.spin) * .9; if (this.wait <= 0) { this.wi = (this.wi + 1) % o.r.length; this.go(a.set(o.r[this.wi][0], 0, o.r[this.wi][1])); } } else if (!this.need && this.walk(dt, 1.35)) this.wait = o.r[this.wi][2] || rand(1.5, 4.5); }
      else if (o.p) { const d = Math.hypot(this.pos.x - o.p[0], this.pos.z - o.p[1]); if (d > .8) { if (!this.path && !this.need) this.go(a.set(o.p[0], 0, o.p[1])); if (this.walk(dt, 1.4)) this.path = null; } else { this.speed = 0; this.path = null; this.face(this.home, dt, 2); lk = Math.sin(this.st * .5 + this.spin) * 1; } }
      else { this.face(this.home + Math.sin(this.st * .22 + this.spin) * 1.05, dt, 1.2); aim = .0; }
    } else if (this.state === 'sus') { this.speed = 0; aim = .55; if (this.last) { this.faceP(this.last, dt, 3); pitch = this.pitchTo(this.last); } if (this.st > 3.5 && this.m < .3) this.calm(); if (this.st > 9 && this.sees < .02) this.calm(); }
    else if (this.state === 'invest') { aim = .5; if (this.need) this.speed = 0; else if (this.walk(dt, this.run ? 3.4 : 1.9)) { this.wait += dt; aim = .7; this.face(yawTo(this.last.x - this.pos.x, this.last.z - this.pos.z) + Math.sin(this.wait * 1.3) * 1.6, dt, 2.4); if (this.wait > 5) this.calm(); } }
    else if (this.state === 'search') { aim = .6; if (this.need) this.speed = 0; else if (this.static) { this.face(yawTo(G.lastKnown.x - this.pos.x, G.lastKnown.z - this.pos.z) + Math.sin(this.st * .6 + this.spin) * .8, dt, 1.6); } else if (this.walk(dt, 2.6)) { this.wait -= dt; this.face(this.yaw + Math.sin(this.st * 1.4) * .5, dt, 1.5); if (this.wait <= 0) { this.wait = rand(1.5, 3.5); this.go(a.set(G.lastKnown.x + rand(-20, 20), 0, G.lastKnown.z + rand(-20, 20)), true); } } }
    else if (this.state === 'combat') { aim = 1; const T = G.time - this.seenAt < 2.5 ? G.player.pos : (this.last || G.lastKnown), can = this.sees > .03; pitch = this.pitchTo(T);
      if (this.boss) { if (!this.hide) { this.hide = true; this.go(a.set(12.5, 0, -67), true); } if (can && this.d < 40) { this.faceP(T, dt, 6); this.speed = 0; } else if (!this.need && this.walk(dt, 3.6)) { this.faceP(a.set(9, 0, -63), dt, 4); } else aim = .3; }
      else if (can && (this.d < 55 || this.static || this.st % 9 < 4)) { this.speed = 0; this.faceP(T, dt, 7); this.adv = 0; if (!this.static && this.d < 45) { this.str = (this.str || 0) - dt; if (this.str < 0) { this.str = rand(1.2, 3); this.sd = pick([-1, 0, 1]); } if (this.sd) { fwd(this.yaw, fw); const nx = this.pos.x - fw.z * this.sd * 1.5 * dt, nz = this.pos.z + fw.x * this.sd * 1.5 * dt; if (!blocked(nx, nz, this.pos.y + .45, this.pos.y + 1.6, .3) && Math.abs(heightAt(nx, nz) - heightAt(this.pos.x, this.pos.z)) < .3) { this.pos.x = nx; this.pos.z = nz; this.speed = 1.5; } } } }
      else if (!this.static && !o.stay) { this.adv = (this.adv || 0) - dt; if (this.adv <= 0 && !this.need) { this.adv = 3.5; const ang = this.i * 2.4, r = 3 + this.i % 5 * 2.6; this.go(a.set(G.lastKnown.x + Math.cos(ang) * r, 0, G.lastKnown.z + Math.sin(ang) * r), true); } if (!this.need) { if (this.walk(dt, 3.9)) this.faceP(T, dt, 4); else if (this.d > 30 || !can) aim = .35; } }
      else this.faceP(T, dt, 4);
      this.shoot(dt, can); if (G.time - this.seenAt > 9 && G.alarm < 2 && !this.shout) this.calm(true);
    }
    if (!this.static) { const g = groundAt(this.pos.x, this.pos.z, this.pos.y + .1, .55); this.pos.y = this.pos.y > g + .5 ? this.pos.y - 6 * dt : damp(this.pos.y, g, 14, dt); }
    const R = this.rig; R.root.position.copy(this.pos); R.root.rotation.y = this.yaw; const far = this.pos.distanceTo(G.cam.position) > 95 / G.camZoom; this.skip = (this.skip || 0) + dt; if (!far || (G.frame + this.i) % 3 === 0) { R.update(this.skip, { speed: this.speed, aim, pitch, look: lk }); this.skip = 0; }
    if (this.beam) { this.eye(this.beam.position); this.beam.position.y += .75; fwd(this.yaw, fw); const dn = this.state === 'combat' || this.state === 'sus' ? clamp(-this.pitchTo(this.last || this.pos), .05, .8) : .2 + .05 * Math.sin(this.st * .3); c.set(fw.x, -dn, fw.z).normalize(); this.beam.quaternion.setFromUnitVectors(_dn, c); this.beam.visible = G.power > .5; const t = (this.beam.position.y - heightAt(this.pos.x + fw.x * 45, this.pos.z + fw.z * 45)) / Math.max(.05, -c.y); this.spot.copy(this.beam.position).addScaledVector(c, Math.min(t, 75)); const P = G.player.pos; if (G.power > .5 && Math.hypot(P.x - this.spot.x, P.z - this.spot.z) < 6) G.player.lit = .3; }
  }
  pitchTo(p) { return clamp(Math.atan2(p.y + 1.1 - this.pos.y - 1.5, Math.hypot(p.x - this.pos.x, p.z - this.pos.z)), -.9, .9); }
  calm(lost) { if (lost) this.say('lost'); else if (this.state === 'invest') this.say('calm'); this.set('patrol'); this.m = 0; this.path = null; this.wait = .5; this.wary = true; if (this.o.r) { this.go(a.set(this.o.r[this.wi][0], 0, this.o.r[this.wi][1])); this.wait = 0; } }
  shoot(dt, can) {
    this.react -= dt; this.fire -= dt; if (this.stun > 0) return; const P = G.player;
    if (this.static) { /* marksman: a visible beam gives you a moment to move */
      if (!can || (!this.chg && G.sniper && G.sniper !== this && G.sniper.alive && G.sniper.chg > 0)) { this.chg = 0; this.lz && (this.lz.visible = false); return; } if (this.fire > 0) return; if (!this.chg) { G.sniper = this; this.chg = .01; Snd.play('charge', this.pos, 1); } this.chg += dt; const t = 1.5 / Math.sqrt(D().aim); G.aimedAt = .2; if (this.chg > t) { this.chg = 0; this.fire = rand(1.6, 2.6); this.shot(.7, 34, 'snipe'); } return;
    }
    if (!can || this.react > 0 || this.fire > 0 || this.d > 105) return; /* only a few fire at a time; the rest keep moving in */ if (this.burst <= 0) { if (G.shooters >= 2 + G.diff) { this.fire = rand(.2, .5); return; } G.shooters++; G.after(1.4, () => G.shooters--); } if (this.burst <= 0) this.burst = 3 + Math.random() * 4 | 0; this.burst--; this.fire = this.burst > 0 ? .105 : rand(.6, 1.5); this.shot(.32, 8, 'shot');
  }
  shot(base, dmg, snd) {
    const P = G.player; this.rig.root.updateMatrixWorld(true); const m = this.rig.muzzle(new V3()), hd = v3(P.pos.x, P.pos.y + P.h * .72, P.pos.z), d = m.distanceTo(hd); this.rig.recoil = 1; Snd.play(snd, this.pos, 1); FX.flash(m, 60, 0xff7040, .06); for (let i = 0; i < 4; i++) FX.glow.add(m.x, m.y, m.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), .06, .5, .2, 7, 2.6, .8);
    const s = stealth(), hit = Math.random() < base * clamp(1.15 - d / 120, .08, 1) * lerp(1, .5, clamp(P.speed / 6)) * (P.h > 1.5 ? 1 : P.h > .9 ? .72 : .5) * (s.hidden ? .6 : 1) * D().aim && visible(this.eye(b)) > 0;
    const e = hd.clone(); if (!hit) e.add(v3(rand(-1, 1), rand(-.5, .9), rand(-1, 1)).multiplyScalar(.5 + d * .025)); const dr = e.clone().sub(m).normalize(); FX.tracer(m, e.addScaledVector(dr, hit ? 0 : 14)); if (hit) P.hurt(dmg * D().dmg, this.pos); else if (Math.random() < .5) G.after(d / 300, () => Snd.play('whiz', hd, .5)); if (!hit) { const y = heightAt(e.x, e.z); FX.dust(v3(e.x, Math.max(y, Math.min(e.y, y + .2)), e.z), v3(0, 1, 0), [.14, .11, .08], 5, .8); }
  }
  /* returns true when it kills */
  damage(n, part, dir, pt, how) {
    if (!this.alive) return false; if (this.shield > 0 && how !== 'melee') { this.shield = 0; FX.emp(pt, .7); FX.spark(pt, dir.clone().negate(), 40, 9, [.9, .6, .2]); Snd.play('zap', this.pos, 1.4); this.stun = 1.2; this.rig.flinch = 1; this.spotted(); return false; }
    this.hp -= part === 'head' || how === 'melee' ? 999 : part === 'legs' ? n * .5 : n; this.rig.flinch = 1; if (this.hp > 0) { this.stun = .7; this.last = v3().copy(G.player.pos); this.spotted(); return false; }
    this.alive = false; if (this.beam) this.beam.visible = false; this.rig.root.position.copy(this.pos); this.rig.root.rotation.y = this.yaw; fwd(this.yaw, fw); this.rig.die(dir.clone().multiplyScalar(how === 'boom' ? 9 : how === 'melee' ? 1.2 : part === 'head' ? 4.2 : 5.5).add(v3(0, how === 'boom' ? 6 : .6, 0)), how === 'boom' ? 'torso' : part, fw.clone().multiplyScalar(this.speed)); this.found = false; G.bodies.push(this); G.onKill(this, part, how); return true;
  }
}
const _dn = v3(0, -1, 0);

/* a sound in the world: guards within `r` turn, and the nearest few walk over */
export function noise(p, r, walk = 2, k = .45) {
  const L = []; for (const g of G.guards) { if (!g.alive) continue; const d = g.pos.distanceTo(p); if (d > r) continue; if (g.state === 'combat') continue; L.push([d, g]); } L.sort((x, y) => x[0] - y[0]); L.forEach(([, g], i) => { const t = p.clone().add(v3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))); i < walk ? g.suspect(t, k, true) : g.suspect(p, Math.min(k, .4), false); }); return L.length;
}
export function raiseAlarm(p, lvl = 2) {
  G.lastKnown.copy(p); const was = G.alarm; G.alarm = Math.max(G.alarm, lvl); G.alarmT = lvl === 2 ? 18 : 26; if (was < lvl) { G.onAlarm(lvl); }
  for (const g of G.guards) { if (!g.alive) continue; if (lvl === 2) { if (g.state !== 'combat') { g.set('combat'); g.react = rand(.6, 1.6); g.seenAt = -99; g.last = p.clone(); g.adv = rand(2.2); } } else if (g.state === 'patrol' || g.state === 'sus' || g.state === 'invest') { if (g.boss) { g.set('patrol'); continue; } g.set('search'); g.wait = 1; if (!g.static && g.pos.distanceTo(p) < 75) g.go(p.clone().add(v3(rand(-12, 12), 0, rand(-12, 12))), true); } }
}
export function spawnGuards(scene) { G.guards = [...ROSTER, MARSHAL].map((o, i) => new Guard(scene, o, i)); G.marshal = G.guards[G.guards.length - 1]; for (const g of G.guards) { g.rig.root.position.copy(g.pos); g.rig.root.rotation.y = g.yaw; g.rig.update(.02, { speed: 0, aim: 0 }); } for (const i of [20, 21, 22]) ROSTER[i].stay = i !== 22; }
export function updateAI(dt) {
  if (G.alarm) { G.alarmT -= dt; if (G.alarmT <= 0) { if (G.alarm === 2) { G.alarm = 1; G.alarmT = 26; G.onAlarm(1); for (const g of G.guards) if (g.alive && g.state === 'combat') { g.boss ? (g.hide = false, g.calm()) : g.set('search'); g.wait = rand(2); g.shout = 0; } } else { G.alarm = 0; G.onAlarm(0); for (const g of G.guards) if (g.alive && g.state !== 'patrol') g.calm(); } } }
  G.aimedAt = Math.max(0, (G.aimedAt || 0) - dt); const n = G.guards.length; for (let k = 0; k < n; k++) { const g = G.guards[G.pq = ((G.pq || 0) + 1) % n]; if (g.alive && g.plan()) break; }
  for (const g of G.guards) g.update(dt);
}
