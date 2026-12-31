// Kip on screen. Blender's clips give the poses; physics decides how they play:
// his stride follows the ground covered, landings push his knees down by the speed he hits with,
// he leans into sideways acceleration, his tail is a chain of springs, and a crash hands every limb to the rigid-body engine.
import { THREE, U, patch, shiny, clamp, damp, lerp } from './util.js';
import { LANE, G, JUMP, CAR } from './sim.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as CANNON from 'cannon-es';

export const OUTFITS = [
  { id: 'street', name: 'Street', price: 0, sw: ['#fbbd1c', '#2f7fbd', '#2fa39d'] },
  { id: 'berry', name: 'Berry', price: 400, a: 0xff5d8f, b: 0x5b3fb8, c: 0xffd23f, sw: ['#ff5d8f', '#5b3fb8', '#ffd23f'] },
  { id: 'jungle', name: 'Jungle', price: 1000, a: 0x9bd13c, b: 0x24613f, c: 0xf08a2c, sw: ['#9bd13c', '#24613f', '#f08a2c'] },
  { id: 'ninja', name: 'Night', price: 2200, a: 0x39405c, b: 0x171a2b, c: 0x35e0d0, sw: ['#39405c', '#171a2b', '#35e0d0'] },
  { id: 'gold', name: 'Gold', price: 5000, a: 0xffd86b, b: 0xfff4d6, c: 0xe89b16, sw: ['#ffd86b', '#fff4d6', '#e89b16'] },
];
const LIMBS = [ // bone, body half-size, mass, parent body, how far the joint may bend
  ['hips', [.16, .1, .12], 9, null, 0], ['chest', [.18, .15, .13], 10, 'hips', .5], ['head', [.2, .22, .2], 5, 'chest', .6],
  ...['L', 'R'].flatMap(s => [['upperarm' + s, [.055, .11, .055], 1.8, 'chest', 1.4], ['forearm' + s, [.05, .13, .05], 1.4, 'upperarm' + s, 1.1], ['thigh' + s, [.085, .12, .085], 4, 'hips', .9], ['shin' + s, [.08, .16, .1], 3, 'thigh' + s, 1]]),
];
const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
class Spring { constructor(k, c) { this.k = k; this.c = c; this.x = this.v = 0; } to(t, dt) { for (let i = 0; i < 4; i++) { const h = dt / 4; this.v += (this.k * (t - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; } }

export class Kip {
  constructor() { this.root = new THREE.Group(); this.turn = new THREE.Group(); this.root.add(this.turn); this.squash = new Spring(190, 17); this.lean = new Spring(120, 15); this.pitch = new Spring(110, 16); this.tail = Array.from({ length: 6 }, (_, i) => [new Spring(95 - i * 9, 7 - i * .5), new Spring(95 - i * 9, 7 - i * .5)]); this.vx = this.px = 0; this.rigs = {}; this.coming = {}; }
  async load(url, onBytes = () => {}, id = 'kip') { // a runner's model, bones and moves; they all share one skeleton layout, so everything below works for any of them
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; onBytes(n); }
    const g = await new GLTFLoader().register(q => { q.textureLoader = new THREE.TextureLoader(q.options.manager); return { name: 'kip-img' }; /* <img>, not fetch(blob:), which strict page policies block */ }).parseAsync(Uint8Array.from(atob(JSON.parse(await new Blob(parts).text()).glb), c => c.charCodeAt(0)).buffer, ''); const R = { model: g.scene, bones: {}, act: {}, clip: {}, rest: {}, wheels: null, cur: null }; if (id === 'kip') this.dye = { uDye: { value: 0 }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() } };
    g.scene.traverse(o => {
      if (o.isBone) R.bones[o.name.replace('.', '')] = o;
      if (o.isSkinnedMesh) {
        const map = o.material.map; map.anisotropy = 8; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
        if (id !== 'kip') { const hair = /hair/.test(o.material.name); return o.material = patch(new THREE.MeshLambertMaterial({ map, alphaTest: hair ? .4 : 0, side: hair ? THREE.DoubleSide : THREE.FrontSide }), { rim: .1, wet: .4 }); }
        const dye = s => { Object.assign(s.uniforms, this.dye); s.fragmentShader = 'uniform float uDye;uniform vec3 uA,uB,uC;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          if(uDye>.5){vec3 g=pow(max(diffuseColor.rgb,0.),vec3(.4545));float hi=max(g.r,max(g.g,g.b)),lo=min(g.r,min(g.g,g.b)),d=max(hi-lo,1e-4),s=d/max(hi,1e-4);
          float h=(hi==g.r?mod((g.g-g.b)/d,6.):hi==g.g?(g.b-g.r)/d+2.:(g.r-g.g)/d+4.)/6.;float k=smoothstep(.51,.58,s);
          #ifdef USE_ROUGHNESSMAP
          k*=step(.2,texture2D(roughnessMap,vMapUv).g); // not his eyes
          #endif
         
          float a=k*smoothstep(.09,.105,h)*smoothstep(.17,.15,h),b=k*smoothstep(.53,.545,h)*smoothstep(.65,.62,h),c=k*smoothstep(.42,.45,h)*smoothstep(.53,.515,h);
          diffuseColor.rgb=mix(diffuseColor.rgb,uA*pow(hi/.84,2.2),a);diffuseColor.rgb=mix(diffuseColor.rgb,uB*pow(hi/.58,2.2),b);diffuseColor.rgb=mix(diffuseColor.rgb,uC*pow(hi/.50,2.2),c);}`); }, src = o.material, body = shiny(new THREE.MeshStandardMaterial({ map, roughnessMap: src.roughnessMap, metalnessMap: src.roughnessMap, metalness: 1, bumpMap: src.roughnessMap, bumpScale: .005 }), 1); if (src.roughnessMap) src.roughnessMap.anisotropy = 4;
        // skin lets a little light through; everything he wears gets darker and glossier in the rain
        o.material = patch(body, { rim: .1, wet: .35, key: 'kip', extra: s => { dye(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(roughnessFactor>.2)roughnessFactor=mix(roughnessFactor,.34,uWet*.6);').replace('#include <opaque_fragment>', 'float sk_=smoothstep(.12,.3,diffuseColor.r-diffuseColor.b)*smoothstep(.75,.5,roughnessFactor)*step(.3,roughnessFactor);outgoingLight+=diffuseColor.rgb*vec3(.55,.16,.08)*sk_*pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);\n#include <opaque_fragment>'); } });
        this.face = o; this.fur = this.coat(o, dye, map);
      }
    });
    for (const k in R.bones) R.rest[k] = { q: R.bones[k].quaternion.clone(), p: R.bones[k].position.clone() };
    R.mix = new THREE.AnimationMixer(g.scene); for (const c of g.animations) { const a = R.act[c.name] = R.mix.clipAction(c); R.clip[c.name] = c.duration; if (/Jump|Roll|Crash|Trip|Wave|Vault|Slide|Land|Slip/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    this.rigs[id] = R; if (this.skate) this.fit(R); if (id === 'kip') this.use('kip');
  }
  use(id) { const R = this.rigs[id]; if (this.rig === R) return; if (this.rig) { this.rig.cur = this.cur; this.model.removeFromParent(); for (const n in this.act) this.act[n].stop(); } this.rig = R; for (const k of ['model', 'bones', 'act', 'clip', 'rest', 'mix', 'wheels']) this[k] = R[k]; this.cur = null; this.turn.add(this.model); this.play('Idle', 0); }
  async wear(id) { // an outfit for Kip, or someone else altogether
    const o = OUTFITS.find(o => o.id === id) || OUTFITS[0], d = this.dye; this.wanted = o.id; if (o.file && !this.rigs[o.id]) { await (this.coming[o.id] ||= this.load(o.file, undefined, o.id).catch(e => { delete this.coming[o.id]; throw e; })); if (this.wanted !== o.id) return; }
    this.use(o.file ? o.id : 'kip'); d.uDye.value = o.a ? 1 : 0; if (o.a) { d.uA.value.set(o.a); d.uB.value.set(o.b); d.uC.value.set(o.c); }
  }
  play(n, fade = .12, again) { if (this.cur === n && !again) return; const a = this.act[n], b = this.act[this.cur]; this.cur = n; a.reset().setEffectiveWeight(1).play(); a.timeScale = 1; if (b && b !== a) b.crossFadeTo(a, fade, false); }
  world(bone, axis, ang) { bone.parent.getWorldQuaternion(q1); q2.setFromAxisAngle(v1.copy(axis).applyQuaternion(q1.invert()), ang); bone.quaternion.premultiply(q2); }

  // p: the player in the rules; s: seconds of game time
  run(sim, dt, slope) {
    const p = sim.p, v = sim.speed || 13, B = this.bones; if (this.doll) this.stand(); this.undo();
    // his body takes a moment to get going sideways and to stop again; the rules move him at once
    this.x = Math.abs((this.x ?? p.x) - p.x) > 1.6 ? p.x : damp(this.x ?? p.x, p.x, 24, dt); const X0 = this.x, y = this.height(sim, dt); const ax = (X0 - this.px) / Math.max(dt, 1e-3); this.px = X0; const gx = clamp((ax - this.vx) * .5, -20, 20); this.vx = lerp(this.vx, ax, 1 - Math.exp(-14 * dt));
    if (sim.on.glider > 0) this.play('Glide', .2); else if (p.roll > 0) { this.play(this.under ? 'Slide' : 'Roll', .06); } else if (!p.ground) { if (this.vault) this.play('Vault', .07); else if (this.cur !== 'Jump' && (p.vy > 2 || p.air > .12)) this.play('Jump', .09); } else if (this.hood) this.play('Bound', .08); else if (!(/Trip|Land|Slip/.test(this.cur) && this.act[this.cur].isRunning())) this.play('Run', this.cur === 'Vault' ? .14 : .1);
    const sk = this.sk = lerp(this.sk || 0, sim.on.skates > 0 && p.ground ? 1 : 0, 1 - Math.exp(-6 * dt)); // long gliding strides, crouched and swaying from foot to foot
    // stride length grows with speed, so a cycle of the clip always covers the ground his feet push past
    if (this.cur === 'Run' || this.cur === 'Trip') this.act[this.cur].timeScale = v / lerp(4.6, 7.2, clamp((v - 13) / 15)) * this.clip.Run * (1 - .62 * sk);
    if (this.cur === 'Bound') this.act.Bound.timeScale = clamp(v / 15, .8, 1.7); if (this.cur === 'Vault') { const a = this.act.Vault, V = this.vault; if (V) { V.t += dt; a.timeScale = 0; a.time = clamp(V.t < V.at ? .5 * V.t / V.at : .5 + .5 * (V.t - V.at) / Math.max(.12, V.all - V.at), 0, .99) * this.clip.Vault; } else a.timeScale = 1; }
    if (this.cur === 'Jump') { const a = this.act.Jump, top = 13.6; a.timeScale = 0; const want = p.vy > 0 ? .5 * (1 - p.vy / Math.max(top, this.v0 || top)) : .5 + .5 * clamp(-p.vy / top); a.time = damp(a.time, clamp(want, .04, .98) * this.clip.Jump, 30, dt); }
    this.mix.update(dt);
    const sq = Math.max(0, this.squash.to(0, dt)); if (sq > .01 && p.ground && p.roll <= 0 && /Run|Trip/.test(this.cur)) { for (const s of ['L', 'R']) { this.model.updateMatrixWorld(true); this.world(B['thigh' + s], X, sq); B['thigh' + s].updateMatrixWorld(true); this.world(B['shin' + s], X, -sq * 1.9); B['shin' + s].updateMatrixWorld(true); this.world(B['foot' + s], X, sq * .9); } B.hips.position.y -= .62 * (1 - Math.cos(sq)) * 1.1; this.world(B.spine, X, -sq * .45); }
    this.turnIn(dt, p); this.root.position.set(X0, y, 0); this.turn.position.y = this.cur === 'Glide' ? .15 : this.wheels?.[0].visible ? .1 : 0;
    this.turn.rotation.set(0, Math.PI, 0); this.root.rotation.set(this.pitch.to(slope - sk * .16, dt), this.lean.to(clamp(-this.vx * .035, -.42, .42) - (this.bend || 0) * .1, dt), clamp(-this.vx * .018 - gx * .006, -.3, .3) - (p.ground ? (this.bend || 0) * .11 : 0) + this.skid * .34 * (this.skidTo || 0) + sk * .09 * Math.sin(this.act.Run.time / this.clip.Run * 6.283));
    this.wag(dt, -this.vx * .035, p.ground ? 0 : clamp(-p.vy * .035, -.55, .5));
  }
  lace(geo, mat) { this.skate = [geo, mat]; for (const k in this.rigs) this.fit(this.rigs[k]); this.wheels = this.rig.wheels; }
  carry(geo, mat) { // the car door, strapped across his back
    const R = this.rigs.kip; R.model.updateMatrixWorld(true); const m = this.door = new THREE.Mesh(geo, mat); this.root.getWorldQuaternion(q1); this.bones.chest.getWorldPosition(v1); m.position.set(v1.x, v1.y + .02, v1.z - .3); m.castShadow = true; m.frustumCulled = false; m.visible = false; m.updateMatrixWorld(true); R.bones.chest.attach(m);
  }
  fit(R) { R.model.updateMatrixWorld(true); const big = R === this.rigs.kip ? 1 : .8; R.wheels = ['L', 'R'].map(s => { const b = R.bones['foot' + s], m = new THREE.Mesh(...this.skate); b.getWorldPosition(v1); m.position.set(v1.x, 0, v1.z); m.scale.set(big, 1, big); m.castShadow = true; m.frustumCulled = false; m.visible = false; m.updateMatrixWorld(true); b.attach(m); return m; }); } // skates, fitted in the rest pose
  // The rules throw him 2.3 m up so that he can reach car roofs. Where there is nothing to climb, he only goes as high as he needs to.
  height(sim, dt) {
    const p = sim.p, v = sim.speed || 13, d = sim.dist; this.hood = false; for (const o of sim.obs) if (o.h && Math.abs(p.x - o.l * LANE) < 1.35) { const f = sim.front(o); if (d > f && d < f + o.len && o.h === CAR && p.ground && p.y > .5) this.hood = true; if (o.ramp && d < f && d > f - o.ramp && p.ground) this.hood = true; }
    if (p.ground || !this.hop) { this.hop = false; this.vault = null; this.k = 1; return p.y; }
    let want = this.vault ? this.vault.k : .62; const reach = v * Math.max(.05, p.vy > 0 ? .5 : .3); for (const o of sim.obs) { const f = sim.front(o); if (Math.abs(p.x - o.l * LANE) > 1.4 && p.lane !== o.l) continue; if (o.h && f - o.ramp < d + reach && f + o.len > d) want = 1; else if (o.k === 'hurdle' && !this.vault && f > d - .5 && f < d + v * .16) want = 1; }
    this.k = damp(this.k, want, want === 1 ? 20 : 9, dt); return p.y * this.k;
  }
  leap(sim) { // taking off: is there something low to put a hand on?
    const p = sim.p, v = sim.speed || 13; this.hop = p.y < .4 && !(sim.on.boots > 0); this.k = 1; this.vault = null; if (!this.hop) return; let best = null; for (const o of sim.obs) { const at = (o.z - sim.dist) / v; if (o.k === 'hurdle' && o.l === p.lane && at > .05 && at < .62 && (!best || at < best.at)) best = { at, o }; }
    if (best) { const yT = JUMP * best.at - G / 2 * best.at ** 2; this.vault = { at: best.at, all: 2 * JUMP / G, t: 0, k: clamp(.66 / Math.max(.2, yT), .29, 1) }; }
  }
  duck(sim) { const p = sim.p, v = sim.speed || 13; this.under = sim.obs.some(o => o.k === 'gate' && o.l === p.lane && o.z - sim.dist > -.4 && o.z - sim.dist < v * .6); this.play(this.under ? 'Slide' : 'Roll', .06, true); return this.under; } // feet first under a beam, a roll otherwise
  cut(s) { this.push = { s, t: 0 }; }
  slip(s) { this.play('Slip', .05, true); this.skid = 1; this.skidTo = s; }
  // changing lane: he plants the outside foot, drops his weight over it and throws himself across
  turnIn(dt, p) {
    this.skid = damp(this.skid || 0, 0, 5, dt); const c = this.push; if (!c) return; c.t += dt; if (c.t > .3) return this.push = null; if (!p.ground || p.roll > 0 || this.cur !== 'Run') return; const B = this.bones, w = Math.sin(Math.PI * c.t / .3), o = c.s > 0 ? 'L' : 'R', i = c.s > 0 ? 'R' : 'L';
    this.model.updateMatrixWorld(true); B.hips.position.y -= .16 * w; this.world(B.spine, Z, -c.s * w * .2); B.spine.updateMatrixWorld(true); this.world(B.head, Z, c.s * w * .22); this.world(B['thigh' + o], Z, -c.s * w * .62); this.world(B['shin' + o], X, -w * .25); this.world(B['thigh' + i], Z, c.s * w * .22); this.world(B['upperarm' + o], Z, -c.s * w * .7);
  }
  hit(vy) { this.squash.v += clamp(-vy * .55, 0, 13); if (vy < -14.5 && this.cur !== 'Trip') this.play('Land', .05, true); } // landing: momentum goes into the knees
  // Fur: the same skin drawn again and again, each time a little further out and with fewer strands left.
  coat(o, dye, map, N = 11) {
    const G = o.geometry, F = G.attributes.color, I = G.index.array, keep = [], len = new Float32Array(F.count); for (let i = 0; i < F.count; i++) len[i] = F.getX(i); for (let i = 0; i < I.length; i += 3) if (len[I[i]] + len[I[i + 1]] + len[I[i + 2]] > .6) keep.push(I[i], I[i + 1], I[i + 2]);
    const g = new THREE.BufferGeometry(); for (const k in G.attributes) if (k !== 'color') g.setAttribute(k, G.attributes[k]); g.setAttribute('furry', new THREE.BufferAttribute(len, 1)); g.morphAttributes = G.morphAttributes; g.morphTargetsRelative = G.morphTargetsRelative; g.setIndex(keep); const out = [];
    for (let i = 1; i <= N; i++) {
      const h = { value: i / N }, m = patch(new THREE.MeshLambertMaterial({ map }), { rim: .1, wet: .3, key: 'fur', extra: s => { s.uniforms.uShell = h; dye(s); s.vertexShader = 'attribute float furry;uniform float uShell,uWet;varying float vFur;\n' + s.vertexShader.replace('vOp=position;', 'vOp=position;vFur=furry;transformed+=(normal*.024+vec3(0.,-.015*uShell,0.)+.004*sin(vec3(position.yzx*60.+uTime*3.)))*uShell*smoothstep(.2,.9,furry)*(1.-.35*uWet);');
        s.fragmentShader = 'uniform float uShell;varying float vFur;\n' + s.fragmentShader.replace('#include <map_fragment>', `
          vec2 c_=vMapUv*760.;float lv=max(0.,ceil(log2(max(length(dFdx(c_)),length(dFdy(c_)))*1.1)));c_/=exp2(lv);c_+=(texture2D(uNoise,vMapUv*14.).rg-.5)*2.2*uShell;vec2 id_=floor(c_);float h_=fract(sin(dot(id_,vec2(12.9898,78.233)))*43758.5453),h2_=fract(h_*57.3);
          float r_=length(fract(c_)-.5-(vec2(h2_,fract(h_*91.7))-.5)*.4);if(vFur<.25+.5*h2_||h_*1.08<uShell*.96||r_>mix(.62,.16,uShell/max(h_,.05)))discard;
          #include <map_fragment>
          diffuseColor.rgb*=mix(.8,2.15,uShell)*(.7+.6*h2_);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.12,.8),uShell*h_*.6);`); } });
      const M = new THREE.SkinnedMesh(g, m); M.bind(o.skeleton, o.bindMatrix); M.morphTargetInfluences = o.morphTargetInfluences; M.morphTargetDictionary = o.morphTargetDictionary; M.frustumCulled = false; M.receiveShadow = true; M.position.copy(o.position); M.quaternion.copy(o.quaternion); M.scale.copy(o.scale); out.push(M);
    }
    queueMicrotask(() => out.forEach(M => o.parent.add(M))); return out;
  }
  wince(t, dt) { const D = this.face?.morphTargetDictionary, M = this.face?.morphTargetInfluences; if (!D) return; const hit = clamp(1.2 - t); M[D.blink] = hit > .3 ? 1 : damp(M[D.blink], .3, 6, dt); M[D.worry] = 1; M[D.open] = damp(M[D.open], .55 * hit + .1, 9, dt); M[D.smile] = 0; } // eyes screwed shut, then dazed
  thin() { this.fur.forEach((m, i) => { if (i % 2 === 0) m.visible = false; }); } // for slower phones

  // ---------- his face ----------
  // c: { fear, joy, effort, pain } 0 to 1, back: look over his shoulder, look: [x, y] what he is looking at, -1 to 1
  feel(dt, c = {}) {
    const f = this.mind ||= { blink: 0, next: 1, dart: 0, gx: 0, gy: 0, ty: 0, tx: 0, pant: 0, v: {}, yaw: new Spring(70, 14), nod: new Spring(70, 14), tilt: new Spring(40, 11) }, { fear = 0, joy = 0, effort = 0, pain = 0, back = 0, look } = c, V = f.v;
    f.next -= dt; if (f.next < 0) { f.blink = 1; f.next = Math.random() < .18 ? .22 : (1.2 + Math.random() * 3.6) * (fear > .5 ? .6 : 1); } f.blink = Math.max(0, f.blink - dt / .17); const lid = Math.sin(Math.PI * clamp(f.blink)) ** .7;
    f.dart -= dt; if (f.dart < 0) { f.dart = .4 + Math.random() * (fear > .5 ? .7 : 2.2); f.tx = (Math.random() - .5) * .7; f.ty = (Math.random() - .6) * .5; } const wx = clamp((look ? look[0] : 0) + f.tx * (look ? .25 : 1) + back * .5, -1, 1), wy = clamp((look ? look[1] : 0) + f.ty * (look ? .25 : 1), -1, 1); f.gx = damp(f.gx, wx, 28, dt); f.gy = damp(f.gy, wy, 28, dt);
    f.pant += dt * (5 + 5 * effort + 4 * fear); const puff = .5 + .5 * Math.sin(f.pant), goal = { blink: 0, wide: clamp(.1 + fear * .9 - pain), open: clamp(effort * (.12 + .34 * puff) + fear * (.35 + .25 * puff) + joy * .35 + pain * .5), smile: clamp(joy + .12 - fear), worry: clamp(fear + pain - joy * .4 + effort * .15) };
    for (const k in goal) V[k] = damp(V[k] || 0, goal[k], 11, dt); const D = this.face?.morphTargetDictionary, M = this.face?.morphTargetInfluences; if (D) { const shut = Math.max(lid, pain * .9, .17 * (1 - fear) * (1 - back)); for (const k of ['wide', 'open', 'smile', 'worry']) M[D[k]] = V[k]; M[D.blink] = shut; M[D.wide] *= 1 - shut; M[D.lookX] = f.gx * .75; M[D.lookY] = f.gy; }
    // the head follows the eyes, a moment later
    const B = this.bones, yaw = f.yaw.to(back * 1.95 + (look ? look[0] * .5 : f.gx * .12), dt), nod = f.nod.to((look ? -look[1] * .3 : 0) - back * .1 + (c.nod || 0), dt), tilt = f.tilt.to(c.tilt || 0, dt);
    this.keep(['chest', 'neck', 'head']); this.model.updateMatrixWorld(true); this.world(B.chest, Y, yaw * .3); this.world(B.neck, Y, yaw * .3); B.chest.updateMatrixWorld(true); this.world(B.head, Y, yaw * .4); this.root.getWorldQuaternion(q3); q3.multiply(this.turn.quaternion); const side = v2.set(1, 0, 0).applyQuaternion(q3); this.world(B.head, side, nod); this.world(B.head, v2.set(0, 0, 1).applyQuaternion(q3), tilt);
    return puff;
  }
  // Whatever is added on top of a clip is taken off again before the next frame, or it would pile up.
  keep(names) { const K = this.kept ||= new Map(); for (const n of names) if (this.bones[n] && !K.has(n)) K.set(n, this.bones[n].quaternion.clone()); }
  undo() { if (this.kept) { for (const [n, q] of this.kept) this.bones[n].quaternion.copy(q); this.kept.clear(); } }
  wag(dt, side, up) { this.keep([0, 1, 2, 3, 4, 5].map(i => 'tail' + i)); this.model.updateMatrixWorld(true); let s = side, u = up; this.tail.forEach(([a, b], i) => { const bone = this.bones['tail' + i]; if (!bone) return; s = a.to(s, dt); u = b.to(u, dt); q2.setFromEuler(new THREE.Euler(u * .55, 0, s * .8)); bone.quaternion.multiply(q2); }); }
  pose(dt) { this.undo(); this.mix.update(dt); this.wag(dt, 0, 0); } // menus

  // ---------- rigid bodies ----------
  fall(phys, v, blocks) { // v: his velocity at the moment of impact
    this.kept?.clear();
    this.act[this.cur].paused = true; this.mix.update(0); for (const k in this.rest) if (!/hips/.test(k)) this.bones[k].position.copy(this.rest[k].p); this.root.updateMatrixWorld(true);
    const d = this.doll = { phys, bodies: {}, joints: [], t: 0 }, w = phys.world;
    const next = { hips: 'spine', chest: 'neck', upperarmL: 'forearmL', upperarmR: 'forearmR', forearmL: 'handL', forearmR: 'handR', thighL: 'shinL', thighR: 'shinR', shinL: 'footL', shinR: 'footR' };
    for (const [n, half, m, par, bend] of LIMBS) {
      const b = this.bones[n]; b.getWorldPosition(v1); b.getWorldQuaternion(q1); let len = .3; if (next[n]) { this.bones[next[n]].getWorldPosition(v2); len = v2.distanceTo(v1); }
      const off = n === 'head' ? .24 : len / 2, c = v2.set(0, off, 0).applyQuaternion(q1).add(v1), body = new CANNON.Body({ mass: m, material: phys.skin, linearDamping: .08, angularDamping: .55, collisionFilterGroup: 2, collisionFilterMask: 1 });
      if (n === 'head') body.addShape(new CANNON.Sphere(.22)); else body.addShape(new CANNON.Box(new CANNON.Vec3(...half)));
      body.position.set(c.x, c.y, c.z - phys.shift); body.quaternion.set(q1.x, q1.y, q1.z, q1.w); body.velocity.set(v.x + (Math.random() - .5), v.y, v.z); body.off = off; w.addBody(body); d.bodies[n] = body;
      if (par) { const P = d.bodies[par], at = new CANNON.Vec3(v1.x, v1.y, v1.z - phys.shift), axis = new CANNON.Vec3(0, 1, 0).unit(), j = new CANNON.ConeTwistConstraint(P, body, { pivotA: P.pointToLocalFrame(at), pivotB: body.pointToLocalFrame(at), axisA: P.vectorToLocalFrame(body.vectorToWorldFrame(axis)), axisB: axis, angle: bend, twistAngle: .5, collideConnected: false }); w.addConstraint(j); d.joints.push(j); }
    }
    d.bodies.chest.angularVelocity.set(v.z < 0 ? 5 : 3, (Math.random() - .5) * 5, (Math.random() - .5) * 4); d.bodies.head.velocity.z += v.z * .15;
  }
  ragdoll(dt) {
    const d = this.doll; if (!d) return; d.t += dt; this.root.updateMatrixWorld(true);
    for (const [n] of LIMBS) {
      const b = this.bones[n], y = d.bodies[n]; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(q1).invert(); b.quaternion.copy(q1).multiply(q3.set(y.quaternion.x, y.quaternion.y, y.quaternion.z, y.quaternion.w));
      if (n === 'hips') { v1.set(0, -y.off, 0).applyQuaternion(q3).add(v2.set(y.position.x, y.position.y, y.position.z + d.phys.shift)); b.position.copy(b.parent.worldToLocal(v1)); }
      b.updateMatrixWorld(true);
    }
    return v1.set(d.bodies.chest.position.x, d.bodies.chest.position.y, d.bodies.chest.position.z + d.phys.shift);
  }
  stand() { const d = this.doll; if (!d) return; this.kept?.clear(); for (const j of d.joints) d.phys.world.removeConstraint(j); for (const n in d.bodies) d.phys.world.removeBody(d.bodies[n]); this.doll = null; for (const k in this.rest) { this.bones[k].position.copy(this.rest[k].p); this.bones[k].quaternion.copy(this.rest[k].q); } for (const n in this.act) { this.act[n].paused = false; this.act[n].stop(); } const c = this.cur; this.cur = null; this.play(c === 'Idle' ? 'Idle' : 'Run', 0); }
}

// The rigid-body world: gravity, a floor, whatever Kip crashes into, and flying wreckage. It lives in track space; shift moves it to screen space.
export class Physics {
  constructor(root) {
    this.root = root; const w = this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -22, 0) }); w.solver.iterations = 14; w.allowSleep = true; this.floorM = new CANNON.Material('floor'); this.skin = new CANNON.Material('skin'); this.junk = new CANNON.Material('junk');
    w.addContactMaterial(new CANNON.ContactMaterial(this.floorM, this.skin, { friction: .5, restitution: .22 })); w.addContactMaterial(new CANNON.ContactMaterial(this.floorM, this.junk, { friction: .4, restitution: .35 }));
    const f = this.floor = new CANNON.Body({ mass: 0, material: this.floorM, collisionFilterGroup: 1, collisionFilterMask: 7 }); f.addShape(new CANNON.Plane()); f.quaternion.setFromEuler(-Math.PI / 2, 0, 0); w.addBody(f); this.loose = []; this.fixed = [];
  }
  get shift() { return this.root.position.z; }
  wall(x, y, z, hx, hy, hz) { const b = new CANNON.Body({ mass: 0, material: this.floorM, collisionFilterGroup: 1, collisionFilterMask: 7 }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.set(x, y, z); this.world.addBody(b); this.fixed.push(b); }
  throw_(mesh, half, mass, v, spin, lift = 0, side = 0) { const b = new CANNON.Body({ mass, material: this.junk, collisionFilterGroup: 4, collisionFilterMask: 1, angularDamping: .2 }); b.addShape(new CANNON.Box(new CANNON.Vec3(...half)), new CANNON.Vec3(0, lift, 0)); b.position.copy(mesh.position); b.position.y += .15; /* clear of the ground, or friction eats the throw */ b.velocity.set(...v); b.angularVelocity.set(...spin); this.world.addBody(b); this.loose.push({ b, mesh, side, t: 3.5 }); }
  step(dt) { for (const { b, side } of this.loose) if (side && b.position.x * side < 5) b.velocity.x = side * Math.max(b.velocity.x * side, (5.4 - b.position.x * side) * 3.2); /* what the Grinder throws always ends up beside the trail: on it, it would look like something to dodge */ this.world.step(1 / 120, dt, 8); for (const l of this.loose) { l.mesh.position.copy(l.b.position); l.mesh.quaternion.copy(l.b.quaternion); l.t -= dt; if (l.t < 0) { this.world.removeBody(l.b); l.mesh.removeFromParent(); } } this.loose = this.loose.filter(l => l.t > 0); }
  clear() { this.floor.collisionFilterMask = 7; for (const b of this.fixed) this.world.removeBody(b); for (const l of this.loose) { this.world.removeBody(l.b); l.mesh.removeFromParent(); } this.fixed = []; this.loose = []; }
}
