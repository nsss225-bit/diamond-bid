/* Particles, tracers, flashes and every sound (all synthesised). */
import { THREE, V3, G, clamp, lerp, rand, pick, v3 } from './core.js';
import { U } from './gfx.js';
import { heightAt } from './world.js';

class Puffs {
  constructor(scene, n, add) {
    this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => ({ life: 0 })); const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.siz = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('siz', new THREE.BufferAttribute(this.siz, 2));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { h: { value: 800 }, th: U.thermal }, vertexShader: 'attribute vec4 color;attribute vec2 siz;varying vec4 vC;varying float vR;uniform float h;void main(){vC=color;vR=siz.y;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(siz.x*h*projectionMatrix[1][1]/max(-p.z,.05),0.,900.);}',
      fragmentShader: `varying vec4 vC;varying float vR;uniform float th;float h2(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=gl_PointCoord-.5; float r=length(p)*2.; ${add ? 'float a=pow(max(0.,1.-r),2.);' : 'vec2 q=p*mat2(cos(vR),-sin(vR),sin(vR),cos(vR)); float a=smoothstep(1.,.15,r+(n(q*5.+vR*9.)*.6+n(q*11.)*.3)-.45);'} if(vC.a*a<.004)discard; gl_FragColor=vec4(vC.rgb${add ? '*a*vC.a' : ''},${add ? '1.' : 'a*vC.a'}); if(th>.5)gl_FragColor.rgb*=${add ? '.5' : '.35'}; }` });
    this.o = new THREE.Points(g, m); this.o.frustumCulled = false; this.o.renderOrder = add ? 9 : 7; scene.add(this.o);
  }
  add(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a = 1, grav = 0, drag = 1) { const p = this.p[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx, vy, vz, life, max: life, s0, s1, r, g, b, a, grav, drag, rot: rand(6.3), w: rand(-.6, .6) }); }
  step(dt) {
    let k = 0; for (const p of this.p) { if (p.life <= 0) continue; p.life -= dt; const f = Math.exp(-p.drag * dt); p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.grav > 3 && p.y < heightAt(p.x, p.z) + .02) { p.y = heightAt(p.x, p.z) + .02; p.vy *= -.3; p.vx *= .5; p.vz *= .5; }
      const t = 1 - p.life / p.max; this.pos[k * 3] = p.x; this.pos[k * 3 + 1] = p.y; this.pos[k * 3 + 2] = p.z; this.col[k * 4] = p.r; this.col[k * 4 + 1] = p.g; this.col[k * 4 + 2] = p.b; this.col[k * 4 + 3] = p.a * Math.min(1, t * 12) * (1 - t) * (1 - t * .3); this.siz[k * 2] = lerp(p.s0, p.s1, Math.sqrt(t)); this.siz[k * 2 + 1] = p.rot += p.w * dt; k++; }
    this.g.setDrawRange(0, k); for (const a of ['position', 'color', 'siz']) this.g.attributes[a].needsUpdate = true;
  }
}
export const FX = {
  init(scene) {
    this.smoke = new Puffs(scene, 420, false); this.glow = new Puffs(scene, 520, true); this.light = new THREE.PointLight(0xffa050, 0, 40, 1.6); scene.add(this.light); this.lt = 0; this.lk = 1;
    this.tr = []; const tm = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 2.6, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); const g = new THREE.BoxGeometry(.035, .035, 1); for (let i = 0; i < 40; i++) { const m = new THREE.Mesh(g, tm); m.visible = false; m.frustumCulled = false; scene.add(m); this.tr.push({ m, t: 0 }); }
    this.motes = Array.from({ length: 60 }, () => ({ t: rand(5) })); this.shake = 0;
  },
  flash(p, k, col = 0xffa050, t = .08) { this.light.position.copy(p); this.light.color.set(col); this.lk = k; this.lt = this.lm = t; },
  tracer(a, b, sp = 260) { const t = this.tr.find(t => t.t <= 0); if (!t) return; t.a = a.clone(); t.d = b.clone().sub(a); t.l = t.d.length(); t.d.normalize(); t.t = t.max = t.l / sp; t.sp = sp; t.m.visible = true; t.m.quaternion.setFromUnitVectors(v3(0, 0, 1), t.d); },
  spark(p, n, k = 10, v = 5, col = [1, .55, .2]) { for (let i = 0; i < k; i++) this.glow.add(p.x, p.y, p.z, n.x * v * rand(.3, 1) + rand(-v, v) * .5, n.y * v * rand(.3, 1) + rand(0, v) * .6, n.z * v * rand(.3, 1) + rand(-v, v) * .5, rand(.15, .6), .05, .01, col[0] * 9, col[1] * 9, col[2] * 9, 1, 11, .6); },
  dust(p, n, c = [.2, .17, .13], k = 7, s = 1) { for (let i = 0; i < k; i++) this.smoke.add(p.x, p.y, p.z, n.x * rand(1, 3) * s + rand(-.7, .7), n.y * rand(1, 3) * s + rand(.1, 1), n.z * rand(1, 3) * s + rand(-.7, .7), rand(.6, 1.6), .12 * s, rand(.6, 1.3) * s, c[0], c[1], c[2], .55, .3, 2.6); },
  impact(p, n, k) {
    if (k === 'metal' || k === 'lamp') { this.spark(p, n, 14, 6); this.dust(p, n, [.12, .12, .12], 3, .6); } else if (k === 'water') { for (let i = 0; i < 12; i++) this.smoke.add(p.x, p.y, p.z, rand(-.8, .8), rand(2, 5), rand(-.8, .8), rand(.4, .9), .08, .4, .4, .46, .5, .5, 9, 1); }
    else if (k === 'glass') { for (let i = 0; i < 34; i++) this.glow.add(p.x + rand(-.6, .6), p.y + rand(-.7, .7), p.z + rand(-.6, .6), n.x * rand(-2, 2) + rand(-1, 1), rand(-1, 1.5), n.z * rand(-2, 2) + rand(-1, 1), rand(.5, 1.1), .05, .03, .7, 1, 1.1, 1, 9, .4); }
    else if (k === 'dirt') this.dust(p, n, [.13, .1, .07], 9, 1); else if (k === 'wood' || k === 'tree') { this.dust(p, n, [.2, .14, .09], 5, .7); this.spark(p, n, 4, 3, [.5, .3, .15]); } else { this.dust(p, n, [.3, .3, .3], 8, .9); this.spark(p, n, 5, 4); }
  },
  blood(p, dir, k = 1) { for (let i = 0; i < 16 * k; i++) this.smoke.add(p.x, p.y, p.z, dir.x * rand(1, 6) + rand(-.8, .8), dir.y * 4 + rand(-.4, 1.6), dir.z * rand(1, 6) + rand(-.8, .8), rand(.3, .8), .05, rand(.15, .5), .16, .008, .006, .8, 5, 2); },
  boom(p, s = 1) {
    this.flash(p, 900 * s, 0xff8a3a, .5); this.shake = Math.max(this.shake, clamp(1.2 - p.distanceTo(G.cam.position) / 90) * s);
    for (let i = 0; i < 34; i++) { const a = v3(rand(-1, 1), rand(-.1, 1.2), rand(-1, 1)).normalize(), v = rand(2, 11) * s; this.glow.add(p.x + a.x * .5, p.y + a.y * .5, p.z + a.z * .5, a.x * v, a.y * v, a.z * v, rand(.35, .9), 1.4 * s, 4.2 * s, 5, 1.7, .4, .8, -1, 3); }
    for (let i = 0; i < 40; i++) { const a = v3(rand(-1, 1), rand(0, 1.3), rand(-1, 1)).normalize(), v = rand(1, 7) * s; this.smoke.add(p.x, p.y, p.z, a.x * v, a.y * v + 1, a.z * v, rand(1.8, 5), 1.2 * s, rand(4, 7) * s, .035, .033, .034, .75, -.5, 1.5); } this.spark(p, v3(0, 1, 0), 60, 14);
  },
  emp(p, r) { for (let i = 0; i < 60; i++) { const a = i / 60 * 6.283; this.glow.add(p.x, p.y, p.z, Math.cos(a) * r, rand(-.4, .4), Math.sin(a) * r, .6, .4, .1, .5, 3, 2.5, 1, 0, 1.4); } },
  step(dt, cam) {
    this.smoke.step(dt); this.glow.step(dt); this.lt -= dt; this.light.intensity = this.lt > 0 ? this.lk * this.lt / this.lm : 0; this.shake = Math.max(0, this.shake - dt * 1.4);
    for (const t of this.tr) if (t.t > 0) { t.t -= dt; const q = (1 - Math.max(0, t.t) / t.max) * t.l; t.m.position.copy(t.a).addScaledVector(t.d, q); t.m.scale.z = Math.min(7, t.sp * .02 + 1); if (t.t <= 0) t.m.visible = false; }
    /* drifting embers and pollen */
    for (const m of this.motes) if ((m.t -= dt) < 0) { m.t = rand(2, 6); const p = cam.position; this.glow.add(p.x + rand(-14, 14), p.y + rand(-3, 5), p.z + rand(-14, 14), rand(-.3, .5), rand(-.1, .2), rand(-.3, .3), m.t, .025, .025, 1.1, .7, .35, .9, 0, 0); }
  },
};

/* ---------- sound ---------- */
let A, out, sfx, mus, wet, nb; const f0 = 'exponentialRampToValueAtTime';
export const Snd = {
  start() {
    if (A) { A.resume(); return; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; try { A = new AC(); } catch { return; }
    out = A.createDynamicsCompressor(); out.threshold.value = -14; out.connect(A.destination); sfx = A.createGain(); sfx.connect(out); mus = A.createGain(); mus.connect(out);
    nb = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = A.createBuffer(2, A.sampleRate * 2.6, A.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) { const t = i / q.length; q[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.2) * (t > .1 && Math.random() < .002 ? 3 : 1); } } const cv = A.createConvolver(); cv.buffer = ir; wet = A.createGain(); wet.gain.value = .5; wet.connect(cv); cv.connect(sfx); this.vol(); this.bed(); this.music();
  },
  vol() { if (A) { sfx.gain.value = G.set.vol; mus.gain.value = G.set.music * .5; } },
  /* where: position in the world, or nothing for the player's own sounds */
  ch(where, g = 1, rev = .25, range = 60) { const v = A.createGain(); let gain = g, lp = null; if (where) { const c = G.cam, dx = where.x - c.position.x, dy = where.y - c.position.y, dz = where.z - c.position.z, L = Math.hypot(dx, dy, dz); gain *= 1 / (1 + (L / (range * .28)) ** 1.7); if (gain < .002) return null; const p = A.createStereoPanner ? A.createStereoPanner() : null; const e = c.matrixWorld.elements; if (p) { p.pan.value = clamp((dx * e[0] + dy * e[1] + dz * e[2]) / (L + 1), -1, 1) * .8; v.connect(p); p.connect(sfx); } else v.connect(sfx); rev += L / 200; } else v.connect(sfx); v.gain.value = gain; const w = A.createGain(); w.gain.value = rev; v.connect(w); w.connect(wet); return v; },
  noise(o, t, dur, g, type, f1, f2, q = .8) { const s = A.createBufferSource(); s.buffer = nb; s.loop = true; const f = A.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f1, t); f.frequency[f0](Math.max(20, f2), t + dur); const v = A.createGain(); v.gain.setValueAtTime(g, t); v.gain[f0](.0008, t + dur); s.connect(f); f.connect(v); v.connect(o); s.start(t, Math.random()); s.stop(t + dur + .02); },
  tone(o, t, dur, g, type, f1, f2 = f1, atk = .003) { const s = A.createOscillator(), v = A.createGain(); s.type = type; s.frequency.setValueAtTime(f1, t); s.frequency[f0](Math.max(10, f2), t + dur); v.gain.setValueAtTime(.0008, t); v.gain[f0](g, t + atk); v.gain[f0](.0008, t + dur); s.connect(v); v.connect(o); s.start(t); s.stop(t + dur + .02); },
  play(n, where, k = 1) {
    if (!A || A.state !== 'running') return; const t = A.currentTime + .003, R = { boom: 260, shot: 170, alarm: 200, glass: 70, crash: 140, snipe: 220, zap: 40, rock: 45 }[n] || 38, o = this.ch(where, k, { boom: .8, shot: .5, sniper: .55, crash: .7 }[n] || .22, R); if (!o) return; const N = (...a) => this.noise(o, ...a), T = (...a) => this.tone(o, ...a);
    switch (n) {
      case 'sniper': N(t, .16, .9, 'bandpass', 1500, 260, .6); N(t, .05, .55, 'highpass', 5200, 3000); T(t, .2, .95, 'sine', 150, 38); N(t + .02, .5, .16, 'lowpass', 900, 120); T(t, .035, .3, 'square', 900, 200); break;
      case 'bolt': N(t, .035, .4, 'bandpass', 2600, 1800, 3); T(t, .03, .12, 'square', 420, 300); N(t + .13, .05, .32, 'bandpass', 1500, 2200, 3); N(t + .30, .05, .36, 'bandpass', 2100, 1500, 3); N(t + .42, .04, .5, 'bandpass', 3200, 1500, 4); T(t + .42, .04, .14, 'square', 300, 180); break;
      case 'mag': N(t, .05, .4, 'bandpass', 1400, 900, 3); N(t + .12, .18, .1, 'bandpass', 900, 700, 1); break; case 'magin': N(t, .05, .55, 'bandpass', 1100, 700, 3); T(t, .06, .25, 'square', 180, 90); N(t + .09, .04, .4, 'bandpass', 2400, 1600, 4); break;
      case 'dry': N(t, .03, .35, 'bandpass', 3000, 2200, 5); break; case 'zoom': N(t, .02, .1, 'bandpass', 3600, 3000, 6); break;
      case 'shot': N(t, .11, .8, 'bandpass', 1900, 500, .5); T(t, .09, .7, 'sawtooth', 210, 50); N(t + .03, .45, .22, 'lowpass', 1400, 160); break;
      case 'snipe': N(t, .22, 1, 'lowpass', 5200, 300); T(t, .3, .9, 'sawtooth', 320, 34); N(t + .05, 1.1, .3, 'lowpass', 900, 80); break; case 'charge': T(t, 1.2, .1, 'sine', 700, 2600, .3); break;
      case 'whiz': N(t, .13, .5, 'bandpass', 4200, 900, 5); break; case 'flesh': N(t, .09, .6, 'lowpass', 900, 200); T(t, .08, .4, 'sine', 170, 60); break; case 'headshot': N(t, .06, .7, 'highpass', 2600, 1800); T(t, .12, .5, 'triangle', 900, 260); N(t + .01, .12, .5, 'lowpass', 700, 150); break;
      case 'metal': T(t, .32, .24, 'triangle', rand(1500, 2300), 900); N(t, .05, .4, 'highpass', 3500, 2500); break; case 'concrete': case 'rock': N(t, .09, .55, 'bandpass', 1700, 500, 1); if (n === 'rock') { T(t, .05, .25, 'triangle', 800, 300); N(t + .14, .05, .25, 'bandpass', 1900, 900, 2); } break; case 'dirt': N(t, .12, .5, 'lowpass', 800, 160); break; case 'wood': N(t, .07, .45, 'bandpass', 700, 300, 2); T(t, .06, .3, 'triangle', 260, 120); break; case 'water': N(t, .3, .4, 'bandpass', 900, 2200, 1); break;
      case 'glass': for (let i = 0; i < 9; i++) T(t + rand(.3), rand(.06, .3), .13, 'triangle', rand(2500, 7000), rand(2000, 6000)); N(t, .22, .55, 'highpass', 4200, 6000); break;
      case 'boom': N(t, 1.5, 1.4, 'lowpass', 2400, 50); T(t, .9, 1.2, 'sine', 95, 22); N(t, .08, .9, 'highpass', 1500, 700); break; case 'crash': N(t, .6, 1, 'lowpass', 1800, 90); T(t, .7, .6, 'sawtooth', 120, 30); for (let i = 0; i < 6; i++) T(t + rand(.4), .3, .14, 'triangle', rand(300, 1100), 200); break;
      case 'step': N(t, .07, .22, 'lowpass', 420, 130); break; case 'stepG': N(t, .1, .13, 'bandpass', 2400, 1300, .7); N(t, .06, .16, 'lowpass', 380, 120); break; case 'stepM': N(t, .05, .2, 'bandpass', 1300, 600, 2); T(t, .07, .06, 'triangle', 420, 300); break; case 'stepW': N(t, .22, .22, 'bandpass', 700, 1700, 1); break;
      case 'land': N(t, .14, .5, 'lowpass', 500, 90); break; case 'throw': N(t, .16, .16, 'bandpass', 700, 1700, 1.5); break;
      case 'cloak': T(t, .9, .22, 'sine', 180, 1500, .05); T(t, .9, .12, 'sawtooth', 90, 760, .05); N(t, .9, .14, 'bandpass', 500, 5000, 3); break; case 'uncloak': T(t, .6, .2, 'sine', 1300, 120); N(t, .5, .14, 'bandpass', 4000, 400, 3); break; case 'ready': T(t, .1, .14, 'sine', 880); T(t + .1, .22, .14, 'sine', 1320); break;
      case 'zap': for (let i = 0; i < 6; i++) { T(t + i * .035, .05, .34, 'sawtooth', rand(90, 900), rand(60, 300)); N(t + i * .04, .04, .4, 'highpass', 3000, 5000); } T(t, .3, .5, 'sine', 90, 40); break; case 'hack': for (let i = 0; i < 5; i++) T(t + i * .07, .05, .1, 'square', 600 + i * 190); break; case 'power': T(t, 1.6, .4, 'sawtooth', 130, 18); N(t, .2, .4, 'bandpass', 2000, 300, 1); break;
      case 'sus': T(t, .3, .16, 'triangle', 330, 340, .02); T(t + .12, .4, .16, 'triangle', 466, 470, .02); break; case 'spot': T(t, .5, .32, 'sawtooth', 196, 190, .01); T(t, .5, .24, 'sawtooth', 277, 272, .01); T(t, .4, .3, 'sine', 65, 50); break; case 'radio': N(t, .05, .14, 'bandpass', 2100, 2100, 4); T(t + .04, .05, .05, 'square', 1250); break; case 'tick': T(t, .04, .16, 'square', 1700, 1500); break; case 'ui': T(t, .06, .09, 'triangle', 620, 760); break;
      case 'alarm': for (let i = 0; i < 2; i++) { T(t + i * .55, .5, .3, 'sawtooth', 480, 760, .03); T(t + i * .55, .5, .2, 'square', 240, 380, .03); } break; case 'car': for (let i = 0; i < 2; i++) T(t + i * .3, .2, .3, 'square', i ? 620 : 880, i ? 620 : 880, .01); break;
      case 'bird': for (let i = 0; i < 9; i++) { T(t + rand(1.2), .08, .1, 'triangle', rand(1800, 3000), rand(1200, 2200)); N(t + i * .09, .07, .13, 'bandpass', 900, 600, 1); } break; case 'hurt': N(t, .14, .55, 'lowpass', 700, 120); T(t, .16, .4, 'sine', 130, 55); break; case 'heart': T(t, .12, .5, 'sine', 62, 40); T(t + .2, .12, .36, 'sine', 56, 38); break; case 'kill': T(t, .06, .16, 'triangle', 1200, 1100); T(t + .06, .12, .16, 'triangle', 1800, 1700); break;
      case 'voice': { const b = rand(95, 150), n2 = 2 + Math.random() * 3 | 0; for (let i = 0; i < n2; i++) { const s = A.createOscillator(), f = A.createBiquadFilter(), v = A.createGain(), q = t + i * .15; s.type = 'sawtooth'; s.frequency.setValueAtTime(b * rand(.9, 1.25), q); s.frequency[f0](b * rand(.75, 1), q + .13); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(rand(450, 900), q); f.frequency[f0](rand(700, 1700), q + .12); v.gain.setValueAtTime(.001, q); v.gain[f0](.6, q + .03); v.gain[f0](.001, q + .14); s.connect(f); f.connect(v); v.connect(o); s.start(q); s.stop(q + .16); } N(t, n2 * .15, .05, 'bandpass', 2000, 2000, 2); break; }
      case 'win': [220, 277, 330, 440, 554, 660].forEach((f, i) => T(t + i * .16, 2.6, .16, 'triangle', f, f, .05)); break; case 'lose': [196, 185, 147, 98].forEach((f, i) => T(t + i * .3, 1.6, .22, 'sawtooth', f, f * .98, .04)); break;
    }
  },
  /* wind and night insects */
  bed() { const s = A.createBufferSource(); s.buffer = nb; s.loop = true; const f = A.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = .5; const g = A.createGain(); g.gain.value = .07; const l = A.createOscillator(), lg = A.createGain(); l.frequency.value = .09; lg.gain.value = .035; l.connect(lg); lg.connect(g.gain); s.connect(f); f.connect(g); g.connect(sfx); s.start(); l.start(); const c = A.createOscillator(), cg = A.createGain(), m = A.createOscillator(), mg = A.createGain(); c.frequency.value = 4300; cg.gain.value = .0025; m.type = 'square'; m.frequency.value = 17; mg.gain.value = .0025; m.connect(mg); mg.connect(cg.gain); c.connect(cg); cg.connect(sfx); c.start(); m.start(); },
  /* a drone that tightens as the base wakes up */
  music() {
    this.layers = []; const L = (freqs, type, cut) => { const g = A.createGain(); g.gain.value = 0; const f = A.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.connect(g); g.connect(mus); const w = A.createGain(); w.gain.value = .4; g.connect(w); w.connect(wet); for (const q of freqs) for (const d of [-4, 5]) { const o = A.createOscillator(); o.type = type; o.frequency.value = q; o.detune.value = d; o.connect(f); o.start(); } this.layers.push(g); return f; };
    this.f1 = L([55, 82.4, 110], 'sawtooth', 240); L([130.8, 164.8, 246.9], 'triangle', 900); L([58.3, 61.7, 116.5], 'sawtooth', 700); this.beat = 0; this.step = 0;
    setInterval(() => { if (!A || A.state !== 'running') return; const on = G.state === 'play' || G.state === 'intro' || G.state === 'menu', a = G.tension || 0, t = A.currentTime, S = (g, v) => g.gain.setTargetAtTime(v, t, 1.2); S(this.layers[0], on ? .12 + a * .06 : 0); S(this.layers[1], on && a < .6 ? .05 : .01); S(this.layers[2], on ? a * .16 : 0); this.f1.frequency.setTargetAtTime(220 + a * 700, t, 1);
      if (!on) return; const bpm = a > .7 ? 138 : a > .3 ? 104 : 76, q = 30 / bpm; while (this.beat < t + .3) { if (this.beat < t) this.beat = t + .02; const s = this.step++ % 16; if (a > .3 && (s % 4 === 0 || (a > .7 && s % 4 === 3))) this.tone(mus, this.beat, .22, .8 * a, 'sine', 92, 34); if (a > .7) { this.noise(mus, this.beat, .04, s % 2 ? .1 : .18, 'highpass', 7000, 8000); if (s % 8 === 4) this.noise(mus, this.beat, .16, .4, 'bandpass', 1600, 700); this.tone(mus, this.beat, .12, .16, 'sawtooth', [55, 55, 65.4, 55, 55, 73.4, 55, 51.9][s >> 1], 50); } else if (a > .3) this.tone(mus, this.beat, .1, .09, 'triangle', [220, 233, 220, 174.6][s >> 2] * (s % 2 ? 2 : 1), 200); else if (s % 16 === 0 && Math.random() < .5) this.tone(mus, this.beat, 3.5, .1, 'sine', pick([220, 246.9, 329.6, 164.8]), 218, .8); this.beat += q; } }, 120);
  },
};
