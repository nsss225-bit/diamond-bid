// The camera's side of things: the scene is drawn in high range, then gets contact shadows, focus, sun shafts, glow, a colour grade and a little lens character.
import { THREE, U, clamp, lerp, damp } from './util.js';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fragmentShader, uniforms) => { for (const k in uniforms) uniforms[k] = { value: uniforms[k] }; return new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false }); };
const LIN = 'float lin(float d){return .1*400./(400.-d*399.9);}';
// The sky and the haze are picked as they should look on screen; this turns them into light that the film curve brings back to the same colour.
export const EXPO = .92, unfilm = y => { y = Math.min(y, .96); const b = .59 * y - .03, a = 2.43 * y - 2.51; return (-b - Math.sqrt(b * b - .56 * a * y)) / (2 * a) / EXPO; };
export const UNFILM = `vec3 unfilm(vec3 y){y=clamp(y,0.,.96);vec3 b=.59*y-.03,a=2.43*y-2.51;return(-b-sqrt(b*b-.56*a*y))/(2.*a)/${EXPO.toFixed(3)};}`;

export class Film {
  constructor(R) {
    this.R = R; this.level = 3; R.toneMapping = THREE.NoToneMapping; this.half = R.extensions.has('EXT_color_buffer_float') || R.extensions.has('EXT_color_buffer_half_float'); this.type = this.half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.cam = new THREE.Camera(); this.sun = new THREE.Vector3(); this.t = 0; this.focus = 5; this.blur = 0; this.speed = 0; this.drops = 0;
    this.down = pass('uniform sampler2D a;uniform vec2 px;varying vec2 v;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture2D(a,v+o*px).rgb,vec3(14.));}gl_FragColor=vec4(c*.25,1.);}', { a: null, px: new THREE.Vector2() });
    this.up = pass('uniform sampler2D a,b;uniform vec2 px;varying vec2 v;void main(){vec3 c=texture2D(a,v).rgb*4.;for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=texture2D(a,v+o*px).rgb+texture2D(a,v+vec2(i<2?o.x*1.4:0.,i<2?0.:o.x*1.4)*px).rgb*2.;}gl_FragColor=vec4(mix(texture2D(b,v).rgb,c/16.,.62),1.);}', { a: null, b: null, px: new THREE.Vector2() });
    // how much of the open sky each spot can see from its nearest surroundings
    this.ao = pass(`uniform sampler2D d;uniform vec2 px;uniform vec4 pr;varying vec2 v;${LIN}
      vec3 at(vec2 u){u=(floor(u/px*2.)+.5)*px*.5;float z=lin(texture2D(d,u).r);return vec3((u*2.-1.)*pr.xy*z,-z);}
      void main(){vec3 p=at(v);if(-p.z>48.){gl_FragColor=vec4(1.);return;}vec3 r=at(v+vec2(px.x,0.)),l=at(v-vec2(px.x,0.)),t=at(v+vec2(0.,px.y)),b=at(v-vec2(0.,px.y));vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b,n=normalize(cross(dx,dy));
      float R=.55,g=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.;vec2 s=R/(-p.z)/pr.xy*.5;s=min(s,vec2(.12));
      for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,a=g+float(i)*2.4;vec3 q=at(v+vec2(cos(a),sin(a))*s*f)-p;float L=dot(q,q);o+=max(0.,dot(q,n)-.012-.007*-p.z)/(L+.012)*smoothstep(R*R*1.6,0.,L);}
      gl_FragColor=vec4(vec3(clamp(1.-o*.13,0.,1.)),1.);}`, { d: null, px: new THREE.Vector2(), pr: new THREE.Vector4() });
    this.rays = pass(`uniform sampler2D a,d;uniform vec2 s;uniform float k;varying vec2 v;void main(){vec2 q=(s-v)*.8/22.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=v+q*j;vec3 c=vec3(0.);float w=1.;
      for(int i=0;i<22;i++){float sky=step(.99999,texture2D(d,u).r);vec3 e=texture2D(a,u).rgb*sky;c+=e*w*smoothstep(.75,.05,length((u-s)*vec2(.8,1.)));w*=.955;u+=q;}gl_FragColor=vec4(c/22.*k,1.);}`, { a: null, d: null, s: new THREE.Vector2(), k: 1 });
    this.out = pass(`uniform sampler2D a,d,ao,b,m,m2,ray,uNoise;uniform vec2 px,res;uniform float t,useAo,focus,blur,speed,glow,drops,hurt,night;varying vec2 v;${LIN}
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      vec3 film(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 u=v,c=v-.5;float r=dot(c,c);
      if(drops>.01){vec2 g=vec2(9.,9.*res.y/res.x);for(int i=0;i<2;i++){vec2 q=v*g*(1.+float(i)*.9)+vec2(0.,float(i)*3.7),id=floor(q);float h=hash(id),T=t*.35+h*9.,f=fract(T);h=hash(id+floor(T)*7.3);if(h<drops*.2){vec2 o=fract(q)-.5-(vec2(hash(id+3.1),hash(id+5.7))-.5)*.5;o.y+=f*.12;float R=.06+.12*hash(id+9.),L=length(o);u-=o/g*smoothstep(R,R*.2,L)*(1.-f)*1.5;}}}
      vec3 col=texture2D(a,u).rgb;
      if(speed>.02){float e=smoothstep(.10,.5,r)*speed;vec2 q=c*e*.022;col+=texture2D(a,u-q).rgb+texture2D(a,u-q*2.).rgb+texture2D(a,u-q*3.).rgb;col*=.25;}
      float D=texture2D(d,u).r,z=lin(D);
      if(useAo>.5){vec2 p=px*2.;float A=(texture2D(ao,u+p*vec2(-.75,-.75)).r+texture2D(ao,u+p*vec2(.75,-.75)).r+texture2D(ao,u+p*vec2(-.75,.75)).r+texture2D(ao,u+p*vec2(.75,.75)).r)*.25;col*=mix(vec3(1.),mix(vec3(.10,.09,.12),vec3(1.),A),smoothstep(44.,8.,z));}
      float co=blur*smoothstep(.12,1.1,abs(z-focus)/max(focus*.55,.4));if(co>.01){vec3 s1=texture2D(m,u).rgb,s2=texture2D(m2,u).rgb;col=mix(col,mix(s1,s2,smoothstep(.45,1.,co)),smoothstep(0.,.5,co));}
      vec3 G=texture2D(b,u).rgb;col=mix(col,G,.07*glow)+max(G-1.,0.)*.22*glow;col+=texture2D(ray,u).rgb;
      col*=${EXPO.toFixed(3)};float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,.90);
      col=film(col);l=dot(col,vec3(.2126,.7152,.0722));col*=mix(vec3(.90,1.,1.07),vec3(1.045,1.,.93),smoothstep(.02,.55,l)); // cool shadows, warm light
      col=mix(col,col*col*(3.-2.*col),.30);
      col*=1.-smoothstep(.14,.62,r)*.5;col=mix(col,vec3(l)*vec3(.95,.24,.12)*1.2,hurt*smoothstep(.06,.5,r)*.75);
      col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(.41666))-.055,step(.0031308,col));col+=(hash(gl_FragCoord.xy+fract(t)*61.)-.5)*.028;gl_FragColor=vec4(col,1.);}`,
      { a: null, d: null, ao: null, b: null, m: null, m2: null, ray: null, uNoise: null, px: new THREE.Vector2(), res: new THREE.Vector2(1, 1), t: 0, useAo: 1, focus: 5, blur: 0, speed: 0, glow: 1, drops: 0, hurt: 0, night: 0 });
    const w = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); w.needsUpdate = true; this.black = w;
  }
  size() {
    const s = this.R.getDrawingBufferSize(new THREE.Vector2()), rt = (k, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(s.x / k)), Math.max(2, Math.round(s.y / k)), { type: this.type, depthBuffer: false, ...o }); this.free(); const d = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType);
    this.main = rt(1, { depthBuffer: true, depthTexture: d, samples: this.level > 1 ? 4 : 2 }); this.chain = [2, 4, 8, 16, 32, 64].map(k => rt(k)); this.ups = [4, 8, 16, 32].map(k => rt(k)); this.aoT = rt(2, { type: THREE.UnsignedByteType }); this.rayT = rt(4); this.res = s;
  }
  free() { if (!this.main) return; this.main.depthTexture.dispose(); for (const t of [this.main, ...this.chain, ...this.ups, this.aoT, this.rayT]) t.dispose(); }
  draw(mat, to) { this.quad.material = mat; this.R.setRenderTarget(to); this.R.render(this.quad, this.cam); }
  render(scene, cam, dt = .016) {
    const R = this.R, A = R.info.autoReset; this.t = (this.t + dt) % 600; R.setRenderTarget(this.main); R.render(scene, cam); const shadows = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
    const C = this.chain, D = this.main.depthTexture, U_ = this.down.uniforms; let src = this.main; for (const t of C) { U_.a.value = src.texture; U_.px.value.set(.5 / t.width, .5 / t.height); this.draw(this.down, t); src = t; }
    const V = this.up.uniforms; src = C[5]; for (let i = 3; i >= 0; i--) { V.a.value = src.texture; V.b.value = C[i + 1].texture; V.px.value.set(1 / src.width, 1 / src.height); this.draw(this.up, this.ups[i]); src = this.ups[i]; }
    const useAo = this.level > 2; if (useAo) { const u = this.ao.uniforms, h = Math.tan(cam.fov * Math.PI / 360); u.d.value = D; u.px.value.set(1 / this.aoT.width, 1 / this.aoT.height); u.pr.value.set(h * cam.aspect, h, 0, 0); this.draw(this.ao, this.aoT); }
    const s = v.copy(SUN).multiplyScalar(200).add(cam.position), look = cam.getWorldDirection(v2).dot(SUN); s.project(cam); const k = clamp((look - .55) * 3) * this.sunK; if (k > .01 && this.level > 0) { const u = this.rays.uniforms; u.a.value = C[1].texture; u.d.value = D; u.s.value.set(s.x * .5 + .5, s.y * .5 + .5); u.k.value = k; this.draw(this.rays, this.rayT); }
    const o = this.out.uniforms; o.a.value = this.main.texture; o.d.value = D; o.ao.value = this.aoT.texture; o.b.value = this.ups[0].texture; o.m.value = C[0].texture; o.m2.value = C[1].texture; o.ray.value = k > .01 && this.level > 0 ? this.rayT.texture : this.black; o.px.value.set(1 / this.res.x, 1 / this.res.y); o.res.value.copy(this.res); o.t.value = this.t; o.useAo.value = +useAo; o.focus.value = this.focus; o.blur.value = this.blur; o.speed.value = this.speed; o.drops.value = this.drops; o.hurt.value = this.hurt || 0;
    this.draw(this.out, null); R.shadowMap.autoUpdate = shadows; R.info.autoReset = A;
  }
  sunK = .4;
}
const v = new THREE.Vector3(), v2 = new THREE.Vector3(); export const SUN = new THREE.Vector3(-.32, .27, -1).normalize();

// What shiny things reflect: open sky above, dark trees all round, a low sun.
export function surroundings(R) {
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;void main(){vec3 n=normalize(d);float a=atan(n.x,-n.z),tr=.16+.10*sin(a*7.)*sin(a*3.+1.)+.05*sin(a*23.);vec3 c=mix(vec3(.85,.95,1.),vec3(.35,.52,.8),smoothstep(0.,1.,n.y))*1.1;c=mix(vec3(.055,.065,.04),c,smoothstep(tr-.05,tr+.05,n.y));c=mix(c,vec3(.12,.09,.06),smoothstep(.02,-.1,n.y));c+=vec3(1.,.86,.62)*(pow(max(dot(n,normalize(vec3(-.6,.62,-.5))),0.),260.)*26.+pow(max(dot(n,normalize(vec3(-.6,.62,-.5))),0.),10.)*.5);gl_FragColor=vec4(c,1.);}` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), m)); const p = new THREE.PMREMGenerator(R), t = p.fromScene(s, 0, .1, 20).texture; p.dispose(); return t;
}

// Dust, breath, spray: soft puffs that swell, slow down and thin out.
export class Smoke {
  constructor(scene, n = 140) {
    this.n = n; this.i = 0; this.P = Array.from({ length: n }, () => ({ t: 9, l: 1 })); const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['c', 4], ['s', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage));
    this.u = { uH: { value: 800 }, uNoise: U.uNoise, uL: { value: new THREE.Color(1, 1, 1) } }; this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute vec4 c;attribute vec2 s;uniform float uH;varying vec4 C;varying float r;void main(){C=c;r=s.y;vec4 q=modelViewMatrix*vec4(position,1.);C.a*=smoothstep(.6,2.4,-q.z);gl_Position=projectionMatrix*q;gl_PointSize=min(uH*s.x/-q.z,uH*.5);}', fragmentShader: 'uniform sampler2D uNoise;uniform vec3 uL;varying vec4 C;varying float r;void main(){vec2 p=gl_PointCoord-.5;float n=texture2D(uNoise,p*.55+r).r,a=smoothstep(.5,.08,length(p)+(n-.5)*.42);gl_FragColor=vec4(C.rgb*uL*(.75+.5*n-.35*p.y),a*C.a);}' })); this.m.frustumCulled = false; scene.add(this.m);
  }
  puff(x, y, z, o = {}) { const p = this.P[this.i = (this.i + 1) % this.n]; Object.assign(p, { x, y, z, vx: 0, vy: .5, vz: 0, s: .3, grow: 1.4, a: .35, l: .8, c: [.42, .33, .23], drag: 2.5, fixed: false }, o, { t: 0, r: Math.random() }); }
  dust(x, y, z, n, power, c, a = .3) { for (let i = 0; i < n; i++) { const q = Math.random() * 6.28, v = power * (.4 + Math.random()); this.puff(x + Math.cos(q) * .1, y + .06, z, { vx: Math.cos(q) * v, vz: Math.sin(q) * v * .6, vy: .35 + Math.random() * .6 * power, s: .16 + Math.random() * .16 * power, grow: 1.6 + power * .4, a: a * (.6 + .5 * Math.random()), l: .55 + Math.random() * .5, c }); } }
  update(dt, speed, h, light) { this.u.uH.value = h; this.u.uL.value.copy(light); const A = this.g.attributes, P = A.position.array, C = A.c.array, S = A.s.array; this.P.forEach((p, i) => { p.t += dt; if (p.t >= p.l) { C[i * 4 + 3] = 0; S[i * 2] = 0; return; } const k = Math.exp(-p.drag * dt), f = p.t / p.l; p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt + (p.fixed ? 0 : speed * dt); P.set([p.x, p.y, p.z], i * 3); C.set([...p.c, p.a * Math.min(1, f * 9) * (1 - f) ** 1.4], i * 4); S[i * 2] = p.s * (1 + p.grow * Math.sqrt(f)); S[i * 2 + 1] = p.r; }); for (const k in A) A[k].needsUpdate = true; }
}
