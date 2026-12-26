// Light that glass bends and gathers. For each of the two shadow lights: look at the solid glass from the lamp, send a grid of rays
// through it, and draw that grid where the rays land. Where the grid bunches up the light is brighter, where it spreads it is dimmer.
// The lamp point moves every sub-frame, so a big softbox gives soft patterns and a small one gives crisp lines, as in a real studio.
import * as THREE from 'three/webgpu';
import { Fn, If, clamp, float, vec2, vec3, vec4, uniform, attribute, varyingProperty, texture, screenUV, positionWorld, normalWorldGeometry, cameraPosition, normalize, length, dot, refract, select, abs, max, min, exp, smoothstep, dFdx, dFdy, outputStruct, Discard } from 'three/tsl';

const GRID = 320, MAP = 640, OUT = 1024;
const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };

export class Caustics {
  constructor(S) {
    this.S = S; const map = (count) => { const t = new THREE.RenderTarget(MAP, MAP, { count, depthBuffer: true, type: THREE.HalfFloatType, ...nearest }); t.textures[0].type = THREE.FloatType; return t; };
    this.front = map(3); this.back = map(2); this.shift = uniform(0); this.mask = uniform(new THREE.Vector3(1, 1, 1)); this.wobble = uniform(new THREE.Vector3());
    const own = (v, f) => uniform(v).onObjectUpdate(({ object }, self) => { f(object.material.userData.options || {}, self, object.material.userData.u || {}); return self.value; });
    const flat = (side, node) => { const m = new THREE.NodeMaterial(); m.lights = m.fog = false; m.blending = THREE.NoBlending; m.side = side; m.fragmentNode = node; return m; };
    const ior = own(1.5, (o, s) => { s.value = (o.ior ?? 1.5) * (1 + this.shift.value * (o.dispersion || .008)); }), rough = own(.03, (o, s) => { s.value = o.roughness ?? .03; });
    const soak = own(new THREE.Vector3(), (o, s, u) => { const c = u.color?.value || { r: 1, g: 1, b: 1 }, t = o.thickness ?? .3; s.value.set(...[c.r, c.g, c.b].map((v) => (-Math.log(Math.max(v, .002)) + (o.milk || 0) * t) / t)); }), pass = own(1, (o, s) => { s.value = 1 - (o.shade ?? .08); });
    // the length of the normal carries how much light gets through
    this.frontMat = flat(THREE.FrontSide, outputStruct(vec4(positionWorld, 1), vec4(normalize(normalize(normalWorldGeometry).add(this.wobble.mul(rough))).mul(pass), ior), vec4(soak, length(positionWorld.sub(cameraPosition)))));
    this.backMat = flat(THREE.BackSide, outputStruct(vec4(positionWorld, 1), vec4(normalize(normalWorldGeometry), 1)));
    this.splats = S.shadow.map((s) => this.splat(s));
    const quad = (tex) => { const m = new THREE.NodeMaterial(); m.lights = m.fog = m.depthTest = m.depthWrite = false; m.blending = THREE.NoBlending; m.fragmentNode = vec4(0, 0, 0, select(texture(tex[0], screenUV).w.greaterThan(.5), texture(tex[2], screenUV).w, 100)); return new THREE.QuadMesh(m); };
    this.clear = quad(this.front.textures);
  }
  splat(s) {
    const [fp, fn, fc] = this.front.textures, [bp, bn] = this.back.textures, light = varyingProperty('vec3', 'cLight'), from = varyingProperty('vec2', 'cFrom'), ok = varyingProperty('float', 'cOk');
    const m = new THREE.NodeMaterial(); m.lights = m.fog = m.depthTest = m.depthWrite = false; m.transparent = true; m.side = THREE.DoubleSide;
    Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // alpha keeps the outline of the glass
    const get = (t, uv) => texture(t, uv).level(0), where = (P) => { const c = s.mat.mul(vec4(P, 1)); return vec2(c.x.div(c.w).mul(.5).add(.5), float(.5).sub(c.y.div(c.w).mul(.5))); };
    m.vertexNode = Fn(() => {
      const uv = attribute('position', 'vec3').xy, A = get(fp, uv).toVar(), N4 = get(fn, uv).toVar(), C = get(fc, uv).toVar(), eta = max(N4.w, 1.01), through = length(N4.xyz).toVar(), n = N4.xyz.div(max(through, .001)).toVar(), d = normalize(A.xyz.sub(s.eye)).toVar();
      const good = select(A.w.greaterThan(.5).and(get(s.rt.texture, uv).r.greaterThan(C.w)), 1, 0).toVar(); // nothing solid stands in front of the glass
      const ci = max(dot(d, n).negate(), 0).toVar(), d1 = normalize(refract(d, n, float(1).div(eta))).toVar();
      // find the far wall: step along the ray until it is behind the glass, halve the gap, then meet the wall's plane
      const lo = float(0).toVar(), hi = float(-1).toVar(), past = (t) => { const q = A.xyz.add(d1.mul(t)).toVar(), h = get(bp, where(q)).toVar(); return h.w.lessThan(.5).or(length(q.sub(s.eye)).greaterThan(length(h.xyz.sub(s.eye)))); };
      for (let j = 1; j <= 9; j++) { const t = float(4 * (j / 9) ** 1.6).toVar(); If(hi.lessThan(0), () => { If(past(t), () => { hi.assign(t); }).Else(() => { lo.assign(t); }); }); }
      If(hi.lessThan(0), () => { hi.assign(4); });
      for (let j = 0; j < 6; j++) { const t = lo.add(hi).mul(.5).toVar(); If(past(t), () => { hi.assign(t); }).Else(() => { lo.assign(t); }); }
      const st = where(A.xyz.add(d1.mul(lo))).toVar(), B = get(bp, st).toVar(), b = get(bn, st).xyz.toVar(), dn = dot(d1, b).toVar(), len = max(lo.add(hi).mul(.5), .001).toVar();
      If(B.w.greaterThan(.5).and(dn.greaterThan(.1)), () => { len.assign(clamp(dot(B.xyz.sub(A.xyz), b).div(dn), max(lo.sub(.05), .001), hi.add(.05))); });
      const E = A.xyz.add(d1.mul(len)).toVar(), n2 = b; good.mulAssign(select(length(n2).greaterThan(.5), 1, 0)); n2.assign(normalize(n2.add(1e-5))); n2.mulAssign(select(dot(n2, d1).greaterThan(0), -1, 1)); // against the ray
      const c1 = dot(n2, d1).negate(), k = float(1).sub(eta.mul(eta).mul(float(1).sub(c1.mul(c1)))).toVar(); good.mulAssign(select(k.greaterThan(0), 1, 0)); // past this angle it stays inside
      const d2 = normalize(d1.mul(eta).add(n2.mul(eta.mul(c1).sub(max(k, 0).sqrt())))).toVar(), t = float(0).toVar();
      for (let i = 0; i < 5; i++) { const Q = E.add(d2.mul(t)).toVar(), z = get(s.rt.texture, where(Q)).r.toVar(); t.assign(max(t.add(min(z, 60).sub(length(Q.sub(s.eye))).mul(i ? .85 : 1)), 0)); }
      const Q = E.add(d2.mul(t)).toVar(), z = get(s.rt.texture, where(Q)).r; good.mulAssign(select(z.lessThan(60).and(abs(z.sub(length(Q.sub(s.eye)))).lessThan(.25)), 1, 0));
      const F = (c) => float(.04).add(float(.96).mul(float(1).sub(c).pow(5))).oneMinus();
      light.assign(exp(C.xyz.mul(len).negate()).mul(F(ci)).mul(F(max(k, 0).sqrt())).mul(through).mul(this.mask)); from.assign(uv); ok.assign(good);
      const c = s.mat.mul(vec4(Q, 1)); return select(good.greaterThan(.5), vec4(c.xy.div(c.w), .5, 1), vec4(3, 3, .5, 1));
    })();
    m.fragmentNode = Fn(() => {
      Discard(ok.lessThan(.999)); const a = dFdx(from), b = dFdy(from), bright = abs(a.x.mul(b.y).sub(a.y.mul(b.x))).mul(OUT * OUT);
      return vec4(light.mul(min(bright, 14)), 0);
    })();
    const g = new THREE.BufferGeometry(), p = new Float32Array((GRID + 1) ** 2 * 3), ix = new Uint32Array(GRID * GRID * 6); let q = 0;
    for (let y = 0; y <= GRID; y++) for (let x = 0; x <= GRID; x++) { const i = (y * (GRID + 1) + x) * 3; p[i] = x / GRID; p[i + 1] = y / GRID; if (x < GRID && y < GRID) { const v = i / 3; ix.set([v, v + 1, v + GRID + 1, v + 1, v + GRID + 2, v + GRID + 1], q); q += 6; } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); const mesh = new THREE.Mesh(g, m), scene = new THREE.Scene(); mesh.frustumCulled = false; mesh.layers.enableAll(); scene.add(mesh); return scene;
  }
  // which colour this sub-frame carries, so clear glass splits white light into a faint rainbow
  begin(i, N) {
    const c = N >= 12 ? i % 3 : -1, share = c < 0 ? 1 : N / Math.floor((N - c + 2) / 3); this.shift.value = c < 0 ? 0 : c - 1; this.mask.value.set(...[0, 1, 2].map((j) => (c < 0 ? 1 : c === j ? share : 0)));
    const a = i * 2.399963, h = N > 1 ? Math.sqrt((i + .5) / N) : 0; this.wobble.value.set(Math.cos(a) * h, Math.sin(a * 1.7) * h, Math.sin(a) * h);
  }
  // `s.rt` must already hold everything except the glass
  draw(r, scene, cam, k, glassLayer) {
    const s = this.S.shadow[k], mask = cam.layers.mask, black = new THREE.Color(0, 0, 0); cam.layers.set(glassLayer); r.setClearColor(black, 0);
    for (const [t, m] of [[this.front, this.frontMat], [this.back, this.backMat]]) { r.setRenderTarget(t); scene.overrideMaterial = m; r.render(scene, cam); } scene.overrideMaterial = null;
    r.setRenderTarget(s.bent); this.clear.render(r); const auto = r.autoClear; r.autoClear = false; r.render(this.splats[k], cam); r.autoClear = auto; cam.layers.mask = mask; s.glass.value = 1;
  }
}
export const bentTarget = () => { const t = new THREE.RenderTarget(OUT, OUT, { depthBuffer: false, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.generateMipmaps = false; return t; };
