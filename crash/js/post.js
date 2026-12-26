'use strict';
/* Everything after the 3D scene is drawn: ambient occlusion, dust fog, sun shafts, bloom, ACES tone mapping. */
class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const M = (uniforms, fs) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 vUv;' + fs });
    const v = x => ({ value: x }), ip = v(new M4()), cw = v(new M4()), px = () => v(new THREE.Vector2());
    this.ao = M({ tD: v(null), ip, p: v(new THREE.Vector2()), px: px() }, `uniform sampler2D tD;uniform mat4 ip;uniform vec2 p,px;
      vec3 P(vec2 u){vec4 q=ip*vec4(vec3(u,texture2D(tD,u).x)*2.-1.,1.);return q.xyz/q.w;}
      void main(){ vec2 U_=(floor(gl_FragCoord.xy)*2.+.5)*px; /* exact texel centres: half-way samples flip between rows and draw a line */ float d=texture2D(tD,U_).x; if(d>.9999999){gl_FragColor=vec4(1.);return;}
        vec3 c=P(U_); vec3 l=P(U_-vec2(px.x,0.)),r=P(U_+vec2(px.x,0.)),b=P(U_-vec2(0.,px.y)),t=P(U_+vec2(0.,px.y));
        vec3 dx=abs(r.z-c.z)<abs(c.z-l.z)?r-c:c-l, dy=abs(t.z-c.z)<abs(c.z-b.z)?t-c:c-b; vec3 n=normalize(cross(dx,dy));
        float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283, o=0.; float R=clamp(-c.z*.09,.55,2.4); vec2 s=R*p*.5/(-c.z);
        for(int i=0;i<10;i++){float f=(float(i)+.6)/10.; float g=a+float(i)*2.4; vec3 v=P(U_+vec2(cos(g),sin(g))*s*f)-c; float q=dot(v,v); o+=max(dot(v,n)-.012*-c.z*.35-.01,0.)/(q+.02)*smoothstep(R*R*1.6,0.,q);}
        o=1.-clamp(o*.16*R*1.35,0.,.88); gl_FragColor=vec4(mix(o,1.,smoothstep(120.,260.,-c.z)));}`);
    this.bright = M({ t: v(null), tD: v(null), px: px() }, `uniform sampler2D t,tD;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=min(texture2D(t,vUv+o*px).rgb,vec3(14.));}
      c/=4.;float l=max(c.r,max(c.g,c.b));float sky=step(.9999999,texture2D(tD,vUv).x);gl_FragColor=vec4(c*smoothstep(1.35,3.,l),sky*smoothstep(.9,2.6,l));}`);
    this.blur = M({ t: v(null), px: px() }, `uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,vUv)*4.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(t,vUv+o*px)*2.;c+=texture2D(t,vUv+vec2(i<2?float(i)*2.-1.:0.,i<2?0.:float(i)*2.-5.)*px*2.);}gl_FragColor=c/16.;}`);
    this.up = M({ a: v(null), b: v(null), px: px(), k: v(.7) }, `uniform sampler2D a,b;uniform vec2 px;uniform float k;void main(){vec4 c=vec4(0.);for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);c+=texture2D(b,vUv+o*px);}gl_FragColor=texture2D(a,vUv)+c*.25*k;}`);
    this.rays = M({ t: v(null), s: v(new V3()) }, `uniform sampler2D t;uniform vec3 s;void main(){vec2 d=(s.xy-vUv)/20.;float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec2 u=vUv+d*j;float o=0.,w=1.;for(int i=0;i<20;i++){o+=texture2D(t,clamp(u,0.,1.)).a*w;u+=d;w*=.95;}gl_FragColor=vec4(o/13.*s.z);}`);
    this.final = M({ t: v(null), tD: v(null), tAO: v(null), tB: v(null), tR: v(null), ip, cw, uSun: v(SUN), px: px(), on: v(new V3(1, 1, 1)), hurt: v(0), zone: v(0), time: U.time, cam: v(new V3()), dust: v(1) }, SKY_GLSL + `
      uniform sampler2D t,tD,tAO,tB,tR;uniform mat4 ip,cw;uniform vec2 px;uniform vec3 on,cam;uniform float hurt,zone,time,dust;
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.432951)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      void main(){ vec4 c4=texture2D(t,vUv); vec3 c=c4.rgb; float see=clamp(c4.a,0.,1.); /* how much of the background shows through smoke */ float d=texture2D(tD,vUv).x;
        vec4 q=ip*vec4(vec3(vUv,d)*2.-1.,1.); vec3 vp=q.xyz/q.w; float L=length(vp); vec3 rd=normalize((cw*vec4(vp,0.)).xyz);
        if(d<.9999999){
          if(on.x>.5){float a=0.;for(int i=0;i<4;i++){vec2 o=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.);a+=texture2D(tAO,vUv+o*px).r;}a=mix(1.,a*.25,see);c*=mix(vec3(a),vec3(1.),vec3(.10,.03,0.)*(1.-a));}
          float b=.028, y=rd.y; float ty=abs(y)<1e-4?1e-4:y; float I=exp(-b*max(cam.y,0.))*(1.-exp(-b*L*ty))/(b*ty);
          float f=1.-exp(-(.0017*I+.00016*L+pow(L/1500.,2.))*dust); c=mix(c,hazeCol(rd)*1.02,clamp(f,0.,.985)*mix(.3,1.,see)); }
        c+=texture2D(tB,vUv).rgb*.22*on.y; c+=vec3(1.5,.82,.38)*texture2D(tR,vUv).r*.42*on.z;
        c*=1.02; vec2 e=vUv-.5; c*=1.-dot(e,e)*.62;
        c=aces(c*1.12); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.1);
        float ed=smoothstep(.25,.85,length(e*vec2(1.15,1.1))*1.35); c=mix(c,vec3(.55,.02,.01),ed*hurt*.8); c=mix(c,c*vec3(.55,.8,1.35)+vec3(.0,.03,.08),zone*.7);
        c=mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(.41666))-.055,step(.0031308,c));
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2))+time)*43758.5)-.5)*.018; gl_FragColor=vec4(c,1.);}`);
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
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === this.w && h === this.h && q === this.q) return; this.w = w; this.h = h; this.q = q;
    for (const k of ['rt', 'aoRT', 'rayRT', 'ldr']) this[k]?.dispose(); this.b?.flat().forEach(x => x.dispose());
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(4, a >> 0), Math.max(4, b >> 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
    this.rt = T(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 0 }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.ldr = T(w, h, { type: THREE.UnsignedByteType }); this.aoRT = T(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.rayRT = T(w / 4, h / 4, { type: THREE.HalfFloatType });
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
    this.pass(final, this.ldr); this.aa.uniforms.t.value = this.ldr.texture; this.aa.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.aa, null);
  }
}
