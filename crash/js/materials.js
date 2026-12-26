'use strict';
/* Copied from the shooter; the sand here is dry.
   Procedural surfaces (noise -> colour, normal and roughness maps) and the shaders that use them. */
const SUN = new V3(-.62, .30, -.72).normalize();
const U = { time: { value: 0 }, sun: { value: SUN }, sunV: { value: new V3() }, wet: { value: 0 }, storm: { value: 0 }, flash: { value: 0 } };

const SKY_GLSL = `
uniform vec3 uSun; uniform float uStorm,uFlash;
vec3 hazeCol(vec3 d){ float s=max(dot(d,uSun),0.); return mix(mix(vec3(.60,.42,.29),vec3(1.4,.86,.45),pow(s,5.)*.8+.2*s),vec3(.33,.37,.40)+vec3(.13,.13,.12)*pow(s,2.)+vec3(.5,.55,.65)*uFlash,uStorm); }
vec3 skyCol(vec3 d){
  float s=max(dot(d,uSun),0.), h=clamp(d.y,0.,1.);
  vec3 c=mix(hazeCol(d),vec3(.30,.36,.42),pow(h,.42)*.92);
  c+=(vec3(1.4,.74,.30)*pow(s,14.)*.55+vec3(2.6,1.7,.9)*pow(s,120.))*(1.-uStorm); c=mix(c,hazeCol(d)*mix(1.,.62,pow(h,.5)),uStorm);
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
  /* pitted stone: rust, stains and wear on everything man-made */
  rough: () => makeSurface(256, (u, v) => { const a = fbm(u * 4, v * 4, 3, 6, 4), c1 = 1 - Math.abs(fbm(u * 3, v * 3, 21, 4, 3)) * 2.4, c2 = 1 - Math.abs(fbm(u * 7, v * 7, 33, 3, 7)) * 2.6; return .62 + a * .55 - Math.pow(clamp(c1, 0, 1), 9) * .45 - Math.pow(clamp(c2, 0, 1), 10) * .25; }, h => ramp([.36, .27, .23], [1, .93, .87], h * 1.15), 4.5, h => 1.05 - h * .35),
  /* gravel: rounded pebbles of mixed size */
  grit: () => { const N = 14, r = rng(17), P = Array.from({ length: N * N }, () => [r(), r(), r() < .45 ? .01 : .2 + r() * r() * .55, r()]); return makeSurface(256, (u, v) => { let b = 0, X = u * N, Y = v * N; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = Math.floor(X) + i, gy = Math.floor(Y) + j, q = P[((gy + N) % N) * N + (gx + N) % N], d = Math.hypot(X - gx - q[0], Y - gy - q[1]) / q[2]; if (d < 1) b = Math.max(b, Math.sqrt(1 - d * d) * (.45 + q[3] * .5)); } return .12 + b * .8 + noise(u * 40, v * 40, 3, 40) * .06; }, h => ramp([.42, .32, .25], [1, .94, .86], h * 1.1), 3.2, h => 1 - h * .2); },
  /* bedded sandstone: uneven layers broken by upright joints */
  rock: () => {
    const r = rng(91), cuts = n => { const a = [0]; for (let i = 0; i < n; i++) a.push(a[i] + .45 + r() * r() * 2.2); return a.map(v => v / a[n]); }, LY = cuts(13), LA = LY.map(() => ({ h: r(), c: cuts(5 + Math.floor(r() * 7)), o: r(), j: Array.from({ length: 14 }, () => [r(), r()]) }));
    const find = (a, v) => { let i = 0; while (i < a.length - 2 && a[i + 1] <= v) i++; return i; }, fr = v => v - Math.floor(v);
    return makeSurface(512, (u, v) => {
      const w = fbm(u * 3, v * 3, 3, 4, 3), y = fr(v + w * .035), i = find(LY, y), L = LA[i], dv = Math.min(y - LY[i], LY[i + 1] - y), x = fr(u + L.o + fbm(u * 6, v * 6, 12, 3, 6) * .035), k = find(L.c, x), J = L.j[k], du = J[1] < .3 ? 1 : Math.min(x - L.c[k], L.c[k + 1] - x);
      const e = sstep(0, .011, dv) * (.35 + .65 * sstep(0, .009, du)), a = fbm(u * 9, v * 14, 31, 5, 9);
      return .26 + L.h * .2 + J[0] * .15 + e * .24 + a * .30 + noise(u * 5, v * 40, 8, 40) * .09;
    }, h => ramp([.44, .35, .30], [1, .95, .90], h * 1.25 - .1), 6, h => 1.05 - h * .25);
  },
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
    Object.assign(sh.uniforms, { tA: { value: s.A }, tB: { value: s.B }, rA: { value: SURF.rough.A }, rB: { value: SURF.rough.B }, cA: { value: SURF.rock.A }, cB: { value: SURF.rock.B }, gA: { value: SURF.grit.A }, gB: { value: SURF.grit.B }, uT: U.time, uSunV: U.sunV, uWet: U.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vTP; varying vec3 vTN; attribute float metal; varying float vMetal; ${kind === 'terrain' ? 'attribute vec3 road; varying vec3 vRoad;' : ''}`)
      .replace('#include <fog_vertex>', `vMetal=metal; ${kind === 'terrain' ? 'vRoad=road;' : ''}
      ${world ? `vec4 q_=vec4(transformed,1.); vec3 qn_=normal;
      #ifdef USE_INSTANCING
      q_=instanceMatrix*q_; qn_=mat3(instanceMatrix)*qn_;
      #endif
      vTP=(modelMatrix*q_).xyz; vTN=normalize(mat3(modelMatrix)*qn_);` : 'vTP=position; vTN=normal;'}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tA,tB,rA,rB,cA,cB,gA,gB; uniform float uT,uWet; uniform vec3 uSunV; varying vec3 vTP; varying vec3 vTN; varying float vMetal; varying vec3 vRoad;
      vec3 gD; float gR; float gE; float gM;
      vec3 triW(vec3 n){vec3 w=pow(abs(n),vec3(4.));return w/(w.x+w.y+w.z);}
      vec4 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}
      vec4 triN(sampler2D t,vec3 p,vec3 w){vec4 a=texture2D(t,p.zy),b=texture2D(t,p.xz),c=texture2D(t,p.xy);
        a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;
        return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z);}
      vec3 strata(vec3 p,float n){float y=p.y+n*1.1; float a=sin(y*.55)*.5+.5,b=sin(y*1.7+1.3)*.5+.5,c=sin(y*.19+2.)*.5+.5;
        vec3 k=mix(vec3(.50,.235,.13),vec3(.72,.42,.25),a); k=mix(k,vec3(.36,.16,.10),b*.4); return mix(k,vec3(.82,.58,.39),c*c*.6);}
      float caus(vec2 p){vec2 i=p;float c=1.;for(int n=0;n<3;n++){float t=uT*.7*(1.-3.5/float(n+1));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}
        c/=3.;c=1.17-pow(c,1.4);return clamp(pow(clamp(abs(c),0.,1.2),8.),0.,1.6);}`)
      .replace('#include <map_fragment>', `gE=0.;gM=${(o.metal || 0).toFixed(2)};gR=1.; vec3 N_=normalize(vTN), w_=triW(N_), p_=vTP;` + BODY[kind](o) + (kind === 'terrain' ? '' : 'diffuseColor.rgb*=mix(1.,.66,uWet); gR*=mix(1.,.68,uWet);'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(gR,.06,1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=gM;')
      .replace('#include <normal_fragment_maps>', world ? 'normal=normalize(normal+(viewMatrix*vec4(gD,0.)).xyz);' : 'normal=normalize(normal+normalMatrix*gD);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance+=diffuseColor.rgb*gE;
        ${o.rim ? `{float f_=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.5); totalEmissiveRadiance+=vec3(1.5,.80,.38)*f_*${o.rim.toFixed(2)}*(.25+.75*saturate(-normalize(vViewPosition).z*0.+dot(-normalize(vViewPosition),uSunV)*.6+.4));}` : ''}`);
    if (!world) sh.fragmentShader = 'uniform mat3 normalMatrix;\n' + sh.fragmentShader;
    if (kind !== 'terrain') sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vRoad;', '');
  };
  m.customProgramCacheKey = () => kind + JSON.stringify(o);
  MATS.push(m); return m;
}
const BODY = {
  terrain: () => `
    vec2 u=p_.xz; vec4 a1=texture2D(tA,u*.12), a2=texture2D(tA,u.yx*.021+.37); vec4 b1=texture2D(tB,u*.12), b2=texture2D(tB,u.yx*.021+.37), b3=texture2D(tB,u*.55);
    vec3 sand=a1.rgb*mix(vec3(.80,.68,.58),vec3(1.12,1.06,.98),a2.r)*vec3(1.0,.90,.80);
    vec2 n2=(b1.xy*2.-1.)*.75+(b2.yx*2.-1.)*.6+(b3.xy*2.-1.)*.35; gD=vec3(n2.x,0.,n2.y); gR=mix(.72,1.,b1.z);
    float dst=length(vViewPosition), wn=b2.w*9.+a2.g*5.; float rp=dot(u,vec2(.93,.36))*9.5+wn*2.2, rk1=smoothstep(.42,.66,texture2D(tB,u*.009).w)*smoothstep(34.,9.,dst)*smoothstep(.86,.97,N_.y); float rs=sin(rp); gD.xz+=vec2(.93,.36)*cos(rp+rs*.6)*.30*rk1; sand*=1.+rs*.07*rk1;
    float gv=smoothstep(.62,.46,texture2D(tB,u*.013+.6).w)*smoothstep(40.,10.,dst); vec4 gb=texture2D(gB,u*1.05); gv*=smoothstep(.2,.42,gb.w); sand=mix(sand,texture2D(gA,u*1.05).rgb*mix(vec3(.66,.46,.34),vec3(.86,.70,.56),b2.w),gv*.85); gD.xz+=(gb.xy*2.-1.)*gv*.9;
    vec4 rn=triN(cB,p_*.09,w_); vec3 rk=tri(cA,p_*.09,w_).rgb; rk*=strata(p_,rk.r)*1.25;
    float k=smoothstep(.16,.36,1.-N_.y+(b1.w-.5)*.22); vec3 col=mix(sand,rk,k); gD=mix(gD,rn.xyz*1.1,k);
    float rd=smoothstep(4.6,2.2,abs(vRoad.x)+(b2.w-.5)*3.)*vRoad.z; float trk=smoothstep(.42,.12,abs(abs(vRoad.x+(b2.w-.5)*.7)-.95)); 
    col*=1.-rd*.16; col*=1.-trk*rd*.34*(.5+b3.w); gD*=1.-rd*.4; col*=vRoad.y;
    col*=.62; gR=mix(.86,1.,b1.z); /* dry sand: no shine */
    /* storm: dark wet ground, standing water in the hollows and ruts, rings where drops land */
    if(uWet>0.){ float pu=(1.-smoothstep(.43,.53,texture2D(tB,u*.017+.3).w+(b1.w-.5)*.16))*smoothstep(.955,.985,N_.y); pu=max(pu,trk*rd*.75*smoothstep(.35,.6,b2.w+.1)); col*=mix(1.,.56,uWet); col=mix(col,col*.5+vec3(.012,.011,.010),pu); gR=mix(gR,mix(.86,.62,b3.w),uWet); gR=mix(gR,.04,pu); gD*=1.-pu*.96;
      if(dst<34.){ vec2 cu=u*2.6, ce=floor(cu); float h=fract(sin(dot(ce,vec2(12.98,78.2)))*43758.5), tt=fract(uT*1.5+h); vec2 fo=fract(cu)-.5-(vec2(h,fract(h*7.7))-.5)*.4; float dd=length(fo), ri=sin((dd-tt*.5)*46.)*smoothstep(.09,0.,abs(dd-tt*.5))*(1.-tt); gD.xz+=fo/(dd+.01)*ri*.34*(pu*.9+.12)*smoothstep(34.,12.,dst); } }
    diffuseColor.rgb*=col;`,
  rock: o => `
    vec3 q=p_*${(o.scale || .085).toFixed(3)}; vec4 rn=triN(tB,q,w_), r2=triN(tB,q*4.3,w_); vec3 a=tri(tA,q,w_).rgb*mix(.72,1.15,tri(tA,q*4.3,w_).r);
    vec4 mc=triN(rB,p_*.017+.4,w_); float mac=tri(rA,p_*.017+.4,w_).r; vec3 c=a*strata(p_,a.r)*1.35*mix(.72,1.18,mac);
    float side=1.-w_.y, vs=texture2D(rA,vec2((p_.x+p_.z)*.045,p_.y*.006)).r; c*=mix(1.,smoothstep(.42,.80,vs)*.62+.44,side*.75); /* dark streaks where rain ran down */
    float sandy=smoothstep(.45,.80,N_.y+(a.r-.6)*.5); c=mix(c,vec3(.66,.44,.28)*a,sandy*.85);
    gD=(rn.xyz*1.25+r2.xyz*.6)*(1.-sandy*.5)+mc.xyz*.55; gR=mix(.62,1.,rn.w); diffuseColor.rgb*=c;`,
  plaster: o => `
    vec4 rn=triN(tB,p_*.28,w_), r2=triN(tB,p_*1.3,w_); vec3 a=tri(tA,p_*.28,w_).rgb*mix(.8,1.1,tri(tA,p_*1.3,w_).r); float big=texture2D(tA,vec2(p_.x+p_.z,p_.y)*.05).r;
    gD=rn.xyz*1.0+r2.xyz*.55; gR=.95; vec3 pc=diffuseColor.rgb*a*mix(.80,1.08,big);
    /* fallen plaster shows the mud bricks */
    vec2 bu=vec2(w_.x>w_.z?p_.z:p_.x,p_.y); float msk=smoothstep(.51,.44,texture2D(rB,bu*.055+.17).w+(texture2D(tB,bu*.6).w-.6)*.35)*(1.-w_.y)*step(.5,1.-w_.y);
    vec2 bq=bu/vec2(.44,.17); bq.x+=floor(bq.y)*.5; vec2 bi=floor(bq),bf=fract(bq); float jn=smoothstep(0.,.06,min(bf.x,1.-bf.x)*2.2)*smoothstep(0.,.14,min(bf.y,1.-bf.y)); float br=fract(sin(dot(bi,vec2(12.9,78.2)))*437.5);
    vec3 bc=diffuseColor.rgb*a*mix(vec3(.50,.42,.36),vec3(.86,.74,.64),br)*mix(.45,1.,jn); float edge=msk*(1.-msk)*4.; diffuseColor.rgb=mix(pc,bc,msk)*(1.-edge*.28); vec2 bd=vec2(smoothstep(.88,1.,bf.x)-smoothstep(.12,0.,bf.x),smoothstep(.8,1.,bf.y)-smoothstep(.2,0.,bf.y))*.55*msk; gD+=w_.x>w_.z?vec3(0.,bd.y,bd.x):vec3(bd.x,bd.y,0.);`,
  /* cut stone blocks laid round the ring: joints, chips, soot, rain streaks and blown sand */
  stone: () => `
    float R_=length(p_.xz), an=atan(p_.z,p_.x); vec3 T_=vec3(-p_.z,0.,p_.x)/R_; float flat_=w_.y, rl=abs(dot(N_,T_)); vec2 bu=flat_>.5?vec2(an*R_,R_):vec2(mix(an*56.,R_,step(.7,rl)),p_.y);
    vec4 rn=triN(tB,p_*.23,w_), r2=triN(tB,p_*1.1,w_); vec3 a=tri(tA,p_*.23,w_).rgb*mix(.72,1.18,tri(tA,p_*1.1,w_).r); float big=tri(rA,p_*.05,w_).r, md=tri(rA,p_*.31+.3,w_).r;
    vec2 bz=diffuseColor.r>diffuseColor.g*1.7?vec2(.62,.19):vec2(1.75,.64); vec2 bq=bu/bz; float row=floor(bq.y); bq.x+=row*.5+fract(sin(row*12.9)*43.7)*.3; vec2 bi=floor(bq), bf=fract(bq); float br=fract(sin(dot(bi,vec2(12.9,78.2)))*437.5);
    float fw=max(fwidth(bu.x),fwidth(bu.y)), fade=smoothstep(.45,.05,fw); vec2 e=min(bf,1.-bf)*bz+(md-.6)*.045; float jn=smoothstep(.005,.045+fw,e.x)*smoothstep(.005,.04+fw,e.y); jn=mix(.8,jn,fade);
    float chip=smoothstep(.50,.38,rn.w*.6+md*.4+min(e.x,e.y)*.5);
    vec3 c=diffuseColor.rgb*a*1.25*mix(.72,1.12,br)*mix(.62,1.12,big); c*=mix(.34,1.,jn); c=mix(c,c*vec3(.62,.52,.46),chip*.8);
    float side=1.-flat_, vs=texture2D(rA,vec2(an*7.,p_.y*.035)).r; c*=mix(1.,smoothstep(.40,.72,vs)*.62+.40,side*.8);
    c=mix(c,vec3(.30,.19,.12)*a,smoothstep(4.2,1.8,p_.y)*side*.7); c=mix(c,vec3(.52,.34,.21)*a*1.2,smoothstep(.45,.8,flat_*(.55+md*.6))*step(0.,N_.y)*.6);
    vec2 bd=vec2(smoothstep(.09,0.,(1.-bf.x)*bz.x)-smoothstep(.09,0.,bf.x*bz.x),smoothstep(.07,0.,(1.-bf.y)*bz.y)-smoothstep(.07,0.,bf.y*bz.y))*.7*fade; gD=rn.xyz*1.05+r2.xyz*.7*fade+(flat_>.5?T_*bd.x:T_*bd.x*(1.-step(.7,rl))+vec3(0.,bd.y,0.)); gR=mix(.82,1.,rn.w); diffuseColor.rgb=c*.8;`,
  cloth: () => `
    vec4 rn=triN(tB,p_*7.,w_); vec3 a=mix(vec3(.9),tri(tA,p_*7.,w_).rgb,.6); float blot=tri(rA,p_*1.7,w_).r;
    vec4 fo=triN(rB,p_*vec3(1.5,.8,1.5)+.2,w_); gD=rn.xyz*.45+fo.xyz*.9*(1.-vMetal); gM=vMetal; gR=mix(.92,.42,vMetal); diffuseColor.rgb*=a*mix(.76,1.08,smoothstep(.35,.8,blot));`,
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
