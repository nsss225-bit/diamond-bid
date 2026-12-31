import * as THREE from 'three';
import { terms, windy, side, swing, rise, DROP, DROP_HILLS } from './way.js';
export { THREE };
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const SHINY = []; // materials that mirror their surroundings; the weather dims them all together
export const shiny = (m, k = 1) => { m.userData.k = k; SHINY.push(m); return m; };
export const TAU = Math.PI * 2;

// Shared by every material: time for swaying leaves, and the path the trail is laid along.
export const U = { uTime: { value: 0 }, uWay: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uDrop: { value: DROP }, uNoise: { value: null }, uWet: { value: 0 }, uRain: { value: 0 }, uAir: { value: new THREE.Color(0xcfd9d6) }, uFell: { value: new THREE.Vector4() }, uRift: { value: new THREE.Vector4() }, uLamps: { value: new THREE.Vector4() } }; // uAir: the colour of the horizon, mirrored in wet things. uFell: where the Grinder has gone through the trees: side (0 both), where it is now, where it came in, which way it is going (0 none). uRift: a ravine or a hill across the forest: near edge, far edge, how deep, how high; under a hill it is dark. uLamps: how bright each lamp down there is
// The shader's side of way.js: from the straight trail the rules know to where it really runs, in world space. uWay: height, frequency, sine and cosine of the phase; two for the bends, two for the hills.
export const WAY = `uniform vec4 uWay[4];uniform float uDrop;
vec3 way(vec3 p){float u=-p.z,x=0.,t=0.,y=-uDrop*u*u;for(int i=0;i<4;i++){vec4 q=uWay[i];float a=q.y*u,s=q.z*cos(a)+q.w*sin(a),c=q.w*cos(a)-q.z*sin(a);if(i<2){x+=q.x*(s-q.z-q.w*a);t+=q.x*q.y*(c-q.w);}else y+=q.x*(s-q.z);}
float n=inversesqrt(1.+t*t);return vec3(x+p.x*n,p.y+y,p.z+p.x*t*n);}\n`;
export const Way = { d: 0, k: 0,
  at(d) { this.d = d; const k = this.k = windy(d); terms(d).forEach(([A, w, p], i) => U.uWay.value[i].set(A * k, w, Math.sin(p), Math.cos(p))); U.uDrop.value = lerp(DROP, DROP_HILLS, k); },
  bend(v) { const u = -v.z, t = swing(this.d, u, this.k), n = 1 / Math.hypot(1, t); v.z += v.x * t * n; v.x = side(this.d, u, this.k) + v.x * n; v.y += rise(this.d, u, this.k); return v; } }; // the same for a point on this side
const PROJECT = `vec4 mvPosition=vec4(transformed,1.);
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;
#endif
mvPosition=modelMatrix*mvPosition;vWp=mvPosition.xyz;mvPosition.xyz=way(mvPosition.xyz);mvPosition=viewMatrix*mvPosition;gl_Position=projectionMatrix*mvPosition;`;
// The forest sinks into a ravine or rises over a tunnel. land: 1 the ground, 2 what stands on it.
const LAND = `if(land>.5&&uRift.z+uRift.w>0.){vec4 b=modelMatrix*vec4(BASE,1.);float ax=abs(b.x),in_=min(uRift.x-b.z,b.z-uRift.y);
if(uRift.z>0.)transformed.y-=uRift.z*smoothstep(0.,2.4,in_+max(0.,ax-7.)*.12*sin(b.x*.31));
else{transformed.y+=uRift.w*smoothstep(-1.,9.,in_)*smoothstep(6.,12.,ax);if(land>1.5&&ax>4.2&&ax<9.&&in_>-1.6)transformed.y-=60.;}}\n`;
// How much daylight gets in: all of it outside, next to none deep under the hill. The lamps hang every 26 m.
const DUSK = `uniform sampler2D uNoise;uniform float uTime,uWet,uRain;uniform vec3 uAir;uniform vec4 uRift,uLamps;varying vec3 vOp,vOn,vWp;float sky_=1.;
float day(){if(uRift.w<=0.||abs(vWp.x)>6.6||vWp.y>7.2)return 1.;float i=min(uRift.x-vWp.z,vWp.z-uRift.y);return mix(1.,.11,smoothstep(-.2,2.,i)*(.45+.55*smoothstep(0.,15.,i)));}
float lamps(){if(uRift.w<=0.||abs(vWp.x)>6.6||vWp.y>7.2)return 0.;float a=uRift.x-vWp.z;if(a<0.||a>104.)return 0.;float n=floor(a/26.),z=a-n*26.-13.,k=n<.5?uLamps.x:n<1.5?uLamps.y:n<2.5?uLamps.z:uLamps.w;return k*7./(4.+z*z*.55+vWp.x*vWp.x*.4+(5.7-vWp.y)*(5.7-vWp.y)*.22);}\n`;
const LIGHTS = 'sky_=day();\n' + THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );directLight.color*=sky_*sky_;').replace('getAmbientLightIrradiance(', 'sky_*getAmbientLightIrradiance(').replace('getHemisphereLightIrradiance(', 'sky_*getHemisphereLightIrradiance(');
const FOG = THREE.ShaderChunk.fog_fragment.replace('gl_FragColor.rgb, fogColor,', 'gl_FragColor.rgb, fogColor*mix(day(),1.,uRift.w>0.?clamp((6.-uRift.x)/max(vFogDepth,1.),0.,1.):1.),');
export function makeNoise(size = 128) {
  const d = new Uint8Array(size * size * 4), grid = (n, s) => { const a = Array.from({ length: n * n }, (_, i) => { const x = Math.sin(i * 127.1 + s) * 43758.5; return x - Math.floor(x); }); return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = (x - i) ** 2 * (3 - 2 * (x - i)), g = (y - j) ** 2 * (3 - 2 * (y - j)), q = (a1, b1) => a[(b1 % n) * n + a1 % n]; return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), g); }; };
  const o = [grid(8, 1), grid(16, 2), grid(32, 3), grid(64, 4)];
  for (let i = 0; i < size * size; i++) { const u = (i % size) / size, v = Math.floor(i / size) / size, n = o[0](u, v) * .4 + o[1](u, v) * .28 + o[2](u, v) * .2 + o[3](u, v) * .12; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = n * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return U.uNoise.value = t;
}
// Adds the curved world, swaying, a grainy surface and a soft light edge to a built-in material.
// wet: how much rain darkens it and makes it shine
export function patch(mat, { grain = 0, rim = 0, wet = 0, fell = false, extra, key = '' } = {}) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = WAY + 'uniform float uTime;uniform vec4 uRift;attribute float sway,land;varying vec3 vOp,vOn,vWp;\n' + s.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp=position;vOn=abs(normal);\nif(sway>0.)transformed.xz+=sway*vec2(sin(uTime*1.7+position.x+position.z*.6),cos(uTime*1.3+position.z*.8))*.16;')
      .replace('#include <project_vertex>', '//fell\n' + LAND.replace('BASE', fell ? 'base.y>-900.?base:transformed' : 'transformed') + PROJECT);
    if (fell) s.vertexShader = 'uniform vec4 uFell;attribute vec3 base;\n' + s.vertexShader.replace('//fell', `if(uFell.w!=0.&&base.y>-900.){vec4 b=modelMatrix*vec4(base,1.);float ax=abs(b.x);
      if((uFell.x==0.?ax<9.:b.x*uFell.x>0.&&(ax<17.||abs(b.z-uFell.z)<9.&&ax<33.))&&(b.z-uFell.z)*uFell.w>-9.){float k=clamp((uFell.y-b.z)*uFell.w/8.+.2*sin(b.x*7.+b.z),0.,1.),a=1.48*k*k;vec3 d=normalize(vec3(sign(b.x)*.45,0.,uFell.w)),p=transformed-base;float u=dot(p,d);transformed+=d*(u*(cos(a)-1.)+p.y*sin(a));transformed.y+=p.y*(cos(a)-1.)-u*sin(a);}}`);
    let f = DUSK + s.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS).replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*vec3(1.,.55,.24)*lamps()*.75;\n#include <opaque_fragment>').replace('#include <fog_fragment>', FOG);
    if (grain) f = f.replace('#include <color_fragment>', `#include <color_fragment>\n{vec2 q=vOn.y>.6?vOp.xz:vOn.x>.6?vOp.zy:vOp.xy;diffuseColor.rgb*=1.+${grain.toFixed(2)}*((texture2D(uNoise,q*.1).r-.5)*1.3+(texture2D(uNoise,q*.7).r-.5));}`);
    if (wet) f = f.replace('#include <opaque_fragment>', `{float w_=uWet*${wet.toFixed(2)};outgoingLight*=1.-w_*(.16+.2*vOn.y);outgoingLight+=uAir*sky_*w_*(.03+.5*pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.))*(.4+.6*vOn.y);}\n#include <opaque_fragment>`);
    if (rim) f = f.replace('#include <opaque_fragment>', `outgoingLight+=sky_*vec3(1.,.93,.8)*${rim.toFixed(2)}*pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);\n#include <opaque_fragment>`);
    s.fragmentShader = f; if (extra) extra(s);
  };
  mat.customProgramCacheKey = () => `${grain}|${rim}|${wet}|${fell}|${key || (extra ? extra.toString().length : 0)}`; return mat;
}

// Wraps a photographed surface round any shape, from three sides, over its painted colours. mean: the photo's average colour, so paint keeps its own.
export const wrap = (tex, scale, mean, k = 1) => ({ key: 'wrap' + scale + k + mean, extra: s => { s.uniforms.uWrap = { value: tex }; s.fragmentShader = 'uniform sampler2D uWrap;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  {vec3 w=vOn*vOn*vOn;w/=w.x+w.y+w.z;vec3 t=(texture2D(uWrap,vOp.zy*${scale.toFixed(3)}).rgb*w.x+texture2D(uWrap,vOp.xz*${scale.toFixed(3)}).rgb*w.y+texture2D(uWrap,vOp.xy*${scale.toFixed(3)}).rgb*w.z)/vec3(${mean});diffuseColor.rgb*=mix(vec3(1.),t,${k.toFixed(2)});}`); } });

// Collects coloured shapes and melts them into one geometry, so a whole street is a single draw call.
const col = new THREE.Color(), col2 = new THREE.Color(), v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), mat4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), eul = new THREE.Euler(), quat = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
export class Kit {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; this.m = new THREE.Matrix4(); }
  // at [x,y,z], rot [x,y,z], size number or [x,y,z]; lo is the colour at the shape's foot; sway makes the top move
  add(g, color, { at = [0, 0, 0], rot = [0, 0, 0], size = 1, lo, sway = 0 } = {}) {
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox, P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3; mat4.compose(v3.set(...at), quat.setFromEuler(eul.set(...rot)), Array.isArray(size) ? n3.set(...size) : n3.set(size, size, size)).premultiply(this.m); nm.getNormalMatrix(mat4);
    const m = mat4.clone(); col.set(color); col2.set(lo ?? color); if (lo === undefined) col2.multiplyScalar(.72);
    for (let i = 0; i < P.count; i++) {
      const t = (P.getY(i) - b.min.y) / (b.max.y - b.min.y || 1); v3.fromBufferAttribute(P, i).applyMatrix4(m); n3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      this.p.push(v3.x, v3.y, v3.z); this.n.push(n3.x, n3.y, n3.z); this.c.push(lerp(col2.r, col.r, t), lerp(col2.g, col.g, t), lerp(col2.b, col.b, t)); this.s.push(sway * t);
    }
    if (g.index) for (const i of g.index.array) this.i.push(base + i); else for (let i = 0; i < P.count; i++) this.i.push(base + i);
    return this;
  }
  within(at, ry, size, fn) { const old = this.m.clone(); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), one.clone().multiplyScalar(size))); fn(this); this.m.copy(old); return this; }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), k)); f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('sway', this.s, 1); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
// ---------- shapes ----------
const memo = {}; const m1 = (k, f) => memo[k] ||= f();
export const BOX = (r = .08) => m1('b' + r, () => { // unit cube with softened edges
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), P = g.attributes.position, N = g.attributes.normal, h = .5 - r;
  for (let i = 0; i < P.count; i++) { v3.fromBufferAttribute(P, i); const snap = v => Math.abs(v) < .4 ? Math.sign(v) * h : v; v3.set(snap(v3.x), snap(v3.y), snap(v3.z)); n3.set(clamp(v3.x, -h, h), clamp(v3.y, -h, h), clamp(v3.z, -h, h)); v3.sub(n3); if (v3.lengthSq() > 1e-9) { v3.normalize(); N.setXYZ(i, v3.x, v3.y, v3.z); v3.multiplyScalar(r); } v3.add(n3); P.setXYZ(i, v3.x, v3.y, v3.z); }
  return g;
});
export const CUBE = () => m1('cube', () => new THREE.BoxGeometry(1, 1, 1));
export const CYL = (top = 1, seg = 10) => m1(`c${top},${seg}`, () => new THREE.CylinderGeometry(top, 1, 1, seg, 1).translate(0, .5, 0));
export const BALL = (a = 12, b = 8) => m1(`s${a},${b}`, () => new THREE.SphereGeometry(1, a, b));
export const BLOB = k => m1('blob' + k, () => { // a lumpy ball for leaves and rocks
  const g = new THREE.SphereGeometry(1, 10, 7), P = g.attributes.position; for (let i = 0; i < P.count; i++) { v3.fromBufferAttribute(P, i); const n = Math.sin(v3.x * 5 + k * 9) * Math.sin(v3.y * 4 + k * 5) * Math.cos(v3.z * 5 + k * 3); v3.multiplyScalar(1 + n * .2); P.setXYZ(i, v3.x, v3.y, v3.z); } g.computeVertexNormals(); return g;
});
export const LEAF = (w = .3, droop = .6, fold = .25) => m1(`l${w},${droop},${fold}`, () => { // grows along +z, folded on its spine
  const n = 6, p = [], idx = []; for (let i = 0; i <= n; i++) { const t = i / n, y = Math.sin(t * 1.6) * .32 - droop * t * t, h = w * Math.sin(Math.PI * Math.min(1, t * .93 + .07)) ** .7; p.push(-h, y - h * fold, t, 0, y, t, h, y - h * fold, t); if (i < n) { const a = i * 3; for (const k of [0, 1]) idx.push(a + k, a + k + 3, a + k + 1, a + k + 1, a + k + 3, a + k + 4); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
});
export const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export function bananaShape(s = 1) { const a = new THREE.Shape(); a.moveTo(-.55 * s, .3 * s); a.bezierCurveTo(-.4 * s, -.45 * s, .3 * s, -.55 * s, .62 * s, .12 * s); a.lineTo(.54 * s, .2 * s); a.bezierCurveTo(.25 * s, -.15 * s, -.2 * s, -.1 * s, -.42 * s, .34 * s); a.closePath(); return a; }
