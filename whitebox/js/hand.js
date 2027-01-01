/* The artificial hand. One button: it pulls a guard, takes over a machine, does the job in front of you, or, with nothing in reach, sends out a pulse that shows everyone near you through the walls */
import * as THREE from 'three';
import { ray, ground } from './world.js';
import { mark } from './units.js';
import { spark, dust, play } from './fx.js';
import { kit, parts } from './gear.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), o = V(), d = V(), e = V();
const COST = { pull: 11, hack: 9, pulse: 16 };
/* what you have earned: recharge speed, reach, how long and how far the pulse shows */
export const perk = { quick: false, reach: false, wide: false };
const hand = { job: null, t: 0, held: null, pulse: null, now: null }, X = {};
let wave, line, ember, wrist;
export function initHand(ctx) {
  Object.assign(X, ctx); const add = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, transparent: true, depthWrite: false };
  wave = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying vec3 n,e;varying float y;void main(){y=position.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform float k;varying vec3 n,e;varying float y;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(e))),4.);gl_FragColor=vec4(vec3(.15,.75,1.)*(f*.9+.35*smoothstep(.05,0.,abs(y)))*k,0.);}' })); wave.visible = false; wave.frustumCulled = false; wave.renderOrder = 6; X.scene.add(wave);
  line = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 24, true).translate(0, .5, 0).rotateX(Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'uniform float t;varying float z;void main(){z=position.z;vec3 p=position;float w=sin(z*3.14159);p.x+=w*(sin(z*23.+t*31.)+sin(z*41.-t*47.))*1.6;p.y+=w*(cos(z*19.-t*37.)+sin(z*37.+t*29.))*1.6;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'uniform float k;varying float z;void main(){gl_FragColor=vec4(vec3(.8,4.2,6.)*k,0.);}' })); line.visible = false; line.frustumCulled = false; line.renderOrder = 6; X.scene.add(line);
  ember = new THREE.Mesh(new THREE.SphereGeometry(.014, 12, 8), new THREE.MeshBasicMaterial({ ...add, color: new THREE.Color(1.2, 5, 7) })); ember.visible = false; X.scene.add(ember);
}
export function resetHand() { Object.assign(hand, { job: null, held: null, pulse: null, now: null, t: 0 }); X.me.reach = null; for (const f of X.G.foes) { f.held = null; f.mark = 0; } wave.visible = line.visible = ember.visible = false; }
const use = k => { kit.hand = 0; hand.wait = COST[k] * (perk.quick ? .65 : 1); };
const see = (p, slack = .35) => { o.copy(X.me.p); o.y += X.tall() * .88; e.copy(p).sub(o); const l = e.length(); return ray(o, e.divideScalar(l), l) >= l - slack; };
const reach = () => perk.reach ? 1.5 : 1;

/* ---- what the button would do right now ---- */
function target() {
  const { me, G, cam, inp } = X; if (me.dead || me.act && me.act.k !== 'slide') return null; const near = X.jobs(me.p); if (near) return near; if (kit.hand < 1) return null;
  const dir = cam.getWorldDirection(V()), aim = (p, r) => { d.copy(p).sub(cam.position); const k = d.dot(dir); return k > 0 ? Math.sqrt(Math.max(0, d.lengthSq() - k * k)) / (r + k * .045) : 9; }; let best = null, bs = 1;
  for (const f of G.foes) { if (f.hp <= 0 || f.off || f.ward || f.kind === 'h' || f.kind === 'c' || f.held) continue; const l = f.p.distanceTo(me.p); if (l > 16 * reach() || l < 1.6) continue; const p = V(f.p.x, f.p.y + 1.1, f.p.z), s = aim(p, .6); if (s >= bs || !see(p) && !see(p.setY(f.p.y + 1.6))) continue; bs = s; best = { k: 'pull', f, mode: lay(f) }; } if (best) { best.label = best.mode.k === 'drop' ? 'pull them off the edge' : best.mode.k === 'hide' ? 'pull them into the grass' : 'pull them off their feet'; best.short = 'Pull'; return best; }
  for (const c of parts.cams) { if (c.dead || c.mine || kit.cut && !c.fly && c.p.z < -57 || c.p.distanceTo(me.p) > 26 * reach()) continue; const s = aim(c.p, c.fly ? .7 : .45); if (s < bs && see(c.p, .6)) { bs = s; best = { k: 'hack', c, label: c.fly ? 'take over the drone' : 'take over the camera', short: 'Hack', run: () => { c.mine = true; c.see = 0; X.watch(c.p, 24); X.say('It shows you every guard near it', 2.2); }, at: c.p, d: .55 }; } } if (best) return best;
  return X.machine(aim, reach()) || null;
}
/* where a pulled guard ends up: over an edge, in the grass beside you, or flat on the ground in front of you */
function lay(f) { const { me } = X, x = me.p.x - f.p.x, z = me.p.z - f.p.z, l = Math.hypot(x, z) || 1, ux = x / l, uz = z / l; for (let s = .5; s < 5.5; s += .25) { if (ground(f.p.x + ux * s, f.p.z + uz * s, f.p.y) < f.p.y - 1.6) return { k: 'drop', to: V(f.p.x + ux * (s + .7), f.p.y + .25, f.p.z + uz * (s + .7)), ux, uz }; } const q = V(me.p.x - ux * 1.25, me.p.y, me.p.z - uz * 1.25); return { k: me.veil ? 'hide' : 'floor', to: q, ux, uz }; }

/* ---- the button ---- */
export function press() { const { me } = X; if (me.dead || hand.job || hand.held) return; const t = target(); if (!t) { pulse(); return; } if (t.k === 'pull') { pull(t); return; } if (t.k === 'hack') use('hack'); hand.job = t; hand.t = 0; me.reach = { p: t.at, t: t.d + .25 }; play('cloth1', null, .4); }
function pulse() { const { me } = X; if (kit.hand < 1) { X.say(`Hand charging: ${Math.ceil((1 - kit.hand) * (hand.wait || 10))} s`, 1.2); return; } use('pulse'); hand.pulse = { t: 0, p: me.p.clone().setY(me.p.y + 1.1), r: perk.wide ? 70 : 45, s: perk.wide ? 11 : 7 }; me.reach = { p: me.p.clone().add(V(Math.sin(me.yaw), 1.5, Math.cos(me.yaw))), t: .45 }; }
function pull({ f, mode }) { use('pull'); const l = f.p.distanceTo(mode.to); hand.held = { f, mode, t: 0, d: .16 + l * .035, from: f.p.clone() }; f.held = true; f.tok = false; f.beam && (f.beam.visible = false); f.star && (f.star.visible = false); X.me.reach = { p: f.p, up: 1.1, t: hand.held.d + .2 }; play('cloth2', f.p, .7); dust(f.p, 5); }
function landed() { const { f, mode } = hand.held, { me, G } = X; hand.held = null; f.held = null; const dir = V(mode.ux, 0, mode.uz), at = f.b.pos(f.b.chest, V()); if (mode.k === 'drop') { f.v.copy(dir).multiplyScalar(3.4); f.p.copy(mode.to); f.b.root.position.copy(f.p); X.hurtFoe(f, 999, dir, at, false, true, true); X.scored('pull'); } else if (mode.k === 'hide') { f.v.set(0, 0, 0); X.hurtFoe(f, 999, dir, at, false, true, true); f.found = true; X.scored('pull'); X.say('Nobody will find them here', 2); } else { f.v.set(0, 0, 0); f.b.stagger('leg'); f.stun = 2.1; f.react = 2.2; if (Math.abs(f.p.y - f.home.y) > 1) f.roof = false; if (f.st !== 'combat') { f.st = 'search'; f.last.copy(me.p); f.lost = 0; f.rep = 0; f.path = []; f.looks = 1; } f.face = f.yaw; } dust(f.p, 8); play('thud', f.p, .6); }

export function updateHand(dt) {
  const { me, G, cam } = X; if (kit.hand < 1) { kit.hand = Math.min(1, kit.hand + dt / (hand.wait || 10)); }
  if (G.n % 5 === 0) hand.now = target();
  const h = hand.held; if (h) { h.t += dt; const u = Math.min(1, h.t / h.d), k = u * u * (3 - 2 * u), { f } = h; f.p.lerpVectors(h.from, h.mode.to, k); f.p.y += Math.sin(k * 3.14) * .35; if (f.hp <= 0) { hand.held = null; f.held = null; } else if (u >= 1) landed(); }
  const j = hand.job; if (j) { hand.t += dt; me.reach = { p: j.at, t: .2 }; if (me.dead || j.stay && j.stay(me.p)) { hand.job = null; } else if (hand.t >= j.d) { hand.job = null; spark(j.at, V(0, 1, 0), 9); j.run(); } }
  const p = hand.pulse; if (p) { p.t += dt; const r = p.t * 62; for (const f of G.foes) if (f.hp > 0 && !f.off && !(p.hit ||= new Set()).has(f) && f.p.distanceTo(p.p) < Math.min(r, p.r)) { p.hit.add(f); mark(f, p.s); X.pulsed(f); } wave.visible = true; wave.position.copy(p.p); wave.scale.setScalar(Math.max(.1, Math.min(r, p.r))); wave.material.uniforms.k.value = Math.max(0, 1 - r / p.r); if (r > p.r) { hand.pulse = null; wave.visible = false; } }
  if (me.reach && (me.reach.t -= dt) <= 0) me.reach = null; const on = me.reach && !me.dead; ember.visible = !!on; line.visible = !!on && !!(h || j); if (on) { const b = me.body; b.pos(b.up.Left[3], ember.position); ember.scale.setScalar(.8 + Math.random() * .5); if (line.visible) { const q = h ? V(h.f.p.x, h.f.p.y + 1.2, h.f.p.z) : j.at; line.position.copy(ember.position); line.lookAt(q); const l = ember.position.distanceTo(q); line.scale.set(.011, .011, l); line.material.uniforms.t.value = G.t; line.material.uniforms.k.value = .6 + Math.random() * .6; } }
  if (G.n % 5 === 0) label();
}
const $ = i => document.getElementById(i), put = (e, t) => { if (e.textContent !== t) e.textContent = t; };
function label() { const { me } = X, t = hand.now, j = hand.job, s = $('act'); put(s, j ? `${j.doing || 'Hold still'} ${Math.round(hand.t / j.d * 100)}%` : t ? 'Hand: ' + t.label : ''); put($('kh'), kit.hand < 1 ? Math.round(kit.hand * 100) + '%' : 'ready'); const b = $('bH'); put(b, t ? t.short : kit.hand < 1 ? Math.round(kit.hand * 100) + '%' : 'Pulse'); b.classList.toggle('hot', !!t); b.style.opacity = !t && kit.hand < 1 ? .5 : 1; b.hidden = me.dead > 0; }
export { hand };
