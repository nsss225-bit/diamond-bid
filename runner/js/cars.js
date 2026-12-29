// The five vehicles from Rust Bowl, made light enough for a phone by blender/cars.py. Each comes whole (raiders) and stripped of its roof gear (wrecks), near and far.
import { THREE, patch, shiny } from './util.js';
export const CARS = ['ripper', 'fang', 'quill', 'scout', 'hauler'];
const by = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
function geo(r) {
  const g = new THREE.BufferGeometry(), p = new Int16Array(by(r.p)), u = new Int16Array(by(r.u)), N = new Int8Array(by(r.N)), c = new Uint8Array(by(r.c)), A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k));
  A('position', Float32Array.from(p, v => v / 5000), 3); A('uv', Float32Array.from(u, v => v / 4096), 2); A('normal', Float32Array.from(N, v => v / 127), 3);
  A('color', Float32Array.from(c, (v, i) => i % 4 === 3 ? v / 255 : (v / 252) ** 2 * 1.8), 4); g.setIndex(new THREE.BufferAttribute(new Uint16Array(by(r.i)), 1)); return g;
}
// how much each is brightened, and how much rust and dirt it gets on top
const LOOK = { ripper: [1.15, .25], fang: [2, .2], quill: [1.9, .35], scout: [1.2, .7], hauler: [1.7, .55] };
export async function loadCars(rust, onDone) {
  const L = new THREE.TextureLoader(), out = {};
  await Promise.all(CARS.map(async n => {
    const r = await fetch(`assets/cars/${n}.json`); if (!r.ok) throw new Error(n + ' ' + r.status); const D = await r.json(); let map = n === 'ripper' ? rust : null;
    if (/fang|quill|hauler/.test(n)) { map = await L.loadAsync(`assets/cars/${n}.jpg`); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; }
    const [bright, dirt] = LOOK[n], mk = worn => { const m = patch(shiny(new THREE.MeshStandardMaterial({ vertexColors: true, map: map || rust, side: THREE.DoubleSide, roughness: worn ? .62 : .42, metalness: worn ? .3 : .5 }), worn ? .9 : 1.1), { wet: 1, key: 'car' + n + worn, extra: s => { s.uniforms.uRust = { value: rust }; s.fragmentShader = 'uniform sampler2D uRust;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `vec4 tx_=texture2D(map,vMapUv);diffuseColor.rgb*=mix(vec3(1.),tx_.rgb,vColor.a);`).replace('#include <color_fragment>', `diffuseColor.rgb*=vColor.rgb*${(bright * (worn ? 1.15 : 1)).toFixed(2)};
      {vec3 w=vOn*vOn;w/=w.x+w.y+w.z;vec3 r=texture2D(uRust,vOp.zy*.42).rgb*w.x+texture2D(uRust,vOp.xz*.42).rgb*w.y+texture2D(uRust,vOp.xy*.42).rgb*w.z;float k=texture2D(uNoise,vOp.zy*.23+vOp.xx*.11).r,lum=dot(diffuseColor.rgb,vec3(.33));
      float a=smoothstep(.62,.38,k)*${(worn ? Math.min(1, dirt * 1.7) : dirt).toFixed(2)}*smoothstep(.012,.08,lum);diffuseColor.rgb=mix(diffuseColor.rgb,r*vec3(1.05,.85,.75),a);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.115,.066),smoothstep(1.25,.1,vOp.y)*(.25+.5*k)*${worn ? '.9' : '.6'});${worn ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.06,.017)*(.6+k),smoothstep(.55,.7,texture2D(uNoise,vOp.xz*.19+.4).r)*vOn.y*.75);' : ''}}`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness*mix(.75,1.35,texture2D(uNoise,vOp.zy*.9+vOp.xx*.4).r),.16,uWet*.7*(.4+.6*vOn.y));'); } }); return m; };
    out[n] = { raider: mk(false), worn: mk(true), wreck: geo(D.wreck), wreckFar: geo(D.wreckFar), full: geo(D.full), fullFar: geo(D.fullFar), roof: D.roof }; onDone?.();
  }));
  return out;
}
export function vehicle(C, n, worn) { // two meshes; far() picks the one to show
  const c = C[n], G = new THREE.Group(), ms = (worn ? ['wreck', 'wreckFar'] : ['full', 'fullFar']).map((k, i) => { const m = new THREE.Mesh(c[k], worn ? c.worn : c.raider); m.castShadow = !i; m.receiveShadow = true; m.frustumCulled = false; m.visible = !i; G.add(m); return m; }); G.far = v => { ms[0].visible = !v; ms[1].visible = v; }; return G;
}
