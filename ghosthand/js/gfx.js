/* Sky, procedural surfaces, baked lamp light and everything drawn after the 3D scene. */
import { THREE, V3, V3 as Vec3, M4, G, clamp, lerp, sstep, noise, fbm, rng } from './core.js';

export const SUN = new V3(-.74, .2, -.55).normalize();
/* Uniforms shared by every material */
export const U = {
  time: { value: 0 }, power: { value: 1 }, alarm: { value: 0 }, thermal: { value: 0 }, player: { value: new V3() }, scoped: { value: 0 },
  lamp: { value: null }, lampR: { value: new THREE.Vector4(0, 0, 1, 1) },
};

export const SKY = `
uniform vec3 uSun;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
vec3 hazeCol(vec3 d){ float s=pow(clamp(dot(normalize(vec3(d.x,.0,d.z)),normalize(vec3(uSun.x,0.,uSun.z)))*.5+.5,0.,1.),3.2);
  return mix(vec3(.075,.105,.15),vec3(.78,.36,.17),s)+vec3(.9,.42,.16)*pow(clamp(dot(d,uSun),0.,1.),14.)*.7; }
vec3 skyBase(vec3 d){ float y=max(d.y,0.); vec3 hz=hazeCol(d); vec3 zen=vec3(.018,.042,.088);
  return mix(hz,mix(vec3(.07,.11,.17),zen,smoothstep(.1,.75,y)),smoothstep(0.,.42,pow(y,.75))); }`;

const VQ = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uTime: U.time, uTh: U.thermal, uDisc: { value: 1 } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.99999995;}',
    fragmentShader: SKY + `
    varying vec3 vD;uniform float uTime,uTh,uDisc;
    void main(){ vec3 d=normalize(vD); if(uTh>.5){gl_FragColor=vec4(vec3(.015+.03*max(d.y,0.)),1.);return;}
      vec3 c=skyBase(d);
      float up=smoothstep(.02,.5,d.y);
      /* stars */
      vec3 sd=d*180.; vec3 si=floor(sd); float st=h21(si.xy+si.z*7.13); float tw=.6+.4*sin(uTime*2.+st*90.);
      c+=vec3(.8,.9,1.)*smoothstep(.9965,1.,st)*smoothstep(.55,.1,length(fract(sd)-.5))*up*tw*.9;
      /* broken ringed planet */
      vec3 pc=normalize(vec3(.36,.36,-.86)); vec3 px=normalize(cross(pc,vec3(.25,1.,0.))),py=cross(px,pc);
      vec2 p=vec2(dot(d,px),dot(d,py))/max(dot(d,pc),.01)/.155; float r=length(p); float front=step(0.,dot(d,pc));
      vec3 ls=normalize(vec3(-.75,.32,.38)); float body=smoothstep(1.,.985,r)*front;
      vec3 n=vec3(p,sqrt(max(0.,1.-r*r))); float lit=smoothstep(-.12,.9,dot(n,ls));
      float bands=fb(vec2(p.y*7.+fb(p*3.)*1.6,p.x*.8)); vec3 pl=mix(vec3(.20,.13,.12),vec3(.62,.42,.30),bands)*lit*1.15;
      pl+=vec3(.35,.5,.75)*pow(1.-n.z,3.)*(.12+lit)*.55;
      vec2 q=mat2(.94,.34,-.34,.94)*p; q.y*=4.2; float rr=length(q); float ring=smoothstep(1.28,1.34,rr)*smoothstep(2.25,2.1,rr)*(.35+.65*smoothstep(.25,.75,vn(vec2(rr*19.,3.))))*front;
      ring*=mix(1.,.25,smoothstep(.12,-.1,abs(p.x-.5)-.5)*step(q.y,0.)*step(p.x,1.2)*step(0.,p.x));
      float inFront=step(q.y,0.); float haze=smoothstep(.02,.34,d.y);
      c=mix(c,c*.4+pl,body*haze*.92); c+=vec3(.55,.43,.34)*ring*(1.-body*(1.-inFront))*haze*.42; c+=vec3(.3,.25,.3)*exp(-max(r-1.,0.)*3.2)*.09*haze*front;
      /* clouds, lit from below by the low sun */
      if(d.y>0.){ vec2 cp=d.xz/(d.y+.13); float f=fb(cp*vec2(.55,1.25)+uTime*.004); float cl=smoothstep(.46,.82,f)*smoothstep(.0,.13,d.y)*smoothstep(.95,.3,d.y);
        float edge=smoothstep(.75,.45,f); float s=pow(clamp(dot(d,uSun)*.5+.5,0.,1.),3.); vec3 cc=mix(vec3(.05,.062,.092),vec3(1.05,.44,.24),s*(.35+.65*edge)); c=mix(c,cc,cl*.8); }
      float sd2=dot(d,uSun); c+=uDisc*(vec3(1.,.55,.25)*pow(max(sd2,0.),90.)*.8+vec3(14.,7.,3.)*smoothstep(.9993,.99965,sd2));
      gl_FragColor=vec4(c,1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
export function makeEnv(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene(), sky = makeSky(); sky.material.uniforms.uDisc.value = .15;
  /* the sky shader ignores translation, so it works inside the cube camera */
  sc.add(sky); const g = new THREE.Mesh(new THREE.CircleGeometry(60, 24), new THREE.MeshBasicMaterial({ color: 0x14130f })); g.rotation.x = -Math.PI / 2; g.position.y = -2; sc.add(g);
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
      reflectedLight.indirectDiffuse*=mix(1.,.30,ind); reflectedLight.indirectSpecular*=mix(1.,.45,ind);
      vec3 lc=L.rgb*L.rgb*6.*uPower; lc=mix(lc,vec3(lc.r+lc.g+lc.b)*vec3(.75,.05,.03)*(.55+.45*sin(uTime*5.)),uAlarm*.55);
      float hf=exp(-max(wp.y-2.2,0.)*mix(.30,.05,ind)); float wf=.62+.38*wn.y; wf=mix(wf,.9,ind*.6);
      reflectedLight.indirectDiffuse+=lc*hf*wf*diffuseColor.rgb;
      reflectedLight.indirectSpecular+=lc*hf*.05*(1.-material.roughness)*pow(1.-abs(dot(normal,normalize(vViewPosition))),2.)*4.; } }`;
export function lit(mat, o = {}) {
  const heat = o.heat || { value: 0 }; mat.userData.heat = heat; mat.userData.o = o;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLampT: U.lamp, uLampR: U.lampR, uPower: U.power, uAlarm: U.alarm, uTime: U.time, uTherm: U.thermal, uHeat: heat, uPlayer: U.player }, o.uniforms || {});
    s.vertexShader = 'uniform float uTime;uniform vec3 uPlayer;\n' + (o.vhead || '') + '\n' + s.vertexShader;
    if (o.vertex) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vertex);
    if (o.vnormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnormal);
    s.fragmentShader = 'uniform sampler2D uLampT;uniform vec4 uLampR;uniform float uPower,uAlarm,uTime,uTherm,uHeat;uniform vec3 uPlayer;\n' + (o.fhead || '') + '\n' + s.fragmentShader
      .replace('#include <map_fragment>', o.map || '#include <map_fragment>')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.powered ? 'totalEmissiveRadiance*=uPower;' : '') + (o.emissive || ''))
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + PATCH)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if(uTherm>.5){ float l=dot(gl_FragColor.rgb,vec3(.3,.5,.2)); float f=abs(dot(normal,normalize(vViewPosition)));
          gl_FragColor.rgb=uHeat>0.?vec3(uHeat*(.62+.38*f)):vec3(min(l*.5,.26)); }`);
  };
  mat.customProgramCacheKey = () => o.key || 'lit' + (o.powered ? 'p' : ''); return mat;
}

export const M = {};
export const TX = {};
export function makeMaterials() {
  const F = (u, v, s, o = 4) => fbm(u * s, v * s, o, s);
  const conc = surface(512, (u, v, o) => {
    const n = F(u, v, 6), f = F(u + .3, v, 64, 2), seam = Math.max(line(u * 1, .004), line(v * 1, .004)), hole = Math.max(0, 1 - Math.hypot(Math.abs((u * 2 % 1) - .5) - .36, Math.abs((v * 2 % 1) - .5) - .36) * 60), drip = Math.pow(F(u, v * .15, 32, 3), 3) * (1 - v) * 1.2;
    const c = 118 + n * 46 + f * 18 - seam * 70 - drip * 90 - hole * 60; o[0] = c * .97; o[1] = c * .98; o[2] = c; o[3] = .5 + f * .12 + n * .1 - seam * .4 - hole * .4; o[4] = .82 + f * .12;
  }, 3);
  const panel = surface(512, (u, v, o) => {
    /* offset armour plates with bolts, chipped paint and grime */
    const row = Math.floor(v * 4), off = [0, .33, .12, .5][row], pu = u * 2 + off, cell = ((Math.floor(pu) % 2) + 2) % 2 + row * 7, seam = Math.max(line(pu, .012), line(v * 4, .022)); const lu = pu - Math.floor(pu), lv = v * 4 - row;
    const inner = (cell % 3 === 1) ? Math.max(line(lu * 8, .1) * (lv > .3 && lv < .7 && lu > .2 && lu < .6 ? 1 : 0), 0) : 0, bolt = Math.max(0, 1 - Math.hypot(Math.min(lu, 1 - lu) * 2 - .1, Math.min(lv, 1 - lv) - .1) * 32);
    const n = F(u, v, 8), f = F(u, v, 64, 2), chip = sstep(.62, .68, F(u + .1, v, 16, 4) * .75 + seam * .22 + f * .12), dirt = sstep(.45, .8, F(u, v * .25, 16, 3)) * .5; const t = [0, 9, -7, 4, 12, -4, 7][cell % 7];
    let r = 128 + t + f * 14, g = 134 + t + f * 14, b = 138 + t + f * 14; r = lerp(r, 62, chip); g = lerp(g, 56, chip); b = lerp(b, 54, chip); const k = (1 - dirt * .5) * (1 - seam * .75) * (1 - inner * .5) * (.9 + n * .2); o[0] = r * k; o[1] = g * k; o[2] = b * k;
    o[3] = .6 - seam * .55 - inner * .3 + bolt * .3 - chip * .08; o[4] = .42 + dirt * .4 + chip * .25 + f * .1;
  }, 4);
  const dark = surface(256, (u, v, o) => {
    const n = F(u, v, 8), f = F(u, v, 64, 2), s = Math.max(line(u * 2, .015), line(v * 2, .015)), scr = Math.pow(F(u * .2, v, 128, 1), 9) * 90; const c = 50 + n * 22 + f * 10 - s * 34 + scr; o[0] = c; o[1] = c * 1.02; o[2] = c * 1.06; o[3] = .5 - s * .5 + f * .06; o[4] = .38 + n * .3;
  }, 3);
  const corr = surface(256, (u, v, o) => {
    const w = .5 + .5 * Math.sin(u * Math.PI * 16), sq = sstep(.25, .75, w), n = F(u, v, 8), rust = sstep(.6, .72, F(u + .4, v, 16, 4) + (v < .06 || v > .94 ? .1 : 0)); const c = 205 + n * 40 - (1 - sq) * 34;
    o[0] = lerp(c, 118, rust); o[1] = lerp(c, 74, rust); o[2] = lerp(c, 48, rust); o[3] = sq; o[4] = .5 + rust * .4 + n * .1;
  }, 5);
  const wood = surface(256, (u, v, o) => {
    const p = Math.floor(v * 4), g = F(u * .12 + p * .37, v, 64, 3), s = line(v * 4, .05), e = line(u + p * .27, .004); const c = 78 + g * 62 + [0, 12, -9, 5][p] - s * 70 - e * 60; o[0] = c * 1.06; o[1] = c * .9; o[2] = c * .7; o[3] = .6 + g * .3 - s * .6 - e * .4; o[4] = .85;
  }, 3);
  const soil = surface(512, (u, v, o) => { const n = F(u, v, 8, 5), f = F(u, v, 64, 3), s = sstep(.66, .74, F(u + .2, v + .6, 32, 2)); const c = 66 + n * 44 + f * 20; o[0] = lerp(c * 1.04, 118, s); o[1] = lerp(c * .88, 110, s); o[2] = lerp(c * .68, 98, s); o[3] = f * .5 + n * .25 + s * .4; }, 2);
  const turf = surface(512, (u, v, o) => { const n = F(u, v, 8, 4), f = F(u, v, 128, 2), g = F(u * 1, v * .25, 128, 2); const c = 40 + n * 34 + f * 26 + g * 18; o[0] = c * .92; o[1] = c * 1.02; o[2] = c * .5; o[3] = f * .6 + g * .4; }, 2);
  const rock = surface(512, (u, v, o) => { const w = F(u, v, 8, 4), n = Math.abs(F(u + w * .1, v, 8, 6) - .5) * 2, f = F(u, v, 64, 3), strat = .5 + .5 * Math.sin((v * 12 + w * 3) * Math.PI * 2); const c = 60 + n * 90 + f * 40 + strat * 12; o[0] = c; o[1] = c * .955; o[2] = c * .9; o[3] = n * .8 + f * .25; }, 3);
  const slab = surface(512, (u, v, o) => {
    const n = F(u, v, 8, 4), f = F(u, v, 128, 2), s = Math.max(line(u * 2, .008), line(v * 2, .008)), cr = Math.max(0, 1 - Math.abs(F(u, v, 6, 5) - .5) * 90) * sstep(.45, .6, F(u + .5, v, 4, 2)), oil = sstep(.62, .75, F(u + .7, v + .2, 6, 4)); const c = 92 + n * 34 + f * 16 - s * 46 - cr * 40 - oil * 36;
    o[0] = c * .98; o[1] = c; o[2] = c * 1.03; o[3] = .6 + f * .2 - s * .5 - cr * .4; o[4] = 1;
  }, 2);
  TX.soil = soil; TX.turf = turf; TX.rock = rock; TX.slab = slab;
  const S = (p, o) => lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...p }), o);
  M.concrete = S({ ...conc }); M.panel = S({ ...panel, metalness: .35 }); M.white = S({ ...panel, metalness: .1, color: 0xffffff }); M.dark = S({ ...dark, metalness: .75 });
  M.floor = S({ ...dark, metalness: .2, color: 0xb8b4ac }); M.wood = S({ ...wood }); M.sand = S({ color: 0x8d7a58, map: soil.map, normalMap: soil.normalMap });
  M.contA = S({ ...corr, color: 0x8c3a26, metalness: .3 }); M.contB = S({ ...corr, color: 0x3d5a5c, metalness: .3 }); M.contC = S({ ...corr, color: 0x9a8f74, metalness: .3 });
  M.fuel = S({ ...dark, color: 0xff5a30, metalness: .4 }); M.black = S({ color: 0x0c0d0f, roughness: .5, metalness: .4 }); M.steel = S({ color: 0x565b60, roughness: .42, metalness: .85 });
  M.hazard = S({ map: canvasTex(128, 128, (c) => { c.fillStyle = '#c9a227'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#15161a'; for (let i = -2; i < 4; i++) { c.beginPath(); c.moveTo(i * 64, 128); c.lineTo(i * 64 + 32, 128); c.lineTo(i * 64 + 160, 0); c.lineTo(i * 64 + 128, 0); c.fill(); } }, true), roughness: .7 });
  M.rock = S({ map: rock.map, normalMap: rock.normalMap, color: 0xcfc8bd });
  const E = (c, i, p = true) => S({ color: 0x050505, emissive: c, emissiveIntensity: i, roughness: .6 }, { powered: p });
  M.eWarm = E(0xffc98a, 9); M.eCold = E(0xbfe4ff, 8); M.eRed = E(0xff2a18, 7); M.eRedB = E(0xff2a18, 7, false); M.eMint = E(0x54ffd0, 5, false); M.eAmber = E(0xff9a2a, 6);
  M.glass = S({ color: 0x9fc4c9, roughness: .06, metalness: .2, transparent: true, opacity: .2, depthWrite: false, side: THREE.DoubleSide });
  M.screen = S({ color: 0x020304, roughness: .3, emissive: 0xffffff, emissiveIntensity: 2.4, emissiveMap: canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = '#071015'; c.fillRect(0, 0, w, h); const r = rng(5); for (let s = 0; s < 2; s++) { const x0 = s * 256; c.strokeStyle = s ? '#ff5a3c' : '#4fd9c4'; c.fillStyle = c.strokeStyle; c.lineWidth = 2; c.strokeRect(x0 + 12, 12, 232, 232); c.globalAlpha = .8; for (let i = 0; i < 9; i++) c.fillRect(x0 + 22, 26 + i * 12, 30 + r() * 80, 4); c.beginPath(); for (let i = 0; i < 30; i++) c.lineTo(x0 + 130 + i * 3.4, 60 + r() * 40); c.stroke(); c.beginPath(); c.arc(x0 + 180, 180, 42, 0, 7); c.stroke(); c.beginPath(); c.arc(x0 + 180, 180, 24, 0, 5); c.stroke(); for (let i = 0; i < 12; i++) c.fillRect(x0 + 24 + i * 8, 230 - r() * 70, 5, 70); c.globalAlpha = 1; }
  }) }, { powered: true });
  const emblem = (c, x, y, s) => { c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = .12; c.beginPath(); c.moveTo(-1, -.75); c.lineTo(1, -.75); c.lineTo(0, 1.05); c.closePath(); c.stroke(); c.beginPath(); c.arc(0, -.2, .3, 0, 7); c.fill(); c.fillRect(-1.5, -.8, .32, .12); c.fillRect(1.18, -.8, .32, .12); c.beginPath(); c.moveTo(-1.35, -.45); c.lineTo(-.2, 1.5); c.moveTo(1.35, -.45); c.lineTo(.2, 1.5); c.stroke(); c.restore(); };
  TX.emblem = emblem;
  M.banner = S({ side: THREE.DoubleSide, roughness: .9, map: canvasTex(256, 768, (c, w, h) => { c.fillStyle = '#7d1410'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1010'; c.fillRect(0, 0, 14, h); c.fillRect(w - 14, 0, 14, h); c.fillStyle = c.strokeStyle = '#e6d9c4'; emblem(c, w / 2, 230, 70); c.fillRect(40, 440, 176, 6); c.font = '700 40px sans-serif'; c.textAlign = 'center'; c.fillText('ORDINATE', w / 2, 500); c.globalAlpha = .25; for (let i = 0; i < 400; i++) { c.fillStyle = i % 2 ? '#000' : '#a33'; c.fillRect(Math.random() * w, Math.random() * h, 2, 30); } }) }, { key: 'banner', vertex: 'transformed.z+=sin(uTime*1.7+position.x*.8+position.y*1.3)*.12*(1.-uv.y);' });
  M.pine = lit(new THREE.MeshStandardMaterial({ map: needleTex(), alphaTest: .3, side: THREE.DoubleSide, roughness: .95 }), { key: 'pine', vertex: `vec3 ip=instanceMatrix[3].xyz; float sw=position.y*.012; transformed.x+=sin(uTime*1.1+ip.x)*sw; transformed.z+=cos(uTime*.9+ip.z)*sw;`, vnormal: 'objectNormal=normalize(vec3(position.x,1.2+position.y*.1,position.z));' });
  M.bark = S({ color: 0x4a3a2e, map: rock.map, normalMap: rock.normalMap });
}
function needleTex() {
  return canvasTex(256, 256, (c) => {
    c.clearRect(0, 0, 256, 256); const r = rng(9); c.lineCap = 'round';
    const twig = (x0, y0, x1, y1, n, L) => { c.strokeStyle = '#2c2318'; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); const a = Math.atan2(y1 - y0, x1 - x0); for (let i = 0; i < n; i++) { const t = r(), x = lerp(x0, x1, t), y = lerp(y0, y1, t), s = r() < .5 ? -1 : 1, b = a + s * (.5 + r() * .7), l = L * (.5 + r() * .6) * (1 - t * .4), g = 48 + r() * 46; c.strokeStyle = `rgb(${g * .62 | 0},${g | 0},${g * .5 | 0})`; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); } };
    c.lineWidth = 3; for (let i = 0; i < 9; i++) { const y = 246 - i * 25, l = (1 - i / 10) * 112 + 14; twig(128, y, 128 - l, y - l * .42, 210, 26); twig(128, y, 128 + l, y - l * .42, 210, 26); } twig(128, 256, 128, 4, 220, 26);
  });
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
      c/=4.;float l=max(c.r,max(c.g,c.b));float sky=step(.9999999,texture2D(tD,vUv).x);gl_FragColor=vec4(c*smoothstep(1.,2.6,l),sky*smoothstep(.5,2.,l));}`);
    this.blur = P({ t: v(null), px: px() }, `uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,vUv)*4.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(t,vUv+o*px)*2.;c+=texture2D(t,vUv+vec2(i<2?float(i)*2.-1.:0.,i<2?0.:float(i)*2.-5.)*px*2.);}gl_FragColor=c/16.;}`);
    this.up = P({ a: v(null), b: v(null), px: px(), k: v(.75) }, `uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(b,vUv+o*px);}gl_FragColor=texture2D(a,vUv)+c*.25*k;}`);
    this.rays = P({ t: v(null), s: v(new V3()) }, `uniform sampler2D t;uniform vec3 s;void main(){vec2 d=(s.xy-vUv)/20.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=vUv+d*j;float o=0.,w=1.;for(int i=0;i<20;i++){o+=texture2D(t,clamp(u,0.,1.)).a*w;u+=d;w*=.95;}gl_FragColor=vec4(o/13.*s.z);}`);
    this.final = P({ t: v(null), tD: v(null), tAO: v(null), tB: v(null), tR: v(null), ip, cw, uSun: v(SUN), px: px(), on: v(new V3(1, 1, 1)), hurt: v(0), time: U.time, cam: v(new V3()), th: U.thermal, scope: v(0), sway: v(new THREE.Vector2()), cloak: v(0), flash: v(0), fade: v(1), asp: v(1), grey: v(0), alarm: U.alarm }, SKY + `
      uniform sampler2D t,tD,tAO,tB,tR;uniform mat4 ip,cw;uniform vec2 px,sway;uniform vec3 on,cam;uniform float hurt,time,th,scope,cloak,flash,fade,asp,grey,alarm;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      float hexd(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.866)),p.x);}
      vec2 hexg(vec2 u,out vec2 id){vec2 r=vec2(1.,1.732),h=r*.5;vec2 a=mod(u,r)-h,b=mod(u-h,r)-h;vec2 g=dot(a,a)<dot(b,b)?a:b;id=u-g;return g;}
      vec3 heat(float x){vec3 c=mix(vec3(.02,.02,.05),vec3(.22,.05,.32),smoothstep(0.,.25,x));c=mix(c,vec3(.95,.25,.12),smoothstep(.3,.55,x));c=mix(c,vec3(1.,.75,.2),smoothstep(.5,.75,x));return mix(c,vec3(1.,1.,.92),smoothstep(.75,1.,x));}
      void main(){ vec2 uv=vUv; vec2 e=uv-.5; vec2 s=vec2(e.x*asp,e.y)-sway; float r=length(s);
        float tube=0.; if(scope>.01){ float rr=r/.455; tube=smoothstep(.985,1.01,rr); uv+=e*(-.05*rr*rr)*scope*step(rr,1.); }
        vec3 hx=vec3(0.); if(cloak>.001){ vec2 id; vec2 g=hexg(vec2(e.x*asp,e.y)*15.,id); float rim=smoothstep(.22,.75,length(e*vec2(1.2,1.1))); float ed=smoothstep(.40,.5,hexd(g)); float ph=.5+.5*sin(time*3.+h21(id)*6.28+length(id)*.8); uv+=g*.006*rim*cloak; hx=vec3(.25,.95,.8)*(ed*.55+ph*.10)*rim*cloak; }
        vec3 c; if(scope>.5&&tube<.99){ float k=.0035*r*r*5.; c=vec3(texture2D(t,uv+e*k).r,texture2D(t,uv).g,texture2D(t,uv-e*k).b);} else c=texture2D(t,uv).rgb;
        float d=texture2D(tD,uv).x;
        if(th>.5){ float x=max(c.r,max(c.g,c.b)); c=heat(clamp(x,0.,1.)); c+=(h21(gl_FragCoord.xy+fract(time)*91.)-.5)*.05; c*=.93+.07*sin(gl_FragCoord.y*1.6); }
        else {
        vec4 q=ip*vec4(vec3(uv,d)*2.-1.,1.); vec3 vp=q.xyz/q.w; float L=length(vp); vec3 rd=normalize((cw*vec4(vp,0.)).xyz);
        if(d<.9999999&&d>.021){
          if(on.x>.5){float a=0.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);a+=texture2D(tAO,uv+o*px).r;}a*=.25;c*=mix(vec3(a),vec3(1.),vec3(.06,.05,.07)*(1.-a));}
          /* valley mist: thick near the ground, thin up on the ridge */
          float b=.085,y=rd.y,ty=abs(y)<1e-4?1e-4:y; float I=exp(-b*max(cam.y+1.,0.))*(1.-exp(-clamp(b*L*ty,-30.,30.)))/(b*ty);
          float f=1.-exp(-(.0034*I+.00042*L)); f*=mix(1.,.55,scope); c=mix(c,hazeCol(rd)*.62,clamp(f,0.,.97)); }
        c+=texture2D(tB,uv).rgb*.30*on.y; c+=vec3(1.4,.72,.34)*texture2D(tR,uv).r*.38*on.z;
        c*=1.42; c*=1.-dot(e,e)*.75*(1.-scope*.6); c+=flash*vec3(1.,.9,.75);
        c=aces(c*1.25); float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,1.1-grey*.85-cloak*.3); c=mix(c,c*vec3(.86,1.0,1.10),.35*(1.-g)); c=mix(c,c*vec3(.75,1.08,1.05)+vec3(0.,.012,.012),cloak*.6);
        float ed=smoothstep(.25,.85,length(e*vec2(1.15,1.1))*1.35); float sp=.6+.4*fb(vec2(e.x*asp,e.y)*9.); c=mix(c,vec3(.36,.012,.008),ed*hurt*sp*.78);
        c=pow(max(c,0.),vec3(1./2.2)); }
        c+=hx; if(scope>.01){ float rr=r/.455; c*=mix(1.,smoothstep(1.02,.80,rr)*.85+.15,scope); vec3 body=vec3(.012,.013,.015)+vec3(.05,.07,.075)*smoothstep(.03,0.,abs(rr-1.045))*(.4+.6*smoothstep(-.4,.4,s.y+s.x*.4)); c=mix(c,body,tube*scope); }
        c+=(h21(gl_FragCoord.xy+fract(time*7.)*57.)-.5)*.022; gl_FragColor=vec4(c*fade,1.);}`);
  }
  size(w, h, q) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h && q === this.q) return; this.w = w; this.h = h; this.q = q;
    for (const k of ['rt', 'aoRT', 'rayRT']) this[k]?.dispose(); this.b?.flat().forEach(x => x.dispose());
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(4, a >> 0), Math.max(4, b >> 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt = T(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 0 }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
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
