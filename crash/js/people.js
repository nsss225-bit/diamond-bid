'use strict';
/* People: real bodies from people-model.js, moved by skeletons. Every pose is worked out once at start-up and kept in a
   small picture; the graphics card reads it, so hundreds of people can each do their own thing. */
const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'clavL', 'uarmL', 'farmL', 'handL', 'thighL', 'shinL', 'footL', 'clavR', 'uarmR', 'farmR', 'handR', 'thighR', 'shinR', 'footR'];
const BUP = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 0, 9, 10, 2, 12, 13, 14, 0, 16, 17];
/* what a person can be doing. x: +left of the body, y up, z forward; t runs 0..1 over one loop of `d` seconds */
const CLIPS = (() => {
  const S = (t, n = 1, o = 0) => Math.sin((t * n + o) * 6.2832), hang = (s, t) => ({ u: [s * .16, -1, .02 + S(t, 1, .1) * .03], f: [s * .08, -1, .22] });
  return [
    { d: 6.0, f: t => ({ x: S(t) * .025, sp: [.02, S(t) * .06, 0], hd: [.05, S(t, 1, .2) * .55, 0], L: hang(1, t), R: hang(-1, t) }) }, /* stands and looks about */
    { d: 7.0, f: t => ({ x: .03 + S(t) * .012, sp: [.03, S(t) * .05, .03], hd: [.02, S(t, 1, .3) * .4, 0], L: { u: [.75, -.72, -.16], f: [-.62, -.52, .55] }, R: { u: [-.75, -.72, -.16], f: [.62, -.52, .55] } }) }, /* hands on hips */
    { d: 5.0, f: t => ({ x: S(t) * .015, sp: [-.02, S(t) * .10, 0], hd: [0, S(t) * .12, 0], L: { u: [.22, -.62, .72], f: [-.42, .62, .62] }, R: { u: [-.22, -.62, .72], f: [.42, .62, .62] } }) }, /* films with a phone */
    { d: 6.5, f: t => ({ sit: 1, x: S(t) * .01, sp: [.22 + S(t, 1, .4) * .03, S(t) * .07, 0], hd: [-.1, S(t, 1, .2) * .5, 0], L: { u: [.24, -.80, .50], f: [-.25, -.25, .92] }, R: { u: [-.24, -.80, .50], f: [.25, -.25, .92] } }) }, /* sits, arms on knees */
    { d: 1.4, f: t => { const j = Math.max(0, S(t, 2)); return { x: 0, y: j * .10 - .05 * (1 - j), sp: [-.05, S(t) * .06, 0], hd: [-.18, 0, 0], L: { u: [.42, .86 + j * .1, .18], f: [.08 + S(t, 2) * .16, 1, .10] }, R: { u: [-.42, .86 + j * .1, .18], f: [-.08 + S(t, 2) * .16, 1, .10] } }; } }, /* both arms up, jumping */
    { d: 1.5, f: t => ({ x: S(t) * .03, y: -.01, sp: [-.03, .12, S(t) * .05], hd: [-.06, -.1, 0], L: hang(1, t), R: { u: [-.62, .74, .20], f: [-.05 + S(t, 2) * .55, 1, .12] } }) }, /* waves */
    { d: 1.2, f: t => { const k = .5 + .5 * S(t, 3); return { x: S(t) * .02, y: -.01, sp: [.04, S(t) * .05, 0], hd: [0, 0, 0], L: { u: [.34, -.70, .55], f: [-.10 - k * .52, .42, .75] }, R: { u: [-.34, -.70, .55], f: [.10 + k * .52, .42, .75] } }; } }, /* claps */
    { d: 1.1, f: t => { const k = Math.max(0, S(t)); return { x: 0, y: k * .03 - .02, sp: [-.02, -.2 + k * .15, 0], hd: [-.08, .1, 0], L: { u: [.45, -.75, -.05], f: [.10, -.55, .8] }, R: { u: [-.32, .30 + k * .65, .42], f: [.02, 1, .12 + (1 - k) * .3] } }; } }, /* pumps a fist */
  ];
})();
const PFR = 24, PSTR = PFR + 1; /* frames per loop, plus the first one again */
const PPL = {
  mats: [], deps: [], geo: [],
  async load() {
    const D = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), H = CLIPS.length * PSTR, W = BONES.length * 3, tl = new THREE.TextureLoader(), any = Math.min(8, GFX.r.capabilities.getMaxAnisotropy());
    await Promise.all(PEOPLE.map(async (P, i) => {
      this.geo[i] = P.l.map(L => { const g = new THREE.BufferGeometry(), p = D(L.p, Int16Array), q = new Float32Array(p.length); for (let k = 0; k < p.length; k++) q[k] = p[k] / 32767 * 2.2; g.setAttribute('position', new THREE.BufferAttribute(q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(D(L.n, Int8Array), 3, true)); g.setAttribute('uv', new THREE.BufferAttribute(D(L.u, Uint16Array), 2, true)); g.setAttribute('bI', new THREE.BufferAttribute(D(L.b, Uint8Array), 4)); g.setAttribute('bW', new THREE.BufferAttribute(D(L.w, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(D(L.i, Uint16Array), 1)); return g; });
      const baked = this.bake(P.j); this.phone(this.geo[i][0]);
      const t = new THREE.DataTexture(baked, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
      const map = await tl.loadAsync(`models/p${i}.webp`); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = any;
      const m = new THREE.MeshStandardMaterial({ map, roughness: .86, side: THREE.DoubleSide }), d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); for (const q of [m, d]) { q.onBeforeCompile = s => this.skin(s, t, P.t, q === m); q.customProgramCacheKey = () => 'people' + (q === m); } MATS.push(m); this.mats[i] = m; this.deps[i] = d;
    }));
  },
  skin(s, tex, top, main) {
    s.uniforms.pT = { value: tex }; s.uniforms.uT = U.time; s.uniforms.uX = ARENA.excite; s.uniforms.pS = { value: top };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 bI,bW,aP; uniform highp sampler2D pT; uniform float uT,uX; varying vec2 pU; varying float pH;
      const float DU[${CLIPS.length}]=float[](${CLIPS.map(c => c.d.toFixed(2)).join(',')});
      mat4 pose(float c,float ph){ float f=fract(uT/DU[int(c)]*(.88+ph*.24)+ph*7.3)*${PFR}.; float y=(c*${PSTR}.+f+.5)/${CLIPS.length * PSTR}.; mat4 M=mat4(0.);
        for(int i=0;i<4;i++){ if(bW[i]<.01)continue; float x=bI[i]*3.; vec4 a=texture2D(pT,vec2((x+.5)/${BONES.length * 3}.,y)),b=texture2D(pT,vec2((x+1.5)/${BONES.length * 3}.,y)),d=texture2D(pT,vec2((x+2.5)/${BONES.length * 3}.,y)); M+=transpose(mat4(a,b,d,vec4(0.,0.,0.,1.)))*bW[i]; } return M; }`)
      .replace('#include <beginnormal_vertex>', `float ex=clamp(max(aP.w,(uX*1.25-aP.z)*3.),0.,1.); ex=ex*ex*(3.-2.*ex); mat4 pM=ex<.01?pose(aP.x,aP.z):ex>.99?pose(aP.y,aP.z):pose(aP.x,aP.z)*(1.-ex)+pose(aP.y,aP.z)*ex;
        vec3 objectNormal=mat3(pM)*normal;`)
      .replace('#include <begin_vertex>', `${main ? '' : `float ex=clamp(max(aP.w,(uX*1.25-aP.z)*3.),0.,1.); ex=ex*ex*(3.-2.*ex); mat4 pM=ex<.5?pose(aP.x,aP.z):pose(aP.y,aP.z);`} vec3 transformed=(pM*vec4(position,1.)).xyz; if(bI.w>90.&&(aP.x!=2.||aP.w>.35))transformed=vec3(0.); pU=uv; pH=position.y;`);
    if (main) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 pU; varying float pH; uniform float pS;')
      /* the shirt takes this person's own colour; dust climbs up from the shoes */
      .replace('#include <color_fragment>', `float sh_=(pU.x<.499&&pU.y<pS)?1.:0.;
        #ifdef USE_COLOR
        diffuseColor.rgb*=mix(vec3(1.),vColor*2.1,sh_);
        #endif
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.27,.16)*(.55+.45*dot(diffuseColor.rgb,vec3(1.))),smoothstep(.75,.0,pH)*.55+.06);`).replace('varying vec3 vColor', 'varying vec3 vColor');
  },
  /* a phone between the hands of whoever is filming; it stays hidden for everyone else */
  phone(g) {
    const b = new THREE.BoxGeometry(.155, .075, .010), n = b.attributes.position.count, h = this.hold, o = g.attributes.position.count, j = (a, T, k, f, norm) => { const A = new T((o + n) * k); A.set(g.attributes[a].array); for (let i = 0; i < n; i++) for (let e = 0; e < k; e++) A[(o + i) * k + e] = f(i, e); g.setAttribute(a, new THREE.BufferAttribute(A, k, norm)); };
    j('position', Float32Array, 3, (i, e) => b.attributes.position.array[i * 3 + e] + h.getComponent(e)); j('normal', Int8Array, 3, (i, e) => b.attributes.normal.array[i * 3 + e] * 127, true); j('uv', Uint16Array, 2, (i, e) => (e ? .92 : .1) * 65535, true); j('bI', Uint8Array, 4, (i, e) => e === 3 ? 99 : 2); j('bW', Uint8Array, 4, (i, e) => e ? 0 : 255, true);
    const I = new Uint16Array(g.index.count + b.index.count); I.set(g.index.array); b.index.array.forEach((v, i) => { I[g.index.count + i] = v + o; }); g.setIndex(new THREE.BufferAttribute(I, 1));
  },
  /* one 3x4 matrix for each bone, frame and clip */
  bake(J0) {
    const J = J0.map(a => new V3(...a)), n = BONES.length, N = CLIPS.length * PSTR, out = new Uint16Array(n * 3 * N * 4), h = THREE.DataUtils.toHalfFloat, R = BONES.map(() => new Q4()), P = BONES.map(() => new V3()), q = new Q4(), v = new V3(), E = new THREE.Euler(), M = new M4();
    const sub = (a, b) => new V3().subVectors(a, b), ends = { 7: 8, 8: 19, 14: 15, 15: 20 }, aim = (b, to, base) => { const tip = ends[b] ?? b + 1, d = sub(J[tip], J[b]).normalize().applyQuaternion(base); R[b].setFromUnitVectors(d, v.set(...to).normalize().applyQuaternion(base)).multiply(base); };
    const len = (a, b) => J[a].distanceTo(J[b]), put = b => { const p = BUP[b]; P[b].copy(J[b]).sub(J[p]).applyQuaternion(R[p]).add(P[p]); };
    CLIPS.forEach((C, ci) => { for (let f = 0; f < PSTR; f++) {
      const o = C.f((f % PFR) / PFR), base = new Q4(), low = o.sit ? -(len(9, 10) * .93) : (o.y || 0) - .012;
      R[0].setFromEuler(E.set(o.sit ? -.12 : 0, (o.sp?.[1] || 0) * .3, 0)); P[0].copy(J[0]).add(v.set(o.x || 0, low, o.sit ? -.05 : 0)); const [a, b, c] = o.sp || [0, 0, 0], [d, e, g] = o.hd || [0, 0, 0];
      R[1].setFromEuler(E.set(a * .5, b * .6, c * .5)); put(1); R[2].setFromEuler(E.set(a, b, c)); put(2); R[3].setFromEuler(E.set(a + d * .4, b + e * .4, c)); put(3); R[4].setFromEuler(E.set(a * .5 + d, b + e, c + g)); put(4);
      for (const [s, A] of [[5, o.L], [12, o.R]]) { const up = Math.max(0, A.u[1]) * .45 * (s === 5 ? 1 : -1); R[s].setFromEuler(E.set(a, b, c + up)); put(s); put(s + 1); aim(s + 1, A.u, R[2]); put(s + 2); aim(s + 2, A.f, R[2]); put(s + 3); aim(s + 3, A.f, R[2]); }
      /* feet stay planted: the knee is found from hip and ankle */
      for (const s of [9, 16]) { put(s); const t = J[s + 2].clone(); if (o.sit) { t.z += len(s, s + 1) * .92; t.y += .02; } else if (o.y > 0) t.y += o.y; const w = sub(t, P[s]), l1 = len(s, s + 1), l2 = len(s + 1, s + 2), L = Math.min(w.length(), (l1 + l2) * .9995); w.normalize(); const k = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)), ax = new V3().crossVectors(w, new V3((s === 9 ? 1 : -1) * .12, 0, 1)).normalize(), u = w.clone().applyAxisAngle(ax, k), kn = P[s].clone().addScaledVector(u, l1), dn = sub(t, kn).normalize(); base.identity(); aim(s, u.toArray(), base); put(s + 1); aim(s + 1, dn.toArray(), base); put(s + 2); R[s + 2].identity(); }
      if (ci === 2 && !f) { const tip = (b, e) => sub(J[e], J[b]).multiplyScalar(.72).applyQuaternion(R[b]).add(P[b]); this.hold = tip(8, 19).lerp(tip(15, 20), .5).sub(P[2]).applyQuaternion(R[2].clone().invert()).add(J[2]); }
      for (let i = 0; i < n; i++) { v.copy(J[i]).negate().applyQuaternion(R[i]).add(P[i]); M.makeRotationFromQuaternion(R[i]).setPosition(v); const m = M.elements, k = ((ci * PSTR + f) * n + i) * 12; for (let r = 0; r < 3; r++) for (let c2 = 0; c2 < 4; c2++) out[k + r * 4 + c2] = h(m[c2 * 4 + r]); }
    } });
    return out;
  },
};
/* A crowd: a list of people, drawn in full detail near the cameras and simpler where they are only a few pixels tall.
   People watch the cars, cheer when one comes past and step back when it comes too close. */
class Crowd {
  constructor(list, far = 420, near = 160) {
    const r = rng(list.length + 3), CL = [0x7a5a3a, 0x9c8258, 0x5a4634, 0x7d2a1a, 0x3f4844, 0xb39a70, 0x4a3a30, 0x9a5a26, 0x394050, 0xc9b48e, 0x2c2a28]; this.far = far; this.g = new THREE.Group(); this.w = 0; this.L = list;
    list.forEach(p => { p.k ??= Math.floor(r() * 6); p.ph = r(); p.a ??= r() < .45 ? 0 : r() < .55 ? 1 : 2; p.b = 4 + Math.floor(r() * 4); p.e = 0; p.back = 0; p.z ??= 1; p.s = .96 + r() * .10; p.c = new THREE.Color(pick(CL, r)).multiplyScalar(.65 + r() * .55); p.yw = p.yaw; });
    const mk = (i, lod, n) => { const g = PPL.geo[i][lod].clone(), m = new THREE.InstancedMesh(g, PPL.mats[i], n); m.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); m.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', m.a); m.setColorAt(0, new THREE.Color()); m.customDepthMaterial = PPL.deps[i]; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.max = n; this.g.add(m); return m; };
    this.N = PEOPLE.map((_, i) => mk(i, 0, Math.min(near, list.filter(p => p.k === i).length || 1))); this.F = PEOPLE.map((_, i) => mk(i, 1, Math.min(700, list.filter(p => p.k === i).length || 1))); this.D = PEOPLE.map((_, i) => mk(i, 2, list.filter(p => p.k === i).length || 1)); for (const m of this.D) m.castShadow = false; this.o = new THREE.Object3D(); this.live = [];
  }
  put(m, p) { const o = this.o, i = m.count; if (i >= m.max) return false; o.position.set(p.x + Math.sin(p.yaw) * -p.back, p.y, p.z_ + Math.cos(p.yaw) * -p.back); o.rotation.y = p.yw; o.scale.setScalar(p.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, p.c); m.a.setXYZW(i, p.a, p.b, p.ph, p.e); m.count++; return true; }
  update(dt, cams, cars) {
    if (!this.g.visible) return; this.w -= dt; const near = this.N, done = L => { for (const m of L) { m.instanceMatrix.needsUpdate = m.a.needsUpdate = m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } };
    if (this.w <= 0) { this.w = .22; this.live.length = 0; for (const m of this.D) m.count = 0; for (const p of this.L) { let d = 1e9; for (const c of cams) { const x = p.x - c.x, z = p.z_ - c.z, q = Math.hypot(x, z); /* nobody behind the camera, unless close enough to throw a shadow into view */ if (q < 30 || x * c.fx + z * c.fz > -.12 * q) d = Math.min(d, q); } if (d > this.far) continue; if (d < 75) { p.d = d; this.live.push(p); } else { p.e = 0; p.back = 0; p.yw = p.yaw; this.put(this.D[p.k], p); } } this.live.sort((a, b) => a.d - b.d); done(this.D); }
    for (const m of near) m.count = 0; for (const m of this.F) m.count = 0;
    for (const p of this.live) { let best = 1e9, c0 = null; for (const c of cars) { if (!c.alive) continue; const d = Math.hypot(c.x - p.x, c.z - p.z_); if (d < best) { best = d; c0 = c; } }
      const go = c0 ? Math.hypot(c0.vx, c0.vz) : 0, hot = best < 17 + p.ph * 16 && go > 7 ? 1 : 0; p.e = damp(p.e, hot, hot ? 5 : .9, dt); let y = p.yaw; if (best < 60) y += clamp(angDiff(p.yaw, Math.atan2(c0.x - p.x, c0.z - p.z_)), -1.0, 1.0); p.yw += angDiff(p.yw, y) * (1 - Math.exp(-4 * dt)); if (p.a !== 3) p.back = damp(p.back, best < 7.5 && go > 5 ? 1.3 : 0, best < 7.5 ? 6 : 1.2, dt);
      if (p.d > 30 || !this.put(near[p.k], p)) this.put(this.F[p.k], p); }
    done(near); done(this.F);
  }
}
/* moves whichever crowds are on show, seen from every camera in use */
function crowds(dt) { const V = G.race && G.views, C = (V ? V.map(v => v.cam) : [GFX.cam]).map(c => { const e = c.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; return { x: c.position.x, z: c.position.z, fx: -e[8] / l, fz: -e[10] / l }; }), A = G.state === 'menu' ? [] : G.cars; for (const m of [ARENA.mob, RACE.mob]) if (m && m.on !== false) m.update(dt, C, A); if (RACE.on) RACE.pebbles(C); }
