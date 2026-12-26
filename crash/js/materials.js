'use strict';
/* Copied from the shooter; the sand here is dry.
   Procedural surfaces (noise -> colour, normal and roughness maps) and the shaders that use them. */
const SUN = new V3(-.62, .30, -.72).normalize();
const U = { time: { value: 0 }, sun: { value: SUN }, sunV: { value: new V3() }, wet: { value: 0 }, storm: { value: 0 }, flash: { value: 0 }, wood: { value: 0 } };

const SKY_GLSL = `
uniform vec3 uSun; uniform float uStorm,uFlash;
/* the colour far things fade to: pale dust, brighter towards the sun */
vec3 hazeCol(vec3 d){ float s=max(dot(d,uSun),0.); return mix(mix(vec3(.60,.61,.62),vec3(1.32,1.17,.95),pow(s,4.)*.85+.15*s),vec3(.33,.37,.40)+vec3(.13,.13,.12)*pow(s,2.)+vec3(.5,.55,.65)*uFlash,uStorm); }
`;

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
  const T = (d, srgb) => { const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.source.data = { data: null, width: size, height: size }; }; return t; };
  return { A: T(A, true), B: T(B) };
}
/* Pictures. Phones get the .bin copies (ASTC, made by tools/pack_astc.py): same size and detail, but they stay compressed on the graphics chip, so the page fits in a phone's memory.
   Once a picture is on the graphics chip, the copy in normal memory is dropped. */
const TEX = {
  astc() { return this.ok ??= (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1) && !!GFX.r.getContext().getExtension('WEBGL_compressed_texture_astc'); },
  async load(f) {
    if (this.astc()) try { return await this.bin(f.replace(/\.\w+$/, '.bin')); } catch (e) { console.warn(f, e); }
    const t = await new THREE.TextureLoader().loadAsync(f); t.onUpdate = () => { t.onUpdate = null; t.source.data = null; }; return t;
  },
  async bin(f) {
    const r = await fetch(f); if (!r.ok) throw new Error(f + ' ' + r.status); const b = await r.arrayBuffer(), h = new DataView(b); if (h.getUint32(0) !== 0x41535443) throw new Error(f + ' is not ASTC');
    let [w, y, k, n] = [4, 6, 8, 10].map(i => h.getUint16(i, true)), at = 12; const mips = [], W = w, H = y;
    for (let i = 0; i < n; i++) { const l = Math.ceil(w / k) * Math.ceil(y / k) * 16; mips.push({ data: new Uint8Array(b, at, l), width: w, height: y }); at += l; w = Math.max(1, w >> 1); y = Math.max(1, y >> 1); }
    const t = new THREE.CompressedTexture(mips, W, H, k === 4 ? THREE.RGBA_ASTC_4x4_Format : THREE.RGBA_ASTC_5x5_Format); t.magFilter = THREE.LinearFilter; t.minFilter = n > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.mipmaps = []; }; return t;
  },
};
/* Photographed ground and rock (Poly Haven, CC0): a = colour, b = normal x, normal y, roughness */
const SCAN = {}, SCANS = { sandstone: 1, rock: 1, dirt: 1, gravel: 1, redsand: 1, wall: 1, cliff: 1 };
async function loadScans(aniso) {
  const get = async (f, srgb) => { const t = await TEX.load('models/' + f + '.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  await Promise.all([...Object.keys(SCANS).map(async k => { const [a, b] = await Promise.all([get(k + '-a', true), get(k + '-b')]); SCAN[k] = { a, b }; }), ...['day', 'storm'].map(async k => { const t = await get('sky-' + k, true); t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; SCAN[k] = t; })]);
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
    Object.assign(sh.uniforms, { tA: { value: s.A }, tB: { value: s.B }, rA: { value: SURF.rough.A }, rB: { value: SURF.rough.B }, cA: { value: SURF.rock.A }, cB: { value: SURF.rock.B }, gA: { value: SURF.grit.A }, gB: { value: SURF.grit.B }, sA: { value: SCAN.sandstone.a }, sB: { value: SCAN.sandstone.b }, kA: { value: SCAN.rock.a }, kB: { value: SCAN.rock.b }, dA: { value: SCAN.dirt.a }, dB: { value: SCAN.dirt.b }, vA: { value: SCAN.gravel.a }, vB: { value: SCAN.gravel.b }, eA: { value: SCAN.redsand.a }, eB: { value: SCAN.redsand.b }, wA: { value: SCAN.wall.a }, wB: { value: SCAN.wall.b }, uT: U.time, uSunV: U.sunV, uWet: U.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vTP; varying vec3 vTN; attribute float metal; varying float vMetal; ${kind === 'terrain' ? 'attribute vec3 road; varying vec3 vRoad;' : ''}`)
      .replace('#include <fog_vertex>', `vMetal=metal; ${kind === 'terrain' ? 'vRoad=road;' : ''}
      ${world ? `vec4 q_=vec4(transformed,1.); vec3 qn_=normal;
      #ifdef USE_INSTANCING
      q_=instanceMatrix*q_; qn_=mat3(instanceMatrix)*qn_;
      #endif
      vTP=(modelMatrix*q_).xyz; vTN=normalize(mat3(modelMatrix)*qn_);` : 'vTP=position; vTN=normal;'}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tA,tB,rA,rB,cA,cB,gA,gB,sA,sB,kA,kB,dA,dB,vA,vB,eA,eB,wA,wB; uniform float uT,uWet; uniform vec3 uSunV; varying vec3 vTP; varying vec3 vTN; varying float vMetal; varying vec3 vRoad;
      vec3 gD; float gR; float gE; float gM;
      vec3 triW(vec3 n){vec3 w=pow(abs(n),vec3(4.));return w/(w.x+w.y+w.z);}
      vec4 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy)*w.x+texture2D(t,p.xz)*w.y+texture2D(t,p.xy)*w.z;}
      vec4 triN(sampler2D t,vec3 p,vec3 w){vec4 a=texture2D(t,p.zy),b=texture2D(t,p.xz),c=texture2D(t,p.xy);
        a.xy=a.xy*2.-1.;b.xy=b.xy*2.-1.;c.xy=c.xy*2.-1.;
        return vec4(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z,a.z*w.x+b.z*w.y+c.z*w.z);}
      /* scans hold plain colour: divide by their average to get detail that can tint any rock */
      const vec3 mS=vec3(0.404,0.234,0.118),mK=vec3(0.169,0.113,0.071),mD=vec3(0.378,0.303,0.160),mV=vec3(0.178,0.142,0.078),mE=vec3(0.215,0.104,0.057),mW=vec3(0.271,0.212,0.154);
      vec3 soft(vec3 c,float k){return mix(vec3(dot(c,vec3(.3,.59,.11))),c,k);}
      vec3 strata(vec3 p,float n){float y=p.y+n*1.1; float a=sin(y*.55)*.5+.5,b=sin(y*1.7+1.3)*.5+.5,c=sin(y*.19+2.)*.5+.5;
        vec3 k=mix(vec3(.40,.185,.105),vec3(.55,.310,.185),a); k=mix(k,vec3(.27,.120,.075),b*.45); return mix(k,vec3(.63,.42,.27),c*c*.5);}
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
    vec2 u=p_.xz; float dst=length(vViewPosition); vec4 b1=texture2D(tB,u*.12), b2=texture2D(tB,u.yx*.021+.37), b3=texture2D(tB,u*.55); mat2 rt=mat2(.79,.61,-.61,.79);
    /* two kinds of scanned ground, each at two sizes and turned, so no repeat shows */
    float far=smoothstep(14.,70.,dst), m1=smoothstep(.40,.60,b2.w+(b1.w-.5)*.35);
    vec3 d1=texture2D(dA,u*.36).rgb/mD, d2=texture2D(dA,rt*u*.083).rgb/mD; vec4 dn=texture2D(dB,u*.36); vec2 dn2=texture2D(dB,rt*u*.083).xy;
    vec3 h1=texture2D(sA,rt*u*.27).rgb/mS, h2=texture2D(sA,u*.061+.3).rgb/mS; vec4 hn=texture2D(sB,rt*u*.27); vec2 hn2=texture2D(sB,u*.061+.3).xy;
    vec3 fine=soft(d1,.45)*mix(vec3(1.),soft(d2,.5),.65), hard=soft(h1,.7)*mix(vec3(1.),soft(h2,.7),.65);
    vec3 sand=mix(vec3(.520,.375,.240)*fine,vec3(.550,.355,.210)*hard,m1); sand*=mix(.80,1.14,b2.w);
    vec2 n2=mix((dn.xy*2.-1.)*.9+(dn2*2.-1.)*.45,(hn.xy*2.-1.)*vec2(1.,1.)*1.25+(hn2*2.-1.)*.6,m1)*mix(1.,.55,far)+(b1.xy*2.-1.)*.30; gD=vec3(n2.x,0.,-n2.y); gR=mix(dn.z,hn.z,m1);
    float wn=b2.w*9.; float rp=dot(u,vec2(.93,.36))*9.5+wn*2.2, rk1=smoothstep(.46,.68,texture2D(tB,u*.009).w)*smoothstep(34.,9.,dst)*smoothstep(.86,.97,N_.y)*(1.-m1); float rs=sin(rp); gD.xz+=vec2(.93,.36)*cos(rp+rs*.6)*.16*rk1; sand*=1.+rs*.035*rk1;
    /* red sand blown into drifts, mostly off the road */
    float dr=smoothstep(.50,.66,texture2D(tB,u*.0073+.11).w+(b2.w-.5)*.30)*smoothstep(3.,8.,abs(vRoad.x))*smoothstep(.80,.93,N_.y); vec3 e1=texture2D(eA,u*.31).rgb/mE; vec2 en=texture2D(eB,u*.31).xy*2.-1., e2=texture2D(eB,rt*u*.045).xy*2.-1.; sand=mix(sand,vec3(.500,.262,.142)*e1*mix(.86,1.12,b1.w),dr*.88); gD.xz=mix(gD.xz,en*vec2(1.5,-1.5)+e2*1.6,dr*.85);
    /* gravel lies in patches and along the edges of the road */
    float gv=smoothstep(.60,.42,texture2D(tB,u*.013+.6).w+(b1.w-.5)*.3); gv=max(gv,smoothstep(1.6,.2,abs(abs(vRoad.x)-5.2)+(b1.w-.5)*2.)*vRoad.z*.8); vec3 g1=texture2D(vA,u*.52).rgb/mV; vec4 gb=texture2D(vB,u*.52); sand=mix(sand,vec3(.400,.325,.245)*soft(g1,.6)*mix(vec3(1.),soft(d2,.4),.5),gv*.85); gD.xz=mix(gD.xz,(gb.xy*2.-1.)*vec2(1.5,-1.5),gv*.7);
    vec3 rk=tri(kA,p_*.21,w_).rgb/mK; vec4 rn=triN(kB,p_*.21,w_), rc=triN(cB,p_*.09,w_); rk=soft(rk,.7)*mix(.7,1.2,tri(sA,p_*.05,w_).r/mS.r)*strata(p_,rk.r*.5)*.95;
    float k=smoothstep(.16,.36,1.-N_.y+(b1.w-.5)*.22); vec3 col=mix(sand,rk,k); gD=mix(gD,rn.xyz*1.4+rc.xyz*.5,k);
    float rd=smoothstep(4.6,2.2,abs(vRoad.x)+(b2.w-.5)*3.)*vRoad.z; float trk=smoothstep(.42,.12,abs(abs(vRoad.x+(b2.w-.5)*.7)-.95)); 
    col*=1.-rd*.16; col*=1.-trk*rd*.34*(.5+b3.w); gD*=1.-rd*.4; col*=vRoad.y;
    col*=.74; gR=mix(.80,1.,gR); /* dry ground: no shine */
    /* storm: dark wet ground, standing water in the hollows and ruts, rings where drops land */
    if(uWet>0.){ float pu=(1.-smoothstep(.43,.53,texture2D(tB,u*.017+.3).w+(b1.w-.5)*.16))*smoothstep(.955,.985,N_.y); pu=max(pu,trk*rd*.75*smoothstep(.35,.6,b2.w+.1)); col*=mix(1.,.56,uWet); col=mix(col,col*.5+vec3(.012,.011,.010),pu); gR=mix(gR,mix(.86,.62,b3.w),uWet); gR=mix(gR,.04,pu); gD*=1.-pu*.96;
      if(dst<34.){ vec2 cu=u*2.6, ce=floor(cu); float h=fract(sin(dot(ce,vec2(12.98,78.2)))*43758.5), tt=fract(uT*1.5+h); vec2 fo=fract(cu)-.5-(vec2(h,fract(h*7.7))-.5)*.4; float dd=length(fo), ri=sin((dd-tt*.5)*46.)*smoothstep(.09,0.,abs(dd-tt*.5))*(1.-tt); gD.xz+=fo/(dd+.01)*ri*.34*(pu*.9+.12)*smoothstep(34.,12.,dst); } }
    diffuseColor.rgb*=col;`,
  rock: o => `
    vec3 q=p_*${(o.scale || .085).toFixed(3)}; vec4 rn=triN(tB,q,w_); float bed=tri(tA,q,w_).r; float ks=${(o.scale || .085) < .05 ? '.05' : '.17'};
    vec3 c1=tri(kA,p_*ks,w_).rgb/mK, c2=tri(sA,p_*ks*.23+.2,w_).rgb/mS, c3=tri(sA,p_*ks*3.1+.6,w_).rgb/mS; vec4 k1=triN(kB,p_*ks,w_), k2=triN(sB,p_*ks*.23+.2,w_), k3=triN(sB,p_*ks*3.1+.6,w_);
    vec3 a=soft(c1,.75)*mix(vec3(1.),soft(c2,.8),.8)*mix(vec3(1.),c3,.55)*mix(.62,1.12,bed);
    vec4 mc=triN(rB,p_*.017+.4,w_); float mac=tri(rA,p_*.017+.4,w_).r; vec3 c=a*strata(p_,bed)*.92*mix(.72,1.18,mac);
    float side=1.-w_.y, vs=texture2D(rA,vec2((p_.x+p_.z)*.021,p_.y*.007)).r; c*=mix(1.,smoothstep(.36,.86,vs)*.45+.62,side*.55); /* dark streaks where rain ran down */
    float sandy=smoothstep(.45,.80,N_.y+(bed-.6)*.5); c=mix(c,vec3(.40,.30,.20)*c3,sandy*.85);
    gD=(rn.xyz*.85+k1.xyz*1.3+k2.xyz*.9+k3.xyz*.7)*(1.-sandy*.4)+mc.xyz*.45; gR=mix(.6,1.,k1.w); diffuseColor.rgb*=c;`,
  plaster: o => `
    vec4 rn=triN(tB,p_*.28,w_), r2=triN(tB,p_*1.3,w_); vec3 a=tri(tA,p_*.28,w_).rgb*mix(.8,1.1,tri(tA,p_*1.3,w_).r); float big=texture2D(tA,vec2(p_.x+p_.z,p_.y)*.05).r; a*=soft(tri(sA,p_*.31,w_).rgb/mS,.6); rn.xyz=rn.xyz*.6+triN(sB,p_*.31,w_).xyz*1.1;
    gD=rn.xyz*1.0+r2.xyz*.55; gR=.95; vec3 pc=diffuseColor.rgb*a*mix(.80,1.08,big);
    /* fallen plaster shows the mud bricks */
    vec2 bu=vec2(w_.x>w_.z?p_.z:p_.x,p_.y); float msk=smoothstep(.51,.44,texture2D(rB,bu*.055+.17).w+(texture2D(tB,bu*.6).w-.6)*.35)*(1.-w_.y)*step(.5,1.-w_.y);
    vec2 bq=bu/vec2(.44,.17); bq.x+=floor(bq.y)*.5; vec2 bi=floor(bq),bf=fract(bq); float jn=smoothstep(0.,.06,min(bf.x,1.-bf.x)*2.2)*smoothstep(0.,.14,min(bf.y,1.-bf.y)); float br=fract(sin(dot(bi,vec2(12.9,78.2)))*437.5);
    vec3 bc=diffuseColor.rgb*a*mix(vec3(.50,.42,.36),vec3(.86,.74,.64),br)*mix(.45,1.,jn); float edge=msk*(1.-msk)*4.; diffuseColor.rgb=mix(pc,bc,msk)*(1.-edge*.28); vec2 bd=vec2(smoothstep(.88,1.,bf.x)-smoothstep(.12,0.,bf.x),smoothstep(.8,1.,bf.y)-smoothstep(.2,0.,bf.y))*.55*msk; gD+=w_.x>w_.z?vec3(0.,bd.y,bd.x):vec3(bd.x,bd.y,0.);`,
  /* cut stone blocks laid round the ring: joints, chips, soot, rain streaks and blown sand */
  stone: () => `
    float R_=length(p_.xz), an=atan(p_.z,p_.x); vec3 T_=vec3(-p_.z,0.,p_.x)/R_; float flat_=w_.y, rl=abs(dot(N_,T_)); vec2 bu=flat_>.5?vec2(an*R_,R_):vec2(mix(an*56.,R_,step(.7,rl)),p_.y);
    vec4 rn=triN(tB,p_*.23,w_), r2=triN(tB,p_*1.1,w_); vec3 a=tri(tA,p_*.23,w_).rgb*mix(.72,1.18,tri(tA,p_*1.1,w_).r); a*=mix(vec3(1.),soft(tri(kA,p_*.37,w_).rgb/mK,.7),.9); rn.xyz=rn.xyz*.5+triN(kB,p_*.37,w_).xyz*1.2; float big=tri(rA,p_*.05,w_).r, md=tri(rA,p_*.31+.3,w_).r;
    float brick=step(diffuseColor.g*1.7,diffuseColor.r); vec3 base_=diffuseColor.rgb;
    vec2 bz=diffuseColor.r>diffuseColor.g*1.7?vec2(.62,.19):vec2(1.75,.64); vec2 bq=bu/bz; float row=floor(bq.y); bq.x+=row*.5+fract(sin(row*12.9)*43.7)*.3; vec2 bi=floor(bq), bf=fract(bq); float br=fract(sin(dot(bi,vec2(12.9,78.2)))*437.5);
    float fw=max(fwidth(bu.x),fwidth(bu.y)), fade=smoothstep(.45,.05,fw); vec2 e=min(bf,1.-bf)*bz+(md-.6)*.045; float jn=smoothstep(.005,.045+fw,e.x)*smoothstep(.005,.04+fw,e.y); jn=mix(.8,jn,fade);
    float chip=smoothstep(.50,.38,rn.w*.6+md*.4+min(e.x,e.y)*.5);
    vec3 c=diffuseColor.rgb*a*1.25*mix(.72,1.12,br)*mix(.62,1.12,big); c*=mix(.34,1.,jn); c=mix(c,c*vec3(.62,.52,.46),chip*.8);
    float side=1.-flat_, vs=texture2D(rA,vec2(an*7.,p_.y*.035)).r; c*=mix(1.,smoothstep(.40,.72,vs)*.62+.40,side*.8);
    c=mix(c,vec3(.30,.19,.12)*a,smoothstep(4.2,1.8,p_.y)*side*.7); c=mix(c,vec3(.52,.34,.21)*a*1.2,smoothstep(.45,.8,flat_*(.55+md*.6))*step(0.,N_.y)*.6);
    vec2 bd=vec2(smoothstep(.09,0.,(1.-bf.x)*bz.x)-smoothstep(.09,0.,bf.x*bz.x),smoothstep(.07,0.,(1.-bf.y)*bz.y)-smoothstep(.07,0.,bf.y*bz.y))*.7*fade; gD=rn.xyz*1.05+r2.xyz*.7*fade+(flat_>.5?T_*bd.x:T_*bd.x*(1.-step(.7,rl))+vec3(0.,bd.y,0.)); gR=mix(.82,1.,rn.w); diffuseColor.rgb=c*.8;
    /* photographed block wall, wrapped round the ring (68 repeats) */
    if(brick<.5&&flat_<.5){ vec3 px=dFdx(p_),py=dFdy(p_); float rad_=step(.7,rl); vec2 wu=bu/5.1744, gx=vec2(mix(dot(px,T_)*56./R_,dot(px,N_.xzy*0.+vec3(p_.x,0.,p_.z)/R_),rad_),px.y)/5.1744, gy=vec2(mix(dot(py,T_)*56./R_,dot(py,vec3(p_.x,0.,p_.z)/R_),rad_),py.y)/5.1744;
      vec3 w1=textureGrad(wA,wu,gx,gy).rgb/mW; vec3 w2=textureGrad(wB,wu,gx,gy).rgb; vec2 wn=w2.xy*2.-1.; vec3 wc=base_*w1*mix(.70,1.12,big)*mix(.86,1.08,md); wc*=mix(1.,smoothstep(.40,.72,vs)*.55+.48,.7); wc=mix(wc,vec3(.34,.20,.12)*w1,smoothstep(4.6,1.6,p_.y)*.6);
      diffuseColor.rgb=wc*.86; gD=mix(T_,vec3(p_.x,0.,p_.z)/R_,rad_)*wn.x*1.5+vec3(0.,wn.y*1.5,0.)+rn.xyz*.35; gR=mix(.75,1.,w2.z); }`,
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
/* The scanned cliff: its own photograph and bumps, plus finer rock close up, dust at the foot and on ledges, and rain. aC = height above the road / 16 m, tint */
function cliffMat() {
  const m = new THREE.MeshStandardMaterial({ map: SCAN.cliff.a, normalMap: SCAN.cliff.b, normalScale: new THREE.Vector2(1.25, 1.25), shadowSide: THREE.DoubleSide, roughness: 1, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { kA: { value: SCAN.rock.a }, kB: { value: SCAN.rock.b }, rA: { value: SURF.rough.A }, uWet: U.wet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC;varying vec4 vC_;varying vec3 vTP,vTN;').replace('#include <fog_vertex>', 'vC_=aC;vTP=(modelMatrix*vec4(transformed,1.)).xyz;vTN=normalize(mat3(modelMatrix)*normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D kA,kB,rA;uniform float uWet;varying vec4 vC_;varying vec3 vTP,vTN;vec3 gD;`)
      .replace('#include <map_fragment>', `vec3 t_=texture2D(map,vMapUv).rgb; float g_=dot(t_,vec3(.3,.59,.11)); t_=mix(t_,vec3(g_)*vec3(1.22,.98,.76),smoothstep(.0,.05,t_.g-t_.r)*.9+.25); /* moss becomes dry rock */
      vec3 N_=normalize(vTN),w_=pow(abs(N_),vec3(4.)); w_/=w_.x+w_.y+w_.z; vec3 p_=vTP*.42; vec3 k1=(texture2D(kA,p_.zy)*w_.x+texture2D(kA,p_.xz)*w_.y+texture2D(kA,p_.xy)*w_.z).rgb/vec3(.169,.113,.071);
      vec3 a=texture2D(kB,p_.zy).xyz*2.-1.,b=texture2D(kB,p_.xz).xyz*2.-1.,c=texture2D(kB,p_.xy).xyz*2.-1.; gD=vec3(0.,a.y,a.x)*w_.x+vec3(b.x,0.,b.y)*w_.y+vec3(c.x,c.y,0.)*w_.z;
      float mac=texture2D(rA,vec2(vTP.x+vTP.z,vTP.y*1.6)*.013).r, vs=texture2D(rA,vec2((vTP.x+vTP.z)*.035,vTP.y*.009)).r;
      t_*=vec3(2.75,1.90,1.42)*mix(vec3(1.),mix(vec3(dot(k1,vec3(.33))),k1,.4),.62)*mix(.74,1.16,mac)*mix(.88,1.12,vC_.y); t_*=mix(1.,smoothstep(.36,.84,vs)*.42+.66,1.-w_.y);
      float du=smoothstep(.62,.92,N_.y+(k1.r-1.)*.12)*.75; du=max(du,smoothstep(.13,.0,vC_.x+(k1.r-1.)*.03)*.7); t_=mix(t_,vec3(.40,.285,.185)*mix(1.,k1.r,.3),du); gD*=1.-du*.6;
      diffuseColor.rgb*=t_*mix(1.,.60,uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.97,.62,uWet);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(gD,0.)).xyz*.8);');
  };
  m.customProgramCacheKey = () => 'cliff'; MATS.push(m); return m;
}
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
