'use strict';
/* Everything after the 3D scene is drawn: ambient occlusion, dust fog, sun shafts, bloom, ACES tone mapping. */
/* where the four cars are, for effects that must tell a car from the ground */
const CARV = { p: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -99, 0, 1)), f: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 1, 3, 1.4)), v: [0, 1, 2, 3].map(() => new V3()), s: [0, 1, 2, 3].map(() => new V3()),
  set(L) { L.forEach((c, i) => { const h = c.def.id === 'hauler'; this.p[i].set(c.x, c.y, c.z, h ? 4.6 : 2.9); this.f[i].set(-Math.sin(c.yaw), -Math.cos(c.yaw), h ? 3.5 : 3, 1.45); this.s[i].set(c.vx, c.vy, c.vz); }); },
  glsl: 'uniform vec4 cars[4],carf[4];float boxC(vec3 w,vec4 p,vec4 f){vec3 d=w-p.xyz;return step(abs(dot(d.xz,f.xy)),f.z)*step(abs(dot(d.xz,vec2(-f.y,f.x))),f.w)*step(.26,d.y)*step(d.y,p.w);}float inCar(vec3 w){float k=0.;for(int i=0;i<4;i++)k=max(k,boxC(w,cars[i],carf[i]));return k;}' };
class Post {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const M = (uniforms, fs) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;' + fs });
    const v = x => ({ value: x }), ip = v(new M4()), cw = v(new M4()), final_cam = v(new V3()), px = () => v(new THREE.Vector2());
    this.ao = M({ tD: v(null), ip, p: v(new THREE.Vector2()), px: px() }, `uniform sampler2D tD;uniform mat4 ip;uniform vec2 p,px;
      vec3 P(vec2 u){vec4 q=ip*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.);return q.xyz/q.w;}
      void main(){ vec2 U_=(floor(gl_FragCoord.xy)*2.+.5)*px; /* exact texel centres: half-way samples flip between rows and draw a line */ float d=texture2D(tD,U_).x; if(d>.9999999){gl_FragColor=vec4(1.);return;}
        vec3 c=P(U_); vec3 l=P(U_-vec2(px.x,0.)),r=P(U_+vec2(px.x,0.)),b=P(U_-vec2(0.,px.y)),t=P(U_+vec2(0.,px.y));
        vec3 dx=abs(r.z-c.z)<abs(c.z-l.z)?r-c:c-l, dy=abs(t.z-c.z)<abs(c.z-b.z)?t-c:c-b; vec3 n=normalize(cross(dx,dy));
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, o=0.; float R=clamp(-c.z*.09,.55,2.4); vec2 s=R*p*.5/(-c.z);
        for(int i=0;i<16;i++){float f=(float(i)+.6)/16.; float g=a+float(i)*2.4; vec3 v=P(U_+vec2(cos(g),sin(g))*s*f)-c; float q=dot(v,v); o+=max(dot(v,n)-.012*-c.z*.35-.01,0.)/(q+.02)*smoothstep(R*R*1.6,0.,q);}
        o=1.-clamp(o*.10*R*1.35,0.,.88); gl_FragColor=vec4(mix(o,1.,smoothstep(120.,260.,-c.z)));}`);
    this.bright = M({ t: v(null), tD: v(null), px: px() }, `uniform sampler2D t,tD;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=min(texture2D(t,vUv+o*px).rgb,vec3(14.));}
      c/=4.;float l=max(c.r,max(c.g,c.b));float sky=step(.9999999,texture2D(tD,vUv).x);gl_FragColor=vec4(c*smoothstep(1.35,3.,l),sky*smoothstep(.9,2.6,l));}`);
    this.blur = M({ t: v(null), px: px() }, `uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,vUv)*4.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(t,vUv+o*px)*2.;c+=texture2D(t,vUv+vec2(i<2?float(i)*2.-1.:0.,i<2?0.:float(i)*2.-5.)*px*2.);}gl_FragColor=c/16.;}`);
    this.up = M({ a: v(null), b: v(null), px: px(), k: v(.7) }, `uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(b,vUv+o*px);}gl_FragColor=texture2D(a,vUv)+c*.25*k;}`);
    this.rays = M({ t: v(null), s: v(new V3()) }, `uniform sampler2D t;uniform vec3 s;void main(){vec2 d=(s.xy-vUv)/20.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=vUv+d*j;float o=0.,w=1.;for(int i=0;i<20;i++){o+=texture2D(t,clamp(u,0.,1.)).a*w;u+=d;w*=.95;}gl_FragColor=vec4(o/13.*s.z);}`);
    /* volumetric mist for the forest: walk from the eye into the picture, gather light where the sun gets through the trees (same shadow map), lose sight where the mist is thick */
    this.mist = M({ tD: v(null), tS: v(null), tN: v(null), ip, cw, cam: final_cam, sm: v(new M4()), time: U.time, uSun: v(SUN), uStorm: U.storm, uFlash: U.flash, y0: v(0) }, `
      #include <packing>
      uniform sampler2D tD,tS,tN;uniform mat4 ip,cw,sm;uniform vec3 cam,uSun;uniform float time,uStorm,uFlash,y0;
      void main(){ vec4 q=ip*vec4(vec3(vUv,texture2D(tD,vUv).x)*2.-1.,1.); vec3 vp=q.xyz/q.w; float L=min(length(vp),130.); vec3 rd=normalize((cw*vec4(vp,0.)).xyz); float mu=max(dot(rd,uSun),0.), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        vec3 sunC=mix(vec3(1.7,1.30,.84)*(.13+.30*mu*mu+.62*pow(mu,12.)),vec3(.10,.12,.13),uStorm), amb=mix(vec3(.21,.262,.262),vec3(.20,.232,.24),uStorm)+vec3(.4,.45,.5)*uFlash; vec3 S=vec3(0.); float T=1.,t0=0.;
        for(int i=0;i<30;i++){ float t1=pow((float(i)+1.)/30.,1.7)*L, dt=t1-t0; vec3 p=cam+rd*(t0+dt*j); t0=t1; float h=p.y-y0;
          float n=texture2D(tN,p.xz*.0105+time*vec2(.0035,.002)).w*.62+texture2D(tN,vec2(p.x-p.z,p.y*1.6+p.z)*.029-time*.006).w*.38; float d=.0022+.050*exp(-max(h+.5,0.)*.17)*smoothstep(.44,.80,n)+.0045*exp(-max(h,0.)*.05); d*=mix(1.,1.15,uStorm);
          float sh=.42; vec4 s=sm*vec4(p,1.); if(all(greaterThan(s.xyz,vec3(.01)))&&all(lessThan(s.xyz,vec3(.99)))) sh=mix(.42,step(s.z-.002,unpackRGBAToDepth(texture2D(tS,s.xy))),smoothstep(.5,.40,max(abs(s.x-.5),abs(s.y-.5))));
          float a=1.-exp(-d*dt); S+=T*a*(sunC*sh+amb); T*=1.-a; }
        gl_FragColor=vec4(S,T); }`);
    this.final = M({ tM: v(null), uWood: U.wood, y0: this.mist.uniforms.y0, t: v(null), tD: v(null), tAO: v(null), tB: v(null), tR: v(null), ip, cw, uSun: v(SUN), uStorm: U.storm, uFlash: U.flash, uWet: U.wet, tN: v(null), pm: v(new M4()), roof: v(0), cars: v(CARV.p), carf: v(CARV.f), px: px(), on: v(new V3(1, 1, 1)), hurt: v(0), zone: v(0), time: U.time, cam: final_cam, dust: v(1) }, SKY_GLSL + `
      uniform sampler2D t,tD,tAO,tB,tR,tM;uniform float uWood,y0;uniform mat4 ip,cw;uniform vec2 px;uniform vec3 on,cam;uniform float hurt,zone,time,dust,uWet,roof;uniform sampler2D tN;uniform mat4 pm;`+CARV.glsl+`
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){ vec4 c4=texture2D(t,vUv); vec3 c=c4.rgb; float see=clamp(c4.a,0.,1.); /* how much of the background shows through smoke */ float d=texture2D(tD,vUv).x;
        vec4 q=ip*vec4(vec3(vUv,d)*2.-1.,1.); vec3 vp=q.xyz/q.w; float L=length(vp); vec3 rd=normalize((cw*vec4(vp,0.)).xyz);
        vec3 wp=cam+rd*L;
        /* standing water mirrors whatever is on the screen above it */
        if(uWet>.5&&d<.9999999&&L<110.){ vec3 gn=normalize(mat3(cw)*cross(dFdx(vp),dFdy(vp))); float lod=texture2D(tN,wp.xz*.017+.3).w+(texture2D(tN,wp.xz*.12).w-.5)*.16; float pu=(1.-smoothstep(.43,.53,lod))*smoothstep(.93,.98,gn.y)*(1.-inCar(wp))*(1.-uWood*step(y0+3.,wp.y));
          if(pu>.02){ vec3 up=normalize(transpose(mat3(cw))*(vec3(0.,1.,0.)+vec3(sin(wp.x*9.+time*7.)+sin(wp.z*14.-time*9.),0.,cos(wp.z*11.+time*8.))*.006)), vd=vp/L, rr=reflect(vd,up); float st=.35+.4*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5), fr=.05+.95*pow(1.-clamp(dot(-vd,up),0.,1.),5.);
            for(int i=0;i<20;i++){ vec3 p=vp+rr*st; if(p.z>-.2)break; vec4 h=pm*vec4(p,1.); vec2 u=h.xy/h.w*.5+.5; if(u.x<0.||u.x>1.||u.y>1.||u.y<0.)break; vec4 z=ip*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.); float sz=z.z/z.w; if(p.z<sz-.03&&p.z>sz-.5-st*.22){ vec2 e=smoothstep(vec2(0.),vec2(.08),u)*smoothstep(vec2(1.),vec2(.92),u); c=mix(c,texture2D(t,u).rgb*.9,clamp(fr*1.5+.08,0.,.85)*pu*e.x*e.y*see); break; } st*=1.27; } } }
        if(d<.9999999){
          if(on.x>.5){float a=0.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);a+=texture2D(tAO,vUv+o*px).r;}a=mix(1.,a*.25,see);c*=mix(vec3(a),vec3(1.),vec3(.10,.03,0.)*(1.-a));}
          /* the dark patch every car leaves on the ground right beneath it, even in the shade */
          float un=0.;for(int i=0;i<4;i++){vec3 g=wp-cars[i].xyz;float x=abs(dot(g.xz,carf[i].xy))/carf[i].z,z=abs(dot(g.xz,vec2(-carf[i].y,carf[i].x)))/carf[i].w;un=max(un,smoothstep(1.12,.50,x)*smoothstep(1.45,.45,z)*smoothstep(.34,.12,g.y)*smoothstep(-1.3,-.15,g.y));} c*=1.-un*.72*see;
          float b=.028, y=rd.y; float ty=abs(y)<1e-4?1e-4:y; float I=exp(-b*max(cam.y,0.))*(1.-exp(-b*L*ty))/(b*ty);
          float f=1.-exp(-(.0017*I+.00016*L+pow(L/1500.,2.))*dust); if(uWood>.5){ f=1.-exp(-pow(L/mix(300.,230.,uStorm),1.7)); c=mix(c,mix(vec3(.30,.36,.35)+vec3(.34,.25,.13)*pow(max(dot(rd,uSun),0.),6.),vec3(.235,.27,.28),uStorm),clamp(f,0.,.97)*mix(.3,1.,see)); } else c=mix(c,hazeCol(rd)*1.02,clamp(f,0.,.985)*mix(.3,1.,see)); }
        if(uWood>.5){ vec4 m=vec4(0.); for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);m+=texture2D(tM,vUv+o*px*1.5);} m*=.25; c=c*mix(1.,m.a,mix(.5,1.,see))+m.rgb*mix(.5,1.,see); }
        /* sheets of rain further off */
        if(uStorm>.5){ vec2 q2=vec2(atan(rd.x,-rd.z)*7.,rd.y*1.1); float k=0.; for(int i=0;i<3;i++){float j=float(i); k+=smoothstep(.50,.80,texture2D(tN,vec2(q2.x*(1.+j*.9)+rd.y*.5+j*.37,q2.y*(.35+j*.2)+time*(1.6-j*.35))).w);} c+=vec3(.75,.82,.88)*k*.032*smoothstep(8.,70.,L)*(1.-roof)*see; }
        c+=texture2D(tB,vUv).rgb*.22*on.y; c+=vec3(1.5,.82,.38)*texture2D(tR,vUv).r*.42*on.z;
        c*=1.02; vec2 e=vUv-.5; c*=1.-dot(e,e)*mix(.62,.45,uStorm);
        c=aces(c*mix(1.12+.62*uWood,1.55+.25*uWood,uStorm)); float gy=dot(c,vec3(.3,.59,.11)); c=mix(vec3(gy),c,mix(.96,.80,uStorm)); c=mix(c,c*mix(vec3(.90,.99,1.08),vec3(1.05,1.01,.95),smoothstep(.05,.6,gy)),mix(.5,1.,uStorm)); c=mix(c,c*c*(3.-2.*c),.22);
        /* the film look of the forest: cool green shadows, warm lights, calmer greens, a soft shoulder */
        if(uWood>.5){ float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,mix(1.02,.98,uStorm)); c*=mix(vec3(.90,1.01,1.02),vec3(1.09,1.01,.87),smoothstep(.02,.50,g)); c+=vec3(.0015,.0045,.0050)*(1.-g); c.g=mix(c.g,(c.r+c.b)*.5,.10); c=mix(c,c*c*(3.-2.*c),.16); }
        float ed=smoothstep(.25,.85,length(e*vec2(1.15,1.1))*1.35); c=mix(c,vec3(.55,.02,.01),ed*hurt*.34); c=mix(c,c*vec3(.55,.8,1.35)+vec3(.0,.03,.08),zone*.7);
        c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(.41666))-.055,step(.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2))+time)*43758.5)-.5)*.013*(1.1-gy); gl_FragColor=vec4(c,1.);}`);
    /* how far each point moved on the screen since the last picture; points on a car move with that car */
    this.vel = M({ tD: v(null), ip, cw, cam: final_cam, pv: v(new M4()), k: v(0), cars: v(CARV.p), carf: v(CARV.f), carv: v(CARV.v) }, `uniform sampler2D tD;uniform mat4 ip,cw,pv;uniform float k;uniform vec3 cam;uniform vec3 carv[4];` + CARV.glsl + `
      void main(){ vec4 q=ip*vec4(vec3(vUv,texture2D(tD,vUv).x)*2.-1.,1.); vec3 w=(cw*vec4(q.xyz/q.w,1.)).xyz; float car=0.; vec3 o=w; for(int i=0;i<4;i++) if(boxC(w,cars[i],carf[i])>.5){ o=w-carv[i]; car=1.; } vec4 p=pv*vec4(o,1.); vec2 m=(vUv-(p.xy/p.w*.5+.5))*k; float l=length(m); m*=min(1.,.045/max(l,1e-5)); gl_FragColor=vec4(p.w>0.?m:vec2(0.),car,1.); }`);
    /* shutter blur along that movement; a car never smears onto the road beside it */
    this.mb = M({ t: v(null), tV: v(null), px: px() }, `uniform sampler2D t,tV;uniform vec2 px;void main(){ vec3 v=texture2D(tV,vUv).xyz, c=texture2D(t,vUv).rgb; vec2 r=v.xy/px; if(dot(r,r)<.6){gl_FragColor=vec4(c,1.);return;} float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5, n=1.;
      for(int i=0;i<14;i++){ vec2 u=vUv+v.xy*((float(i)+.5+j)/14.-.5); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)continue; float w=1.-step(.5,abs(texture2D(tV,u).z-v.z)); c+=texture2D(t,u).rgb*w; n+=w; } gl_FragColor=vec4(c/n,1.); }`);
    /* the garage: a long lens, sharp on the car and soft behind it */
    this.dof = M({ t: v(null), tD: v(null), ip, F: v(9), asp: v(1.7) }, `uniform sampler2D t,tD;uniform mat4 ip;uniform float F,asp;float co(vec2 u){vec4 q=ip*vec4(0.,0.,texture2D(tD,u).x*2.-1.,1.);float z=-q.z/q.w;return clamp((1.-F/z)*1.7-.35,0.,1.);}
      void main(){float a=co(vUv);vec3 c=texture2D(t,vUv).rgb;float n=1.,j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283;if(a>.01)for(int i=0;i<40;i++){float r=sqrt((float(i)+.5)/40.),g=float(i)*2.39996+j;vec2 u=vUv+vec2(cos(g)/asp,sin(g))*r*a*.0085;float w=smoothstep(0.,.25,co(u));vec3 q=texture2D(t,u).rgb;w*=1.+dot(q,q)*1.2;c+=q*w;n+=w;}gl_FragColor=vec4(c/n,1.);}`);
    /* edge smoothing (FXAA) and enlarging to the full screen size, with a little sharpening */
    this.aa = M({ t: v(null), px: px() }, `uniform sampler2D t;uniform vec2 px;float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
      void main(){ vec3 m=texture2D(t,vUv).rgb,a=texture2D(t,vUv+px*vec2(-.5,-.5)).rgb,b=texture2D(t,vUv+px*vec2(.5,-.5)).rgb,c=texture2D(t,vUv+px*vec2(-.5,.5)).rgb,d=texture2D(t,vUv+px*vec2(.5,.5)).rgb;
        float A=lu(a),B=lu(b),C=lu(c),D=lu(d),L=lu(m),lo=min(L,min(min(A,B),min(C,D))),hi=max(L,max(max(A,B),max(C,D)));
        vec2 g=vec2(-((A+B)-(C+D)),(A+C)-(B+D)); float k=1./(min(abs(g.x),abs(g.y))+max((A+B+C+D)*.03125,.0078)); g=clamp(g*k,-8.,8.)*px;
        vec3 e=.5*(texture2D(t,vUv+g*-.1667).rgb+texture2D(t,vUv+g*.1667).rgb), f=e*.5+.25*(texture2D(t,vUv-g*.5).rgb+texture2D(t,vUv+g*.5).rgb); float F=lu(f); vec3 s=(F<lo||F>hi)?e:f;
        vec3 o=hi-lo<max(.04,hi*.10)?m+clamp((m-(a+b+c+d)*.25)*.9,-.05,.05):s; gl_FragColor=vec4(o,1.); }`);
    this.q = 2;
  }
  size(w, h, q) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h && q === this.q && this.wd === U.wood.value) return; this.wd = U.wood.value; this.w = w; this.h = h; this.q = q;
    for (const k of ['rt', 'aoRT', 'rayRT', 'ldr', 'ldr2', 'velRT', 'mistRT']) this[k]?.dispose(); this.b?.flat().forEach(x => x.dispose());
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(4, a >> 0), Math.max(4, b >> 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt = T(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 0 }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ldr = T(w, h, { type: THREE.UnsignedByteType }); this.ldr2 = T(w, h, { type: THREE.UnsignedByteType }); this.velRT = T(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.aoRT = T(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.rayRT = T(w / 4, h / 4, { type: THREE.HalfFloatType }); this.mistRT = T(U.wood.value ? w / 2 : 4, U.wood.value ? h / 2 : 4);
    this.b = [4, 8, 16, 32].map(k => [T(w / k, h / k), T(w / k, h / k)]);
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  render(scene, cam) {
    const r = this.r, { ao, bright, blur, up, rays, final } = this, D = this.rt.depthTexture;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam);
    ao.uniforms.ip.value.copy(cam.projectionMatrixInverse); final.uniforms.cw.value.copy(cam.matrixWorld); final.uniforms.cam.value.setFromMatrixPosition(cam.matrixWorld);
    const hi = this.q > 0; let ray = 0;
    if (hi) {
      ao.uniforms.tD.value = D; ao.uniforms.p.value.set(cam.projectionMatrix.elements[0], cam.projectionMatrix.elements[5]); ao.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(ao, this.aoRT);
    }
    bright.uniforms.t.value = this.rt.texture; bright.uniforms.tD.value = D; bright.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(bright, this.b[0][0]);
    if (hi) {
      const s = SUN.clone().multiplyScalar(1000).add(final.uniforms.cam.value), f = new V3(); cam.getWorldDirection(f); const facing = f.dot(SUN); s.project(cam);
      ray = sstep(.15, .7, facing);
      if (ray > 0) { rays.uniforms.t.value = this.b[0][0].texture; rays.uniforms.s.value.set(s.x * .5 + .5, s.y * .5 + .5, ray); this.pass(rays, this.rayRT); }
    }
    for (let i = 1; i < 4; i++) { blur.uniforms.t.value = this.b[i - 1][0].texture; blur.uniforms.px.value.set(1 / this.b[i - 1][0].width, 1 / this.b[i - 1][0].height); this.pass(blur, this.b[i][0]); }
    let prev = this.b[3][0];
    for (let i = 2; i >= 0; i--) { up.uniforms.a.value = this.b[i][0].texture; up.uniforms.b.value = prev.texture; up.uniforms.px.value.set(1 / prev.width, 1 / prev.height); this.pass(up, this.b[i][1]); prev = this.b[i][1]; }
    const F = final.uniforms; F.t.value = this.rt.texture; F.tD.value = D; F.tAO.value = this.aoRT.texture; F.tB.value = prev.texture; F.tR.value = this.rayRT.texture; F.px.value.set(1 / this.w, 1 / this.h); F.on.value.set(hi ? 1 : 0, 1, ray > 0 ? 1 : 0);
    F.tN.value = SURF.sand.B; if (U.wood.value) { const X = this.mist.uniforms, S = GFX.sun.shadow; X.tD.value = D; X.tS.value = S.map?.texture; X.tN.value = SURF.sand.B; X.sm.value.copy(S.matrix); X.y0.value = this.floorY || 0; this.pass(this.mist, this.mistRT); F.tM.value = this.mistRT.texture; } F.pm.value.copy(cam.projectionMatrix); F.dust.value = 1 + U.storm.value * 1.5;
    this.pass(final, this.ldr); let out = this.ldr;
    /* motion blur: the shutter stays open for 1/140 of a second whatever the frame rate */
    const Q = cam.userData, now = U.time.value, dt = now - (Q.t ?? now), pv = this.pv_ ||= new M4(); pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (Q.pv && dt > .001 && dt < .12 && !this.still && G.state !== 'menu') { const V = this.vel.uniforms; V.tD.value = D; V.pv.value.copy(Q.pv); V.k.value = Math.min(3, 1 / 140 / dt); for (let i = 0; i < 4; i++) CARV.v[i].copy(CARV.s[i]).multiplyScalar(dt); this.pass(this.vel, this.velRT); this.mb.uniforms.t.value = this.ldr.texture; this.mb.uniforms.tV.value = this.velRT.texture; this.mb.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mb, this.ldr2); out = this.ldr2; }
    if (G.state === 'menu' && G.focus) { const V = this.dof.uniforms; V.t.value = out.texture; V.tD.value = D; V.F.value = G.focus; V.asp.value = this.w / this.h; this.pass(this.dof, this.ldr2); out = this.ldr2; }
    if (dt !== 0) { (Q.pv ||= new M4()).copy(pv); Q.t = now; } else if (!Q.pv) { Q.pv = pv.clone(); Q.t = now; }
    this.aa.uniforms.t.value = out.texture; this.aa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.aa, null);
  }
}
