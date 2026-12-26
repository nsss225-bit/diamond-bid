'use strict';
/* Particles (shared with the shooter) and synthesised sound: engines, metal, fire, crowd and war drums. */
class Particles {
  constructor(n = 700) {
    this.n = n; this.i = 0; this.L = []; const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.s, 2)); for (let i = 0; i < n; i++) this.L.push({ t: 1, l: 0 });
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { h: { value: 700 }, t: { value: SURF.rock.B } }, vertexShader: 'attribute vec4 col;attribute vec2 sz;varying vec4 c;varying float a,r;uniform float h;void main(){c=col;a=sz.y;r=position.x*3.+position.z;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(sz.x*projectionMatrix[1][1]*h/max(-v.z,.2),min(h*.9,420.));c.a*=smoothstep(.6,3.5,-v.z);if(sz.x<=0.)gl_Position=vec4(9.);}', fragmentShader: 'varying vec4 c;varying float a,r;uniform sampler2D t;void main(){vec2 p=gl_PointCoord*2.-1.;float d=dot(p,p);if(d>1.)discard;float n=texture2D(t,gl_PointCoord*.33+fract(r*.1)).w;float k=(1.-smoothstep(.1,1.,d+(.75-n)*1.1))*(1.-d*d)*c.a;gl_FragColor=vec4(c.rgb*k,k*(1.-a));}' });
    this.mesh = new THREE.Points(g, this.m); this.mesh.frustumCulled = false;
  }
  /* add: 1 = pure light (fire), 0 = dust */
  emit(x, y, z, vx, vy, vz, r, g, b, a, s0, s1, life, add = 0, grav = 0, drag = 2) { const q = this.L[this.i]; Object.assign(q, { x, y, z, vx, vy, vz, r, g, b, a, s0, s1, t: 0, l: life, add, grav, drag }); this.i = (this.i + 1) % this.n; }
  update(dt) {
    for (let i = 0; i < this.n; i++) { const q = this.L[i]; if (q.t >= q.l) { this.s[i * 2] = 0; continue; } q.t += dt; const k = q.t / q.l, f = Math.exp(-q.drag * dt); q.vx *= f; q.vy = q.vy * f - q.grav * dt; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; this.p[i * 3] = q.x; this.p[i * 3 + 1] = q.y; this.p[i * 3 + 2] = q.z; this.c[i * 4] = q.r; this.c[i * 4 + 1] = q.g; this.c[i * 4 + 2] = q.b; this.c[i * 4 + 3] = q.a * (1 - k) * Math.min(1, k * 12 + .3); this.s[i * 2] = k >= 1 ? 0 : lerp(q.s0, q.s1, Math.sqrt(k)); this.s[i * 2 + 1] = q.add; }
    for (const a of ['position', 'col', 'sz']) this.g.attributes[a].needsUpdate = true;
  }
  dust(x, y, z, n = 3, s = 1, v = 1) { for (let i = 0; i < n; i++) this.emit(x + rand(-.2, .2), y + .1, z + rand(-.2, .2), rand(-1, 1) * v, rand(.3, 1.4) * v, rand(-1, 1) * v, .95, .58, .32, .42, .25 * s, 1.5 * s, rand(.6, 1.4), 0, .2); }
  hit(p, n, blood) { for (let i = 0; i < (blood ? 7 : 6); i++) blood ? this.emit(p.x, p.y, p.z, rand(-1.4, 1.4), rand(0, 1.8), rand(-1.4, 1.4), .42, .02, .01, .85, .07, .32, rand(.2, .45), 0, 5) : this.emit(p.x, p.y, p.z, n.x * rand(1, 3) + rand(-.8, .8), n.y * rand(1, 3) + rand(0, 1), n.z * rand(1, 3) + rand(-.8, .8), .85, .52, .30, .7, .08, .6, rand(.3, .8), 0, 1.5, 4); }
  boom(x, y, z) { for (let i = 0; i < 26; i++) this.emit(x, y + .5, z, rand(-7, 7), rand(0, 8), rand(-7, 7), 9, 3.4, .7, 1, 1, 3.4, rand(.25, .55), 1, 0, 4); for (let i = 0; i < 26; i++) this.emit(x, y + .5, z, rand(-5, 5), rand(1, 6), rand(-5, 5), .16, .11, .08, .8, 1.2, 5, rand(1.2, 2.8), 0, -.6, 2); for (let i = 0; i < 22; i++) this.emit(x, y + .3, z, rand(-12, 12), rand(3, 13), rand(-12, 12), 12, 6, 1.6, 1, .16, .05, rand(.5, 1.1), 1, 14, .5); }
}
const SND = {
  on: true, v: 0, beat: 0, nextBeat: 0,
  init() {
    if (this.c) { this.c.resume?.(); return; }
    try {
      const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); this.out = c.createGain(); this.out.gain.value = this.on ? .7 : 0;
      const cp = c.createDynamicsCompressor(); this.out.connect(cp); cp.connect(c.destination);
      const b = this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const loop = (f, q, type) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.out); s.start(); return { fl, g }; };
      this.crowd = loop(620, .9, 'bandpass'); this.fire = loop(300, .5, 'lowpass'); this.skid = loop(2300, 5, 'bandpass');
      this.eng = [0, 1, 2, 3].map(() => { const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(this.out); o.start(); o2.start(); return { o, o2, f, g }; });
    } catch (e) { this.c = null; }
  },
  set(on) { this.on = on; if (this.c) this.out.gain.value = on ? .7 : 0; },
  loops(crowd, fire, skid, eng) {
    if (!this.c) return; const t = this.c.currentTime, S = (p, v, k = .1) => p.setTargetAtTime(v, t, k);
    S(this.crowd.g.gain, crowd, .3); S(this.crowd.fl.frequency, 520 + crowd * 1800, .3); S(this.fire.g.gain, fire); S(this.skid.g.gain, skid, .05);
    eng.forEach(([vol, rev, base], i) => { const e = this.eng[i]; S(e.g.gain, vol); S(e.o.frequency, base * (1 + rev * 2.4), .07); S(e.o2.frequency, base * .5 * (1 + rev * 2.4), .07); S(e.f.frequency, 240 + rev * 950); });
  },
  /* one burst of filtered noise plus an optional falling tone */
  burst({ f = 1200, f2 = 200, d = .2, g = .5, type = 'lowpass', tone = 0, tg = .5, pan = 0, q = .7 }) {
    const c = this.c; if (!c || !this.on || this.v > 26) return; this.v++; setTimeout(() => this.v--, d * 1000);
    const t = c.currentTime, s = c.createBufferSource(), fl = c.createBiquadFilter(), gn = c.createGain(), P = c.createStereoPanner ? c.createStereoPanner() : null, out = P || this.out;
    if (P) { P.pan.value = clamp(pan, -1, 1); P.connect(this.out); }
    s.buffer = this.nb; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t + d); gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(fl); fl.connect(gn); gn.connect(out); s.start(t, Math.random()); s.stop(t + d);
    if (tone) { const o = c.createOscillator(), h = c.createGain(); o.frequency.setValueAtTime(tone, t); o.frequency.exponentialRampToValueAtTime(tone * .3, t + d * .7); h.gain.setValueAtTime(g * tg, t); h.gain.exponentialRampToValueAtTime(.0008, t + d * .8); o.connect(h); h.connect(out); o.start(t); o.stop(t + d); }
  },
  tone(f, d = .09, g = .18, type = 'triangle') { const c = this.c; if (!c || !this.on) return; const o = c.createOscillator(), h = c.createGain(), t = c.currentTime; o.type = type; o.frequency.value = f; h.gain.setValueAtTime(g, t); h.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(h); h.connect(this.out); o.start(t); o.stop(t + d); },
  crash(p, x, z, cam) {
    const d = Math.hypot(cam.position.x - x, cam.position.z - z, cam.position.y), a = clamp(p, .1, 1) / (1 + d * d / 2500), r = new V3(1, 0, 0).applyQuaternion(cam.quaternion), pan = ((x - cam.position.x) * r.x + (z - cam.position.z) * r.z) / (d + 4);
    this.burst({ f: 5200, f2: 260, d: .18 + p * .4, g: a * .9, tone: 120, tg: 1, pan }); for (const f of [410, 733, 1170, 1890]) if (Math.random() < .3 + p) this.tone(f * rand(.85, 1.15), .12 + p * .5, a * .10, 'square');
  },
  boom(a = 1) { this.burst({ f: 1600, f2: 60, d: 1.3, g: a, tone: 85, tg: 1 }); },
  drums(on, fast) { const c = this.c; if (!c || !on) { this.nextBeat = 0; return; } if (c.currentTime < this.nextBeat) return; this.nextBeat = c.currentTime + (fast ? .15 : .19); const k = 'X..xX.x.X..xXxxx'[this.beat++ % 16]; if (k === 'X') this.burst({ f: 260, f2: 50, d: .32, g: .42, tone: 82, tg: 1.2 }); else if (k === 'x') this.burst({ f: 900, f2: 160, d: .12, g: .17, tone: 170, tg: .6 }); },
};
