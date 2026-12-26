'use strict';
/* The Rust Bowl: banked sand floor, scrap wall, stands, crowd, fire tower, ramps, and the desert outside. */
const R_WALL = 43, TOWER = 3.1, RAMPS = [0, 1, 2, 3].map(i => { const a = i * Math.PI / 2 + Math.PI / 4; return { a, x: Math.cos(a) * 21, z: Math.sin(a) * 21, tx: -Math.sin(a), tz: Math.cos(a) }; });
/* spiked stretches of wall: [middle angle, half width] */
const SPIKES = [0, 1, 2, 3].map(i => [i * Math.PI / 2 + Math.PI / 4, .24]);
const isSpiked = a => SPIKES.some(([m, w]) => Math.abs(angDiff(a, m)) < w);
function groundH(x, z) {
  const r = Math.hypot(x, z); let h = sstep(33, 43, r) * 2.1;
  for (const p of RAMPS) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 80) continue; const u = Math.abs(dx * p.tx + dz * p.tz), v = Math.abs(dx * p.tz - dz * p.tx); h = Math.max(h, 1.75 * clamp((7.4 - u) / 5.4, 0, 1) * clamp((3.3 - v) / .35, 0, 1)); }
  return h;
}
const ARENA = { g: new THREE.Group(), torches: [] };
function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uT: U.time }, vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}', fragmentShader: SKY_GLSL + `varying vec3 vD;uniform float uT;
    float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);} float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
    void main(){vec3 d=normalize(vD);vec3 c=skyCol(d);float s=dot(d,uSun);
      if(d.y>.02){vec2 p=d.xz/(d.y+.12)*vec2(1.,2.2)+uT*.004;float n=vn(p*1.3)*.5+vn(p*2.9+3.)*.3+vn(p*6.3)*.2;float k=smoothstep(.52,.86,n)*smoothstep(.02,.25,d.y)*.6;c=mix(c,vec3(1.15,.78,.52)*(1.+pow(max(s,0.),6.)*1.6),k*.55);}
      c+=vec3(26.,17.,9.)*smoothstep(.99945,.99975,s);gl_FragColor=vec4(c,1.);}` }));
  m.frustumCulled = false; m.renderOrder = -1; return m;
}
function buildArena() {
  const r = rng(5), g = ARENA.g, mesh = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; g.add(m); return m; };
  /* floor and dunes: one polar grid */
  const N = 128, rad = []; for (let q = 0; q <= 45; q += 1) rad.push(q); for (let q = 47, d = 2.4; q < 1500; q += d, d *= 1.17) rad.push(q);
  const p = [], rd = [], ix = [];
  rad.forEach((q, j) => { for (let i = 0; i < N; i++) { const a = i / N * 6.28319, x = Math.cos(a) * q, z = Math.sin(a) * q; let y = q <= 45 ? sstep(33, 43, q) * 2.1 : lerp(2.1, 0, sstep(58, 80, q)); if (q > 60) y += sstep(60, 170, q) * (Math.abs(fbm(x * .006, z * .006, 3, 4)) * 26 + fbm(x * .02, z * .02, 8, 3) * 6); p.push(x, y, z); rd.push(q < 45 ? q - 28 : 40, 1, q < 45 ? .9 : 0); if (j) { const b = (j - 1) * N, c = j * N, k = (i + 1) % N; ix.push(b + i, b + k, c + i, b + k, c + k, c + i); } } });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); fg.setAttribute('road', new THREE.Float32BufferAttribute(rd, 3)); fg.setIndex(ix); fg.computeVertexNormals(); mesh(fg, surfaceMat('terrain', { surf: 'sand' }), false);
  /* mesas on the horizon */
  const M = new Merger(); for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + r() * .3, d = 330 + r() * 420, w = 40 + r() * 80, h = 50 + r() * 100; M.add(loft([[-10, w * 1.5, w * 1.3], [h * .35, w * 1.12, w], [h * .4, w * .95, w * .86], [h * .8, w * .88, w * .8], [h, w * .8, w * .74]], 11), 0xffffff, at(Math.cos(a) * d, 0, Math.sin(a) * d, 0, r() * 3)); }
  mesh(M.build(), surfaceMat('rock', { surf: 'rock', scale: .03 }), false);
  /* scrap wall */
  const W = new Merger(), add = (geo, c, m, k = 0) => W.add(geo, c, m, { metal: k }), COL = [0x6b3a22, 0x7d4a2a, 0x4e5a57, 0x8a5a2e, 0x5b3324, 0x3f4a4e, 0x93702f, 0x6e2a1c];
  const sheet = (w, h) => { const s = new THREE.BoxGeometry(w, h, .12, 18, 1, 1), q = s.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, q.getZ(i) + (Math.round((q.getX(i) / w + .5) * 18) % 2 ? .08 : -.08)); const n = s.toNonIndexed(); n.computeVertexNormals(); return n; };
  const tyre = new THREE.TorusGeometry(.42, .2, 7, 14).rotateX(Math.PI / 2), SEG = 68, onW = (i, q, y, rx = 0, rz = 0) => { const a = i / SEG * 6.28319; return new M4().makeRotationY(-a - Math.PI / 2).setPosition(Math.cos(a) * q, y, Math.sin(a) * q).multiply(at(0, 0, 0, rx, 0, rz)); };
  for (let i = 0; i < SEG; i++) {
    const a = i / SEG * 6.28319, sp = isSpiked(a), h = 2.9 + r() * 1.5; add(rbox(4.25, 1.1, .7, .1), 0x8b7a68, onW(i, 44.1, 2.35));
    add(sheet(4.2, h), sp ? 0x7b1f12 : pick(COL, r), onW(i, 44.25 + r() * .15, 2.4 + h / 2, (r() - .5) * .06, (r() - .5) * .05)); add(rbox(.24, h + 1.6, .24, .03), 0x2a211b, onW(i + .5, 44.1, 2.2 + h / 2), .6);
    if (sp) for (let k = 0; k < 9; k++) add(new THREE.ConeGeometry(.12, 1.25, 6).rotateX(Math.PI / 2 + (r() - .5) * .3), 0xa0a2a4, onW(i - .42 + k * .1, 43.35, 2.6 + (k % 3) * .55), 1);
    else if (r() < .55) for (let k = 0; k < 4; k++) for (let y = 0; y < 2 + (r() * 2 | 0); y++) add(tyre, C_.rubber, onW(i - .36 + k * .24, 43.35, 2.3 + y * .38), .6);
    else if (r() < .3) add(rbox(3.4, .1, .1, .02), 0xc79a18, onW(i, 43.9, 3.3, 0, .1));
  }
  /* stands and ribs */
  for (let i = 0; i < 48; i++) { const f = i / 48 * SEG; for (let t = 0; t < 4; t++) { add(bx(6.6, .16, 1.9), 0x5a4030, onW(f, 47.4 + t * 1.9, 5.2 + t * 1.15)); add(bx(6.6, 1.0, .1), pick(COL, r), onW(f, 46.5 + t * 1.9, 4.7 + t * 1.15)); } add(bx(.2, 11, .2), 0x2a211b, onW(f + .7, 54.6, 5.5), .6); add(sheet(6.6, 4.2), pick(COL, r), onW(f, 54.8, 10.6 + r())); }
  const K = new Kit(); K.core = K.cur = W;
  for (let i = 0; i < 12; i++) { const a = (i + .5) / 12 * 6.28319, c = Math.cos(a), s = Math.sin(a), pt = [[45.2, 2], [46.5, 11], [44.5, 17], [39.5, 21.5], [33, 23.5]].map(([q, y]) => [c * q, y, s * q]); for (let k = 0; k < 4; k++) K.rod(pt[k], pt[k + 1], .34 - k * .06, 0x2b211b, .6, .30 - k * .06); K.spike(pt[4], [-c, -.3, -s], 2.4, .16, C_.steel); K.rod(pt[3], [pt[3][0], 15.6, pt[3][2]], .05, C_.dark, .6); K.add(new THREE.CylinderGeometry(.55, .25, .6, 10, 1, true), C_.dark, at(pt[3][0], 15.4, pt[3][2]), .6); ARENA.torches.push([pt[3][0], 15.6, pt[3][2]]); K.rod([pt[2][0], pt[2][1], pt[2][2]], [Math.cos(a + .5236) * 44.5, 17, Math.sin(a + .5236) * 44.5], .06, 0x2b211b, .6); }
  /* gate arch */
  { const G0 = -Math.PI / 2, f = G0 / 6.28319 * SEG; for (const s of [-1, 1]) { add(rbox(1.6, 13, 1.6, .15), 0x4b2a1b, onW(f + s * 1.9, 44.6, 7)); add(new THREE.ConeGeometry(.7, 3, 7), C_.steel, onW(f + s * 1.9, 44.6, 15), 1); } }
  /* ramps */
  for (const q of RAMPS) { const ex = new THREE.Shape([[-7.4, -.2], [-2, 1.68], [2, 1.68], [7.4, -.2]].map(v => new THREE.Vector2(...v))), e = new THREE.ExtrudeGeometry(ex, { depth: 6.4, bevelEnabled: false }); e.translate(0, 0, -3.2); const ry = -Math.atan2(q.tz, q.tx), m = at(q.x, 0, q.z, 0, ry); add(e, 0x6f6257, m); for (const s of [-1, 1]) { const y = x => 1.75 * clamp((7.4 - Math.abs(x)) / 5.4, 0, 1); for (const [x0, x1] of [[-7.3, -2], [-2, 2], [2, 7.3]]) { const L = Math.hypot(x1 - x0, y(x1) - y(x0)); add(bx(L, .06, .35), 0xd0a11c, m.clone().multiply(at((x0 + x1) / 2, (y(x0) + y(x1)) / 2 + .01, s * 2.95, 0, 0, Math.atan2(y(x1) - y(x0), x1 - x0)))); } } for (const s of [-1, 1]) for (let i = 0; i < 6; i++) add(bx(.12, .05, 5.4), 0x3b322b, m.clone().multiply(at(s * (2.6 + i * .75), 1.75 * (4.8 - i * .75) / 5.4 + .03, 0, 0, 0, -s * .314)), .6); }
  /* fire tower */
  add(cyl(2.2, 2.9, 1.6, 10), 0x6d5b4b, at(0, .8, 0)); add(cyl(1.25, 1.45, 5.2, 14), 0x7e2413, at(0, 4.0, 0)); for (const y of [2, 3.6, 5.4]) add(new THREE.TorusGeometry(1.48, .1, 6, 20).rotateX(Math.PI / 2), C_.steel, at(0, y, 0), 1); add(new THREE.SphereGeometry(1.3, 16, 8, 0, 6.2832, 0, 1.57), 0x7e2413, at(0, 6.6, 0)); add(cyl(.9, .45, 1.1, 12), C_.dark, at(0, 8.2, 0), .6); ARENA.torches.push([0, 8.8, 0, 2.4]);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; K.spike([Math.cos(a) * 2.6, .75, Math.sin(a) * 2.6], [Math.cos(a), .25, Math.sin(a)], .8, .12); } for (let i = 0; i < 4; i++) { const a = i / 4 * 6.283 + .78; K.rod([Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], [Math.cos(a) * 1.2, 7, Math.sin(a) * 1.2], .14, C_.dark, .6); }
  mesh(W.build(), surfaceMat('paint', { surf: 'rock', vc: 1, object: 1 }));
  /* turning nozzles */
  const Z = new Merger(); K.core = K.cur = Z; for (const s of [-1, 1]) { K.rod([0, 1.15, 0], [0, 1.15, s * 3], .2, C_.dark, .6); K.rod([0, 1.15, s * 2.7], [0, 1.15, s * 3.3], .22, C_.chrome, 1, .32); } ARENA.nozzle = mesh(Z.build(), GEO.mat);
  /* sign */
  { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#3a1a10'; c.fillRect(0, 0, 1024, 256); for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${pick(['120,50,20', '20,10,6', '160,80,40'], r)},.25)`; c.fillRect(r() * 1024, r() * 256, r() * 120, r() * 14); } c.fillStyle = '#ffe9c4'; c.font = '900 190px "Rubik Distressed",Rubik,Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('RUST BOWL', 512, 138, 960); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const s = new THREE.Mesh(new THREE.BoxGeometry(17, 4.3, .4), new THREE.MeshStandardMaterial({ map: t, roughness: .8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .25 })); s.position.set(0, 12.6, -44.4); s.castShadow = true; g.add(s); }
  /* crowd: one instanced figure, bobbing in the shader */
  { const B = new Merger(); B.add(loft([[0, .16], [.45, .24, .17], [.8, .27, .18], [.95, .1]], 7), 0xffffff); B.add(new THREE.SphereGeometry(.15, 7, 6), 0xb98a68, at(0, 1.12, 0)); for (const s of [-1, 1]) B.add(cyl(.05, .06, .6, 5), 0xb98a68, at(s * .3, 1.05, 0, 0, 0, -s * .5)); const bm = new THREE.MeshLambertMaterial({ vertexColors: true }); bm.onBeforeCompile = s => { s.uniforms.uT = U.time; s.uniforms.uX = ARENA.excite; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT,uX;').replace('#include <begin_vertex>', 'vec3 transformed=position; float ph=instanceMatrix[3].x*3.1+instanceMatrix[3].z*1.7; transformed.y+=abs(sin(uT*(4.+fract(ph)*3.)+ph))*(.08+uX*.5); transformed.x+=sin(uT*2.+ph)*.05;'); };
    const n = 900, I = new THREE.InstancedMesh(B.build(), bm, n), c = new THREE.Color(), D = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = r() * 6.283, t = r() * 4 | 0, q = 47.5 + t * 1.9; D.position.set(Math.cos(a) * q, 5.28 + t * 1.15, Math.sin(a) * q); D.rotation.y = -a - Math.PI / 2; D.scale.setScalar(1.0 + r() * .3); D.updateMatrix(); I.setMatrixAt(i, D.matrix); I.setColorAt(i, c.setHSL(.04 + r() * .07, .2 + r() * .35, .12 + r() * .3)); } I.frustumCulled = false; g.add(I); }
  return g;
}
ARENA.excite = { value: 0 };
/* The closing ring of fire */
function buildRing() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true).translate(0, .5, 0), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: U.time, n: { value: SURF.rock.B }, k: { value: 0 }, R: { value: 40 } }, vertexShader: 'varying vec2 u;varying float a;void main(){u=uv;a=atan(position.z,position.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;varying float a;uniform float uT,k,R;uniform sampler2D n;void main(){float s=u.x*floor(R*.55+4.);float q=texture2D(n,vec2(s*.5,u.y*.35-uT*.55)).w*.6+texture2D(n,vec2(s*1.1+.3,u.y*.6-uT*.95)).w*.55;float f=smoothstep(u.y*.95+.12,u.y*.95+.5,q)*(1.-u.y);gl_FragColor=vec4(mix(vec3(1.7,.22,.02),vec3(3.6,1.2,.2),f*f)*f*k,1.);}' });
  const M = new THREE.Mesh(g, m); M.frustumCulled = false; M.visible = false; return M;
}
