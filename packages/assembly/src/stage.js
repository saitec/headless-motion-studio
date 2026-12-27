// The set and the camera. Each finished frame is the average of many small ones. Every small one has its own
// moment in the shutter, spot on the sun and direction of sky, so blur, soft edges and shaded creases come free.
import * as THREE from 'three';
import { look, patch, SH } from './looks.js';
import { V, ss } from './surf.js';
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// Parts that share a surface are drawn in one go.
export class Parts {
  constructor() { this.list = []; this.root = new THREE.Group(); }
  add(mat, geo, M = new THREE.Matrix4(), flight = null, own = null) { this.list.push({ mat, geo, M: M.clone(), flight, own }); }
  build() {
    const by = new Map(); for (const p of this.list) by.has(p.mat) ? by.get(p.mat).push(p) : by.set(p.mat, [p]); this.batches = []; let tris = 0;
    for (const [mat, ps] of by) {
      const gs = [...new Set(ps.map((p) => p.geo))]; let v = 0, i = 0; for (const g of gs) { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, k) => k)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); v += g.attributes.position.count; i += g.index.count; }
      const b = new THREE.BatchedMesh(ps.length, v, i, look(mat)); b.perObjectFrustumCulled = false; b.frustumCulled = false; b.sortObjects = false; b.castShadow = !['clear', 'lampW', 'lampR'].includes(mat); b.receiveShadow = true; const id = new Map(gs.map((g) => [g, b.addGeometry(g)]));
      for (const p of ps) { p.b = b; p.id = b.addInstance(id.get(p.geo)); b.setMatrixAt(p.id, p.M); p.state = -1; tris += p.geo.index.count / 3; } this.root.add(b); this.batches.push(b);
    } this.tris = tris; return this;
  }
  update(t) {
    const cache = new Map(), m = new THREE.Matrix4();
    for (const p of this.list) {
      const F = p.flight; let st = 2, X = null; if (F) { X = cache.get(F); if (!X) cache.set(F, X = F(t)); st = X.state; }
      if (st === 2 && !p.own && p.state === 2) continue; if (st === 0) { if (p.state !== 0) { p.b.setVisibleAt(p.id, false); p.state = 0; } continue; } if (p.state === 0 || p.state === -1) p.b.setVisibleAt(p.id, true);
      if (p.own) m.multiplyMatrices(p.own(t), p.M); else m.copy(p.M); if (X && st === 1) m.premultiply(X.M); p.b.setMatrixAt(p.id, m); p.state = st;
    }
  }
}

export class Stage {
  constructor(canvas, w, h) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); r.setPixelRatio(1); r.setSize(w, h, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.w = w; this.h = h; const o = { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }; this.a = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: true }); this.sum = new THREE.WebGLRenderTarget(w, h, { ...o, type: THREE.FloatType, depthBuffer: false });
    this.bl = [new THREE.WebGLRenderTarget(w >> 2, h >> 2, { type: THREE.HalfFloatType, depthBuffer: false }), new THREE.WebGLRenderTarget(w >> 2, h >> 2, { type: THREE.HalfFloatType, depthBuffer: false })];
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(26, w / h, .3, 80); this.sunDir = V(-.42, .78, .47).normalize();
    const lamp = (size, map, rad) => { const l = new THREE.DirectionalLight(); l.castShadow = true; l.shadow.mapSize.set(map, map); const c = l.shadow.camera; c.left = c.bottom = -size; c.right = c.top = size; c.near = .5; c.far = 24; l.shadow.radius = rad; l.shadow.bias = -.0006; l.shadow.normalBias = .004; s.add(l, l.target); return l; };
    this.sun = lamp(4.6, 4096, 1.2); this.sky = lamp(3.6, 1024, 1.6); this.sky.shadow.normalBias = .012; this.sun.color.set('#fff4e6'); this.sunPower = 3.0; this.skyPower = 1.05;
    const fl = this.floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), patch(new THREE.MeshPhysicalMaterial({ color: '#888', roughness: 1 }), { floor: true })); fl.receiveShadow = true; s.add(fl); s.background = new THREE.Color(.86, .855, .87); this.env();
    const q = (f, u) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;' + f });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.ortho = new THREE.Camera();
    this.mAdd = q('uniform sampler2D a;uniform float k;void main(){vec3 c=texture2D(a,u).rgb;float m=max(c.r,max(c.g,c.b));c*=min(1.,9./max(m,1e-4));if(!(m>=0.))c=vec3(0.);gl_FragColor=vec4(c*k,1.);}', { a: { value: this.a.texture }, k: { value: 1 } }); Object.assign(this.mAdd, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mBlur = q('uniform sampler2D a;uniform vec2 d;uniform float th;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-9;i<=9;i++){float g=exp(-float(i*i)/30.);vec3 c=texture2D(a,u+d*float(i)).rgb;if(th>0.)c=max(c-th,0.);s+=min(c,vec3(8.))*g;w+=g;}gl_FragColor=vec4(s/w,1.);}', { a: { value: null }, d: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.mOut = q(`uniform sampler2D a,b;uniform float ex,fade,seed;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec3 c=texture2D(a,u).rgb+texture2D(b,u).rgb*.22;c*=ex;float m=max(c.r,max(c.g,c.b)),k=.72;float t=m<k?m:k+(1.-k)*(1.-exp(-(m-k)/(1.-k)));vec3 d=c*(t/max(m,1e-5));d=mix(d,vec3(t),smoothstep(1.,6.,m)*.75);
      d*=mix(vec3(.70,.685,.76),vec3(1.),smoothstep(-.12,.40,u.y));d*=1.-.10*pow(length((u-.5)*vec2(.9,1.2)),2.2);d=mix(vec3(dot(d,vec3(.3,.6,.1))),d,1.08);d=max(d,0.);vec3 s=mix(d*12.92,1.055*pow(d,vec3(1./2.4))-.055,step(.0031308,d));s=mix(s,s*s*(3.-2.*s),.16);s+=(h(gl_FragCoord.xy+seed)-.5)*.012;gl_FragColor=vec4(s*fade,1.);}`, { a: { value: this.sum.texture }, b: { value: this.bl[1].texture }, ex: { value: 1.02 }, fade: { value: 1 }, seed: { value: 0 } });
  }
  // What the paint and metal reflect: a white room, one long lamp overhead, dark cards for contrast.
  env() {
    const s = new THREE.Scene(), box = (w, h, d, x, y, z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    const g = new THREE.SphereGeometry(20, 48, 32), c = []; for (let i = 0; i < g.attributes.position.count; i++) { const y = g.attributes.position.getY(i) / 20, k = y < 0 ? .5 * ss(-1, -.02, y) + .22 : .12 + .3 * ss(.05, .9, y) + .4 * ss(.12, 0, y); c.push(k, k * 1.0, k * 1.05); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    box(15, 4, .1, 0, 13, 3, [4.2, 4.2, 4.3]); box(14, 1.2, .1, 0, 12, -7, [2.6, 2.6, 2.8]); box(3, 7, .1, -14, 6, 4, [2.6, 2.5, 2.4]); box(3, 7, .1, 14, 5, -5, [1.6, 1.7, 1.9]); box(12, 3, .1, 0, 4, 15, [1.3, 1.3, 1.35]); box(12, 5, .1, 3, 5, -15, [.05, .05, .06]);
    const p = new THREE.PMREMGenerator(this.r); this.scene.environment = p.fromScene(s, .012, .1, 60).texture; this.scene.environmentIntensity = 1.05; }
  pass(m, target, clear = false) { this.quad.material = m; this.r.setRenderTarget(target); if (clear) { this.r.setClearColor(0, 0); this.r.clear(); } this.r.autoClear = false; this.r.render(this.quad, this.ortho); this.r.autoClear = true; }
  // t in seconds. apply(t) must place everything from t alone.
  frame(t, { samples = 16, shutter = .5 / 30, apply, seed = 0 }) {
    const r = this.r, up = V(0, 1, 0); this.mAdd.uniforms.k.value = 1 / samples; r.setRenderTarget(this.sum); r.setClearColor(0, 0); r.clear();
    const T1 = V().crossVectors(this.sunDir, up).normalize(), T2 = V().crossVectors(T1, this.sunDir);
    for (let i = 0; i < samples; i++) {
      const j = i + 1, tt = t + ((i + .5) / samples - .5) * shutter, A = apply(tt), c = this.cam, f = A.focus;
      c.position.copy(A.pos); c.fov = A.fov; c.up.set(0, 1, 0); c.lookAt(f); const px = halton(j, 2) - .5, py = halton(j, 3) - .5; c.setViewOffset(this.w, this.h, px * 1.1, py * 1.1, this.w, this.h); c.updateProjectionMatrix(); c.updateMatrixWorld();
      const a = halton(j, 5) * 6.2832, q = Math.sqrt(halton(j, 7)) * .011, centre = A.centre; this.sun.position.copy(this.sunDir).addScaledVector(T1, q * Math.cos(a)).addScaledVector(T2, q * Math.sin(a)).multiplyScalar(12).add(centre); this.sun.target.position.copy(centre); this.sun.intensity = this.sunPower;
      // stride through the sky with a step that never lines up with the shutter
      const n = ((i * 7) % samples + .5) / samples, cy = .06 + .94 * n, sy = Math.sqrt(1 - cy * cy), fi = i * 2.39996 + .7; this.sky.position.set(sy * Math.cos(fi), cy, sy * Math.sin(fi)).multiplyScalar(10).add(centre); this.sky.target.position.copy(centre); this.sky.intensity = this.skyPower * 2; const w = .5 + .5 * Math.cos(fi - 2.3); this.sky.color.setRGB(.80 + .14 * w, .86 + .08 * w, 1.05 - .06 * w);
      for (const l of [this.sun, this.sky]) { l.updateMatrixWorld(); l.target.updateMatrixWorld(); }
      SH.room && SH.room.value.set(centre.x, centre.z, 0, 1); r.setRenderTarget(this.a); r.render(this.scene, c); this.pass(this.mAdd, this.sum);
    }
    const B = this.mBlur.uniforms; B.a.value = this.sum.texture; B.th.value = 1.1; B.d.value.set(5 / this.w, 0); this.pass(this.mBlur, this.bl[0]); B.a.value = this.bl[0].texture; B.th.value = 0; B.d.value.set(0, 5 / this.h); this.pass(this.mBlur, this.bl[1]);
    this.mOut.uniforms.seed.value = seed % 97; this.pass(this.mOut, null);
  }
}
