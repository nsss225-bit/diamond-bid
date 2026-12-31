// The forest from Rust Bowl's rally stage: its scanned bark, leaves and leaf litter, and its way of growing trees (Grow, pine, broad),
// changed here to pour whole stretches of wood into a few merged meshes that bend with this game's curved world.
import { THREE, U, patch, wrap, clamp, lerp } from './util.js';
import { rng } from './sim.js';
const V3 = THREE.Vector3, CELL = { oak: [0, .5], pine: [.5, .5], birch: [0, 0], fern: [.5, 0] };
export class Grow {
  constructor(kind) { this.p = []; this.n = []; this.u = []; this.c = []; this.s = []; this.i = []; this.b = []; this.cell = CELL[kind]; }
  // a bent tube through the points P with radii R; the bark repeats every `rep` metres
  tube(P, R, sides, rep = 1.6, tint = 1) {
    const o = this.p.length / 3, up = new V3(), a = new V3(), b = new V3(), t = new V3(), round = Math.max(1, Math.round((R.find(v => typeof v === 'number') || .2) * 6.28 / rep)); let v = 0;
    P.forEach((p, k) => {
      t.copy(P[Math.min(k + 1, P.length - 1)]).sub(P[Math.max(0, k - 1)]).normalize(); up.set(Math.abs(t.y) > .9 ? 1 : 0, Math.abs(t.y) > .9 ? 0 : 1, 0); a.crossVectors(up, t).normalize(); b.crossVectors(t, a); if (k) v += P[k].distanceTo(P[k - 1]) / rep;
      for (let i = 0; i <= sides; i++) { const q = i / sides * 6.28319, c = Math.cos(q), s = Math.sin(q), r = typeof R[k] === 'function' ? R[k](q) : R[k], nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; this.p.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); this.n.push(nx, ny, nz); this.u.push(i / sides * round, v); this.c.push(tint, tint, tint); this.s.push(0); if (k && i) { const e = o + k * (sides + 1) + i, d = e - sides - 1; this.i.push(d - 1, d, e - 1, d, e, e - 1); } }
    });
  }
  // a leaf card from p along d; light falls on the crown (middle c, size R) as a whole, darker inside
  card(p, d, l, w, roll, bend, c, R, seg = 2) {
    const o = this.p.length / 3, s = new V3().crossVectors(d, Math.abs(d.y) > .95 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), f = new V3().crossVectors(s, d).normalize(), x = s.clone().multiplyScalar(Math.cos(roll)).addScaledVector(f, Math.sin(roll)), q = new V3(), n = new V3(), [cu, cv] = this.cell;
    for (let k = 0; k <= seg; k++) { const t = k / seg; for (const e of [-.5, .5]) { q.copy(p).addScaledVector(d, l * t).addScaledVector(x, w * e); q.y -= bend * l * t * t; this.p.push(q.x, q.y, q.z); n.copy(q).sub(c); const m = n.length() / R; n.normalize(); n.y += .25; n.normalize(); this.n.push(n.x, n.y, n.z); this.u.push(cu + (e + .5) * .49 + .005, cv + t * .49 + .005); const a = clamp(.34 + m * .7, .34, 1); this.c.push(a, a, a); this.s.push(.35 * t); } if (k) { const b = o + k * 2; this.i.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
  }
  done() { const g = new THREE.BufferGeometry(), A = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); A('position', this.p, 3); A('normal', this.n, 3); A('uv', this.u, 2); A('color', this.c, 3); A('sway', this.s, 1); this.pad(); A('base', this.b, 3); g.setIndex(this.i); return g; }
  pad() { while (this.b.length < this.p.length) this.b.push(0, -999, 0); } // what never falls over
  put(g, x, y, z, a, s, [r, gr, b] = [1, 1, 1]) { this.pad(); for (let i = 0; i < g.p.length; i += 3) this.b.push(x, y, z); const o = this.p.length / 3, C = Math.cos(a), S = Math.sin(a), n = g.p.length / 3; for (let i = 0; i < n; i++) { const X = g.p[i * 3], Z = g.p[i * 3 + 2], N = g.n[i * 3], M = g.n[i * 3 + 2]; this.p.push(x + (X * C + Z * S) * s, y + g.p[i * 3 + 1] * s, z + (Z * C - X * S) * s); this.n.push(N * C + M * S, g.n[i * 3 + 1], M * C - N * S); this.c.push(g.c[i * 3] * r, g.c[i * 3 + 1] * gr, g.c[i * 3 + 2] * b); this.s.push(g.s[i]); } for (const v of g.u) this.u.push(v); for (const v of g.i) this.i.push(o + v); }
}
function pine(seed, lod, { H = 13, from = .2, rad = .24, wide = 2.9 } = {}) {
  const r = rng(seed), B = new Grow(), L = new Grow('pine'), bx = (r() - .5) * .9, bz = (r() - .5) * .9, mid = y => new V3(bx * Math.sin(y / H * 2.6), y, bz * Math.sin(y / H * 2.1)), N = lod ? 4 : 8, P = [], R = [];
  for (let k = 0; k <= N; k++) { const t = Math.pow(k / N, 1.35), base = rad * (1 - t * .93); P.push(mid(t * H - .3)); R.push(k === 0 && !lod ? q => base * (1.75 + .45 * Math.sin(q * 5 + seed)) : base); } B.tube(P, R, lod ? 5 : 10, 1.5);
  const step = H * (lod ? .085 : .055), c = new V3(0, H * .55, 0); let turn = 0;
  for (let y = H * from; y < H * .985; y += step * (.8 + r() * .4)) { const t = (y - H * from) / (H * (1 - from)), w = wide * Math.pow(1 - t, .72) * Math.min(1, .55 + t * 4) * (.82 + r() * .36) + .35, n = lod ? 5 : 7; turn += 1.1; for (let i = 0; i < n; i++) { const a = turn + i / n * 6.283 + (r() - .5) * .6, d = new V3(Math.cos(a), lerp(-.12, .75, t * t) + (r() - .5) * .18, Math.sin(a)).normalize(), p = mid(y), l = w * (.85 + r() * .3); c.y = y - w * .35; for (const roll of lod ? [.35] : [.35, -.75]) L.card(p, d, l * 1.1, l * (lod ? 1.2 : .85), roll + (r() - .5) * .3, .22 * (1 - t), c, w * 1.05, lod ? 1 : 2); } }
  c.y = H * .9; for (const a of [0, 1.57]) L.card(mid(H * .955), new V3(.02, 1, 0).normalize(), H * .06 + .5, .8, a, 0, c, 1, 1); return { bark: B, leaf: L };
}
function broad(seed, lod, kind, { H = 9, rad = .3, from = .32, limbs = 8, cards = 170, size = 2, up = .7, crown = 3.4, bend = .7 } = {}) {
  const r = rng(seed), B = new Grow(), L = new Grow(kind), tips = [], grow = (p, d, l, w, lv) => {
    const N = lv ? 3 : lod ? 4 : 7, P = [p.clone()], R = [w], v = d.clone(); let a = p.clone(); for (let i = 1; i <= N; i++) { v.add(new V3((r() - .5) * bend * (lv ? 1 : .32), lv ? .10 : .04, (r() - .5) * bend * (lv ? 1 : .32))).normalize(); a = a.clone().addScaledVector(v, l / N); P.push(a); R.push(w * (1 - i / N * (lv ? .75 : .82))); }
    if (!lv && !lod) { R[0] = q => w * (1.6 + .4 * Math.sin(q * 4 + seed)); R[1] = w * 1.06; } if (lv < (lod ? 1 : 2)) B.tube(P, R, lv ? 5 : lod ? 6 : 11, 1.5); if (lv) for (let i = 1; i <= N; i++) tips.push([P[i], v.clone()]);
    if (lv < 2) { const n = lv ? 3 : limbs; for (let i = 0; i < n; i++) { const t = lv ? .35 + i / n * .6 : from + (1 - from) * (i + r() * .6) / n, k = Math.min(N - 1, t * N | 0), q = P[k].clone().lerp(P[k + 1], t * N - k), a = i * 2.4 + r(), e = lv ? v.clone().add(new V3(r() - .5, r() * .5, r() - .5).multiplyScalar(1.3)).normalize() : new V3(Math.cos(a), up * (.7 + r() * .6), Math.sin(a)).normalize(); grow(q, e, lv ? l * (.45 + r() * .25) : crown * (1.05 - .55 * Math.max(0, t - .45)) * (.75 + r() * .4), w * (lv ? .5 : .4) * (1 - t * .45), lv + 1); } }
  };
  grow(new V3(0, -.4, 0), new V3((r() - .5) * .14, 1, (r() - .5) * .14).normalize(), H * .93, rad, 0);
  const c = new V3(0, H * (from + 1) / 2 + .6, 0), n = lod ? cards * .4 | 0 : cards, z = size * (lod ? 1.5 : 1); for (let i = 0; i < n; i++) { const [p, v] = tips[i * 7919 % tips.length], d = v.clone().add(new V3(r() - .5, r() * .5 - .35, r() - .5).multiplyScalar(2)).normalize(), l = z * (.75 + r() * .5); L.card(p.clone().addScaledVector(d, -.12), d, l, l * .95, r() * 3.14, .18, c, crown * 1.25, 1); } return { bark: B, leaf: L };
}
let KIT; const kinds = () => KIT ||= (() => { const both = f => [f(0), f(1)], fern = new Grow('fern'), r = rng(4); for (let i = 0; i < 12; i++) { const a = i * 2.4 + r() * .5, l = .75 + r() * .45; fern.card(new V3(0, .02, 0), new V3(Math.cos(a), .95 + r() * .5, Math.sin(a)).normalize(), l, l * .32, (r() - .5) * .4, .62, new V3(0, -.3, 0), 1.1, 3); } return { oak: both(l => broad(12, l, 'oak')), oak2: both(l => broad(31, l, 'oak', { H: 11, rad: .38, crown: 4.2, cards: 200, size: 2.2 })), birch: both(l => broad(5, l, 'birch', { H: 8, rad: .17, crown: 2.5, cards: 130, size: 1.6, up: .9 })), pine: both(l => pine(3, l)), pine2: both(l => pine(8, l, { H: 16, from: .3, wide: 3.1, rad: .3 })), fir: both(l => pine(21, l, { H: 4.6, from: .06, wide: 1.5, rad: .08 })), fern }; })();
// One street section's worth of growing things.
export class Wood {
  constructor(r) { this.r = r; this.oak = new Grow(); this.pine = new Grow(); this.leaf = new Grow('oak'); }
  tree(kind, x, y, z, s = 1, far = false) { const r = this.r, t = kinds()[kind][far ? 1 : 0], b = .85 + r() * .4, a = r() * 6.28; (/pine|fir/.test(kind) ? this.pine : this.oak).put(t.bark, x, y, z, a, s, /birch/.test(kind) ? [2.6, 2.5, 2.3] : [1, 1, 1]); this.leaf.put(t.leaf, x, y, z, a, s, /oak/.test(kind) ? [b * (.95 + r() * .5), b, b * .75] : /birch/.test(kind) ? [b * .95, b, b * .6] : [b * .9, b * 1.05, b * .9]); }
  // a dead tree: trunk and limbs only, burnt dark or bleached
  snag(kind, x, y, z, s = 1, far = false, c = [.5, .45, .42]) { (/pine|fir/.test(kind) ? this.pine : this.oak).put(kinds()[kind][far ? 1 : 0].bark, x, y, z, this.r() * 6.28, s, c); }
  fern(x, y, z, s) { const b = .8 + this.r() * .6; this.leaf.put(kinds().fern, x, y, z, this.r() * 6.28, s, [b * 1.5, b * 1.7, b]); }
  log(x, y, z, a, l, R) { const P = [], Q = []; for (let i = 0; i <= 5; i++) { const t = i / 5; P.push(new V3(x + Math.cos(a) * l * (t - .5), y + R * .7, z + Math.sin(a) * l * (t - .5))); Q.push(R * (1 - t * .3)); } P.unshift(P[0].clone().addScalar(.001)); Q.unshift(.01); P.push(P[6].clone().addScalar(.001)); Q.push(.01); this.oak.tube(P, Q, 10, 1.4, 1.15); }
}
export async function materials() {
  const L = new THREE.TextureLoader(), get = async (n, rep, data) => { const t = await L.loadAsync('assets/' + n); if (!data) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const [oak, pine, leaves, litter, dirt, dirtN, rock, wall, rust, clouds] = await Promise.all([get('wood/bark-oak.jpg', 1), get('wood/bark-pine.jpg', 1), get('wood/leaves.webp'), get('wood/litter.jpg', 1), get('land/dirt.jpg', 1), get('land/dirt-n.jpg', 1, 1), get('land/rock.jpg', 1), get('land/wall.jpg', 1), get('cars/ripper.jpg', 1), get('land/clouds.jpg', 1)]);
  const bark = (map, k) => { const m = patch(new THREE.MeshLambertMaterial({ map, vertexColors: true }), { grain: .4, wet: .8, fell: true }); m.color.setScalar(k); return m; }, solid = (t, scale, mean, k, wet) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { grain: .3, wet, ...wrap(t, scale, mean, k) });
  const leaf = patch(new THREE.MeshLambertMaterial({ map: leaves, vertexColors: true, alphaTest: .45, side: THREE.DoubleSide }), { fell: true, extra: s => { s.fragmentShader = s.fragmentShader
    .replace('#include <map_fragment>', 'vec4 t_=texture2D(map,vMapUv);{vec2 q_=vMapUv*1024.;float l_=max(0.,.5*log2(max(dot(dFdx(q_),dFdx(q_)),dot(dFdy(q_),dFdy(q_)))));t_.a*=1.+l_*.3;}/* small copies of a cut-out grow thin: give them back their leaves */{float z_=length(vViewPosition);if(z_<5.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>smoothstep(1.6,5.,z_))discard;}/* branches right at the camera fade away */diffuseColor*=t_;diffuseColor.rgb*=1.12*(1.-.22*uWet);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.35,.5,.15)))*vec3(1.02,1.,.86),.38);')
    .replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); } }); leaf.shadowSide = THREE.DoubleSide;
  return { oak: bark(oak, 1.35), pine: bark(pine, 1.2), leaf, ground: floor(litter, dirt, dirtN), rock: solid(rock, .3, '.170,.111,.067', .85, 1), wall: solid(wall, .5, '.276,.215,.155', .8, .8), scrap: solid(rust, .4, '.202,.144,.113', .9, 1), clouds, rust };
}
// How deep the water is at x, d metres along the trail: the same sum as `pu` in the ground's shader below, so keep the two alike.
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function noise(u, v) { const { data, width: n } = U.uNoise.value.image, x = u * n - .5, y = v * n - .5, i = Math.floor(x), j = Math.floor(y), at = (a, b) => data[((((b % n) + n) % n) * n + ((a % n) + n) % n) * 4] / 255; return lerp(lerp(at(i, j), at(i + 1, j), x - i), lerp(at(i, j + 1), at(i + 1, j + 1), x - i), y - j); }
export function puddle(x, d) { if (U.uWet.value < .3) return 0; const z = -(((d % 30) + 30) % 30), n1 = noise(x / 15, z / 15), n2 = noise(z / 30 + .37, x / 30 + .37), n3 = noise(x / 2.5, z / 2.5); return ss(.5, .4, n1 * .55 + n2 * .3 + n3 * .15) * ss(5.1, 3.7, Math.abs(x) + (n1 - .5) * 3.2 + (n3 - .5) * .9) * ss(.25, .85, U.uWet.value); }
// The ground: leaf litter and moss under the trees, and a trail of trodden earth with three worn paths, after Rust Bowl's rally stage. In rain it darkens and water stands in the hollows.
function floor(litter, dirt, dirtN) {
  return patch(new THREE.MeshLambertMaterial({ map: litter, vertexColors: true }), { key: 'floor', extra: s => { Object.assign(s.uniforms, { uDirt: { value: dirt }, uDirtN: { value: dirtN } }); s.fragmentShader = ('uniform sampler2D uDirt,uDirtN;\n' + s.fragmentShader).replace('#include <color_fragment>', '').replace('#include <map_fragment>', `
    vec2 u=vOp.xz;float ax=abs(u.x),n1=texture2D(uNoise,u/15.).r,n2=texture2D(uNoise,u.yx/30.+.37).r,n3=texture2D(uNoise,u/2.5).r,dst=length(vViewPosition);
    vec3 l1=texture2D(map,u/3.75).rgb,l2=texture2D(map,u.yx/7.5+.3).rgb,lit=mix(l1,l2,smoothstep(.4,.6,n1))*mix(.6,1.3,n2),d1=texture2D(uDirt,u/3.75).rgb/vec3(.386,.309,.162),d2=texture2D(uDirt,u.yx/10.+.2).rgb/vec3(.386,.309,.162);
    float moss=smoothstep(.5,.68,n2*.6+n1*.4+smoothstep(9.,4.5,ax)*.06);lit=mix(lit,vec3(.030,.040,.010)*mix(.5,1.6,n3)*d1,moss*.8);lit*=vColor;
    float k=smoothstep(5.1,3.7,ax+(n1-.5)*3.2+(n3-.5)*.9),lx=u.x-2.4*clamp(floor(u.x/2.4+.5),-1.,1.),path=smoothstep(1.02,.45,abs(lx)+(n1-.5)*.7+(n3-.5)*.3);
    vec3 mud=vec3(.150,.102,.060)*mix(d1,d2,.4)*mix(.75,1.2,n2)*mix(.72,1.35,path);float fallen=smoothstep(.10,.30,l1.r*1.3+n3*.12-.04)*(1.-path*.85);mud=mix(mud,l1*vec3(2.1,2.,2.),fallen*.8);
    vec3 col=mix(lit,mud,k);vec3 dn=texture2D(uDirtN,u/3.75).rgb;
    float pu=smoothstep(.50,.40,n1*.55+n2*.3+n3*.15)*k*smoothstep(.25,.85,uWet);col*=1.-uWet*.42;col=mix(col,vec3(.022,.019,.015),pu*.85);if(vWp.y<-.1&&uRift.z>0.){vec2 q=vWp.xy/3.4;vec3 e=mix(texture2D(uDirt,q).rgb,texture2D(uDirt,q.yx*.43+.2).rgb,.45)/vec3(.386,.309,.162);col=mix(col,vec3(.085,.066,.048)*e*mix(.6,1.3,texture2D(uNoise,vWp.xy*vec2(.05,.4)).r)*mix(1.,.45,smoothstep(-2.,-7.,vWp.y)),smoothstep(-.1,-.7,vWp.y));}/* bare earth where the bank falls away */diffuseColor.rgb*=col;`)
    .replace('#include <normal_fragment_maps>', `{vec2 g=(dn.xy*2.-1.)*mix(.5,1.1,k)*smoothstep(60.,6.,dst)*(1.-pu);
      if(uRain>.02&&dst<26.){vec2 c=u*2.4,h=floor(c);float r=fract(sin(dot(h,vec2(12.98,78.2)))*43758.5),t=fract(uTime*1.4+r);vec2 f=fract(c)-.5-(vec2(r,fract(r*7.7))-.5)*.4;float d=length(f);g+=f/(d+.01)*sin((d-t*.5)*46.)*smoothstep(.1,0.,abs(d-t*.5))*(1.-t)*.6*pu*step(r,uRain);}
      normal=normalize(normal+(viewMatrix*vec4(g.x,0.,-g.y,0.)).xyz);}`)
    .replace('#include <opaque_fragment>', 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight=mix(outgoingLight,uAir*.8*sky_,pu*(.12+.75*fr));outgoingLight+=uAir*sky_*uWet*(1.-pu)*fr*.12*k;\n#include <opaque_fragment>'); } });
}
