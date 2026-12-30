/* Start-up, mission flow, cameras and the frame loop. */
import { THREE, V3, G, DIFF, clamp, lerp, damp, sstep, v3, rand, yawTo } from './core.js';
import { M, U, SUN, Post, makeEnv, makeMaterials, makeSky } from './gfx.js';
import { buildWorld, cullGrass, finishWorld, heightAt, indoors, lightAt, props, ray } from './world.js';
import { loadSoldier } from './soldier.js';
import { raiseAlarm, setBark, spawnGuards, updateAI } from './ai.js';
import { buildDevices, updateDevices, hitDevice } from './devices.js';
import { W, bullets, buildWeapon, lightWeapon, shoot, stepBullets, stepStones, updateWeapon, vm, vmCam } from './weapon.js';
import { P, SPAWN, bindInput, cmd, inp, placeCamera, updatePlayer } from './player.js';
import { drawHud, hitmark, sizeHud } from './hud.js';
import { FX, Snd } from './fx.js';

const $ = i => document.getElementById(i), body = document.body, Q = new URLSearchParams(location.search);
const go = s => { G.state = s; body.dataset.s = s; };
try { Object.assign(G.set, JSON.parse(localStorage.getItem('ghosthand') || '{}')); } catch { }
const save = () => { try { localStorage.setItem('ghosthand', JSON.stringify(G.set)); } catch { } };
G.diff = G.set.diff ?? 1;
const mobile = matchMedia('(pointer:coarse)').matches; if (mobile) { body.classList.add('touch'); inp.touch = true; }
const want = Q.get('q') ?? (G.set.quality === 'auto' ? (mobile ? 1 : 2) : G.set.quality); G.quality = +want;

let renderer, scene, cam, post, sky, sun, scale = 1, detail = 1, acc = 0, frames = 0, menuT = 0;
const tick = t => { $('ltxt').textContent = t; $('lbar').style.transform = `scaleX(${tick.n = Math.min(1, (tick.n || 0) + .15)})`; return new Promise(r => setTimeout(r, 16)); };

/* ---------- messages ---------- */
let toT, hiT, suT; G.toast = s => { $('toast').textContent = s; $('toast').classList.add('show'); clearTimeout(toT); toT = setTimeout(() => $('toast').classList.remove('show'), 2200); }; G.hint = s => { $('hint').textContent = s; $('hint').classList.add('show'); clearTimeout(hiT); hiT = setTimeout(() => $('hint').classList.remove('show'), 2600); };
const sub = (who, s, foe) => { const e = $('sub'); e.textContent = ''; const b = document.createElement('b'); b.textContent = who + ': '; if (foe) b.className = 'foe'; e.append(b, s); clearTimeout(suT); suT = setTimeout(() => e.textContent = '', 1800 + s.length * 55); };
const rq = []; let rT = 0; G.radio = s => rq.push(s); setBark((s, g) => { if (rT <= 0) sub(g.boss ? 'Marshal Halex' : 'Soldier', s, true); });
const feed = (a, b) => { const p = document.createElement('p'), k = document.createElement('b'); k.textContent = b; p.append(a + ' ', k); $('feed').append(p); setTimeout(() => p.remove(), 5000); };

/* ---------- mission events ---------- */
const NAME = { trooper: 'Trooper', guard: 'Guard', elite: 'Elite', marshal: 'Marshal Halex' };
G.onHit = (dead, part, d) => { hitmark(dead); if (dead) Snd.play('kill', null, .7); };
G.onKill = (g, part, how) => { G.stats.kills++; const d = Math.round(g.pos.distanceTo(P.pos)); feed(NAME[g.kind], how === 'shot' ? `${part === 'head' ? 'headshot' : 'shot'}, ${d} m` : how === 'melee' ? 'takedown' : 'by your doing'); if (how === 'boom') G.stats.env++; const left = G.guards.filter(x => x.alive).length; if (g.boss) G.radio(left ? 'Halex is down. That was for all of us. Now finish the rest.' : 'Halex is down.'); else if (left === 13) G.radio('Half of them are gone. They are starting to feel it.'); else if (left === 4) { for (const x of G.guards) { x.known = true; x.tag = 1e9; } G.radio('Only a few left. I am marking them for you.'); } else if (G.stats.kills === 1) G.radio('One. Keep it quiet and keep it moving.'); if (!left) G.winT = 3; };
G.onAlarm = l => { if (l === 2) G.radio(P.cloakCd > 0 && P.cloak <= 0 ? 'They have seen you! Break line of sight!' : 'They have seen you! Use the shield!'); else if (l === 1) G.toast('They are searching'); else { G.toast('They stopped looking'); G.radio('They have calmed down. Go again.'); } };
G.onDeath = () => { Snd.play('lose'); inp.ads = false; inp.aimThrow = false; G.deadT = 2.2; };
G.pause = () => { if (G.state !== 'play') return; go('pause'); document.exitPointerLock?.(); }; G.lock = () => { if (inp.touch) return; try { const p = $('view').requestPointerLock(); p?.catch?.(() => { G.noLock = true; }); } catch { G.noLock = true; } };

/* ---------- bullet camera ---------- */
const cine = { b: null, t: 0 }; let slug;
G.startCine = (b, pr) => { G.cine = cine; cine.b = b; cine.t = 0; cine.end = 0; cine.side = Math.random() < .5 ? 1 : -1; cine.len = b.p.distanceTo(pr.g.pos); cine.dir = b.v.clone().normalize(); body.classList.add('cine'); inp.ads = false; };
G.endCine = (g, pt) => { if (!G.cine) return; cine.b = null; cine.end = 1.5; cine.at = pt ? pt.clone() : slug.position.clone(); cine.g = g; };
function cineCam(rdt) {
  cine.t += rdt; const c = cam; if (cine.b) { const b = cine.b, d = b.v.clone().normalize(), done = clamp(b.p.distanceTo(b.from) / cine.len); slug.visible = true; slug.position.copy(b.p); slug.quaternion.setFromUnitVectors(v3(0, 0, 1), d); slug.rotateZ(cine.t * 40); const r = v3(-d.z, 0, d.x), a = lerp(1.25, .3, sstep(.05, .8, done)) * cine.side; c.position.copy(b.p).addScaledVector(d, Math.cos(a) * lerp(-.30, -.55, done)).addScaledVector(r, Math.sin(a) * .26).add(v3(0, .045, 0)); c.up.set(0, 1, 0); c.lookAt(b.p.clone().addScaledVector(d, lerp(.05, .5, done))); c.fov = lerp(46, 58, done); G.slow = clamp(cine.len / 460 / 2.1, .03, .5) * lerp(1.5, .6, sstep(.6, 1, done)); if (Math.random() < .8) FX.smoke.add(b.p.x, b.p.y, b.p.z, 0, 0, 0, .012, .02, .09, .6, .65, .7, .25); }
  else { slug.visible = false; cine.end -= rdt; const r = v3(-cine.dir.z, 0, cine.dir.x), p = cine.at.clone().addScaledVector(cine.dir, -2.6 - (1.5 - cine.end) * .5).addScaledVector(r, cine.side * 1.7).add(v3(0, .35, 0)); p.y = Math.max(p.y, heightAt(p.x, p.z) + .3); c.position.copy(p); c.lookAt(cine.at); c.fov = 48; G.slow = lerp(.14, .5, clamp(1 - cine.end / 1.5)); if (cine.end <= 0) { G.cine = null; G.slow = 1; body.classList.remove('cine'); } } c.updateProjectionMatrix();
}

/* ---------- flow ---------- */
const LINES = ['Karsa Ridge, northern Veyra', '14 November 2491, 18:42', 'Occupied for eleven years'];
let intro = 0; const RADIO = 'Sela';
function begin() { Snd.start(); if (G.used) { location.reload(); return; } G.used = true; P.reset(); intro = 0; $('cap').textContent = ''; go('intro'); G.lock(); if (Q.has('skip')) play(); }
function play() { go('play'); cam.near = .06; G.radio(inp.touch ? 'I am with you. The camp is below. Scope in and count them before you do anything.' : 'I am with you. The camp is below. Right mouse to scope in. Count them before you do anything.'); G.radio('Twenty-four soldiers and Marshal Halex. Nobody walks out.'); }
function redeploy() { G.alarm = 0; G.alarmT = 0; P.reset(); W.mag = W.size; W.reserve = Math.max(W.reserve, 25); W.reload = 0; W.heat = 0; for (const g of G.guards) if (g.alive) { g.calm(); g.shout = 0; g.hide = false; g.wary = false; } go('play'); G.lock(); G.radio('You are back on the ridge. They are fewer than before.'); }
function win() {
  rq.length = 0; go('won'); document.exitPointerLock?.(); Snd.play('win'); G.power = 0; menuT = 0; const s = G.stats, acc = s.shots ? Math.round(s.hits / s.shots * 100) : 100, pts = 40 + acc * .2 + s.heads * 1 + s.melee * 2 + Math.min(20, s.env * 2) - s.alarms * 12 - (G.deaths || 0) * 12 + G.diff * 10, rank = pts > 88 ? 'Ghost' : pts > 68 ? 'Phantom' : pts > 48 ? 'Hunter' : 'Survivor';
  const m = Math.floor(s.t / 60), T = `${m}:${String(Math.floor(s.t % 60)).padStart(2, '0')}`, D = [['Rank', rank], ['Time', T], ['Accuracy', acc + '%'], ['Headshots', s.heads], ['Longest kill', Math.round(s.longest) + ' m'], ['Takedowns', s.melee], ['Alarms', s.alarms], ['Deaths', G.deaths || 0]]; $('score').replaceChildren(...D.map(([k, v], i) => { const d = document.createElement('div'); if (!i) d.className = 'rank'; const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; })); if (!G.set.best || s.t < G.set.best.t) { G.set.best = { t: s.t, T, rank, d: DIFF[G.diff].name }; save(); }
}
function ui() {
  const sd = () => document.querySelectorAll('#diff button').forEach(b => { b.classList.toggle('on', +b.dataset.d === G.diff); b.setAttribute('aria-pressed', +b.dataset.d === G.diff); }); document.querySelectorAll('#diff button').forEach(b => b.onclick = () => { G.diff = G.set.diff = +b.dataset.d; save(); sd(); Snd.play('ui'); }); sd();
  $('go').onclick = begin; $('resume').onclick = () => { Snd.start(); go('play'); G.lock(); }; $('again').onclick = () => redeploy(); for (const i of ['quit', 'fresh', 'replay']) $(i).onclick = () => location.reload(); document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => $(b.dataset.open).showModal()); document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  const R = (i, k, f) => { $(i).value = G.set[k]; $(i).oninput = e => { G.set[k] = +e.target.value; save(); f?.(); }; }; R('oSens', 'sens'); R('oVol', 'vol', () => Snd.vol()); R('oMus', 'music', () => Snd.vol()); $('oQ').value = G.set.quality; $('oQ').onchange = e => { G.set.quality = e.target.value; save(); G.quality = e.target.value === 'auto' ? (mobile ? 1 : 2) : +e.target.value; scale = 1; resize(); }; for (const [i, k] of [['oCam', 'killcam'], ['oInv', 'invert']]) { $(i).checked = G.set[k]; $(i).onchange = e => { G.set[k] = e.target.checked; save(); }; } if (G.set.best) $('best').textContent = `Best run: ${G.set.best.T}, ${G.set.best.rank}, ${G.set.best.d}`;
  addEventListener('pointerdown', () => { if (G.state === 'intro' && intro > .6) intro = 99; }); addEventListener('keydown', e => { if (G.state === 'intro' && intro > .6 && e.code !== 'Escape') intro = 99; });
}
function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, [1, 1.25, 1.75][G.quality]) * scale; renderer.setPixelRatio(1); renderer.setSize(w * d | 0, h * d | 0, false); post.size(w * d, h * d, G.quality); cam.aspect = vmCam.aspect = w / h; vmCam.fov = w / h < 1 ? 70 : 52; vmCam.updateProjectionMatrix(); cam.updateProjectionMatrix(); sizeHud(); FX.smoke.o.material.uniforms.h.value = FX.glow.o.material.uniforms.h.value = h * d / 2; }

/* ---------- frame ---------- */
const focus = v3(), sr = v3(), su = v3(), inv = new THREE.Matrix4();
function shadows() { /* the shadow box follows your eyes, or whatever the scope is looking at */
  const S = G.scoped && !G.cine ? Math.min(W.range, 260) : 0; cam.getWorldDirection(focus); const d = S > 45 ? S : G.state === 'play' || G.cine ? 26 : 60, R = S > 45 ? 38 : G.state === 'play' ? 62 : 110; focus.multiplyScalar(d).add(cam.position); if (sun.shadow.camera.right !== R) { const c = sun.shadow.camera; c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); } const tx = R * 2 / sun.shadow.mapSize.x; sr.set(0, 1, 0).cross(SUN).normalize(); su.copy(SUN).cross(sr); const a = Math.round(focus.dot(sr) / tx) * tx, b = Math.round(focus.dot(su) / tx) * tx, c = focus.dot(SUN); sun.target.position.set(0, 0, 0).addScaledVector(sr, a).addScaledVector(su, b).addScaledVector(SUN, c); sun.position.copy(sun.target.position).addScaledVector(SUN, 260); sun.target.updateMatrixWorld(); }
function orbit(dt) { menuT += dt; if (G.state === 'won') { const s = props.capital; s.position.x -= dt * Math.min(60, menuT * 3); s.position.y += dt * Math.min(24, menuT * 1.5); } const t = menuT * .035 + 2.5, r = 74, x = Math.sin(t) * r * .55 - 8, z = 64 + Math.cos(t) * 13; cam.position.set(x, 13 + Math.sin(menuT * .1) * 1.5, z); cam.lookAt(x * .25 + 6, 9.5, -40); if (cam.fov !== 50) { cam.fov = 50; cam.updateProjectionMatrix(); } }
export function frame(rdt) {
  G.real += rdt; G.frame = (G.frame || 0) + 1; const S = G.state; if (S === 'pause' || S === 'load') return; let dt = Math.min(rdt, .05) * (S === 'play' ? G.slow : 1); G.dt = dt; G.time += dt; U.time.value = G.time; for (let i = 0; i < G.timers.length; i++) if (G.timers[i][0] <= G.time) { const f = G.timers[i][1]; G.timers.splice(i--, 1); f(); } const F = post.final.uniforms; G.camZoom = 1;
  if (rq.length && rT <= 0 && (S === 'play' || S === 'intro')) { const s = rq.shift(); sub(RADIO, s); Snd.play('radio'); rT = 1.6 + s.length * .045; } rT -= rdt;
  if (S === 'menu' || S === 'won') { orbit(rdt); updateAI(dt); updateDevices(dt); F.scope.value = 0; F.cloak.value = 0; U.thermal.value = 0; }
  else if (S === 'intro') {
    intro += rdt; const n = LINES.join('\n').slice(0, Math.floor(Math.max(0, intro - .5) * 26)); if ($('cap').textContent !== n) { $('cap').textContent = n; if (n.length % 3 === 0) Snd.play('zoom', null, .5); } const k = sstep(0, 7.5, intro), y = heightAt(SPAWN.x, SPAWN.z) + 1.1, e = v3(SPAWN.x, y, SPAWN.z); cam.position.copy(v3(-52, 30, 92)).lerp(v3(-20, 34, 128), sstep(0, .55, k)).lerp(e, sstep(.35, 1, k)); cam.lookAt(v3(6, 5, -45).lerp(v3(0, 2, 0), k)); cam.fov = lerp(42, 68, k); cam.updateProjectionMatrix(); updateAI(dt); updateDevices(dt); if (intro > 7.6) { P.yaw = SPAWN.yaw; play(); }
  } else {
    if (!G.cine) { G.stats.t += dt; updatePlayer(dt); updateWeapon(dt, inp); const zoom = W.zoom, z = W.ads * W.ads * (3 - 2 * W.ads); let fov = lerp(68 + P.sprintT * 5, W.ads > .9 ? 68 / zoom : 40, z); G.camZoom = G.scoped ? zoom : 1; cam.fov = W.ads > .9 ? damp(cam.fov > 40 ? 68 / zoom : cam.fov, 68 / zoom, 14, rdt) : fov; cam.updateProjectionMatrix(); placeCamera(cam, dt); cam.updateMatrixWorld(); }
    updateAI(dt); updateDevices(dt); stepBullets(dt); stepStones(dt); if (G.cine) cineCam(rdt); cam.updateMatrixWorld();
    const sc = G.scoped && !G.cine ? 1 : 0; F.scope.value = sc; F.sway.value.set(clamp(-inp.lx * .0006, -.03, .03), clamp(inp.ly * .0006, -.03, .03) + W.kick * .02 * sc); U.thermal.value = sc && W.mode ? 1 : 0; F.cloak.value = damp(F.cloak.value, P.cloak > 0 && !G.cine ? clamp(P.cloak * 2, .3, 1) : 0, 7, rdt); F.hurt.value = G.cine ? 0 : damp(F.hurt.value, P.dead ? 1 : clamp((100 - P.hp) / 75) * (.85 + .15 * Math.sin(G.time * 6)), 6, rdt); F.grey.value = damp(F.grey.value, P.dead ? 1 : clamp((45 - P.hp) / 45), 4, rdt);
    if (G.deadT > 0 && (G.deadT -= rdt) <= 0) { G.deaths = (G.deaths || 0) + 1; const n = G.guards.filter(g => g.alive).length; $('dtxt').textContent = `${G.guards.length - n} of ${G.guards.length} are dead. Go back in from the ridge and they stay dead.`; document.exitPointerLock?.(); go('dead'); } if (G.winT > 0 && !G.cine && (G.winT -= rdt) <= 0) win();
  }
  G.tension = damp(G.tension || 0, G.alarm === 2 ? 1 : G.alarm ? .65 : Math.min(.6, Math.max(0, ...G.guards.map(g => g.alive ? g.m : 0))), .8, rdt); U.player.value.copy(P.pos); U.scoped.value = G.scoped && !G.cine ? 1 : 0; cullGrass(cam.position, (G.scoped ? 190 : [55, 85, 130][G.quality]) * detail); sky.position.copy(cam.position); FX.step(dt, cam); shadows();
  const hands = S === 'play' && !G.cine && !G.scoped && !P.dead; if (hands) { inv.copy(cam.matrixWorld).invert(); lightWeapon(lightAt(P.pos.x, P.pos.z), indoors(P.pos.x, P.pos.z) && P.pos.y < 3, inv); } post.render(scene, cam, hands ? vm : null, vmCam); drawHud(rdt);
}
async function boot() {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), powerPreference: 'high-performance', antialias: false }); renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = true;
  scene = G.scene = new THREE.Scene(); cam = G.cam = new THREE.PerspectiveCamera(68, 1, .06, 1600); post = new Post(renderer); await tick('Mixing materials'); makeMaterials(); sky = makeSky(); scene.add(sky); scene.environment = makeEnv(renderer); scene.environmentIntensity = 1.35;
  sun = new THREE.DirectionalLight(0xff9a5c, 3.4); sun.castShadow = true; const ms = [1024, 2048, 4096][G.quality]; sun.shadow.mapSize.set(ms, ms); Object.assign(sun.shadow.camera, { near: 1, far: 560 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; scene.add(sun, sun.target);
  FX.init(scene); await buildWorld(scene, G.quality, tick); buildDevices(scene); await finishWorld(scene, tick); await tick('Briefing the garrison'); await loadSoldier(); spawnGuards(scene); buildWeapon(scene.environment); slug = new THREE.Group(); { const m = new THREE.MeshStandardMaterial({ color: 0xc98a4a, metalness: 1, roughness: .22 }); const a = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .02, 16).rotateX(Math.PI / 2), m), b = new THREE.Mesh(new THREE.ConeGeometry(.006, .02, 16).rotateX(Math.PI / 2), m); b.position.z = .02; slug.add(a, b); slug.scale.setScalar(1.5); slug.visible = false; scene.add(slug); }
  P.reset(); ui(); bindInput($('view')); addEventListener('resize', resize); resize(); lightWeapon(1, false, new THREE.Matrix4()); go('menu'); if (Q.has('test')) { Object.assign(window, { G, P, W, frame, cmd, inp, cam, scene, renderer, post, THREE, M, U, V3, raiseAlarm, hitDevice, begin, play, shadows, vm, vmCam, shoot, bullets, go, redeploy, Snd, DIFF }); window.findPath = (await import('./world.js')).findPath; window.navAt = (await import('./world.js')).navAt; window.ready = true; return; }
  let last = performance.now(); const loop = n => { requestAnimationFrame(loop); const d = Math.min((n - last) / 1000, .1); last = n; frame(d); /* hold the frame rate by trading resolution */ if (G.state === 'play' || G.state === 'menu') { acc += d; if (++frames === 50) { const f = 50 / acc; if (G.set.quality === 'auto' && f < 47 && scale > .5) { scale = Math.max(.5, scale * .86); if (scale < .75) detail = Math.max(.45, detail - .15); if (scale < .65 && G.quality > 1) G.quality = 1; resize(); } else if (f > 58.5 && scale < 1 && (G.up = (G.up || 0) + 1) > 12) { G.up = 0; scale = Math.min(1, scale * 1.08); resize(); } acc = frames = 0; } } }; requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); $('ltxt').textContent = 'This browser could not start the game. It needs WebGL 2 and a network connection.'; });
