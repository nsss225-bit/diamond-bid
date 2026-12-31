'use strict';
/* Ready-made art: photo-scanned surfaces and props, plus the sculpted soldier and camel (see README for sources).
   Everything here is optional: if a file does not load, the game falls back to its procedural version. */
const SCAN = {
  img: {}, bin: null, H: null, list: [], place: null,
  async load() {
    const im = n => new Promise(ok => { const i = new Image(); i.onload = () => { this.img[n] = i; ok(); }; i.onerror = () => ok(); i.src = `assets/${n}.webp`; });
    const mb = async () => { try { await new Promise((ok, no) => { const e = document.createElement('script'); e.onload = ok; e.onerror = no; e.src = 'assets/models.js'; document.head.append(e); }); const t = atob(window.SCAN_BIN), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); window.SCAN_BIN = null; const b = u.buffer, n = new DataView(b).getUint32(0, true); this.H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); this.bin = b; this.off = 4 + n; } catch (e) { this.H = null; } };
    await Promise.all([...['sand', 'rock', 'grit', 'brick', 'linen', 'props', 'props_n'].map(im), mb()]);
  },
  /* surface image = colour | normal.xy + roughness | height, side by side */
  surf(n) {
    const i = this.img[n]; if (!i) return null; const s = i.height, c = document.createElement('canvas'); c.width = i.width; c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); let D; try { D = x.getImageData(0, 0, s * 3, s).data; } catch (e) { return null; }
    const A = new Uint8Array(s * s * 4), B = new Uint8Array(s * s * 4); for (let y = 0; y < s; y++) for (let u = 0; u < s; u++) { const o = (y * s + u) * 4, a = (y * s * 3 + u) * 4, b = a + s * 4, h = b + s * 4; A[o] = D[a]; A[o + 1] = D[a + 1]; A[o + 2] = D[a + 2]; A[o + 3] = 255; B[o] = D[b]; B[o + 1] = D[b + 1]; B[o + 2] = D[b + 2]; B[o + 3] = D[h]; }
    this.img[n] = null; return surfTex(A, B, s);
  },
  raw(e) {
    const o = this.off, P = new Int16Array(this.bin, o + e.p, e.n * 3), N = new Int8Array(this.bin, o + e.no, e.n * 3);
    return { n: e.n, P: Float32Array.from(P, v => v * e.s), N: Float32Array.from(N, v => v / 127), I: new Uint16Array(this.bin, o + e.i, e.t * 3), A: e.a !== undefined && new Uint8Array(this.bin, o + e.a, e.n), U: e.u !== undefined && Float32Array.from(new Uint16Array(this.bin, o + e.u, e.n * 2), v => v / 65535), B: e.b !== undefined && new Uint8Array(this.bin, o + e.b, e.n * 3) };
  },
  /* joins parts [raw, colour, metal, tint(x, y, z)] into one vertex-coloured geometry */
  join(parts, skinned) {
    let n = 0, t = 0; for (const [r] of parts) { n += r.n; t += r.I.length; } const p = new Float32Array(n * 3), no = new Float32Array(n * 3), c = new Float32Array(n * 3), m = new Float32Array(n), ix = new Uint16Array(t), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), C = new THREE.Color(); let o = 0, q = 0;
    for (const [r, col, metal, tint] of parts) {
      C.set(col); p.set(r.P, o * 3); no.set(r.N, o * 3); for (let i = 0; i < r.n; i++) { const a = r.A ? .38 + .72 * r.A[i] / 255 : 1, k = tint ? tint(r.P[i * 3], r.P[i * 3 + 1], r.P[i * 3 + 2]) : 0, j = o + i; c[j * 3] = lerp(C.r, .42, k) * a; c[j * 3 + 1] = lerp(C.g, .27, k) * a; c[j * 3 + 2] = lerp(C.b, .15, k) * a; m[j] = metal || 0; if (r.B) { const w = r.B[i * 3 + 2] / 255; si[j * 4] = r.B[i * 3]; si[j * 4 + 1] = r.B[i * 3 + 1]; sw[j * 4] = 1 - w; sw[j * 4 + 1] = w; } }
      for (let i = 0; i < r.I.length; i++) ix[q + i] = r.I[i] + o; q += r.I.length; o += r.n;
    }
    const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s)); F('position', p, 3); F('normal', no, 3); F('color', c, 3); F('metal', m, 1); if (skinned) { F('skinIndex', si, 4); F('skinWeight', sw, 4); } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); return g;
  },
  person(o, skin, lod) {
    const M = this.H.man, R = k => this.raw(M[k][lod]), dust = (x, y) => .55 * sstep(.75, .0, y), pack = (x, y, z) => .12;
    const L = [['sh', o.sh], ['pt', o.pt, 0, dust], ['bt', 0x3a2a1c, 0, dust], ['so', 0x17120d, 0, dust], ['sk', skin], ['sc', o.sc], ['vs', o.vs], ['bp', o.bp, 0, pack], ['ro', o.sc], ['st', 0x2c2218, 0, dust], ['gl', 0x2c241b], ['go', 0x15100c], ['ln', 0xc8782a, 1], ['dk', 0x201e1a], ['bo', 0x3f5a58], o.wrap ? ['wr', o.sc] : ['hm', o.hm]];
    return this.join(L.filter(l => !(o.wrap && l[0] === 'dk' && lod)).map(([k, c, m, t]) => [R(k), c, m, t]), true);
  },
  geom(k) { const r = this.raw(this.H.prop[k]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(r.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(r.N, 3)); if (r.U) g.setAttribute('uv', new THREE.BufferAttribute(r.U, 2)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(r.I), 1)); g.computeBoundingSphere(); return g; },
  init() {
    this.ok = !!(this.H && this.img.props && this.img.props_n); if (!this.ok) return;
    const T = (i, srgb) => { const t = new THREE.Texture(i); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const m = this.mat = new THREE.MeshStandardMaterial({ map: T(this.img.props, true), normalMap: T(this.img.props_n), roughness: 1, metalness: 1 });
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float metal; varying float vMetal;').replace('#include <fog_vertex>', 'vMetal=metal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMetal;').replace('#include <roughnessmap_fragment>', 'vec3 nr_=texture2D(normalMap,vNormalMapUv).xyz; float roughnessFactor=clamp(nr_.z,.08,1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMetal;').replace('#include <normal_fragment_maps>', 'nr_.xy=nr_.xy*2.-1.; nr_.z=sqrt(max(.05,1.-dot(nr_.xy,nr_.xy))); vec3 nn_=tbn*nr_; float nl_=dot(nn_,nn_); if(nl_>.01&&nl_<100.) normal=nn_/sqrt(nl_);');
    }; MATS.push(m);
  },
  METAL: { drum: .35, pot: .95, lantern: .15, jerry: .35, ammo: .3, rifle: .55, rifleLo: .55 },
  /* put one scanned prop at a matrix; they are merged per place when it closes */
  put(k, m) { this.list.push([k, m]); },
  flush() {
    const L = this.list; this.list = []; if (!L.length) return null; const p = [], n = [], u = [], m = [], ix = [], v = new V3(), N3 = new THREE.Matrix3(), R = {};
    for (const [k, M] of L) { const r = R[k] ||= this.raw(this.H.prop[k]), o = m.length, me = this.METAL[k] || 0; N3.getNormalMatrix(M); for (let i = 0; i < r.n; i++) { v.fromArray(r.P, i * 3).applyMatrix4(M); p.push(v.x, v.y, v.z); v.fromArray(r.N, i * 3).applyMatrix3(N3).normalize(); if (!(v.lengthSq() > .5)) v.set(0, 1, 0); n.push(v.x, v.y, v.z); u.push(r.U[i * 2], r.U[i * 2 + 1]); m.push(me); } for (const i of r.I) ix.push(i + o); }
    const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); F('position', p, 3); F('normal', n, 3); F('uv', u, 2); F('metal', m, 1); g.setIndex(ix); g.computeBoundingSphere(); const o = new THREE.Mesh(g, this.mat); o.castShadow = o.receiveShadow = true; return o;
  },
  camel(c) { const H = this.H.camel, R = k => this.raw(H[k][0]); return this.join([[R('fur'), 0xb08552], [R('rug'), c], [R('bag'), 0x7a5a36], [R('rop'), 0x3a2a1c], [R('eye'), 0x120c08, .9]]); },
};
