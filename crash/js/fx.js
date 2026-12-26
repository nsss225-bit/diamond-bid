'use strict';
/* Particles (started from the shooter's) and synthesised sound: engines, metal, fire, crowd and war drums. */
/* soft tiling cloud noise: xy slope, z and w height */
function cloudTex(S = 256) {
  const r = rng(11), H = new Float32Array(S * S); for (const [f, k] of [[4, .5], [8, .27], [16, .14], [32, .07], [64, .03]]) { const G = Array.from({ length: f * f }, () => r()), e = t => t * t * t * (t * (t * 6 - 15) + 10); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S * f, v = y / S * f, i = u | 0, j = v | 0, a = e(u - i), b = e(v - j), q = (m, n) => G[(n % f) * f + m % f]; H[y * S + x] += k * lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); } }
  const d = new Uint8Array(S * S * 4), h = (x, y) => clamp((H[((y + S) % S) * S + (x + S) % S] - .5) * 1.7 + .5, 0, 1); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4; d[o] = clamp(.5 - (h(x + 2, y) - h(x - 2, y)) * 2.2, 0, 1) * 255; d[o + 1] = clamp(.5 - (h(x, y + 2) - h(x, y - 2)) * 2.2, 0, 1) * 255; d[o + 2] = d[o + 3] = h(x, y) * 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
class Particles {
  constructor(n = 700) {
    this.n = n; this.i = 0; this.L = []; const g = this.g = new THREE.InstancedBufferGeometry(), A = (a, k) => new THREE.InstancedBufferAttribute(a, k); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n * 2);
    g.setAttribute('pos', A(this.p, 3)); g.setAttribute('col', A(this.c, 4)); g.setAttribute('sz', A(this.s, 2)); for (let i = 0; i < n; i++) this.L.push({ t: 1, l: 0 });
    g.setAttribute('ag', A(this.ag = new Float32Array(n * 2), 2)); this.live = [];
    /* each puff is a ball of noise that turns, tears apart with age and is lit by the sun; fire cools from white to red */
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { h: { value: 700 }, t: { value: cloudTex() }, sv: U.sunV },
      vertexShader: 'attribute vec4 col;attribute vec3 pos;attribute vec2 sz,ag;varying vec2 P;varying vec4 c;varying vec2 g;varying float a;uniform float h;void main(){c=col;a=sz.y;g=ag;P=position.xy;vec4 v=modelViewMatrix*vec4(pos,1.);float S=max(sz.x*.5,-v.z*.6/(h*projectionMatrix[1][1]));float n=clamp(S*.9/max(-v.z,.2),0.,.6);v.xyz*=1.-n;S*=1.-n;/* drawn a little nearer, so the ground does not slice it */gl_Position=projectionMatrix*(v+vec4(P*S,0.,0.));c.a*=smoothstep(.8,4.,-v.z);}',
      fragmentShader: `varying vec2 P;varying vec4 c;varying vec2 g;varying float a;uniform sampler2D t;uniform vec3 sv;
        void main(){ vec2 p=vec2(P.x,-P.y); float d=dot(p,p); if(d>1.)discard; float an=g.y*6.283+g.x*(g.y-.5)*2.2, s=sin(an),k=cos(an); vec2 q=mat2(k,-s,s,k)*p;
          vec2 u=q*.13+g.y*vec2(3.7,7.1); vec3 n1=texture2D(t,u+g.x*.02).xyw, n2=texture2D(t,q*.34-g.y*5.3-g.x*.05).xyw; float n=n1.z*.6+n2.z*.4;
          d+=(.5-n2.z)*.55*(1.-d); float body=1.-smoothstep(.22,1.,d+(.62-n)*1.9); body*=smoothstep(g.x*.75-.35,g.x*.75+.25,n+(1.-d)*.45); float al=body*c.a*(1.-smoothstep(.45,1.,d)); if(al<.004)discard;
          vec2 b=(n1.xy*1.3+n2.xy*.9-1.1)*2.2; float cav=smoothstep(.2,.75,n); vec3 N=normalize(vec3(p.x+b.x,-p.y+b.y,sqrt(max(0.,1.-d))+.35)); float li=dot(N,sv)*.5+.5;
          vec3 smoke=c.rgb*mix(vec3(.38,.36,.42),vec3(1.45,1.3,1.1),li*li)*mix(.6,1.15,cav); vec3 fire=c.rgb*mix(vec3(1.),vec3(.55,.22,.10),smoothstep(.15,.9,g.x+(.6-n)*.8));
          gl_FragColor=vec4(mix(smoke,fire,a)*al,al*(1.-a)); }` });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false;
  }
  /* add: 1 = pure light (fire), 0 = dust */
  emit(x, y, z, vx, vy, vz, r, g, b, a, s0, s1, life, add = 0, grav = 0, drag = 2) { const q = this.L[this.i]; Object.assign(q, { x, y, z, vx, vy, vz, r, g, b, a, s0, s1, t: 0, l: life, add, grav, drag, r_: Math.random() }); this.i = (this.i + 1) % this.n; }
  update(dt, cam) {
    const L = this.live; L.length = 0; const e = cam ? cam.matrixWorldInverse.elements : null;
    for (const q of this.L) { if (q.t >= q.l) continue; q.t += dt; if (q.t >= q.l) continue; const f = Math.exp(-q.drag * dt); q.vx *= f; q.vy = q.vy * f - q.grav * dt; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.d = e ? e[2] * q.x + e[6] * q.y + e[10] * q.z : 0; L.push(q); }
    /* far ones first, so near smoke covers far smoke */
    L.sort((a, b) => a.d - b.d); L.forEach((q, i) => { const k = q.t / q.l; this.p[i * 3] = q.x; this.p[i * 3 + 1] = q.y; this.p[i * 3 + 2] = q.z; this.c[i * 4] = q.r; this.c[i * 4 + 1] = q.g; this.c[i * 4 + 2] = q.b; this.c[i * 4 + 3] = q.a * Math.pow(1 - k, .8) * Math.min(1, k * 9 + .25); this.s[i * 2] = lerp(q.s0, q.s1, Math.sqrt(k)) * (q.s1 > .3 ? 1.25 : 1); this.s[i * 2 + 1] = q.add; this.ag[i * 2] = k; this.ag[i * 2 + 1] = q.r_; });
    this.g.instanceCount = L.length; for (const a of ['pos', 'col', 'sz', 'ag']) this.g.attributes[a].needsUpdate = true;
  }
  dust(x, y, z, n = 3, s = 1, v = 1) { for (let i = 0; i < n; i++) this.emit(x + rand(-.2, .2), y + .1, z + rand(-.2, .2), rand(-1, 1) * v, rand(.3, 1.4) * v, rand(-1, 1) * v, ...(U.wood.value ? [.30, .25, .20] : [.95, .58, .32]), .42, .25 * s, 1.5 * s, rand(.6, 1.4), 0, .2); }
  hit(p, n, blood) { for (let i = 0; i < (blood ? 7 : 6); i++) blood ? this.emit(p.x, p.y, p.z, rand(-1.4, 1.4), rand(0, 1.8), rand(-1.4, 1.4), .42, .02, .01, .85, .07, .32, rand(.2, .45), 0, 5) : this.emit(p.x, p.y, p.z, n.x * rand(1, 3) + rand(-.8, .8), n.y * rand(1, 3) + rand(0, 1), n.z * rand(1, 3) + rand(-.8, .8), .85, .52, .30, .7, .08, .6, rand(.3, .8), 0, 1.5, 4); }
  boom(x, y, z) { for (let i = 0; i < 26; i++) this.emit(x, y + .5, z, rand(-7, 7), rand(0, 8), rand(-7, 7), 4.6, 1.6, .28, .8, 1, 3.6, rand(.25, .55), 1, 0, 4); for (let i = 0; i < 26; i++) this.emit(x, y + .5, z, rand(-5, 5), rand(1, 6), rand(-5, 5), .16, .11, .08, .8, 1.2, 5, rand(1.2, 2.8), 0, -.6, 2); for (let i = 0; i < 22; i++) this.emit(x, y + .3, z, rand(-12, 12), rand(3, 13), rand(-12, 12), 12, 6, 1.6, 1, .16, .05, rand(.5, 1.1), 1, 14, .5); }
}
/* Rain: a box of drops that travels with each camera. Streaks lean with the wind and with the speed of the camera. */
class Rain {
  constructor(n = 5200) {
    const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('sd', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n; this.v = new V3(); this.dry = 0;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, uniforms: { t: U.time, c: { value: new V3() }, rv: { value: new V3() }, h: { value: 700 }, k: { value: 1 }, fl: U.flash },
      vertexShader: 'attribute vec4 sd;uniform float t,h;uniform vec3 c,rv;varying vec2 q;varying float a;void main(){vec3 B=vec3(34.,20.,34.),w=vec3(3.2,-17.-sd.w*6.,2.); vec3 p=c+mod(sd.xyz*B+w*t-c,B)-B*.5; vec3 s=(w+rv)*.026; vec4 A=viewMatrix*vec4(p,1.),D=viewMatrix*vec4(p-s,1.); vec2 e=normalize(D.xy/max(-D.z,.1)-A.xy/max(-A.z,.1)+1e-5); vec4 v=mix(A,D,position.y); float wd=max(.0045+sd.w*.004,-v.z*.55/(h*projectionMatrix[1][1])); v.xy+=vec2(-e.y,e.x)*position.x*wd; q=vec2(position.x,position.y); float L=length(A.xyz); a=smoothstep(.7,2.5,L)*smoothstep(17.,9.,L)*min(1.,.0052/wd)*(.35+.65*sd.w)*step(.3,-A.z)*step(.3,-D.z); gl_Position=projectionMatrix*v;}',
      fragmentShader: 'varying vec2 q;varying float a;uniform float k,fl;void main(){float e=a*k*(1.-q.x*q.x)*smoothstep(0.,.25,q.y)*smoothstep(1.,.6,q.y)*.42;gl_FragColor=vec4(vec3(.62,.68,.74)*(1.+fl*2.)*e,e*.55);}' });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  /* called before each view is drawn; under a long rock roof it stays dry */
  aim(cam) { const u = this.m.uniforms, p = u.c.value, Q = cam.userData, t = U.time.value, dt = t - (Q.rt ?? t); p.setFromMatrixPosition(cam.matrixWorld); if (dt > .001 && dt < .12) { const v = Q.rv ||= new V3(); v.lerp(this.v.copy(Q.rp).sub(p).divideScalar(dt).clampLength(0, 60), .35); u.rv.value.copy(v); } if (dt || !Q.rp) { (Q.rp ||= new V3()).copy(p); Q.rt = t; } const c = G.race && (G.views?.find(v => v.cam === cam)?.c || G.humans[0]); let d = 0; if (c && c.r) for (const [m, l] of RACE.ROOFS) if (l > 40) d = Math.max(d, 1 - sstep(l / 2 - 5, l / 2 + 7, Math.abs(((c.r.prog - 6) % RACE.len + RACE.len) % RACE.len - m))); this.dry = d; u.k.value = 1 - d; u.h.value = G.fx.m.uniforms.h.value; }
}
const SND = {
  rainy(v) { if (!this.c) return; if (!this.rn) { const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(); this.rn = c.createGain(); this.rn.gain.value = 0; s.buffer = this.nb; s.loop = true; f.type = 'highpass'; f.frequency.value = 2600; s.connect(f); f.connect(this.rn); this.rn.connect(this.out); s.start(); } this.rn.gain.setTargetAtTime(v * (1 - (GFX.rain?.dry || 0) * .8), this.c.currentTime, .3); },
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
