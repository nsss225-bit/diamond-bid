/* Sky, procedural surfaces, baked lamp light and everything drawn after the 3D scene. */
import { THREE, V3, V3 as Vec3, M4, G, clamp, lerp, sstep, noise, fbm, rng } from './core.js';

export const SUN = new V3(-.6, .742, .3).normalize();
/* Uniforms shared by every material */
export const U = {
  time: { value: 0 }, power: { value: 1 }, alarm: { value: 0 }, thermal: { value: 0 }, player: { value: new V3() }, scoped: { value: 0 },
  expo: { value: 1 }, lamp: { value: null }, grime: { value: null }, lampR: { value: new THREE.Vector4(0, 0, 1, 1) },
};

export const SKY = `
uniform vec3 uSun;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 hazeCol(vec3 d){ float s=pow(clamp(dot(normalize(vec3(d.x,.0,d.z)),normalize(vec3(uSun.x,0.,uSun.z)))*.5+.5,0.,1.),3.); return mix(vec3(.40,.50,.63),vec3(.74,.72,.68),s*.8); }`;

const VQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

let skyT;
export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uTime: U.time, uTh: U.thermal, uDisc: { value: 1 }, tSky: { value: skyT }, uOff: { value: .59497 - Math.atan2(SUN.z, SUN.x) / (Math.PI * 2) } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999995;}',
    fragmentShader: SKY + `
    varying vec3 vD;uniform float uTime,uTh,uDisc,uOff;uniform sampler2D tSky;
    void main(){ vec3 d=normalize(vD); if(uTh>.5){gl_FragColor=vec4(vec3(.015+.03*max(d.y,0.)),1.);return;}
      float row=(1.5707963-asin(clamp(d.y,-1.,1.)))/3.14159265*1024./552.; vec3 c=texture2D(tSky,vec2(fract(atan(d.z,d.x)/6.2831853+uOff),1.-min(row,.995))).rgb; c=c*c*5.; { float lm=dot(c,vec3(.3,.6,.1)); c=mix(vec3(lm),c,mix(.42,.80,uDisc))*vec3(1.12,1.12,1.06); }
      /* ringed planet, washed out by daylight */
      vec3 pc=normalize(vec3(.40,.40,-.82)); vec3 px=normalize(cross(pc,vec3(.25,1.,0.))),py=cross(px,pc);
      vec2 p=vec2(dot(d,px),dot(d,py))/max(dot(d,pc),.01)/.17; float r=length(p); float front=step(0.,dot(d,pc));
      vec3 n=vec3(p,sqrt(max(0.,1.-r*r))); float lit=smoothstep(-.1,.8,dot(n,normalize(vec3(-.75,.45,.35)))); float body=smoothstep(1.,.988,r)*front;
      float bands=fb(vec2(p.y*7.+fb(p*3.)*1.6,p.x*.8)); vec3 pl=mix(vec3(.50,.54,.60),vec3(.86,.82,.76),bands)*lit;
      vec2 q=mat2(.94,.34,-.34,.94)*p; q.y*=4.2; float rr=length(q); float ring=smoothstep(1.28,1.34,rr)*smoothstep(2.25,2.1,rr)*(.35+.65*smoothstep(.25,.75,vn(vec2(rr*19.,3.))))*front;
      float cloud=smoothstep(.55,1.1,dot(c,vec3(.33)))*.8; float vis=(1.-cloud)*smoothstep(.02,.3,d.y); float inFront=step(q.y,0.);
      c+=pl*body*vis*.40; c+=vec3(.62,.60,.56)*ring*(1.-body*(1.-inFront))*vis*.30;
      c+=uDisc*vec3(1.,.92,.8)*(pow(max(dot(d,uSun),0.),900.)*6.);
      c=mix(c,hazeCol(d)*1.02,smoothstep(.07,-.01,d.y)*uDisc); if(d.y<0.&&uDisc<.5)c=vec3(.13,.125,.105);
      gl_FragColor=vec4(c,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
export function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), sky = makeSky(); sky.material.uniforms.uDisc.value = 0;
  /* the sky shader ignores translation, so it works inside the cube camera */
  sc.add(sky);
  const t = pm.fromScene(sc, 0, .1, 100).texture; pm.dispose(); return t;
}

/* ---------- procedural surfaces ---------- */
/* f(u,v) writes o = [r,g,b (0-255 sRGB), height 0-1, roughness 0-1] */
function surface(size, f, bump = 2) {
  const A = new Uint8Array(size * size * 4), N = new Uint8Array(size * size * 4), R = new Uint8Array(size * size * 4), hh = new Float32Array(size * size), o = [0, 0, 0, 0, 1];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    f(x / size, y / size, o); const i = y * size + x, k = i * 4; hh[i] = o[3];
    A[k] = clamp(o[0], 0, 255); A[k + 1] = clamp(o[1], 0, 255); A[k + 2] = clamp(o[2], 0, 255); A[k + 3] = clamp(o[3]) * 255; R[k + 1] = clamp(o[4]) * 255; R[k + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, k = i * 4, w = a => (a + size) % size;
    let nx = (hh[y * size + w(x - 1)] - hh[y * size + w(x + 1)]) * bump, ny = (hh[w(y - 1) * size + x] - hh[w(y + 1) * size + x]) * bump, l = 1 / Math.hypot(nx, ny, 1);
    N[k] = (nx * l * .5 + .5) * 255; N[k + 1] = (ny * l * .5 + .5) * 255; N[k + 2] = (l * .5 + .5) * 255; N[k + 3] = 255;
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { map: T(A, true), normalMap: T(N), roughnessMap: T(R) };
}
const line = (x, w) => { const d = Math.abs(x - Math.round(x)); return d < w ? 1 - d / w : 0; };
export function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* Every lit material goes through here: baked lamps, indoor darkness, alarm light, thermal view. */
const PATCH = `
  { vec3 wp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz; vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);
    vec2 lu=(wp.xz+wn.xz*.55-uLampR.xy)*uLampR.zw;
    if(lu.x>0.&&lu.y>0.&&lu.x<1.&&lu.y<1.){ vec4 L=texture2D(uLampT,lu); float roof=L.a*8.; float ind=step(.4,roof)*(1.-smoothstep(roof-.25,roof-.05,wp.y));
      reflectedLight.indirectDiffuse*=mix(1.,.5,ind); reflectedLight.indirectSpecular*=mix(1.,.4,ind);
      vec3 lc=L.rgb*L.rgb*6.*uPower; lc=mix(lc,vec3(lc.r+lc.g+lc.b)*vec3(.75,.05,.03)*(.55+.45*sin(uTime*5.)),uAlarm*.55);
      float hf=exp(-max(wp.y-2.2,0.)*mix(.30,.05,ind)); float wf=.62+.38*wn.y; wf=mix(wf,.9,ind*.6)*mix(.28,1.9,ind);
      reflectedLight.indirectDiffuse+=lc*hf*wf*diffuseColor.rgb;
      reflectedLight.indirectSpecular+=lc*hf*.05*(1.-material.roughness)*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.)*4.; } }`;
const GRIME = `
  { vec3 wp=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz; vec3 wn=normalize((vec4(vNormal,0.)*viewMatrix).xyz); float side=1.-smoothstep(.35,.7,abs(wn.y)); vec2 pq=abs(wn.x)>abs(wn.z)?wp.zy:wp.xy;
    float big=texture2D(uGrime,mix(wp.xz,pq,side)*.043).r, mid=texture2D(uGrime,mix(wp.xz,pq,side)*.21+.37).r, str=texture2D(uGrime,vec2(pq.x*.31,pq.y*.018)).r;
    diffuseColor.rgb*=mix(.70,1.16,big)*mix(.86,1.1,mid); diffuseColor.rgb*=1.-side*smoothstep(.52,.78,str)*.42;
    float foot=side*smoothstep(1.25,0.,wp.y+(mid-.5)*1.1)*step(-.4,wp.y); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.165,.128,.088)*(.6+mid*.7),foot*.62); }`;
export function lit(mat, o = {}) {
  const heat = o.heat || { value: 0 }; mat.userData.heat = heat; mat.userData.o = o;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLampT: U.lamp, uLampR: U.lampR, uPower: U.power, uAlarm: U.alarm, uTime: U.time, uTherm: U.thermal, uHeat: heat, uPlayer: U.player, uGrime: U.grime }, o.uniforms || {});
    s.vertexShader = 'uniform float uTime;uniform vec3 uPlayer;\n' + (o.vhead || '') + '\n' + s.vertexShader;
    if (o.vertex) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vertex);
    if (o.vnormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnormal);
    s.fragmentShader = 'uniform sampler2D uGrime;uniform sampler2D uLampT;uniform vec4 uLampR;uniform float uPower,uAlarm,uTime,uTherm,uHeat;uniform vec3 uPlayer;\n' + (o.fhead || '') + '\n' + s.fragmentShader
      .replace('#include <map_fragment>', (o.map || '#include <map_fragment>') + (o.grime ? GRIME : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.powered ? 'totalEmissiveRadiance*=uPower;' : '') + (o.emissive || ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + PATCH)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if(uTherm>.5){ float l=dot(gl_FragColor.rgb,vec3(.3,.5,.2)); float f=abs(dot(normal,normalize(vViewPosition)));
          gl_FragColor.rgb=uHeat>0.?vec3(uHeat*(.62+.38*f)):vec3(min(l*.5,.26)); }
        ${o.tail || ''}`);
  };
  mat.customProgramCacheKey = () => o.key || 'lit' + (o.powered ? 'p' : '') + (o.grime ? 'g' : ''); return mat;
}

export const M = {};
export const TX = {};
const PIC = {}; const tl = new THREE.TextureLoader();
export const maps = (k, rep = true) => ({ map: PIC[k + '_c'], normalMap: PIC[k + '_n'], ...(PIC[k + '_r'] ? { roughnessMap: PIC[k + '_r'] } : {}) });
export const pic = k => PIC[k];
/* scanned surfaces: colour, normal and roughness photographs */
export async function loadPictures() {
  const get = async (n, srgb, ext = '.jpg') => { const t = await tl.loadAsync('assets/tex/' + n + ext); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; PIC[n] = t; return t; };
  const L = []; for (const k of ['conc', 'cpan', 'cdark', 'metal', 'plate', 'fabric', 'rubber', 'plaster', 'tiles', 'asphalt', 'pave', 'rock', 'mud', 'turf', 'trail', 'planks']) L.push(get(k + '_c', 1), get(k + '_n'), get(k + '_r'));
  for (const k of ['bark', 'twig', 'rk1', 'rk2', 'rk3']) L.push(get(k + '_c', 1), get(k + '_n')); for (const k of ['needles', 'pinefar', 'leaves', 'grasstall', 'grass', 'd_leak', 'd_rust', 'd_crack', 'd_oil', 'd_tyre', 'd_dirt']) L.push(get(k, 1, '.webp'));
  L.push(tl.loadAsync('assets/tex/sky.jpg').then(t => { t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; skyT = t; })); await Promise.all(L);
}
export function makeMaterials() {
  const F = (u, v, s, o = 4) => fbm(u * s, v * s, o, s);
  U.grime.value = surface(256, (u, v, o) => { const n = clamp((F(u, v, 8, 6) - .5) * 1.9 + .5) * 255; o[0] = o[1] = o[2] = n; o[3] = 1; }, 1).map; U.grime.value.colorSpace = THREE.NoColorSpace; U.grime.value.needsUpdate = true;
  const corr = surface(512, (u, v, o) => {
    const w = .5 + .5 * Math.sin(u * Math.PI * 16), sq = sstep(.25, .75, w), n = F(u, v, 8), rust = sstep(.6, .72, F(u + .4, v, 16, 4) + (v < .06 || v > .94 ? .1 : 0)); const c = 205 + n * 40 - (1 - sq) * 34;
    o[0] = lerp(c, 118, rust); o[1] = lerp(c, 74, rust); o[2] = lerp(c, 48, rust); o[3] = sq; o[4] = .5 + rust * .4 + n * .1;
  }, 5);

  const S = (p, o) => lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...p }), o), P = (k, p = {}, o = {}) => S({ ...maps(k), ...p }, { grime: 1, ...o });
  M.concrete = P('conc', { color: 0xb9b4a8 }); M.panel = P('cpan', { color: 0xc4c2b8 }); M.white = P('plaster', { color: 0xf2efe6 }); M.dark = P('metal', { color: 0x4c535a, metalness: .55, roughness: .95 });
  M.floor = P('tiles', { color: 0xb8bab8 }); M.plate = P('plate', { color: 0x9aa2a6, metalness: .7 }); M.wood = P('planks', { color: 0xb09c86 }); M.sand = P('fabric', { color: 0x9c8660, normalScale: new THREE.Vector2(1.6, 1.6) }); M.cdark = P('cdark', { color: 0xa9aaa6 });
  M.contA = S({ ...corr, color: 0xa04a30, metalness: .25 }, { grime: .3 }); M.contB = S({ ...corr, color: 0x46706e, metalness: .25 }, { grime: .3 }); M.contC = S({ ...corr, color: 0xb0a27e, metalness: .25 }, { grime: .3 });
  M.olive = P('metal', { color: 0x6a7050, metalness: .35 }); M.fuel = P('metal', { color: 0xd8502c, metalness: .35 }); M.black = P('rubber', { color: 0x55565a, metalness: .05 }); M.steel = P('metal', { color: 0x9aa0a4, metalness: .9, roughness: .8 });
  M.hazard = S({ map: canvasTex(256, 256, (c) => { c.scale(2, 2); c.fillStyle = '#c79a1e'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#17181a'; for (let i = -2; i < 4; i++) { c.beginPath(); c.moveTo(i * 64, 128); c.lineTo(i * 64 + 32, 128); c.lineTo(i * 64 + 160, 0); c.lineTo(i * 64 + 128, 0); c.fill(); } for (let i = 0; i < 260; i++) { c.globalAlpha = Math.random() * .5; c.fillStyle = i % 3 ? '#5a5248' : '#2a2622'; c.fillRect(Math.random() * 128, Math.random() * 128, Math.random() * 7, Math.random() * 2); } }, true), normalMap: PIC.metal_n, roughness: .7 }, { grime: 1 });
  M.rock = P('rock', { color: 0xcfc6b8 }, { grime: 0 }); for (const i of [1, 2, 3]) M['rk' + i] = S({ map: PIC[`rk${i}_c`], normalMap: PIC[`rk${i}_n`], roughness: .95, color: new THREE.Color(1.15, 1.02, .86) });
  const D = (k, o = 1) => lit(new THREE.MeshStandardMaterial({ map: PIC['d_' + k], transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .9 }), {}); M.dLeak = D('leak', .8); M.dRust = D('rust', .85); M.dCrack = D('crack', .7); M.dOil = D('oil', .55); M.dTyre = D('tyre', .6); M.dDirt = D('dirt', .8);
  const E = (c, i, p = true) => S({ color: 0x050505, emissive: c, emissiveIntensity: i, roughness: .6 }, { powered: p });
  M.eWarm = E(0xffc98a, 9); M.eCold = E(0xbfe4ff, 8); M.eRed = E(0xff2a18, 7); M.eRedB = E(0xff2a18, 7, false); M.eMint = E(0x54ffd0, 5, false); M.eAmber = E(0xff9a2a, 6);
  M.glass = S({ color: 0x5f7f86, roughness: .04, metalness: .65, transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide });
  M.screen = S({ color: 0x020304, roughness: .3, emissive: 0xffffff, emissiveIntensity: 2.4, emissiveMap: canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#071015'; c.fillRect(0, 0, w, h); const r = rng(5); for (let s = 0; s < 2; s++) { const x0 = s * 256; c.strokeStyle = s ? '#ff5a3c' : '#4fd9c4'; c.fillStyle = c.strokeStyle; c.lineWidth = 2; c.strokeRect(x0 + 12, 12, 232, 232); c.globalAlpha = .8; for (let i = 0; i < 9; i++) c.fillRect(x0 + 22, 26 + i * 12, 30 + r() * 80, 4); c.beginPath(); for (let i = 0; i < 30; i++) c.lineTo(x0 + 130 + i * 3.4, 60 + r() * 40); c.stroke(); c.beginPath(); c.arc(x0 + 180, 180, 42, 0, 7); c.stroke(); c.beginPath(); c.arc(x0 + 180, 180, 24, 0, 5); c.stroke(); for (let i = 0; i < 12; i++) c.fillRect(x0 + 24 + i * 8, 230 - r() * 70, 5, 70); c.globalAlpha = 1; }
  }) }, { powered: true });
  const emblem = (c, x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = .12; c.beginPath(); c.moveTo(-1, -.75); c.lineTo(1, -.75); c.lineTo(0, 1.05); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, -.2, .3, 0, 7); c.fill(); c.fillRect(-1.5, -.8, .32, .12); c.fillRect(1.18, -.8, .32, .12); c.beginPath(); c.moveTo(-1.35, -.45); c.lineTo(-.2, 1.5); c.moveTo(1.35, -.45); c.lineTo(.2, 1.5); c.stroke(); c.restore(); };
  TX.emblem = emblem;
  M.banner = S({ side: THREE.DoubleSide, roughness: .9, map: canvasTex(256, 768, (c, w, h) => { c.fillStyle = '#7d1410'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1010'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); c.fillStyle = c.strokeStyle = '#e6d9c4'; emblem(c, w / 2, 230, 70); c.fillRect(40, 440, 176, 6); c.font = '700 40px sans-serif'; c.textAlign = 'center'; c.fillText('ORDINATE', w / 2, 500); c.globalAlpha = .25; for (let i = 0; i < 400; i++) { c.fillStyle = i % 2 ? '#000' : '#a33'; c.fillRect(Math.random() * w, Math.random() * h, 2, 30); } }) }, { key: 'banner', vertex: 'transformed.z+=sin(uTime*1.7+position.x*.8+position.y*1.3)*.12*(1.-uv.y);', map: '#ifdef USE_MAP\n vec2 bu=vMapUv; if(!gl_FrontFacing)bu.x=1.-bu.x; diffuseColor*=texture2D(map,bu);\n#endif' });
  /* foliage: light bends over the crown, and leaves glow a little against the sun */
  const leaf = (map, key, o = {}) => lit(new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: .85, alphaToCoverage: G.quality > 0, color: o.color ?? 0xffffff }), { key, vhead: 'varying float vUp;' + (o.vhead || ''), uniforms: o.uniforms, fhead: 'varying float vUp;', vertex: o.vertex, vnormal: o.vnormal, map: '#include <map_fragment>\n' + (o.map || ''), normal: 'normal=normalize(vNormal);' });
  M.pine = leaf(PIC.needles, 'pine', { color: 0xd8dcc8, vertex: 'vec3 ip=instanceMatrix[3].xyz; float sw=position.y*.010; transformed.x+=sin(uTime*1.1+ip.x)*sw+sin(uTime*3.1+position.x*2.+ip.z)*.02; transformed.z+=cos(uTime*.9+ip.z)*sw; vUp=smoothstep(1.,10.,position.y);', vnormal: 'objectNormal=normalize(vec3(position.x,(position.y-5.)*.35+.8,position.z)+objectNormal*.35);', map: 'diffuseColor.rgb*=mix(.5,1.15,vUp);' });
  M.pineFar = leaf(PIC.pinefar, 'pinefar', { color: 0xd8dcc8, vertex: 'vUp=1.;', vnormal: 'objectNormal=normalize(vec3(position.x*.3,1.,position.z*.3));' });
  M.bush = leaf(PIC.leaves, 'bush', { color: 0xc6c8a4, vertex: 'vec3 ip=instanceMatrix[3].xyz; transformed.x+=sin(uTime*1.6+ip.x+position.y*2.)*.03*position.y; vUp=smoothstep(.0,.8,position.y);', vnormal: 'objectNormal=normalize(vec3(position.x,.8+position.y*.4,position.z)+objectNormal*.3);', map: 'diffuseColor.rgb*=mix(.45,1.1,vUp);' });
  M.bark = S({ map: PIC.bark_c, normalMap: PIC.bark_n, color: 0xc8bcae }); M.twig = S({ map: PIC.twig_c, normalMap: PIC.twig_n }); M.leaf = leaf;
}

/* ---------- after-effects (depth-based chain first built for the battle royale in /shooter) ---------- */
export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const P = (uniforms, fs) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VQ, fragmentShader: 'varying vec2 vUv;' + fs });
    const v = x => ({ value: x }), ip = v(new M4()), cw = v(new M4()), px = () => v(new THREE.Vector2());
    this.ao = P({ tD: v(null), ip, p: v(new THREE.Vector2()), px: px() }, `uniform sampler2D tD;uniform mat4 ip;uniform vec2 p,px;
      vec3 P(vec2 u){vec4 q=ip*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.);return q.xyz/q.w;}
      void main(){ vec2 U_=(floor(gl_FragCoord.xy)*2.+.5)*px; float d=texture2D(tD,U_).x; if(d>.9999999||d<.021){gl_FragColor=vec4(1.);return;}
        vec3 c=P(U_); vec3 l=P(U_-vec2(px.x,0.)),r=P(U_+vec2(px.x,0.)),b=P(U_-vec2(0.,px.y)),t=P(U_+vec2(0.,px.y));
        vec3 dx=abs(r.z-c.z)<abs(c.z-l.z)?r-c:c-l, dy=abs(t.z-c.z)<abs(c.z-b.z)?t-c:c-b; vec3 n=normalize(cross(dx,dy));
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, o=0.; float R=clamp(-c.z*.09,.45,2.2); vec2 s=min(R*p*.5/(-c.z),vec2(.2));
        for(int i=0;i<10;i++){float f=(float(i)+.6)/10.; float g=a+float(i)*2.4; vec3 v=P(U_+vec2(cos(g),sin(g))*s*f)-c; float q=dot(v,v); o+=max(dot(v,n)-.004*-c.z-.01,0.)/(q+.02)*smoothstep(R*R*1.6,0.,q);}
        o=1.-clamp(o*.2*R,0.,.88); gl_FragColor=vec4(mix(o,1.,smoothstep(120.,260.,-c.z)));}`);
    this.bright = P({ t: v(null), tD: v(null), px: px() }, `uniform sampler2D t,tD;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=min(texture2D(t,vUv+o*px).rgb,vec3(12.));}
      c/=4.;float l=max(c.r,max(c.g,c.b));float sky=step(.9999999,texture2D(tD,vUv).x);gl_FragColor=vec4(c*smoothstep(2.4,5.,l),sky*smoothstep(2.6,5.,l));}`);
    this.blur = P({ t: v(null), px: px() }, `uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,vUv)*4.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(t,vUv+o*px)*2.;c+=texture2D(t,vUv+vec2(i<2?float(i)*2.-1.:0.,i<2?0.:float(i)*2.-5.)*px*2.);}gl_FragColor=c/16.;}`);
    this.up = P({ a: v(null), b: v(null), px: px(), k: v(.75) }, `uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(b,vUv+o*px);}gl_FragColor=texture2D(a,vUv)+c*.25*k;}`);
    this.rays = P({ t: v(null), s: v(new V3()) }, `uniform sampler2D t;uniform vec3 s;void main(){vec2 d=(s.xy-vUv)/20.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=vUv+d*j;float o=0.,w=1.;for(int i=0;i<20;i++){o+=texture2D(t,clamp(u,0.,1.)).a*w;u+=d;w*=.95;}gl_FragColor=vec4(o/13.*s.z);}`);
    this.final = P({ t: v(null), tD: v(null), tAO: v(null), tB: v(null), tR: v(null), ip, cw, uSun: v(SUN), px: px(), on: v(new V3(1, 1, 1)), hurt: v(0), time: U.time, cam: v(new V3()), th: U.thermal, scope: v(0), sway: v(new THREE.Vector2()), cloak: v(0), flash: v(0), fade: v(1), asp: v(1), grey: v(0), alarm: U.alarm, expo: U.expo }, SKY + `
      uniform sampler2D t,tD,tAO,tB,tR;uniform mat4 ip,cw;uniform vec2 px,sway;uniform vec3 on,cam;uniform float hurt,time,th,scope,cloak,flash,fade,asp,grey,alarm,expo;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      float hexd(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.866)),p.x);}
      vec2 hexg(vec2 u,out vec2 id){vec2 r=vec2(1.,1.732),h=r*.5;vec2 a=mod(u,r)-h,b=mod(u-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;id=u-g;return g;}
      vec3 heat(float x){vec3 c=mix(vec3(.02,.02,.05),vec3(.22,.05,.32),smoothstep(0.,.25,x));c=mix(c,vec3(.95,.25,.12),smoothstep(.3,.55,x));c=mix(c,vec3(1.,.75,.2),smoothstep(.5,.75,x));return mix(c,vec3(1.,1.,.92),smoothstep(.75,1.,x));}
      void main(){ vec2 uv=vUv; vec2 e=uv-.5; vec2 s=vec2(e.x*asp,e.y)-sway; float r=length(s);
        float tube=0.; if(scope>.01){ float rr=r/.455; tube=smoothstep(.985,1.01,rr); uv+=e*(-.05*rr*rr)*scope*step(rr,1.); }
        vec3 hx=vec3(0.); if(cloak>.001){ vec2 id; vec2 g=hexg(vec2(e.x*asp,e.y)*15.,id); float rim=smoothstep(.22,.75,length(e*vec2(1.2,1.1))); float ed=smoothstep(.40,.5,hexd(g)); float ph=.5+.5*sin(time*3.+h21(id)*6.28+length(id)*.8); uv+=g*.006*rim*cloak; hx=vec3(.25,.95,.8)*(ed*.55+ph*.10)*rim*cloak; }
        vec3 c; if(scope>.5&&tube<.99){ float k=.0035*r*r*5.; c=vec3(texture2D(t,uv+e*k).r,texture2D(t,uv).g,texture2D(t,uv-e*k).b);} else { c=texture2D(t,uv).rgb; vec3 nb=min(texture2D(t,uv+vec2(px.x,0.)).rgb,8.)+min(texture2D(t,uv-vec2(px.x,0.)).rgb,8.)+min(texture2D(t,uv+vec2(0.,px.y)).rgb,8.)+min(texture2D(t,uv-vec2(0.,px.y)).rgb,8.); c=max(c+(min(c,8.)-nb*.25)*.32,c*.6); }
        float d=texture2D(tD,uv).x;
        if(th>.5){ float x=max(c.r,max(c.g,c.b)); c=heat(clamp(x,0.,1.)); c+=(h21(gl_FragCoord.xy+fract(time)*91.)-.5)*.05; c*=.93+.07*sin(gl_FragCoord.y*1.6); }
        else {
        vec4 q=ip*vec4(vec3(uv,d)*2.-1.,1.); vec3 vp=q.xyz/q.w; float L=length(vp); vec3 rd=normalize((cw*vec4(vp,0.)).xyz);
        if(d<.9999999&&d>.021){
          if(on.x>.5){float a=0.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);a+=texture2D(tAO,uv+o*px).r;}a*=.25;c*=mix(vec3(a),vec3(1.),vec3(.06,.05,.07)*(1.-a));}
          /* valley mist: thick near the ground, thin up on the ridge */
          float b=.085,y=rd.y,ty=abs(y)<1e-4?1e-4:y; float I=exp(-b*max(cam.y+1.,0.))*(1.-exp(-clamp(b*L*ty,-30.,30.)))/(b*ty);
          float f=1.-exp(-(.0011*I+.00052*L)); f*=mix(1.,.55,scope); c=mix(c,hazeCol(rd),clamp(f,0.,.97)); }
        c+=texture2D(tB,uv).rgb*.22*on.y; c+=vec3(1.2,1.05,.85)*texture2D(tR,uv).r*.22*on.z;
        c*=expo; c*=1.-dot(e,e)*.42*(1.-scope*.6); c+=flash*vec3(1.,.9,.75);
        c=aces(c); float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,1.12-grey*.85-cloak*.3); c=mix(c,c*vec3(.93,1.0,1.07),.5*(1.-g)); c=mix(c,c*vec3(1.05,1.01,.94),.5*g); c=mix(c,c*c*(3.-2.*c),.22); c=mix(c,c*vec3(.75,1.08,1.05)+vec3(0.,.012,.012),cloak*.6);
        float ed=smoothstep(.25,.85,length(e*vec2(1.15,1.1))*1.35); float sp=.6+.4*fb(vec2(e.x*asp,e.y)*9.); c=mix(c,vec3(.36,.012,.008),ed*hurt*sp*.78);
        c=pow(max(c,0.),vec3(1./2.2)); }
        c+=hx; if(scope>.01){ float rr=r/.455; c*=mix(1.,smoothstep(1.02,.80,rr)*.85+.15,scope); vec3 body=vec3(.012,.013,.015)+vec3(.05,.07,.075)*smoothstep(.03,0.,abs(rr-1.045))*(.4+.6*smoothstep(-.4,.4,s.y+s.x*.4)); c=mix(c,body,tube*scope); }
        c+=(h21(gl_FragCoord.xy+fract(time*7.)*57.)-.5)*.012; gl_FragColor=vec4(c*fade,1.);}`);
  }
  size(w, h, q) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h && q === this.q) return; this.w = w; this.h = h; this.q = q;
    for (const k of ['rt', 'aoRT', 'rayRT']) this[k]?.dispose(); this.b?.flat().forEach(x => x.dispose());
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(4, a >> 0), Math.max(4, b >> 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt = T(w, h, { depthBuffer: true, samples: q > 0 ? 4 : 0 }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.aoRT = T(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.rayRT = T(w / 4, h / 4);
    this.b = [4, 8, 16, 32].map(k => [T(w / k, h / k), T(w / k, h / k)]);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam, vm, vmCam) {
    const r = this.r, { ao, bright, blur, up, rays, final } = this, D = this.rt.depthTexture;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    /* the weapon is drawn into a thin slice at the front of the depth buffer so it never clips into walls */
    if (vm) { const gl = r.getContext(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; gl.depthRange(0, .02); r.render(vm, vmCam); gl.depthRange(0, 1); r.shadowMap.autoUpdate = sh; }
    ao.uniforms.ip.value.copy(cam.projectionMatrixInverse); final.uniforms.cw.value.copy(cam.matrixWorld); final.uniforms.cam.value.setFromMatrixPosition(cam.matrixWorld);
    const hi = this.q > 0 && U.thermal.value < .5; let ray = 0;
    if (hi) { ao.uniforms.tD.value = D; ao.uniforms.p.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); ao.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(ao, this.aoRT); }
    bright.uniforms.t.value = this.rt.texture; bright.uniforms.tD.value = D; bright.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(bright, this.b[0][0]);
    if (hi) {
      const s = SUN.clone().multiplyScalar(1000).add(final.uniforms.cam.value), f = new Vec3(); cam.getWorldDirection(f); const facing = f.dot(SUN); s.project(cam); ray = sstep(.15, .7, facing) * (1 - final.uniforms.scope.value);
      if (ray > 0) { rays.uniforms.t.value = this.b[0][0].texture; rays.uniforms.s.value.set(s.x * .5 + .5, s.y * .5 + .5, ray); this.pass(rays, this.rayRT); }
    }
    for (let i = 1; i < 4; i++) { blur.uniforms.t.value = this.b[i - 1][0].texture; blur.uniforms.px.value.set(1 / this.b[i - 1][0].width, 1 / this.b[i - 1][0].height); this.pass(blur, this.b[i][0]); }
    let prev = this.b[3][0];
    for (let i = 2; i >= 0; i--) { up.uniforms.a.value = this.b[i][0].texture; up.uniforms.b.value = prev.texture; up.uniforms.px.value.set(1 / prev.width, 1 / prev.height); this.pass(up, this.b[i][1]); prev = this.b[i][1]; }
    const F = final.uniforms; F.asp.value = this.w / this.h; F.t.value = this.rt.texture; F.tD.value = D; F.tAO.value = this.aoRT.texture; F.tB.value = prev.texture; F.tR.value = this.rayRT.texture; F.px.value.set(1 / this.w, 1 / this.h); F.on.value.set(hi ? 1 : 0, 1, ray > 0 ? 1 : 0);
    this.pass(final, null);
  }
}
