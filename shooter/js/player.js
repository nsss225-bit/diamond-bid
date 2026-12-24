'use strict';
/* Your soldier and the camera: keyboard + mouse, or two thumbs on a phone. */
const KEY = {}; const SET = { sens: 1, q: 'auto', snd: true, level: 'mid', inv: false }; const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('survivor.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('survivor.' + k, JSON.stringify(v)); } catch { } } };
Object.assign(SET, store.get('set', {}));
const _dir = new V3(), _r = new V3();
const camDir = (o = _dir) => { const c = G.cam, p = c.pitch + c.rec; return o.set(-Math.sin(c.yaw) * Math.cos(p), Math.sin(p), -Math.cos(c.yaw) * Math.cos(p)); };
Object.assign(G, {
  control(e, dt) {
    const I = this.I, c = this.cam; if (INPUT.keys) { I.mx = (KEY.KeyD ? 1 : 0) - (KEY.KeyA ? 1 : 0); I.my = (KEY.KeyW ? 1 : 0) - (KEY.KeyS ? 1 : 0); const l = Math.hypot(I.mx, I.my); if (l > 1) { I.mx /= l; I.my /= l; } I.sprint = !!KEY.ShiftLeft; I.jump = !!KEY.Space; }
    const F = fwd(c.yaw), R = _r.set(Math.cos(c.yaw), 0, -Math.sin(c.yaw)); let l = Math.hypot(I.mx, I.my); e.yaw = c.yaw; e.pitch = clamp(c.pitch + c.rec, -1.2, 1.2);
    e.mvx = F.x * I.my + R.x * I.mx; e.mvz = F.z * I.my + R.z * I.mx;
    if (e.st === 'plane') { if (this.pl.t > 19.2) this.leavePlane(e); return; } if (e.st === 'car') return; if (e.st !== 'ground') return;
    e.ads = I.ads && !!this.gun(e) && e.rel <= 0 && e.heal <= 0; const spr = I.sprint && I.my > .3 && !e.ads && !I.fire; if (spr) e.crouch = false; e.sp = e.crouch ? 2.3 : e.ads ? 2.7 : spr ? 6.9 : 4.9;
    if (I.jump && !this.jumpHeld && e.ground) { if (e.crouch) e.crouch = false; else { e.vy = 5.6; e.ground = false; e.heal = 0; } } this.jumpHeld = I.jump;
    const g = this.gun(e); if (g && g.m === 0 && e.rel <= 0 && e.ammo[GUN[g.k].ammo] > 0 && e.cd <= 0) this.reload(e);
    if (I.fire && (!g || GUN[g.k].auto || !this.fireHeld)) { if (this.fire(e, this.aimFrom(e))) this.fireHeld = true; } if (!I.fire) this.fireHeld = false; if (I.fire) e.aimT = .8;
    this.prompt = this.loot(e); this.pcar = this.nearCar(e);
    /* touch players get a gentle pull towards a visible enemy near the crosshair */
    if (INPUT.touch && (I.fire || I.ads) && g) { this.asT = (this.asT || 0) - dt; if (this.asT <= 0) { this.asT = .12; const d = camDir().clone(), o = this.camera.position; let b = null, ba = .085; for (const t of this.ents) { if (t === e || t.st === 'dead' || t.st === 'plane') continue; const v = new V3(t.pos.x, t.pos.y + (t.crouch ? .75 : 1.15), t.pos.z).sub(o), L = v.length(); if (L > 150) continue; v.normalize(); const a = Math.acos(clamp(v.dot(d), -1, 1)); if (a < ba && raycast(o, v, L) >= L - .6) { ba = a; b = t; } } this.assist = b; } const t = this.assist; if (t && t.st !== 'dead') { const o = this.camera.position, x = t.pos.x - o.x, z = t.pos.z - o.z, y = t.pos.y + (t.crouch ? .75 : 1.15) - o.y, k = Math.min(1, dt * 5); c.yaw += clamp(angDiff(c.yaw, Math.atan2(-x, -z)), -.03, .03) * k * 2; c.pitch += clamp(Math.atan2(y, Math.hypot(x, z)) - c.pitch - c.rec, -.02, .02) * k * 2; } } else this.assist = null;
  },
  aimFrom(e) { const o = this.camera.position, d = camDir().clone(), eye = this.eye(e); let t0 = Math.max(.1, eye.clone().sub(o).dot(d) + .25); const s = o.clone().addScaledVector(d, t0); let t = raycast(s, d, 600); const h = this.rayEnts(s, d, t, e); t = Math.max(h.t, 2.2); return s.addScaledVector(d, t).sub(eye).normalize(); },
  interact() { const e = this.me; if (this.mode !== 'play' || !e || e.st === 'dead') return; if (e.st === 'plane') { if (this.pl.t > 1.2) this.leavePlane(e); return; } if (e.st === 'fall') return this.openChute(e); if (e.st === 'car') return this.exitCar(e); if (this.prompt) { this.take(e, this.prompt, true); this.prompt = null; } else if (this.pcar) this.enterCar(e, this.pcar); },
  look(dx, dy) { const c = this.cam, z = this.camera.fov / 60, k = .0024 * SET.sens * Math.min(1, z * 1.05) * (this.assist ? .6 : 1); c.yaw -= dx * k; c.pitch = clamp(c.pitch - dy * k, -1.35, 1.25); c.idle = 0; },
  camStep(dt) {
    const C = this.camera, c = this.cam; this.shake = damp(this.shake || 0, 0, 5, dt); c.rec = damp(c.rec, 0, 6.5, dt); const port = C.aspect < 1, base = port ? 70 : 58; let fov = base; c.idle = (c.idle || 0) + dt;
    if (this.mode === 'menu') { const s = MENU_SPOT, t = this.time * .16; const y = s.cam + Math.sin(t) * .14, d = port ? 5.6 : 4.2, off = port ? -.35 : .85; const tx = s.x + s.rx * off, tz = s.z + s.rz * off, ty = getH(s.x, s.z) + (port ? .15 : 1.15); C.position.set(tx + Math.sin(y) * d, ty + .25 + Math.sin(t * .7) * .1, tz + Math.cos(y) * d); C.position.y = Math.max(C.position.y, getH(C.position.x, C.position.z) + .4); C.lookAt(tx, ty, tz); C.fov = port ? 62 : 48; C.updateProjectionMatrix(); return; }
    let e = this.me; if (e.st === 'dead') { if (this.spect && this.spect.st !== 'dead') e = this.spect; else if (e.deadT > 3) { this.spect = this.ents.find(x => x.st !== 'dead') || null; } c.yaw += dt * .1; c.pitch = damp(c.pitch, -.2, 2, dt); }
    const d = camDir(new V3()), R = new V3(Math.cos(c.yaw), 0, -Math.sin(c.yaw)), W = this.gun(e) && GUN[this.gun(e).k], ads = e === this.me && e.ads, scope = ads && W?.scope; c.ads = damp(c.ads || 0, ads ? 1 : 0, 15, dt); c.cr = damp(c.cr || 0, e.crouch ? 1 : 0, 10, dt); let dist, side, up;
    if (e.st === 'plane') { dist = 34; side = 0; up = 5; } else if (e.st === 'fall' || e.st === 'chute') { dist = e.st === 'chute' ? 8 : 5; side = 0; up = e.st === 'chute' ? 3 : 1.4; } else if (e.st === 'car') { dist = 6.8 + Math.abs(e.car.sp) * .05; side = 0; up = 1.9; fov = base + 5 + e.car.boost * 13; if (c.idle > 1.1 && Math.abs(e.car.sp) > 2) { c.yaw += angDiff(c.yaw, e.car.yaw) * Math.min(1, dt * 2.8); c.pitch = damp(c.pitch, -.13, 2, dt); } this.shake = Math.max(this.shake, e.car.boost * .05); } else { dist = lerp(2.75, 1.65, c.ads); side = lerp(.62, .5, c.ads); up = lerp(1.62, 1.14, c.cr) + .06; if (e.sp > 6 && Math.hypot(e.vel.x, e.vel.z) > 5.5) fov += 5; if (ads) fov = base * W.fov / 58; }
    c.dist = damp(c.dist, dist, e.st === 'ground' ? 14 : 4, dt); c.side = damp(c.side ?? side, side, 12, dt); c.up = damp(c.up ?? up, up, 12, dt); c.py = c.py === undefined || Math.abs(c.py - e.pos.y) > 3 || e.st !== 'ground' ? e.pos.y : damp(c.py, e.pos.y, 16, dt);
    const o = new V3(e.pos.x, c.py + c.up, e.pos.z);
    if (scope && c.ads > .8) { C.position.copy(o); } else { const s = raycast(o, R, c.side + .2) - .2; o.addScaledVector(R, Math.min(c.side, Math.max(0, s))); const b = d.clone().negate(); let L = raycast(o, b, c.dist + .25) - .25; L = clamp(L, .15, c.dist); C.position.copy(o).addScaledVector(b, L); c.close = L < .75; const g = groundH(C.position.x, C.position.z) + .25; if (C.position.y < g) C.position.y = g; }
    const sh = this.shake; C.position.x += rand(-1, 1) * sh * .12; C.position.y += rand(-1, 1) * sh * .12; C.up.set(0, 1, 0); C.lookAt(C.position.x + d.x, C.position.y + d.y, C.position.z + d.z); C.fov = damp(C.fov, fov, 15, dt); C.updateProjectionMatrix(); this.scoped = scope && c.ads > .8;
  },
  poseAll(dt) {
    const C = this.camera.position; for (const e of this.ents) {
      const r = e.rig, root = r.root; if (e.st === 'plane' || (e.st === 'dead' && e.deadT > 14)) { root.visible = false; continue; } const d = e.pos.distanceTo(C); const mine = e === this.me; root.visible = d < 460 && !(mine && (this.scoped || (this.cam.close && e.st === 'ground'))); if (!root.visible) continue;
      root.position.copy(e.pos); root.rotation.set(0, e.mesh, 0); if (e.st === 'car') { root.position.y += .42; const f = fwd(e.car.yaw); root.position.addScaledVector(f, -.15); } if (d > 170 && (e.id + this.fr) % 4 && !this.scoped) continue; const s = Math.hypot(e.vel.x, e.vel.z), cs = Math.cos(e.mesh), sn = Math.sin(e.mesh), k = s > .1 ? 1 / s : 0, g = this.gun(e);
      r.pose({ dt: d > 170 && !this.scoped ? dt * 4 : dt, sp: e.st === 'ground' ? s : 0, mx: (e.vel.x * cs - e.vel.z * sn) * k, mz: (e.vel.x * sn + e.vel.z * cs) * k, aim: (e.aimT > 0 || e.ads) && !!g, pitch: e.pitch, crouch: e.crouch, air: e.st === 'fall' ? 'fall' : e.st === 'chute' ? 'chute' : e.st === 'ground' && !e.ground ? 'jump' : null, sit: e.st === 'car', gun: g?.k, reload: e.rel > 0 ? 1 - e.rel / e.relT : 0, kick: e.kick, dead: e.st === 'dead', punch: e.punch });
    } this.fr = (this.fr || 0) + 1;
  },
});

const INPUT = {
  touch: matchMedia('(pointer:coarse)').matches, keys: !matchMedia('(pointer:coarse)').matches, stick: null, look: null,
  init(cv) {
    const I = G.I, $ = s => document.querySelector(s); document.body.classList.toggle('touch', this.touch); const act = a => { const e = G.me; if (G.mode !== 'play' || !e) return; ({ use: () => G.interact(), reload: () => G.reload(e), heal: () => G.healUp(e), crouch: () => { if (e.st === 'ground') e.crouch = !e.crouch; }, nade: () => G.throwNade(e, camDir().clone()), s0: () => e.guns[0] && G.swap(e, 0), s1: () => e.guns[1] && G.swap(e, 1), ads: () => { I.ads = !I.ads; }, map: () => HUD.bigMap(), pause: () => HUD.pause(true) })[a]?.(); };
    addEventListener('keydown', e => { if (e.repeat) return; this.keys = true; KEY[e.code] = 1; if (G.mode !== 'play') return; const m = { KeyF: 'use', KeyE: 'use', KeyR: 'reload', KeyH: 'heal', Digit4: 'heal', KeyC: 'crouch', ControlLeft: 'crouch', KeyG: 'nade', Digit1: 's0', Digit2: 's1', KeyM: 'map', Escape: 'pause', KeyP: 'pause' }[e.code]; if (m) act(m); if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => { KEY[e.code] = 0; }); addEventListener('blur', () => { for (const k in KEY) KEY[k] = 0; I.fire = false; });
    addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.panel')) e.preventDefault(); }, { passive: false });
    const lock = () => { try { const p = cv.requestPointerLock?.(); p?.catch?.(() => { }); } catch { } }; let drag = false; this.lock = lock;
    cv.addEventListener('pointerdown', e => {
      SND.init(); if (G.mode !== 'play') return; if (e.pointerType === 'mouse') { this.keys = true; if (document.pointerLockElement !== cv) lock(); drag = true; if (e.button === 0) I.fire = true; if (e.button === 2) I.ads = true; return; }
      e.preventDefault(); this.setTouch(); try { cv.setPointerCapture(e.pointerId); } catch { } if (e.clientX < innerWidth * .45 && !this.stick) { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('#stick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); } else if (!this.look) this.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    addEventListener('pointermove', e => {
      if (e.pointerType === 'mouse') { if (G.mode === 'play' && (document.pointerLockElement === cv || drag) && !HUD.paused) G.look(e.movementX, e.movementY); return; }
      if (this.stick?.id === e.pointerId) { const s = this.stick; let x = e.clientX - s.x, y = e.clientY - s.y, l = Math.hypot(x, y), R = 52; const k = Math.min(1, l / R); if (l > 6) { I.mx = x / l * k; I.my = -y / l * k; } else I.mx = I.my = 0; I.sprint = l > R * 1.25 && I.my > .5; $('#stick').classList.toggle('run', I.sprint); $('#stick i').style.transform = `translate(${l ? x / l * Math.min(l, R) : 0}px,${l ? y / l * Math.min(l, R) : 0}px)`; }
      else if (this.look?.id === e.pointerId) { const s = this.look; G.look((e.clientX - s.x) * 2.5, (e.clientY - s.y) * 2.2); s.x = e.clientX; s.y = e.clientY; }
    });
    const up = e => { if (e.pointerType === 'mouse') { drag = false; if (e.button === 0) I.fire = false; if (e.button === 2) I.ads = false; return; } if (this.stick?.id === e.pointerId) { this.stick = null; I.mx = I.my = 0; I.sprint = false; $('#stick').classList.remove('on', 'run'); $('#stick i').style.transform = ''; } if (this.look?.id === e.pointerId) this.look = null; }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
    cv.addEventListener('wheel', () => { const e = G.me; if (e && G.mode === 'play' && e.guns[1 - e.slot]) G.swap(e, 1 - e.slot); }, { passive: true });
    document.querySelectorAll('[data-a]').forEach(b => { const a = b.dataset.a; b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); SND.init(); b.classList.add('dn'); try { b.setPointerCapture(e.pointerId); } catch { } if (e.pointerType !== 'mouse') this.setTouch(); if (a === 'fire') { I.fire = true; b._p = [e.clientX, e.clientY]; } else if (a === 'jump') I.jump = true; else act(a); }); b.addEventListener('pointermove', e => { if (a === 'fire' && b._p) { G.look((e.clientX - b._p[0]) * 2.4, (e.clientY - b._p[1]) * 2.1); b._p = [e.clientX, e.clientY]; } }); const off = () => { b.classList.remove('dn'); if (a === 'fire') { I.fire = false; b._p = null; } if (a === 'jump') I.jump = false; }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && G.mode === 'play' && !G.over && !this.touch && !HUD.paused && !HUD.big) HUD.pause(true); });
  },
  setTouch() { if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } this.keys = false; },
};
