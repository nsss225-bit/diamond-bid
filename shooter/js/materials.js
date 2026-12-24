'use strict';
/* Procedural surfaces (noise -> colour, normal and roughness maps) and the shaders that use them. */
const SUN = new V3(-.62, .30, -.72).normalize();
const U = { time: { value: 0 }, sun: { value: SUN }, sunV: { value: new V3() } };

const SKY_GLSL = `
uniform vec3 uSun;
vec3 hazeCol(vec3 d){ float s=max(dot(d,uSun),0.); return mix(vec3(.62,.40,.25),vec3(1.5,.86,.40),pow(s,5.)*.8+.2*s); }
vec3 skyCol(vec3 d){
  float s=max(dot(d,uSun),0.), h=clamp(d.y,0.,1.);
  vec3 c=mix(hazeCol(d),vec3(.30,.36,.42),pow(h,.42)*.92);
  c+=vec3(1.4,.74,.30)*pow(s,14.)*.55+vec3(2.6,1.7,.9)*pow(s,120.);
  return c;
}`;

/* Two textures per surface: A = colour, B = normal.xy, roughness, height. */
function makeSurface(size, heightFn, colorFn, bump, roughFn) {
  const H = new Float32Array(size * size), A = new Uint8Array(size * size * 4), B = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = heightFn(x / size, y / size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, h = H[i], hx = H[y * size + (x + 1) % size] - H[y * size + (x + size - 1) % size], hy = H[((y + 1) % size) * size + x] - H[((y + size - 1) % size) * size + x];
    let nx = -hx * bump, ny = -hy * bump; const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
    const c = colorFn(h, x / size, y / size);
    A[i * 4] = clamp(c[0], 0, 1) * 255; A[i * 4 + 1] = clamp(c[1], 0, 1) * 255; A[i * 4 + 2] = clamp(c[2], 0, 1) * 255; A[i * 4 + 3] = 255;
    B[i * 4] = nx * 127 + 128; B[i * 4 + 1] = ny * 127 + 128; B[i * 4 + 2] = clamp(roughFn(h), 0, 1) * 255; B[i * 4 + 3] = clamp(h, 0, 1) * 255;
  }
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { A: T(A, true), B: T(B) };
}
const ramp = (a, b, t) => { t = clamp(t, 0, 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
const SURF = {};
const SURF_MAKERS = {
  sand: () => makeSurface(512, (u, v) => {
    const w = fbm(u * 4, v * 4, 1, 5, 4), rip = Math.pow(Math.sin((v * 34 + w * 5 + noise(u * 3, v * 3, 5, 3) * 2.5) * Math.PI) ** 2, 1.4) * sstep(-.25, .3, noise(u * 4, v * 4, 17, 4));
    const crack = Math.pow(clamp(1 - Math.abs(fbm(u * 5, v * 5, 9, 4, 5)) * 2, 0, 1), 16) * sstep(-.1, .35, noise(u * 3, v * 3, 23, 3));
    return .55 + w * .42 + rip * .055 - crack * .13 + noise(u * 128, v * 128, 2, 128) * .06 + noise(u * 48, v * 48, 6, 48) * .06;
  }, h => ramp([.58, .43, .31], [.93, .76, .57], h * 1.25 - .12), 7, h => 1.02 - h * .3),
  rock: () => makeSurface(512, (u, v) => {
    const a = fbm(u * 4, v * 4, 3, 6, 4), c1 = 1 - Math.abs(fbm(u * 3, v * 3, 21, 4, 3)) * 2.4, c2 = 1 - Math.abs(fbm(u * 7, v * 7, 33, 3, 7)) * 2.6;
    return .62 + a * .55 - Math.pow(clamp(c1, 0, 1), 9) * .45 - Math.pow(clamp(c2, 0, 1), 10) * .25;
  }, h => ramp([.36, .27, .23], [1, .93, .87], h * 1.15), 9, h => 1.05 - h * .35),
  plaster: () => makeSurface(512, (u, v) => {
    const a = fbm(u * 5, v * 5, 13, 5, 5), chip = sstep(.18, .3, fbm(u * 6, v * 6, 44, 4, 6)), cr = Math.pow(clamp(1 - Math.abs(fbm(u * 4, v * 4, 61, 3, 4)) * 2.5, 0, 1), 22);
    return .68 + a * .3 - chip * .13 - cr * .10 + noise(u * 100, v * 160, 3, 100) * .05;
  }, h => ramp([.50, .41, .34], [1, .96, .9], h * 1.3 - .1), 5, () => .93),
  cloth: () => makeSurface(256, (u, v) => .6 + (Math.sin(u * 64 * Math.PI * 2) * Math.sin(v * 64 * Math.PI * 2)) * .13 + fbm(u * 6, v * 6, 8, 4, 6) * .6, h => ramp([.55, .55, .55], [1.02, 1, .98], h), 2.2, () => .9),
};

/* Standard PBR material + world- or object-space triplanar mapping, so nothing needs hand-made UVs. */
const MATS = [];
function surfaceMat(kind, o = {}) {
  const s = SURF[o.surf || 'rock'], m = new THREE.MeshStandardMaterial({ vertexColors: !!o.vc, metalness: o.metal || 0, roughness: 1, color: o.color ?? 0xffffff, side: o.side || THREE.FrontSide });
  const world = !o.object;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tA: { value: s.A }, tB: { value: s.B }, rA: { value: SURF.rock.A }, rB: { value: SURF.rock.B }, uT: U.time, uSunV: U.sunV });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vTP; varying vec3 vTN; attribute float metal; varying float vMetal; ${kind === 'terrain' ? 'attribute vec2 road; varying vec2 vRoad;' : ''}`)
      .replace('#include <fog_vertex>', `vMetal=metal; ${kind === 'terrain' ? 'vRoad=road;' : ''}
      ${world ? `vec4 q_=vec4(transformed,1.); vec3 qn_=normal;
      #ifdef USE_INSTANCING
      q_=instanceMatrix*q_; qn_=mat3(instanceMatrix)*qn_;
      #endif
      vTP=(modelMatrix*q_).xyz; vTN=normalize(mat3(modelMatrix)*qn_);` : 'vTP=position; vTN=normal;'}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tA,tB,rA,rB; uniform float uT; uniform vec3 uSunV; varying vec3 vTP; varying vec3 vTN; varying float vMetal; varying vec2 vRoad;
      vec3 gD; float gR; float gE; float gM;
      vec3 triW(vec3 n){vec3 w=pow(abs(n),vec3(4.));return w/(w.x+w.y+w.z);}
      vec4 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}
      vec4 triN(sampler2D t,vec3 p,vec3 w){vec4 a=texture2D(t,p.zy),b=texture2D(t,p.xz),c=texture2D(t,p.xy);
        a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;
        return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z);}
      vec3 strata(vec3 p,float n){float y=p.y+n*3.; float a=sin(y*.55)*.5+.5,b=sin(y*1.7+1.3)*.5+.5,c=sin(y*.19+2.)*.5+.5;
        vec3 k=mix(vec3(.50,.20,.095),vec3(.74,.38,.20),a); k=mix(k,vec3(.34,.13,.07),b*.45); return mix(k,vec3(.80,.50,.30),c*c*.45);}
      float caus(vec2 p){vec2 i=p;float c=1.;for(int n=0;n<3;n++){float t=uT*.7*(1.-3.5/float(n+1));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}
        c/=3.;c=1.17-pow(c,1.4);return clamp(pow(clamp(abs(c),0.,1.2),8.),0.,1.6);}`)
      .replace('#include <map_fragment>', `gE=0.;gM=${(o.metal || 0).toFixed(2)};gR=1.; vec3 N_=normalize(vTN), w_=triW(N_), p_=vTP;` + BODY[kind](o))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', world ? 'normal=normalize(normal+(viewMatrix*vec4(gD,0.)).xyz);' : 'normal=normalize(normal+normalMatrix*gD);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*gE;
        ${o.rim ? `{float f_=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5); totalEmissiveRadiance+=vec3(1.5,.80,.38)*f_*${o.rim.toFixed(2)}*(.25+.75*saturate(-normalize(vViewPosition).z*0.+dot(-normalize(vViewPosition),uSunV)*.6+.4));}` : ''}`);
    if (!world) sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader;
    if (kind !== 'terrain') sh.fragmentShader = sh.fragmentShader.replace('varying vec2 vRoad;', '');
  };
  m.customProgramCacheKey = () => kind + JSON.stringify(o);
  MATS.push(m); return m;
}
const BODY = {
  terrain: () => `
    vec2 u=p_.xz; vec4 a1=texture2D(tA,u*.12), a2=texture2D(tA,u.yx*.021+.37); vec4 b1=texture2D(tB,u*.12), b2=texture2D(tB,u.yx*.021+.37), b3=texture2D(tB,u*.55);
    vec3 sand=a1.rgb*mix(vec3(.80,.68,.58),vec3(1.12,1.06,.98),a2.r)*vec3(1.0,.90,.80);
    vec2 n2=(b1.xy*2.-1.)*.75+(b2.yx*2.-1.)*.6+(b3.xy*2.-1.)*.35; gD=vec3(n2.x,0.,n2.y); gR=mix(.72,1.,b1.z);
    vec4 rn=triN(rB,p_*.09,w_); vec3 rk=tri(rA,p_*.09,w_).rgb; rk*=strata(p_,rk.r)*1.25;
    float k=smoothstep(.16,.36,1.-N_.y+(b1.w-.5)*.22); vec3 col=mix(sand,rk,k); gD=mix(gD,rn.xyz*1.1,k);
    float rd=smoothstep(4.6,2.2,abs(vRoad.x)+(b2.w-.5)*3.); float trk=smoothstep(.42,.12,abs(abs(vRoad.x+(b2.w-.5)*.7)-.95)); 
    col*=1.-rd*.16; col*=1.-trk*rd*.34*(.5+b3.w); gD*=1.-rd*.4; col*=vRoad.y;
    float wet=smoothstep(1.5,.12,p_.y+(b1.w-.5)*.6); col*=mix(vec3(1.),vec3(.42,.38,.36),wet); gR=mix(gR,.22,wet*.85); gD*=1.-wet*.55;
    if(p_.y<.0){float d=-p_.y; col*=mix(vec3(1.),vec3(.35,.62,.60),clamp(d*.5,0.,1.)); gE=caus(p_.xz*1.25)*2.2*smoothstep(0.,.25,d)*exp(-d*.5);}
    diffuseColor.rgb*=col;`,
  rock: o => `
    vec3 q=p_*${(o.scale || .085).toFixed(3)}; vec4 rn=triN(tB,q,w_), r2=triN(tB,q*4.3,w_); vec3 a=tri(tA,q,w_).rgb*mix(.72,1.15,tri(tA,q*4.3,w_).r);
    vec3 c=a*strata(p_,a.r)*1.35; float sandy=smoothstep(.72,.95,N_.y+(a.r-.6)*.4); c=mix(c,vec3(.60,.36,.20)*a,sandy*.8);
    gD=rn.xyz*1.5+r2.xyz*.7; gR=mix(.62,1.,rn.w); diffuseColor.rgb*=c;`,
  plaster: o => `
    vec4 rn=triN(tB,p_*.28,w_), r2=triN(tB,p_*1.3,w_); vec3 a=tri(tA,p_*.28,w_).rgb*mix(.8,1.1,tri(tA,p_*1.3,w_).r); float big=texture2D(tA,vec2(p_.x+p_.z,p_.y)*.05).r;
    gD=rn.xyz*1.0+r2.xyz*.55; gR=.95; diffuseColor.rgb*=a*mix(.78,1.08,big);`,
  cloth: () => `
    vec4 rn=triN(tB,p_*4.,w_); vec3 a=tri(tA,p_*4.,w_).rgb; float blot=tri(rA,p_*1.7,w_).r;
    gD=rn.xyz*.8; gM=vMetal; gR=mix(.92,.42,vMetal); diffuseColor.rgb*=a*mix(.62,1.12,smoothstep(.35,.8,blot));`,
  gear: () => `
    vec4 rn=triN(rB,p_*1.6,w_); float a=tri(rA,p_*1.6,w_).r; gD=rn.xyz*.12; gM=vMetal; gR=mix(.75,.34,vMetal)+(.7-a)*.35; diffuseColor.rgb*=mix(.7,1.15,a);`,
  paint: () => `
    float a=tri(rA,p_*.42,w_).r, b=tri(rA,p_*1.9+.3,w_).r; vec4 rn=triN(rB,p_*1.9,w_);
    float pnt=1.-step(.5,vMetal); float rust=smoothstep(.60,.44,a*.62+b*.38+clamp(p_.y-.75,-.2,.3)*.22)*pnt;
    vec3 rc=mix(vec3(.22,.085,.035),vec3(.52,.23,.09),b); diffuseColor.rgb=mix(diffuseColor.rgb*mix(.72,1.1,b),rc,rust);
    float dust=smoothstep(.75,.15,p_.y)*.5; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.50,.30,.17),dust*(1.-vMetal*.5));
    gD=rn.xyz*mix(.06,.7,rust); float chrome=step(.9,vMetal); gM=mix(mix(.35,0.,rust),1.,chrome); gR=mix(mix(.34,.95,max(rust,dust)),.16+dust*.6,chrome); if(vMetal>.4&&vMetal<.9){gM=0.;gR=.85;}`,
};
/* Thin cloth and leaves: light passes through from behind (subsurface scattering look). */
function thinMat(color, trans, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: .9, ...o.mat });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSunV = U.sunV; sh.uniforms.uT = U.time;
    if (o.wave) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', `vec3 transformed=position; ${o.wave}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunV;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      reflectedLight.directDiffuse+=diffuseColor.rgb*vec3(1.,.66,.36)*${trans.toFixed(2)}*pow(saturate(dot(-normal,uSunV)),1.2);`);
  };
  m.customProgramCacheKey = () => 'thin' + trans + (o.wave || ''); return m;
}
