// Puts it together: the loop, the camera, controls, menus, saving.
import { side as sideways, rise, steep, swing, crest } from './way.js';
import { THREE, U, Way, makeNoise, clamp, lerp, damp } from './util.js';
import { Sim, LANE, WL, POWERS, powerTime, speedAt } from './sim.js';
import { World, NAMES, zoneAt } from './world.js';
import { materials, puddle } from './woods.js';
import { loadCars } from './cars.js';
import { Track, Splash, Grinder, wings, skate, carDoor, scrapKind } from './track.js';
import { Kip, Physics, OUTFITS } from './kip.js';
import * as snd from './audio.js';
import { Film, Smoke, SUN, surroundings } from './film.js';
const $ = i => document.getElementById(i), icon = n => `<svg><use href="#i-${n}"/></svg>`, fmt = n => Math.floor(n).toLocaleString('en'), show = (id, v = true) => { $(id).hidden = !v; };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- saved on this device ----------
const KEY = 'kip-run'; let S = { coins: 0, gold: 1, best: 0, up: {}, own: ['street'], wear: 'street', set: 0, prog: [0, 0, 0], fx: true, music: true, runs: 0 };
try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const JOBS = [ // [words, which number, goal for set n, counted in a single run]
  [n => `Collect ${n} scrap`, s => s.coins, n => 60 + 60 * n], [n => `Jump ${n} times`, s => s.stats.jumps, n => 15 + 10 * n], [n => `Run ${n} m in one run`, s => s.dist, n => 400 + 200 * n, 1],
  [n => `Roll ${n} times`, s => s.stats.rolls, n => 10 + 8 * n], [n => `Grab ${n} power-ups`, s => s.stats.powers, n => 2 + n], [n => `Score ${n} in one run`, s => s.score, n => 1500 * (n + 1) * (1 + n * .5), 1],
  [n => `Run ${n} m on top of wrecks`, s => s.stats.roof, n => 60 + 50 * n], [n => `Dodge ${n} raiders`, s => s.stats.raiders, n => 3 + 2 * n], [n => `Collect ${n} scrap in one run`, s => s.coins, n => 40 + 35 * n, 1],
];
const jobs = () => [0, 1, 2].map(i => { const [w, get, goal, one] = JOBS[(S.set * 3 + i) % JOBS.length], g = Math.round(goal(S.set)); return { text: w(g.toLocaleString('en')), get, goal: g, one }; }), mult = () => 1 + S.set;

// ---------- scene ----------
const R = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; let dpr = Math.min(devicePixelRatio || 1, 1.75); const film = new Film(R);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .1, 400); makeNoise(); scene.environment = surroundings(R); const smoke = new Smoke(scene);
let baseFov = 60; function size() { const w = innerWidth, h = innerHeight; R.setPixelRatio(dpr); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = baseFov = clamp(2 * Math.atan(Math.tan(.42) / cam.aspect) * 57.3, 54, 76); cam.updateProjectionMatrix(); film.size(); } addEventListener('resize', size); size();
let world, track, kip, phys, wing, grind, stray, lamp, sim, mode = 'load', t = 0, front = 1, slow = 1, hold = 0, sayT = 0, reviveT = 0, cost = 1, shake = 0, chase = 0, stepAt = 0, base = null, lookAt = new THREE.Vector3(0, 1, 0), overT = 0;

async function boot() {
  const bar = p => { $('pct').style.width = p * 100 + '%'; }, breathe = () => new Promise(r => setTimeout(r)); await Promise.race([document.fonts?.load('700 40px "Barlow Condensed"') || 0, new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  let kb = 0, cn = 0; const prog = () => bar(.03 + .42 * kb + .07 * cn); kip = new Kip(); const model = kip.load('assets/kip.json', n => { kb = Math.min(1, n / KIP_BYTES); prog(); }); model.catch(() => {}); const wood = await materials(), cars = await loadCars(wood.rust, () => { cn++; prog(); }); world = new World(scene, wood, cars); world.onBolt = () => { shake = Math.max(shake, .2); setTimeout(() => snd.play('thunder'), 350); }; let i = 0; $('tip').textContent = 'Growing the forest'; for (const _ of world.load()) { i++; await breathe(); } $('tip').textContent = 'Lacing up his shoes'; await model; bar(.8); await breathe();
  phys = new Physics(world.root); track = new Track(world); track.smoke = smoke; water = new Splash(scene); kip.lace(skate(), track.mat); kip.carry(carDoor(), wood.scrap); grind = new Grinder(track); stray = new Grinder(track); stray.root.visible = false; scene.add(grind.root, stray.root);
  lamp = new THREE.SpotLight(0xffcf98, 0, 95, .24, .7, .8); lamp.position.set(0, 5.4, 15); scene.add(lamp, lamp.target); /* its headlamps, reaching past Kip from behind */ scene.add(kip.root); wing = wings(track.mat); wing.visible = false; kip.root.add(wing);
  if (!OUTFITS.some(o => o.id === S.wear)) S.wear = 'street'; try { await kip.wear(S.wear); } catch { S.wear = 'street'; kip.wear('street'); } snd.vol.fx = S.fx; snd.vol.music = S.music; $('sound').classList.toggle('off', !S.fx); $('music').classList.toggle('off', !S.music); bar(1); menu(); const warm = new THREE.Group(); [['hurdle', 0], ['hurdle', 1], ['hurdle', 2], ['gate', 0], ['gate', 1], ['wreck', 0], ...[0, 1, 2, 3, 4].map(v => ['raider', v])].forEach(([k, i]) => warm.add(track.make({ k, id: i, v: i, n: 3, tint: 0, ramp: 1, h: 1.5, len: 5 }))); for (const k of POWERS) warm.add(track.hang({ k, id: 1, x: 0 })); for (let q = 0; q < 6; q++) { const [g, m, g2, m2] = track.pieces()[q][0]; warm.add(track.mesh(g, m || wood.scrap)); if (g2) warm.add(track.mesh(g2, m2)); } kip.door.visible = true; scene.add(warm); film.render(scene, cam); kip.door.visible = false; warm.removeFromParent(); /* so nothing stutters the first time it appears */ show('load', false); requestAnimationFrame(loop);
}
const KIP_BYTES = 6006634;
function fresh() { track.clear(); phys.clear(); kip.stand(); sim = new Sim({ up: S.up, mult: mult(), tutorial: !S.runs }); base = S.prog.slice(); sim.speed = 0; world.now = null; kip.door.visible = false; flank = null; flankAt = 330 + Math.random() * 60; stray.root.visible = false; U.uFell.value.w = 0; tallyT = 0; mile = 0; ate = 3; }
function menu() { fresh(); mode = 'menu'; front = 1; for (const w of kip.wheels) w.visible = false; kip.play('Idle', .2); for (const s of ['hud', 'over', 'stop']) show(s, false); show('menu'); purse(); $('best').textContent = S.best ? 'Best score ' + fmt(S.best) : ''; snd.music(true, 0); gz = 19; chase = 0; lookAt.set(0, 1, 0); }
function start() { snd.wake(); snd.play('roar'); if (mode !== 'menu') { fresh(); gz = 9; } mode = 'run'; show('menu', false); show('over', false); show('hud'); cost = 1; slow = 1; hold = 0; chase = 1.9; if (front < .5) front = .35; S.runs++; save(); snd.music(true, 1); kip.play('Run', .15); say(''); felled = 0; lastZone = 0; $('tally').classList.remove('on'); }
let lastZone = 0;
const purse = () => { document.querySelectorAll('.c-coins').forEach(e => e.textContent = fmt(S.coins)); document.querySelectorAll('.c-gold').forEach(e => e.textContent = fmt(S.gold)); };
function say(s, d = 1.5) { $('say').textContent = s; $('say').classList.toggle('on', !!s); sayT = d; }

// ---------- one frame of a run ----------
const DRY = ['#a88f68', '#8a7350'], WET = ['#a9b8c0', '#7d8a90'], EARTH = [.40, .31, .21], SPRAY = [.62, .68, .72], SPARK = ['#ffd9a0', '#ffb050', '#ff7a24'], NAME = { magnet: 'Crane magnet', boots: 'Spring boots', double: 'Trail map', glider: 'Leaf wings', shield: 'Car door', skates: 'Roller skates' };
let joy = 0, thud = 0, backT = 0, backNext = 5, exhale = 0, wasPuff = 0; const ptr = [0, 0]; addEventListener('pointermove', e => { ptr[0] = e.clientX / innerWidth * 2 - 1; ptr[1] = 1 - e.clientY / innerHeight * 2; });
// what Kip is going through: he looks back at what is chasing him, eyes the lane he is turning into, pants, grins at a find
function alive(dt) {
  joy = Math.max(0, joy - dt); let c; const near = chase > 0 && mode === 'run'; if (mode === 'run') {
    const p = sim.p, free = p.ground && p.roll <= 0 && !sim.obs.some(o => o.z - sim.dist > -1 && o.z - sim.dist < sim.speed * 1.1 && Math.abs(o.l - p.lane) < 1); if (backT > 0) backT -= dt; else if ((backNext -= dt) < 0 && free) { backT = near ? .75 : .95; backNext = near ? 1 + Math.random() * .8 : 6 + Math.random() * 6; } if (near && backNext > 2.2) backNext = .1; if (!p.ground || p.roll > 0) backT = 0;
    c = { fear: near ? 1 : backT > 0 ? .7 : 0, joy: clamp(joy * 2), effort: p.ground ? .6 : 1, back: backT > 0 ? side : 0, look: backT > 0 ? null : [clamp((p.x - p.lane * LANE) * .5, -1, 1), 0] }; if (backT <= 0) side = Math.random() < .5 ? -1 : 1;
  } else { const k = t % 13, b = k > 8.2 && k < 9.7 ? 1 : 0; c = b ? { back: 1, fear: .8 } : { look: [ptr[0], ptr[1] * .6], joy: kip.cur === 'Cheer' || kip.cur === 'Wave' ? 1 : .35, effort: .12, tilt: Math.sin(t * .37) * .07 }; }
  const puff = kip.feel(dt, c), cold = Math.max(world.wx.fog, world.wx.rain * .8, world.sk.night.value); if (puff > .9 && wasPuff <= .9 && cold > .35) { kip.bones.head.getWorldPosition(fv); const f = mode === 'menu' ? .35 : -.3; smoke.puff(fv.x, fv.y + .06, fv.z + f, { vz: f * 2.2, vy: .15, s: .12, grow: 2.4, a: .2 * cold, l: .9, c: [.9, .94, 1] }); } wasPuff = puff;
}
let side = 1;
function play(dt) {
  const vyBefore = sim.p.vy; let vy = vyBefore; for (let left = dt; left > 1e-5 && !sim.dead; left -= 1 / 120) { vy = sim.p.vy || vy; sim.step(Math.min(left, 1 / 120)); events(vy); }
  const p = sim.p, DUST = world.wet > .5 ? WET : DRY; if (sim.dead) return;
  const ahead = sim.floor({ ...p, y: p.y + .4 }, sim.dist + .5), slope = p.ground ? clamp((ahead - p.y) * .9, -.1, .5) : 0; bendG = swing(sim.dist, 10, Way.k) / 10 * sim.speed * sim.speed / 9.8; kip.bend = clamp(bendG, -1, 1); kip.run(sim, dt, slope + (p.ground ? steep(sim.dist, Way.k) * .8 : 0)); wing.visible = sim.on.glider > 0; if (wing.visible) { wing.position.set(0, 1.15, .1); wing.children.forEach((w, i) => w.rotation.z = (i ? -1 : 1) * Math.sin(t * 7) * .16); } if (kip.door.visible !== sim.on.shield > 0) { if (kip.door.visible) dropDoor(); kip.door.visible = sim.on.shield > 0; }
  if (p.ground && p.roll <= 0 && (stepAt += sim.speed * dt) > 2.6) { stepAt = sim.on.skates > 0 ? -3.4 : 0; snd.play(sim.on.skates > 0 ? 'glide' : kip.hood ? 'bonnet' : 'foot'); if (DUST === DRY) smoke.dust(p.x, p.y, .3, 2, .8, EARTH, .22); } if (p.roll > 0 && Math.random() < (kip.under ? .95 : .6)) smoke.dust(p.x, p.y, kip.under ? -.5 : .3, 1, kip.under ? 2 : 1.4, DUST === DRY ? EARTH : SPRAY, .3); if (kip.skid > .25 && p.ground) smoke.dust(p.x - kip.skidTo * .3, p.y, .2, 1, 1.5, DUST === DRY ? EARTH : SPRAY, .28);
  for (const w of kip.wheels) w.visible = sim.on.skates > 0; if (sim.on.skates > 0 && p.ground && Math.random() < .6) { const x = p.x + (Math.random() - .5) * .4; if (!onWater(x, .3, .5)) track.burst(x, p.y + .04, .35, 1, DUST === DRY ? DRY : ['#cfd8dc'], 1.4, .06, .7); }
  for (const o of sim.obs) if (o.k === 'raider' && !o.horn && o.z - sim.dist < 48) { o.horn = 1; snd.play('horn'); }
  for (const o of sim.obs) if (o.from !== undefined && !o.horn && o.z - sim.dist < o.v * 1.15) { o.horn = 1; snd.play('steer'); }
  if (S.runs <= 1) teach(); devour(dt); prowl(dt); const z = zoneAt(sim.dist); if (z !== lastZone) { lastZone = z; say(NAMES[z % 3], 2.6); snd.play('roar'); }
  chase = Math.max(chase - dt, p.chase); hud(dt); J = jobs(); J.forEach((j, i) => { if (S.prog[i] >= j.goal) return; const v = j.one ? j.get(sim) : base[i] + j.get(sim); S.prog[i] = Math.min(j.goal, j.one ? Math.max(S.prog[i], v) : v); if (S.prog[i] >= j.goal) { say('Mission done'); snd.play('buy'); } });
}
let J = [], taught = 0;
function teach() { const o = sim.obs.find(o => o.z > sim.dist && o.z - sim.dist < 24); if (!o || o.z > 135 || taught === o.z) return; taught = o.z; const touch = 'ontouchstart' in window; say(o.k === 'hurdle' ? (touch ? 'Swipe up to jump' : 'Press ↑ to jump') : o.k === 'gate' ? (touch ? 'Swipe down to roll' : 'Press ↓ to roll') : (touch ? 'Swipe right to change lane' : 'Press → to change lane'), 1.6); }
function events(vy) {
  const p = sim.p, DUST = world.wet > .5 ? WET : DRY; for (const [e, d] of sim.ev) {
    if (e === 'coin') { snd.play('coin', scrapKind(d)); joy = Math.max(joy, .25); if (p.ground && DUST === DRY && Math.random() < .5) smoke.dust(p.x, p.y, 0, 1, .8, EARTH, .16); } else if (e === 'gold') { S.gold++; snd.play('gold'); say('Bananas'); joy = 1.8; }
    else if (e === 'jump') { kip.v0 = p.vy; kip.leap(sim); if (kip.vault) setTimeout(() => mode === 'run' && snd.play('pad'), kip.vault.at * 1000); snd.play('jump'); smoke.dust(p.x, p.y, .2, 5, 1.1, DUST === DRY ? EARTH : SPRAY, .25); } else if (e === 'land') { kip.hit(vy); snd.play(p.y > .5 ? 'bonnet' : 'land'); if (onWater(p.x, 0, 2.5)) continue; if (vy < -8) { smoke.dust(p.x, p.y, .1, 9, 2, DUST === DRY ? EARTH : SPRAY, .32); thud = Math.min(1, -vy / 26); } } else if (e === 'roll') { snd.play(kip.duck(sim) ? 'scrape' : 'roll'); } else if (e === 'steer') { if (!p.ground || p.roll > 0) snd.play('steer'); else { snd.play('plant'); kip.cut(d); const x = p.x - d * .5; if (!onWater(x, .2, .8)) smoke.dust(x, p.y, .25, 4, 1.3, DUST === DRY ? EARTH : SPRAY, .26);
      if (world.wet > .4 && p.y < .15 && kip.cur === 'Run' && (puddle(p.x, sim.dist) > .4 || Math.random() < .3)) { kip.slip(d); snd.play('scrape'); } } }
    else if (e === 'bump' || e === 'trip') { snd.play('trip'); snd.play('roar'); if (S.runs <= 3) say('It’s right behind you'); shake = .5; kip.play('Trip', .05, true); buzz(40); track.burst(p.x, p.y + 1, -.2, 12, SPARK, 6, .035); smoke.dust(p.x, p.y + .8, -.2, 5, 1.5, [.4, .36, .32], .3); } else if (e === 'power') { snd.play('power'); say(NAME[d]); joy = 1.6; } else if (e === 'end') snd.play('end');
    else if (e === 'smash') { if (d.length) { snd.play('smash'); shake = .5; buzz(80); } for (const o of d) wreck(o); } else if (e === 'dead') die(d);
  } sim.ev.length = 0;
}
// whatever has been hit becomes a loose rigid body
function wreck(o) {
  const m = track.detach(o); if (!m) return; const v = sim.speed || 13, r = Math.random; if (!o.h) return phys.throw_(m, [1, o.k === 'gate' ? 1.5 : .45, .15], 20, [sim.on.skates > 0 ? (r() < .5 ? -1 : 1) * (9 + r() * 4) : (r() - .5) * 9, 6 + r() * 5, -v * 1.25], [-8 * r() - 4, (r() - .5) * 8, (r() - .5) * 9], o.k === 'gate' ? 1.5 : .45);
  const s = Math.sign(m.position.x) || (r() < .5 ? -1 : 1); if (o.k === 'wreck') { for (const u of m.children.slice()) { u.position.add(m.position); world.root.add(u); u.name === 'ramp' ? u.removeFromParent() : fling(u, WL, o.h); } m.removeFromParent(); } else fling(m, o.len, o.h);
  function fling(g, len, h) { const c = new THREE.Group(), y = h / 2; c.position.copy(g.position); c.position.y += y; c.position.z -= len / 2; world.root.add(c); g.position.set(0, -y, len / 2); c.add(g); phys.throw_(c, [1.05, y * .9, len / 2 - .1], 900, [s * (17 + r() * 6), 12 + r() * 5, -v * 1.5], [(r() - .5) * 2, s * -1.6, s * -3]); }
}
function dropDoor() { // the door takes the blow for him, or its strap gives out
  const m = kip.door, c = new THREE.Mesh(m.geometry, m.material); m.updateWorldMatrix(true, false); m.matrixWorld.decompose(c.position, c.quaternion, c.scale); c.position.z -= world.root.position.z; c.castShadow = true; c.frustumCulled = false; world.root.add(c); const s = Math.random() < .5 ? -1 : 1, hit = sim.p.safe > 0; phys.throw_(c, [.3, .4, .05], 14, [s * (hit ? 7 : 3), hit ? 6 : 2.5, -sim.speed * (hit ? .9 : .7)], [hit ? -9 : -4, s * 5, s * 4]); if (hit) track.burst(sim.p.x, sim.p.y + 1, -.3, 26, SPARK, 9, .04, 3);
}
// ---------- the Grinder at work ----------
// Behind Kip it eats whatever he has just passed, and the pieces come over his head.
let ate = 3; function devour(dt) {
  const near = clamp((14 - gz) / 9), k = .35 + .65 * near; let bite = false; for (const o of sim.obs) { if (o.eaten) continue; const f = sim.front(o); if (sim.dist - f - o.len * .4 < gz - .6) continue; o.eaten = 1; bite = true; if (gz < 8) { wreck(o); o.eaten = 2; } }
  const v = sim.speed || 13; if (bite) { snd.play('crunch', k * .8); if (!calm) shake = Math.max(shake, .16 + .2 * near); const s = Math.random() < .5 ? -1 : 1; track.hurl(phys, sim.dist, s, 5, v, .8 + near); if (Math.random() < .3 + near * .5) track.hurl(phys, sim.dist, -s, 5, v, .8 + near); }
  if ((ate -= dt) < 0) { ate = near > .5 ? .7 + Math.random() * .5 : 3 + Math.random() * 3.5; snd.play('crack', k); if (!calm) shake = Math.max(shake, .14 + .14 * near); const s = Math.random() < .5 ? -1 : 1; track.hurl(phys, sim.dist, s, 5, v, 1.1); if (near > .5) track.hurl(phys, sim.dist, -s, 5, v, 1.2); }
}
// Now and then it cuts through the wood, gets ahead of him and comes tearing back beside the trail, felling every tree in its way.
let flank = null, flankAt = 330; const bank_ = x => { const a = clamp((Math.abs(x) - 4.2) / 9); return a * a * 2.2; };
function prowl(dt) {
  const F = U.uFell.value; if (!flank) {
    if (sim.dist < flankAt || chase > 0 || sim.on.glider > 0 || front > .1) return; const a = zoneAt(sim.dist - 5), b = zoneAt(sim.dist + 135); if (a !== b || a % 3 === 1) return; flank = { s: Math.random() < .5 ? -1 : 1, d: sim.dist + 98, d0: sim.dist + 98, t: 0 }; snd.play('roar'); snd.play('crack', .7); return;
  }
  const L = flank; L.t += dt; L.d -= dt * (7 + 3 * clamp(L.t)); const z = sim.dist - L.d, in_ = clamp(L.t / 1.7), x = L.s * lerp(26, 9.8, in_ * in_ * (3 - 2 * in_)), on = z < 13; F.set(L.s, z + 19, sim.dist - L.d0, 1); /* they start to go before it gets there */ stray.root.visible = on;
  if (on) { stray.tick(t, dt, x, z, true, 1, Math.PI - L.s * lerp(.85, .16, in_), bank_(x)); const near = clamp(1 - Math.abs(z) / 60); if (!calm) shake = Math.max(shake, near * .42); if ((L.c = (L.c || 0) - dt) < 0) { L.c = .32 + Math.random() * .3; snd.play(Math.random() < .5 ? 'crack' : 'crunch', .25 + .75 * near); for (let i = 0; i < 5; i++) smoke.puff(x + (Math.random() - .5) * 10, .6 + Math.random() * 2, z + 3 * Math.random(), { vx: (Math.random() - .5) * 3, vy: 1.4, vz: 2, s: 1.3, grow: 2, a: .34, l: 1.3, c: EARTH }); }
    for (const G of world.live.values()) for (const c of G.cars) if (c.visible && c.position.x * L.s > 5.6 && Math.abs(G.position.z + c.position.z + sim.dist - z) < 2.5) { c.visible = false; const m = c.clone(); m.visible = true; m.position.z += G.position.z; world.root.add(m); phys.throw_(m, [1, .7, 2.1], 900, [L.s * (6 + Math.random() * 4), 7 + Math.random() * 3, 5], [Math.random() * 3 - 1, L.s * 2, L.s * -3]); snd.play('smash'); } if (z > -14 && !L.cry) { L.cry = 1; snd.play('roar'); } }
  if (sim.dist - L.d0 > 30) { flank = null; F.w = 0; stray.root.visible = false; flankAt = sim.dist + 480 + Math.random() * 420; }
}
const buzz = n => { try { navigator.vibrate?.(n); } catch {} };
function die(why) {
  mode = 'dead'; overT = 0; slow = calm ? 1 : .35; shake = .7; snd.play('crash'); snd.play('roar'); snd.music(false); buzz([60, 40, 120]); const p = sim.p, v = sim.speed, h = sim.hit; for (const b of phys.fixed) phys.world.removeBody(b); phys.fixed = [];
  for (const o of sim.obs) { const f = sim.front(o); if (f > sim.dist + 40 || f + o.len < sim.dist - 10) continue; if (o === h && o.len < 1) continue; if (o.h) phys.wall(o.l * LANE, o.h / 2, -(f + o.len / 2) - .15, 1.05, o.h / 2, o.len / 2); }
  kip.root.position.set(p.x, p.y, 0); kip.root.rotation.set(0, 0, 0); world.root.updateMatrixWorld(true); const light = h && h.len < 1; kip.fall(phys, { x: (p.lane * LANE - p.x) * 2, y: why === 'caught' ? 4 : light ? 4.5 : 3.5, z: why === 'caught' ? -v * .35 : light ? -v * .45 : v * .22 }); if (light && why !== 'caught') { wreck(h); sim.obs = sim.obs.filter(o => o !== h); }
  track.burst(p.x, p.y + 1, -.5, 30, SPARK, 9, .04, 3); smoke.dust(p.x, p.y + .5, -.5, 16, 3, EARTH, .4); wing.visible = false; if (kip.door.visible) { dropDoor(); kip.door.visible = false; } if (!flank) felled = sim.dist - 14; chase = why === 'caught' ? 9 : 3; say('');
}
function over() {
  mode = 'over'; show('hud', false); show('over'); const s = sim, best = s.score > S.best; $('why').textContent = s.dead === 'caught' ? 'It caught you' : 'You fell'; $('o-score').textContent = fmt(s.score); $('o-best').hidden = !best; $('o-dist').textContent = fmt(s.dist) + ' m'; $('o-coins').textContent = '+' + fmt(s.coins); $('o-top').textContent = fmt(Math.max(S.best, s.score)); $('o-jobs').innerHTML = ''; reviveT = S.gold >= cost ? 5 : 0; $('again').hidden = !reviveT; $('again').innerHTML = `<i></i><span>Keep going for ${cost}</span>${icon('gold')}`; $('retry').hidden = $('home').hidden = reviveT > 0; if (!reviveT) bank();
}
function bank() { // the run is really over: pay out
  reviveT = 0; show('again', false); $('retry').hidden = $('home').hidden = false; S.coins += sim.coins; S.best = Math.max(S.best, Math.floor(sim.score)); const js = jobs(); $('o-jobs').innerHTML = jobRows(js); if (js.every((j, i) => S.prog[i] >= j.goal)) { S.set++; S.prog = [0, 0, 0]; S.coins += 100; $('o-jobs').insertAdjacentHTML('afterbegin', `<p class="tag">All missions done: score x${mult()} and 100 scrap</p>`); snd.play('gold'); } save(); purse();
}
function revive() { if (!reviveT) return; S.gold -= cost; cost *= 2; reviveT = 0; save(); kip.stand(); phys.clear(); sim.revive(); sim.ev = sim.ev.filter(e => e[0] === 'smash'); events(0); kip.play('Run', 0); mode = 'run'; slow = 1; chase = 0; gz = 9; show('over', false); show('hud'); snd.music(true, 1); countdown(); }
function countdown() { hold = 3; $('count').textContent = 3; snd.play('beep'); }

// ---------- camera ----------
function camera(dt) {
  front = damp(front, mode === 'menu' ? 1 : 0, 3.6, dt); const p = kip.root.position, tall = innerHeight > innerWidth, y = p.y; shake = Math.max(0, shake - dt * 1.4); const j = calm ? 0 : shake * shake * .5, a = front;
  camY = damp(camY, y, sim.p.ground ? 9 : 4.5, dt); const back = tall ? 6.1 : 5.6, run = [p.x * .74, 3.75 + camY * .82, back], men = [Math.sin(t * .25) * .5 + (tall ? 0 : .5), 1.42, tall ? -3.7 : -3.5], ang = a * Math.PI; // swing round from his face to his back
  const r = lerp(run[2], -men[2], a), sx = Math.sin(ang) * r * .9; cam.position.set(lerp(run[0], men[0], a) + sx, lerp(run[1], men[1], a), Math.cos(ang) * r); let tx = p.x * .8, ty = lerp(1.35 + camY * .82, tall ? 1.02 : .95, a), tz = lerp(-6, 0, a);
  if (doll && mode !== 'run') { tx = damp(lookAt.x, doll.x, 5, dt); ty = damp(lookAt.y, Math.max(.6, doll.y), 5, dt); tz = damp(lookAt.z, doll.z - .8, 5, dt); const q = clamp(overT / 1.05), k = q * q * (3 - 2 * q), a = k * Math.PI, hx = doll.x, far = tall ? 3.6 : 4.6; /* round and over to see what is coming */ cam.position.set(hx * .7 + Math.sin(a) * 2.6, lerp(cam.position.y, tall ? 5.1 : 4.9, k), lerp(cam.position.z, doll.z - far, k)); tx = lerp(tx, hx * .7, k); ty = lerp(ty, tall ? 1.9 : 1.15, k); tz = lerp(tz, doll.z + 2.6, k); }
  const fov = baseFov + (mode === 'run' ? sim.skate * 5 : 0); if (Math.abs(cam.fov - fov) > .05) { cam.fov = fov; cam.updateProjectionMatrix(); } lookAt.set(tx, ty, tz); cam.position.x += (Math.random() - .5) * j; cam.position.y += (Math.random() - .5) * j;
  // held by someone who runs along: it breathes, sways with his stride, dips when he lands and leans into turns
  thud = damp(thud, 0, 7, dt); const go = mode === 'run' && hold <= 0 ? 1 - front : 0, st = calm ? 0 : 1, w1 = Math.sin(t * .9) + Math.sin(t * 2.3) * .5, w2 = Math.sin(t * 1.1 + 2) + Math.sin(t * 1.9) * .5; cam.position.x += st * (w1 * .014 + Math.sin(t * 9.2) * .012 * go); cam.position.y += st * (w2 * .012 + Math.abs(Math.sin(t * 9.2)) * .026 * go - thud * .28); roll = damp(roll, clamp((p.x - roll0) / Math.max(dt, .004) * -.0042, -.05, .05), 6, dt); roll0 = p.x; aim.copy(lookAt); Way.bend(aim); Way.bend(cam.position); if (go) { /* over the top of a hill, and into the next bend */ cam.position.y += crest(sim.dist, Way.k) * go; aim.y += (rise(sim.dist, 18, Way.k) / 3 - rise(sim.dist, 6, Way.k)) * .5 * go; aim.x += sideways(sim.dist, 28, Way.k) * .2 * go; } bank2 = damp(bank2, clamp(bendG, -1, 1) * -.03 * go, 3, dt); cam.lookAt(aim); cam.rotateZ(st * (bank2 + roll * go + w1 * .0025));
  const D = doll && mode !== 'run' ? doll : p; film.focus = damp(film.focus, cam.position.distanceTo(fv.set(D.x, (D.y || 0) + .9, D.z || 0)), 8, dt); film.blur = damp(film.blur, mode === 'menu' ? .72 : mode === 'run' ? front * .6 : .22, 4, dt); film.speed = calm ? 0 : damp(film.speed, mode === 'run' ? clamp((sim.speed - 13) / 22 + sim.skate * .5) : 0, 3, dt); const wetLens = calm || mode === 'menu' ? 0 : clamp(world.wx.rain * 1.25 - .12); film.drops = mode === 'menu' ? 0 : damp(film.drops, wetLens, wetLens > film.drops ? .9 : .28, dt); film.veil = world.wx.rain; film.rainC = world.rainU.uC.value; world.rainU.uH.value = R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360));
}
let bendG = 0, bank2 = 0; const aim = new THREE.Vector3(); let felled = 0, doll = null, camY = 0, roll = 0, roll0 = 0;
// the Grinder: always just out of sight; a stumble lets it catch up, a crash lets it arrive
function chaser(dt) {
  let z = 15, whole = front > .12, busy = 1; const near = chase > 0 && mode === 'run';
  if (mode === 'menu') { z = 19 + Math.sin(t * .6) * .4; busy = .22; } else if (mode === 'run' || mode === 'stop') { z = near ? 3.5 + Math.sin(t * 5) * .22 : 12; busy = hold > 0 ? .2 : 1; } else { const kz = (doll || kip.root.position).z; whole = true; z = Math.max(kz + (sim.dead === 'caught' ? 1.9 : 2.7), 15 - overT * 7.5); busy = clamp(2.6 - overT, .3, 1); }
  gz = mode === 'run' || mode === 'menu' ? damp(gz, z, z < gz ? 4 : 1.5, dt) : z; gx = damp(gx, mode === 'menu' ? 0 : kip.root.position.x * .3, 3, dt); track.root.visible = true;
  if (felled && mode !== 'run') U.uFell.value.set(0, gz + 1, 34, -1); // it comes for him through the trees on both sides
  // headlamps: they swing across the trail and find him when it is dark, foggy or close
  const close = clamp((14 - gz) / 9), dim = Math.max(world.sk.night.value, world.wx.fog * .75, world.wx.rain * .5), sw = Math.sin(t * .55) + .5 * Math.sin(t * 1.27 + 1); lamp.position.set(gx + sw * .6, 5.6, 15); lamp.target.position.set(gx + sw * lerp(9, 3, close), 0, -26); Way.bend(lamp.position); Way.bend(lamp.target.position); lamp.target.updateMatrixWorld(); lamp.intensity = damp(lamp.intensity, mode === 'run' ? (230 * dim + 120 * close * (.4 + .6 * dim)) * (.9 + .1 * Math.sin(t * 23) * Math.sin(t * 7)) : 0, 4, dt);
  grind.tick(t, dt, gx, gz, whole, busy); const vis = whole || gz < 8; grind.root.visible = vis; const k = clamp((9 - gz) / 5.4); film.hurt = mode === 'run' ? k * (.34 + .24 * Math.max(0, Math.sin(t * 9))) : 0; if (mode === 'run' && k > .2 && (beat -= dt) < 0) { beat = .5; snd.play('heart'); } if (mode === 'run' && !calm) shake = Math.max(shake, k * .3); snd.ambient(world.wx.rain, mode === 'stop' ? 0 : mode === 'menu' ? .16 : .12 + k * .5, world.wx.fog);
}
let gz = 30, gx = 0, beat = 0;

// water under his feet: a splash as each one comes down in a puddle
let water; const FEET = ['footL', 'footR'], fy = [0, 0], fv = new THREE.Vector3(); let low = 0, due = false, wetRoll = 0;
const onWater = (x, z, power) => { if (sim.p.y > .15 || puddle(x, sim.dist - z) < .55) return false; water.at(x, z, power); snd.play(power > 1.5 ? 'plunge' : 'splash'); return true; };
function feet(dt) {
  const p = sim.p; if (!p.ground || p.y > .15) { due = false; return; } if (p.roll > 0) { if ((wetRoll -= dt) < 0) { wetRoll = .08; onWater(p.x + (Math.random() - .5) * .4, .1, .9); } return; }
  const y = FEET.map(n => kip.bones[n].getWorldPosition(fv).y), l = y[0] < y[1] ? 0 : 1; if (l !== low) { low = l; due = true; } if (due && y[l] >= fy[l] - .01) { due = false; kip.bones[FEET[l]].getWorldPosition(fv); onWater(fv.x, fv.z, 1); } fy[0] = y[0]; fy[1] = y[1];
}

// ---------- loop ----------
let then = 0, frames = 0, spent = 0;
function loop(now) {
  requestAnimationFrame(loop); let dt = Math.min(.05, (now - then) / 1000 || .016); const raw = now - then; then = now; frame(dt, raw);
}
function frame(dt, raw = 16) {
  if (mode === 'stop' || mode === 'load') return; if (raw < 200 && mode === 'run') { spent += raw; if (++frames === 70) { const ms = spent / frames; frames = spent = 0; if (ms > 24 && film.level > 2) { film.level = 2; } else if (ms > 24 && dpr > 1.3) { dpr = 1.3; size(); } else if (ms > 24 && film.level > 1) { film.level = 1; kip.thin(); world.showers.instanceCount = 1300; film.size(); } else if (ms > 24 && dpr > .8) { dpr = Math.max(.8, dpr * .82); size(); } else if (ms > 24 && world.wood.leaf.castless !== true) { world.wood.leaf.castless = true; world.root.traverse(o => { if (o.material === world.wood.leaf) o.castShadow = false; }); } else if (ms > 24 && world.sun.shadow.mapSize.x > 800) { world.sun.shadow.mapSize.set(768, 768); world.sun.shadow.map?.dispose(); world.sun.shadow.map = null; } } }
  t += dt; U.uTime.value = t; if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on');
  if (hold > 0) { const a = Math.ceil(hold); hold -= dt; const b = Math.ceil(hold); if (b < a) { $('count').textContent = b || ''; snd.play(b ? 'beep' : 'go'); } kip.pose(0); }
  else if (mode === 'run') { play(dt); doll = null; }
  else if (mode === 'menu') { kip.pose(dt); kip.root.position.set(0, 0, 0); kip.root.rotation.set(0, 0, 0); kip.turn.rotation.y = Math.PI; if (kip.cur === 'Idle' && t % 9 < dt) kip.play('Wave', .25, true); if (kip.cur === 'Wave' && !kip.act.Wave.isRunning()) kip.play('Idle', .3); }
  else { slow = damp(slow, 1, 1.6, dt); overT += dt; phys.step(dt * slow); doll = kip.ragdoll(dt)?.clone() || doll; if (mode === 'dead' && overT > 1.9) over(); if (mode === 'over' && reviveT > 0) { reviveT -= dt; const i = $('again').firstChild; i.style.transform = `scaleX(${clamp(1 - reviveT / 5)})`; if (reviveT <= 0) bank(); } }
  if (mode === 'run') phys.step(dt); world.update(sim.dist, dt, mode === 'menu' || front > .3 || mode === 'dead' || mode === 'over' ? 3 : 1, mode === 'dead' || mode === 'over' ? clamp(overT) : front, mode === 'run' ? sim.speed : 0); track.sync(sim, t); track.update(dt, mode === 'run' && !hold ? sim.speed : 0); if (mode === 'run' && hold <= 0) feet(dt); water.update(dt, mode === 'run' && hold <= 0 ? sim.speed : 0, R.domElement.height); camera(dt); chaser(dt); if (mode === 'run' || mode === 'menu') alive(dt); else if (mode === 'dead' || mode === 'over') kip.wince(overT, dt); smoke.update(dt, mode === 'run' && !hold ? sim.speed : 0, R.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)), tint.setScalar(.35 + world.lum * .95)); film.render(scene, cam, dt);
}
const tint = new THREE.Color(); let shown = {};
let tallyT = 0, mile = 0;
function hud(dt = 0) { // nothing on the screen but the trail: how far he has come shows every 250 m
  const m = Math.floor(sim.dist / 250); if (m > mile) { mile = m; tallyT = 3; $('score').textContent = fmt(m * 250) + ' m'; $('coins').textContent = fmt(sim.coins); $('tally').classList.add('on'); } else if (tallyT > 0 && (tallyT -= dt) <= 0) $('tally').classList.remove('on'); const k = POWERS.filter(k => sim.on[k] > 0); if (shown.k !== k.join()) { shown.k = k.join(); $('powers').innerHTML = k.map(k => `<div>${icon(k)}<u><i></i></u></div>`).join(''); } k.forEach((k, i) => $('powers').children[i].querySelector('i').style.transform = `scaleX(${sim.on[k] / sim.max[k]})`); }

// ---------- controls ----------
const DO = { left: 'left', right: 'right', up: 'jump', down: 'duck' }, act = a => { if (mode === 'run' && hold <= 0) sim[DO[a]](); };
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
addEventListener('keydown', e => { if (e.repeat || e.metaKey || e.ctrlKey) return; const open = [...document.querySelectorAll('.sheet')].some(s => !s.hidden); if (mode === 'run' && KEYS[e.code]) { e.preventDefault(); act(KEYS[e.code]); } else if (e.code === 'KeyP' || e.code === 'Escape') mode === 'run' ? pause() : mode === 'stop' ? resume() : mode === 'menu' && document.querySelectorAll('.sheet').forEach(s => s.hidden = true); else if (/Space|Enter|ArrowUp/.test(e.code) && e.target === document.body) { if (mode === 'menu' && !open) start(); else if (mode === 'over' && !reviveT) start(); } });
let from = null; const V = $('view'); V.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY, e.pointerId]; snd.wake(); V.setPointerCapture?.(e.pointerId); });
V.addEventListener('pointermove', e => { if (!from || e.pointerId !== from[2]) return; const x = e.clientX - from[0], y = e.clientY - from[1], n = Math.min(34, innerWidth * .07); if (Math.max(Math.abs(x), Math.abs(y)) < n) return; act(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'); from = null; }); // fires as soon as the swipe is clear, not when the finger lifts
for (const n of ['pointerup', 'pointercancel']) V.addEventListener(n, () => from = null); document.addEventListener('touchmove', e => { if (!e.target.closest?.('.card')) e.preventDefault(); }, { passive: false });
function pause() { if (mode !== 'run') return; mode = 'stop'; $('score').textContent = fmt(sim.dist) + ' m'; $('coins').textContent = fmt(sim.coins); $('tally').classList.add('on'); tallyT = 1.5; show('stop'); snd.music(false); $('resume').focus(); } function resume() { show('stop', false); mode = 'run'; snd.music(true, 1); countdown(); }
addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); addEventListener('blur', pause);
const tap = (id, f) => $(id).addEventListener('click', () => { snd.wake(); snd.play('click'); document.activeElement?.blur?.(); f(); });
tap('play', start); tap('pause', pause); tap('resume', resume); tap('quit', () => { show('stop', false); sim.dead = 'quit'; over(); $('why').textContent = 'Run over'; if (reviveT) bank(); }); tap('retry', start); tap('home', menu); tap('again', revive); tap('sound', () => { S.fx = snd.vol.fx = !S.fx; $('sound').classList.toggle('off', !S.fx); snd.setVol(); save(); }); tap('music', () => { S.music = snd.vol.music = !S.music; $('music').classList.toggle('off', !S.music); snd.setVol(); save(); });

// ---------- shop and missions ----------
const UPCOST = [150, 400, 900, 1800, 3500];
function shop() {
  $('outfits').innerHTML = OUTFITS.map(o => { const own = !o.price || S.own.includes(o.id), on = S.wear === o.id; return `<button data-o="${o.id}" class="${on ? 'on' : ''} ${!own && S.coins < o.price ? 'poor' : ''}"><span class="sw">${o.sw.map(c => `<i style="background:${c}"></i>`).join('')}</span>${o.name}<span class="price">${on ? 'Wearing' : own ? 'Wear' : icon('coin') + fmt(o.price)}</span></button>`; }).join('');
  $('ups').innerHTML = POWERS.map(k => { const l = S.up[k] || 0, u = k === 'glider' ? 'm' : 's'; return `<div>${icon(k)}<p>${NAME[k]}, ${powerTime(k, l)} ${u}<span class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < l ? 'f' : ''}"></i>`).join('')}</span></p>${l < 5 ? `<button data-u="${k}" class="${S.coins < UPCOST[l] ? 'poor' : ''}" aria-label="Upgrade ${NAME[k]} for ${UPCOST[l]} scrap">${icon('coin')}${fmt(UPCOST[l])}</button>` : '<b>Full</b>'}</div>`; }).join(''); purse();
}
$('shop').addEventListener('click', e => { const o = e.target.closest('[data-o]')?.dataset.o, u = e.target.closest('[data-u]')?.dataset.u; if (o) { const f = OUTFITS.find(x => x.id === o); if (f.price && !S.own.includes(o)) { if (S.coins < f.price) return snd.play('end'); S.coins -= f.price; S.own.push(o); snd.play('buy'); } const was = S.wear; S.wear = o; kip.wear(o).then(() => { if (mode !== 'menu') return; kip.play('Cheer', .15); setTimeout(() => mode === 'menu' && kip.play('Idle', .3), 2000); }).catch(() => { S.wear = was; kip.wear(was); save(); shop(); document.querySelector(`[data-o=${o}]`)?.classList.add('poor'); $('shopnote').textContent = f.name + ' could not be loaded.'; }); } else if (u) { const c = UPCOST[S.up[u] || 0]; if (S.coins < c) return snd.play('end'); S.coins -= c; S.up = { ...S.up, [u]: (S.up[u] || 0) + 1 }; snd.play('buy'); sim.up = S.up; } else return; save(); shop(); });
const jobRows = js => js.map((j, i) => { const v = Math.min(S.prog[i], j.goal), ok = v >= j.goal; return `<div class="job ${ok ? 'ok' : ''}"><p><span>${j.text}</span>${ok ? icon('check') : `<span>${fmt(v)}</span>`}</p><u><i style="width:${v / j.goal * 100}%"></i></u></div>`; }).join('');
document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { snd.wake(); snd.play('click'); const id = b.dataset.open; if (id === 'shop') shop(); if (id === 'jobs') { $('joblist').innerHTML = jobRows(jobs()); $('jobmult').textContent = 'Score x' + mult(); } show(id); })); document.querySelectorAll('.close').forEach(b => b.addEventListener('click', () => { snd.play('click'); b.closest('.sheet').hidden = true; purse(); }));

window.kipRun = { frame, get sim() { return sim; }, get mode() { return mode; }, start, get world() { return world; }, get R() { return R; }, get cam() { return cam; }, get track() { return track; }, get water() { return water; }, get kip() { return kip; }, film, S, get phys() { return phys; }, get stray() { return stray; }, set flankAt(v) { flankAt = v; } }; // for the tests
boot().catch(e => { console.error(e); $('tip').textContent = 'Could not load the game. Check your connection and reload.'; });
