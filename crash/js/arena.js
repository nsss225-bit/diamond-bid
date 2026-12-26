'use strict';
/* The Rust Bowl: banked sand floor, scrap wall, stands, crowd, fire tower, ramps, and the desert outside. */
const R_WALL = 43, TOWER = 3.1, RAMPS = [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + Math.PI / 4; return { a, x: Math.cos(a) * 21, z: Math.sin(a) * 21, tx: -Math.sin(a), tz: Math.cos(a) }; });
/* spiked stretches of wall: [middle angle, half width] */
const SPIKES = [0, 1, 2, 3].map(i => [i * Math.PI / 2 + Math.PI / 4, .24]);
const isSpiked = a => SPIKES.some(([m, w]) => Math.abs(angDiff(a, m)) < w);
function groundH(x, z) {
  if (RACE.on) return RACE.h(x, z);
  const r = Math.hypot(x, z); let h = sstep(33, 43, r) * 2.1;
  for (const p of RAMPS) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 80) continue; const u = Math.abs(dx * p.tx + dz * p.tz), v = Math.abs(dx * p.tz - dz * p.tx); h = Math.max(h, 1.75 * clamp((7.4 - u) / 5.4, 0, 1) * clamp((3.3 - v) / .35, 0, 1)); }
  return h;
}
const ARENA = { g: new THREE.Group(), torches: [] };
/* Real photographed skies (Poly Haven, CC0), turned so the sun in the picture is where the light comes from */
function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uT: U.time, uStorm: U.storm, uFlash: U.flash, day: { value: SCAN.day }, bad: { value: SCAN.storm }, az: { value: .6069 - Math.atan2(SUN.z, SUN.x) / 6.283185 } }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_GLSL + `varying vec3 vD;uniform float uT,az;uniform sampler2D day,bad;
    void main(){vec3 d=normalize(vD);float s=dot(d,uSun),e=clamp(asin(clamp(d.y,-1.,1.))/1.5708,.002,.998);vec2 u=vec2(atan(d.z,d.x)/6.283185+az,e);
      vec3 c=texture2D(day,u).rgb; c=pow(c,vec3(1.12))*1.42; c+=vec3(1.3,1.1,.8)*pow(max(s,0.),40.)*.35+vec3(3.,2.6,2.)*pow(max(s,0.),700.); 
      vec3 b=texture2D(bad,u+vec2(uT*.0006,0.)).rgb; b=pow(b*2.5,vec3(1.5))*vec3(.80,.84,.88)*(1.+uFlash*1.6);
      c=mix(c,b,uStorm); /* the far hills in the picture stay visible through the dust */ c=mix(hazeCol(d),c,mix(smoothstep(-.01,.05,d.y)*.42+.58*smoothstep(.05,.24,d.y),smoothstep(.01,.34,d.y),uStorm));
      c+=vec3(30.,26.,20.)*smoothstep(.99945,.99975,s)*(1.-uStorm);gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}
const mesaGeo = (w, h) => loft([[-10, w * 1.5, w * 1.3], [h * .35, w * 1.12, w], [h * .4, w * .95, w * .86], [h * .8, w * .88, w * .8], [h, w * .8, w * .74]], 11);
function buildArena() {
  const r = rng(5), g = ARENA.g, mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
  /* floor and dunes: one polar grid */
  const N = 128, rad = []; for (let q = 0; q <= 45; q += 1) rad.push(q); for (let q = 47, d = 2.4; q < 1500; q += d, d *= 1.17) rad.push(q);
  const p = [], rd = [], ix = [];
  rad.forEach((q, j) => { for (let i = 0; i < N; i++) { const a = i / N * 6.28319, x = Math.cos(a) * q, z = Math.sin(a) * q; let y = q <= 45 ? sstep(33, 43, q) * 2.1 : lerp(2.1, 0, sstep(58, 80, q)); if (q > 60) y += sstep(60, 170, q) * (Math.abs(fbm(x * .006, z * .006, 3, 4)) * 26 + fbm(x * .02, z * .02, 8, 3) * 6); p.push(x, y, z); rd.push(q < 45 ? q - 28 : 40, 1, q < 45 ? .9 : 0); if (j) { const b = (j - 1) * N, c = j * N, k = (i + 1) % N; ix.push(b + i, b + k, c + i, b + k, c + k, c + i); } } });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fg.setAttribute('road', new THREE.Float32BufferAttribute(rd, 3)); fg.setIndex(ix); fg.computeVertexNormals();
  /* in two parts, so the race track can take the place of everything outside the ring */
  { const A = rad.findIndex(v => v >= 58) * N * 6, tm = ARENA.sand = surfaceMat('terrain', { surf: 'sand' }); ARENA.out = []; for (const [a, b] of [[0, A], [A, ix.length]]) { const q = new THREE.BufferGeometry(); for (const k in fg.attributes) q.setAttribute(k, fg.attributes[k]); q.setIndex(ix.slice(a, b)); const m = mesh(q, tm, false); if (a) ARENA.out.push(m); } }
  /* mesas on the horizon */
  const M = new Merger(); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + r() * .3, d = 330 + r() * 420, w = 40 + r() * 80, h = 50 + r() * 100; M.add(mesaGeo(w, h), 0xffffff, at(Math.cos(a) * d, 0, Math.sin(a) * d, 0, r() * 3)); }
  ARENA.mesaM = surfaceMat('rock', { surf: 'rock', scale: .03 }); ARENA.out.push(mesh(M.build(), ARENA.mesaM, false));
  /* scrap wall */
  const W = new Merger(), add = (geo, c, m, k = 0) => W.add(geo, c, m, { metal: k }), COL = [0x6b3a22, 0x7d4a2a, 0x4e5a57, 0x8a5a2e, 0x5b3324, 0x3f4a4e, 0x93702f, 0x6e2a1c];
  const sheet = (w, h) => { const s = new THREE.BoxGeometry(w, h, .12, 18, 1, 1), q = s.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + (Math.round((q.getX(i) / w + .5) * 18) % 2 ? .08 : -.08)); const n = s.toNonIndexed(); n.computeVertexNormals(); return n; };
  const tyre = new THREE.TorusGeometry(.42, .2, 7, 14).rotateX(Math.PI / 2), SEG = 68, onW = (i, q, y, rx = 0, rz = 0) => { const a = i / SEG * 6.28319; return new M4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * q, y, Math.sin(a) * q).multiply(at(0, 0, 0, rx, 0, rz)); };
  for (let i = 0; i < SEG; i++) {
    const a = i / SEG * 6.28319, sp = isSpiked(a), h = 3.4; if (sp) { add(sheet(4.1, h), pick([0x5a2416, 0x6a3018, 0x4a2a1e, 0x733a1c], r), onW(i, 43.95, 2.2 + h / 2, 0, (r() - .5) * .04)); add(rbox(.24, h + .7, .24, .03), 0x2a211b, onW(i + .5, 43.85, 2.1 + h / 2), .6); }
    if (sp) for (let k = 0; k < 9; k++) add(new THREE.ConeGeometry(.12, 1.25, 6).rotateX(Math.PI / 2 + (r() - .5) * .3), 0xa0a2a4, onW(i - .42 + k * .1, 43.35, 2.6 + (k % 3) * .55), 1);
    else if (r() < .55) for (let k = 0; k < 4; k++) for (let y = 0; y < 2 + (r() * 2 | 0); y++) add(tyre, C_.rubber, onW(i - .36 + k * .24, 43.35, 2.3 + y * .38), .6);
  }
  buildAmphi(mesh);
  const K = new Kit(); K.core = K.cur = W;
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * 6.28319, c = Math.cos(a), s = Math.sin(a), pt = [[45.2, 2], [46.5, 11], [44.5, 17], [39.5, 21.5], [33, 23.5]].map(([q, y]) => [c * q, y, s * q]); for (let k = 0; k < 4; k++) K.rod(pt[k], pt[k + 1], .34 - k * .06, 0x2b211b, .6, .30 - k * .06); K.spike(pt[4], [-c, -.3, -s], 2.4, .16, C_.steel); K.rod(pt[3], [pt[3][0], 15.6, pt[3][2]], .05, C_.dark, .6); K.add(new THREE.CylinderGeometry(.55, .25, .6, 10, 1, true), C_.dark, at(pt[3][0], 15.4, pt[3][2]), .6); ARENA.torches.push([pt[3][0], 15.6, pt[3][2]]); K.rod([pt[2][0], pt[2][1], pt[2][2]], [Math.cos(a + .5236) * 44.5, 17, Math.sin(a + .5236) * 44.5], .06, 0x2b211b, .6); }
  /* gate arch */
  { const G0 = -Math.PI / 2, f = G0 / 6.28319 * SEG; for (const s of [-1, 1]) { add(rbox(1.6, 13, 1.6, .15), 0x4b2a1b, onW(f + s * 1.9, 44.6, 7)); add(new THREE.ConeGeometry(.7, 3, 7), C_.steel, onW(f + s * 1.9, 44.6, 15), 1); } add(bx(7.2, 4.4, .3), 0x0b0706, onW(f, 44.0, 4.1), .6); for (let k = -6; k <= 6; k++) { add(cyl(.09, .09, 4.4, 7), C_.dark, onW(f + k * .13, 43.75, 4.1), .6); } for (const y of [2.8, 4.1, 5.4]) add(bx(7.2, .16, .16), C_.dark, onW(f, 43.68, y), .6); }
  /* ramps */
  for (const q of RAMPS) { const ex = new THREE.Shape([[-7.4, -.2], [-2, 1.68], [2, 1.68], [7.4, -.2]].map(v => new THREE.Vector2(...v))), e = new THREE.ExtrudeGeometry(ex, { depth: 6.4, bevelEnabled: false }); e.translate(0, 0, -3.2); const ry = -Math.atan2(q.tz, q.tx), m = at(q.x, 0, q.z, 0, ry); add(e, 0x6f6257, m); for (const s of [-1, 1]) { const y = x => 1.75 * clamp((7.4 - Math.abs(x)) / 5.4, 0, 1); for (const [x0, x1] of [[-7.3, -2], [-2, 2], [2, 7.3]]) { const L = Math.hypot(x1 - x0, y(x1) - y(x0)); add(bx(L, .06, .35), 0xd0a11c, m.clone().multiply(at((x0 + x1) / 2, (y(x0) + y(x1)) / 2 + .01, s * 2.95, 0, 0, Math.atan2(y(x1) - y(x0), x1 - x0)))); } } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(bx(.12, .05, 5.4), 0x3b322b, m.clone().multiply(at(s * (2.6 + i * .75), 1.75 * (4.8 - i * .75) / 5.4 + .03, 0, 0, 0, -s * .314)), .6); }
  /* fire tower */
  add(cyl(2.2, 2.9, 1.6, 10), 0x6d5b4b, at(0, .8, 0)); add(cyl(1.25, 1.45, 5.2, 14), 0x7e2413, at(0, 4.0, 0)); for (const y of [2, 3.6, 5.4]) add(new THREE.TorusGeometry(1.48, .1, 6, 20).rotateX(Math.PI / 2), C_.steel, at(0, y, 0), 1); add(new THREE.SphereGeometry(1.3, 16, 8, 0, 6.2832, 0, 1.57), 0x7e2413, at(0, 6.6, 0)); add(cyl(.9, .45, 1.1, 12), C_.dark, at(0, 8.2, 0), .6); ARENA.torches.push([0, 8.8, 0, 2.4]);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; K.spike([Math.cos(a) * 2.6, .75, Math.sin(a) * 2.6], [Math.cos(a), .25, Math.sin(a)], .8, .12); } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .78; K.rod([Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], [Math.cos(a) * 1.2, 7, Math.sin(a) * 1.2], .14, C_.dark, .6); }
  mesh(W.build(), surfaceMat('paint', { surf: 'rock', vc: 1, object: 1 }));
  /* turning nozzles */
  const Z = new Merger(); K.core = K.cur = Z; for (const s of [-1, 1]) { K.rod([0, 1.15, 0], [0, 1.15, s * 3], .2, C_.dark, .6); K.rod([0, 1.15, s * 2.7], [0, 1.15, s * 3.3], .22, C_.chrome, 1, .32); } ARENA.nozzle = mesh(Z.build(), GEO.mat);
  /* sign */
  { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#3a1a10'; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${pick(['120,50,20', '20,10,6', '160,80,40'], r)},.25)`; c.fillRect(r() * 1024, r() * 256, r() * 120, r() * 14); } c.fillStyle = '#ffe9c4'; c.font = '900 190px "Rubik Distressed",Rubik,Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('RUST BOWL', 512, 138, 760); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const s = new THREE.Mesh(new THREE.BoxGeometry(17, 4.3, .4), new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 })); s.position.set(0, 12.6, -44.4); s.castShadow = true; g.add(s); }
  buildCrowd(g, r);
  return g;
}
/* The amphitheatre: two half-circles of real masonry round the ring */
function buildAmphi(mesh) {
  const D = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer, v = new Int16Array(D(AMPHI.v)), S = AMPHI.s.map(x => x / 32767), C = [0, 0xd6c6a4, 0x94705a, 0xb8a482, 0xdcc8a0].map(x => new THREE.Color(x)), M = surfaceMat('stone', { surf: 'rock', vc: 1, side: THREE.DoubleSide });
  const part = (is, ms) => {
    const ix = new (AMPHI.w === 2 ? Uint16Array : Uint32Array)(D(is)), mt = new Uint8Array(D(ms)), n = ix.length, p = new Float32Array(n * 6), c = new Float32Array(n * 6);
    for (let h = 0; h < 2; h++) for (let i = 0; i < n; i++) { const q = ix[i] * 3, o = (h * n + i) * 3, a = v[q + 2] * S[2] + h * Math.PI, r = v[q] * S[0], k = C[mt[i / 3 | 0]]; p[o] = Math.cos(a) * r; p[o + 1] = v[q + 1] * S[1]; p[o + 2] = Math.sin(a) * r; c[o] = k.r; c[o + 1] = k.g; c[o + 2] = k.b; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return mesh(g, M);
  };
  part(AMPHI.i, AMPHI.m); ARENA.front = part(AMPHI.fi, AMPHI.fm); ARENA.front.visible = false; /* the outside, only seen from the race track */
  /* cloth hung over the podium, each side of the gates */
  const B = new Merger(); for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * 6.28319 + .13, w = 2.1, f = new THREE.PlaneGeometry(w, 3.5, 14, 10), q = f.attributes.position; for (let k = 0; k < q.count; k++) { const x = q.getX(k), y = q.getY(k), d = (1.75 - y) / 3.5; q.setZ(k, Math.sin(x * 6.5 + i) * .10 * d + .06 + d * .1); if (d > .99) q.setY(k, y + Math.abs(Math.sin(x * 9 + i * 2)) * .45); } f.computeVertexNormals(); if (!isSpiked(a)) B.add(f, i % 2 ? 0x5e1a14 : 0x7a6030, new M4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * 43.98, 4.75, Math.sin(a) * 43.98)); }
  mesh(B.build(), surfaceMat('cloth', { surf: 'rough', vc: 1, side: THREE.DoubleSide }));
}
/* The crowd: people with legs, coats, heads and arms that wave. White parts take each person's coat colour, the rest is skin, hair or trousers. */
function buildCrowd(g, r) {
  const B = new Merger(), W = 0xffffff, SK = 0xc08a62, HR = 0x2a1a10, TR = 0x3a2e26, tube = (a, b, h, n = 5) => new THREE.CylinderGeometry(a, b, h, n, 1, true); for (const s of [-1, 1]) { B.add(tube(.07, .09, .8), TR, at(s * .1, .4, 0)); B.add(tube(.055, .07, .34), W, at(s * .31, 1.27, 0)); B.add(tube(.05, .045, .34), SK, at(s * .31, .95, 0)); }
  B.add(loft([[.68, .2, .14], [.95, .185, .125], [1.22, .235, .145], [1.40, .225, .13], [1.48, .08, .075]], 8), W); B.add(tube(.055, .06, .14), SK, at(0, 1.5, 0)); B.add(new THREE.SphereGeometry(.115, 8, 6).scale(.9, 1.15, 1), SK, at(0, 1.65, 0)); B.add(new THREE.SphereGeometry(.125, 8, 3, 0, 6.2832, 0, 1.5).scale(.95, 1.1, 1.05), HR, at(0, 1.675, .015, .25, 0, 0));
  const bm = new THREE.MeshLambertMaterial({ vertexColors: true }); bm.onBeforeCompile = s => { s.uniforms.uT = U.time; s.uniforms.uX = ARENA.excite;
    const arm = 'float ph=fract(instanceMatrix[3].x*3.13+instanceMatrix[3].z*1.71), sd=sign(position.x), up=smoothstep(.62,.40,ph+uX*-.55)*(2.5+sin(uT*(5.+ph*5.)+ph*40.)*.4)*step(ph*.999,.999)+.12; mat2 ar=abs(position.x)>.245?mat2(cos(up),sin(up)*sd,-sin(up)*sd,cos(up)):mat2(1.);';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uX;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; objectNormal.xy=ar*objectNormal.xy;')
      .replace('#include <begin_vertex>', 'vec3 transformed=position; if(abs(position.x)>.245){vec2 q=position.xy-vec2(.29*sd,1.40); transformed.xy=ar*q+vec2(.25*sd,1.40);} transformed.y+=max(0.,sin(uT*(4.+ph*4.)+ph*40.))*(.02+uX*.32); transformed.x+=sin(uT*1.6+ph*30.)*.05*position.y;')
      .replace('#include <color_vertex>', arm + 'vColor=color.r>.95?instanceColor:color*mix(.45,1.15,fract(ph*7.7));'); };
  const at0 = []; for (let k = 0; k < 13; k++) { const q = 44.1 + (1.2 * k + 1.2) * 1.35, N = Math.floor(q * 6.283 / .82); for (let i = 0; i < N; i++) { const a = i / N * 6.283 + (r() - .5) * .006, ais = Math.abs(((a * 24 / 6.283) % 1) - .5); if (ais > .455 || r() > .5 + .42 * Math.sin(a * 5 + k * .5) * Math.cos(a * 3) + .2) continue; at0.push([a, q, (5.0 + .457 * k) * 1.25 + .92, r()]); } }
  at0.sort((a, b) => a[3] - b[3]); const n = Math.min(at0.length, 2600), I = new THREE.InstancedMesh(B.build(), bm, n), c = new THREE.Color(), D = new THREE.Object3D(), CL = [0x7a5a3a, 0x9c8258, 0x5a4634, 0x6d2a1c, 0x3f4844, 0xb39a70, 0x4a3a30, 0x85512a, 0x394050];
  for (let i = 0; i < n; i++) { const [a, q, y] = at0[i]; D.position.set(Math.cos(a) * q, y, Math.sin(a) * q); D.rotation.y = -a - Math.PI / 2 + (r() - .5) * .7; D.scale.set(1.05 + r() * .15, .98 + r() * .22, 1.1); D.updateMatrix(); I.setMatrixAt(i, D.matrix); I.setColorAt(i, c.set(pick(CL, r)).multiplyScalar(.6 + r() * .6)); } I.frustumCulled = false; g.add(I); ARENA.crowd = I;
}
ARENA.excite = { value: 0 };
/* The closing ring of fire */
function buildRing() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.time, n: { value: SURF.rock.B }, k: { value: 0 }, R: { value: 40 } }, vertexShader: 'varying vec2 u;varying float a;void main(){u=uv;a=atan(position.z,position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying float a;uniform float uT,k,R;uniform sampler2D n;void main(){float s=u.x*floor(R*.55+4.);float q=texture2D(n,vec2(s*.5,u.y*.35-uT*.55)).w*.6+texture2D(n,vec2(s*1.1+.3,u.y*.6-uT*.95)).w*.55;float f=smoothstep(u.y*.95+.12,u.y*.95+.5,q)*(1.-u.y);gl_FragColor=vec4(mix(vec3(1.7,.22,.02),vec3(3.6,1.2,.2),f*f)*f*k,1.);}' });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.visible = false; return M;
}
