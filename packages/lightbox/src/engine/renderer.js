// Frame pipeline. One code path serves live preview and final reels:
//   each sub-frame: jittered light + lens + pixel + time -> shadows -> G-buffer -> glass -> bounce/reflections -> residual blur
//   all sub-frames are averaged, each pixel weighted down above white so edges stay smooth, then bloom + film response are applied once.
// With 1 sub-frame it behaves like a game renderer; with 16-64 it converges to a real lens and real soft lights.
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, vec3, vec4, uniform, uniformArray, dot, normalize, max, min, mix, pow, abs, smoothstep, length, sqrt, exp, select, clamp, saturate, texture, floor, fract, sin, cos,
  screenUV, screenCoordinate, positionWorld, cameraPosition, normalWorldGeometry, cameraViewMatrix, reflect, Loop, If, Break, outputStruct, property, luminance, log2, step, mat3, mat4, textureSize, int, cross, uv } from 'three/tsl';
import { createStudioUniforms, backdrop, ign, MAX_LIGHTS, makeShadow, flagTerm, softboxDiffuse } from './studio.js';
import { octDecode, unpack3, LAYER } from './materials.js';
import { Caustics } from './caustics.js';
import { compileLighting } from './lighting.js';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const HF = THREE.HalfFloatType, FT = THREE.FloatType;

export class Studio {
  constructor(canvas, { width, height, scale = 1, forceWebGL = false, offscreen = false } = {}) {
    this.S = createStudioUniforms();
    this.renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: false, forceWebGL, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.autoClear = true;
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(24, 9 / 16, .1, 60);
    this.view = { az: 30, el: 15, roll: 0, dist: 7, fov: 24, target: new THREE.Vector3(), focus: null, fstop: 2.8, squeeze: 1 };
    this.light = null; this.scale = scale; this.samples = 1; this.index = 0; this.sum = 0;
    const u = (v, t) => uniform(v, t);
    this.u = { focus: u(7), coc: u(0), maxCoc: u(60), residual: u(1), jitter: u(new THREE.Vector2()), taps: uniform(12, 'int'), snap: u(2), pull: u(.75), squeeze: u(1), clean: u(.2), res: u(new THREE.Vector2(1, 1)), p00: u(1), p11: u(1), p02: u(0), p12: u(0), cam: u(new THREE.Matrix4()), camW: u(new THREE.Matrix4()), exposure: u(1), inv: u(1), bloom: u(.05), vignette: u(.32), grain: u(.018), aberration: u(.0009), giRadius: u(.55), gi: u(1), ssr: u(1), out: u(new THREE.Vector2(1, 1)), sharpen: u(.18), fade: u(1), pathA: u(new THREE.Matrix4()), pathB: u(new THREE.Matrix4()), halation: u(.35), saturation: u(1.04), contrast: u(1.16) };
    this.transmitted = { depth: null, color: null, back: null, p00: this.u.p00, p11: this.u.p11 };
    this.outRT = offscreen ? new THREE.RenderTarget(4, 4, { depthBuffer: false, type: THREE.UnsignedByteType }) : null; this.targets(); this.passes(); this.setSize(width, height);
    this.radius = 1.7; this.offscreen = offscreen;
  }
  async init() { await this.renderer.init(); this.prepass = !/swiftshader|llvmpipe/i.test(Object.values(this.adapter()).join()); // drawing depth first pays on a graphics card. In software the second trip through the geometry costs more than it saves
    for (const c of [this.camera, this.shadowCam]) c.coordinateSystem = this.renderer.coordinateSystem; return this; }
  adapter() { const i = this.renderer.backend.device?.adapterInfo || {}; return { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description }; }
  targets() {
    const rt = (o) => { const t = new THREE.RenderTarget(4, 4, { depthBuffer: false, type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }); return t; };
    this.g = rt({ count: 3, depthBuffer: true }); this.g.textures[1].type = FT; for (const i of [1, 2]) this.g.textures[i].minFilter = this.g.textures[i].magFilter = THREE.NearestFilter;
    this.glassRT = rt({ count: 2, depthBuffer: true }); this.backRT = rt({ depthBuffer: true, type: FT, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lit = rt({}); this.raw = rt({}); this.parts = rt({ count: 3, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const mip = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
    this.half = rt({ count: 2, ...mip }); for (const t of this.half.textures) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
    this.accum = rt({ type: HF }); this.glow = rt(mip);
    this.transmitted.depth = this.g.textures[1]; this.transmitted.color = this.half.textures[0]; this.transmitted.back = this.backRT.texture;
  }
  passes() {
    const S = this.S, U = this.u, gA = this.g.textures[0], gB = this.g.textures[1], gC = this.g.textures[2], quad = (node, o = {}) => { const m = new THREE.NodeMaterial(); m.lights = false; m.fog = false; m.depthTest = m.depthWrite = false; m.fragmentNode = node; Object.assign(m, o); return new THREE.QuadMesh(m); };
    const px = vec2(1).div(U.res);
    // view-space position from uv + linear depth, honouring the sheared lens frustum
    const vpos = (st, d) => vec3(st.x.mul(2).sub(1).add(U.p02).mul(d).div(U.p00), float(1).sub(st.y.mul(2)).add(U.p12).mul(d).div(U.p11), d.negate());
    const vuv = (p) => vec2(p.x.mul(U.p00).div(p.z.negate()).sub(U.p02).mul(.5).add(.5), float(.5).sub(p.y.mul(U.p11).div(p.z.negate()).sub(U.p12).mul(.5)));
    const toView = (n) => cameraToView.mul(vec4(n, 0)).xyz, cameraToView = U.cam;

    const hazeKey = makeShadow(S, 0), hazeRim = makeShadow(S, 1);
    // --- bounce light, contact shade and reflections between parts ---
    const transport = Fn(() => {
      const st = screenUV.toVar(), A = texture(gA, st).toVar(), B = texture(gB, st).toVar(), C = texture(gC, st).toVar(), bg = backdrop(S, st).toVar();
      const col = bg.toVar(), depth = B.z.toVar(), mirror = vec4(0).toVar(), under = vec3(0).toVar(), clear = float(1).toVar();
      If(A.a.greaterThan(.5), () => {
        const P = vpos(st, depth).toVar(), N = normalize(toView(octDecode(B.xy))).toVar(), F = unpack3(B.w).toVar(); F.mulAssign(F); const rough = C.a.toVar();
        const rPx = clamp(U.giRadius.mul(U.p11).mul(.5).div(depth), .01, .3).toVar(), rot = ign(S, 3).mul(6.2832).toVar(), sh = ign(S, 5).toVar();
        const occ = float(0).toVar(), bounce = vec3(0).toVar(), n = float(U.taps).toVar();
        Loop({ start: 0, end: U.taps, type: 'int' }, ({ i }) => {
          const t = float(i).add(sh).add(.5).div(n.add(.5)), a = rot.add(float(i).mul(2.39996)), r = rPx.mul(t.mul(t).mul(.96).add(.012)), q = st.add(vec2(cos(a), sin(a)).mul(r).mul(vec2(U.res.y.div(U.res.x), 1))).toVar();
          const b = texture(gB, q).level(0).toVar(), ca = texture(gA, q).level(0).toVar(), D = vpos(q, b.z).sub(P).toVar(), d2 = dot(D, D).toVar(), inv = float(1).div(sqrt(d2.add(1e-6)));
          const form = max(dot(N, D).mul(inv).sub(.06), 0).mul(exp(d2.div(U.giRadius.mul(U.giRadius)).mul(-2.2))).mul(ca.a).toVar();
          occ.addAssign(form); const L = ca.rgb.add(texture(gC, q).level(0).rgb.mul(.6)); bounce.addAssign(L.div(luminance(L).mul(.35).add(1)).mul(form));
        });
        const k = float(2.3).div(n), ao = float(1).sub(min(occ.mul(k), .86).mul(U.gi)).toVar();
        const diffuse = A.rgb.toVar(), spec = C.rgb.toVar();
        // A highlight thinner than a pixel lands on some pixels and misses others. Hold each one to its second brightest neighbour here, before any blur can drag the dots into dashes.
        const h1 = float(0).toVar(), h2 = float(0).toVar();
        for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (x || y) { const l = luminance(texture(gC, st.add(px.mul(vec2(x, y)))).level(0).rgb).toVar(); h2.assign(max(h2, min(h1, l))); h1.assign(max(h1, l)); }
        spec.mulAssign(min(1, h2.mul(1.05).add(.01).div(luminance(spec).add(1e-5))));
        // reflected neighbour, traced in view space with a roughness-wide jitter
        const V = normalize(P).toVar(), hitC = vec3(0).toVar(), hitW = float(0).toVar();
        If(rough.lessThan(.72).and(U.ssr.greaterThan(0)), () => {
          // Fine grain already widens the highlight through roughness. Followed ray by ray it only makes neighbours look in unrelated directions, so level it out over a few pixels first.
          const Ns = N.toVar(); for (let k = 0; k < 6; k++) { const an = rot.add(k * 2.39996), b = texture(gB, st.add(vec2(cos(an), sin(an)).mul(.8 + k * .45).mul(px))).level(0).toVar(), n = toView(octDecode(b.xy)).toVar(); Ns.addAssign(n.mul(smoothstep(.8, .95, dot(n, N))).mul(step(abs(b.z.sub(depth)), depth.mul(.01)))); } Ns.assign(normalize(Ns));
          const Rv = reflect(V, Ns).toVar(), pix = depth.mul(2).div(U.p11.mul(U.res.y)).toVar();
          const j = vec3(ign(S, 11), ign(S, 13), ign(S, 17)).sub(.5).mul(2), dir = normalize(Rv.add(j.mul(rough.mul(rough).mul(.62)))).toVar(), st0 = ign(S, 19).toVar();
          const maxD = float(1.7), steps = 18, prev = float(0).toVar(), found = float(0).toVar(), tHit = float(0).toVar(), org = P.add(Ns.mul(pix.mul(float(1).add(float(.6).div(max(dot(V, Ns).negate(), .12)))).add(depth.mul(.0008)))).toVar();
          Loop({ start: 0, end: steps, type: 'int' }, ({ i }) => {
            const f = float(i).add(st0).add(.35).div(steps), t = f.mul(f).mul(maxD).add(.004).toVar(), p = org.add(dir.mul(t)).toVar(), q = vuv(p).toVar();
            If(q.x.lessThan(0).or(q.x.greaterThan(1)).or(q.y.lessThan(0)).or(q.y.greaterThan(1)).or(p.z.greaterThan(-.05)), () => { Break(); });
            const z = texture(gB, q).level(0).z.toVar(), dz = p.z.negate().sub(z).toVar();
            If(z.greaterThan(0).and(dz.greaterThan(0)).and(dz.lessThan(t.sub(prev).mul(1.5).add(.05))), () => { found.assign(1); tHit.assign(t); Break(); });
            prev.assign(t);
          });
          If(found.greaterThan(.5), () => {
            const lo = prev.toVar(), hi = tHit.toVar();
            for (let i = 0; i < 6; i++) { const m = lo.add(hi).mul(.5).toVar(), p = org.add(dir.mul(m)).toVar(), z = texture(gB, vuv(p)).level(0).z, behind = p.z.negate().greaterThan(z).toVar(); hi.assign(select(behind, m, hi)); lo.assign(select(behind, lo, m)); }
            const end = org.add(dir.mul(hi)).toVar(), q = vuv(end).toVar(), hb = texture(gB, q).level(0), facing = dot(normalize(toView(octDecode(hb.xy))), dir).negate(), a = texture(gA, q).level(0);
            // a rough reflection is a soft one: average a small ring round the hit, wider with roughness and distance
            const ring = rough.mul(rough).mul(hi).mul(U.p11).mul(.16).div(depth).add(px.y).toVar(), hc = vec3(0).toVar(), hk = float(0).toVar(); for (let k = 0; k < 4; k++) { const an = rot.add(k * 1.5708), qq = q.add(vec2(cos(an).mul(U.res.y.div(U.res.x)), sin(an)).mul(ring)); const tap = texture(gA, qq).level(0).rgb.add(texture(gC, qq).level(0).rgb).min(12).toVar(), w = float(1).div(luminance(tap).mul(rough.mul(3)).add(1)); hc.addAssign(tap.mul(w)); hk.addAssign(w); } hc.divAssign(hk);
            const edge = min(min(q.x, float(1).sub(q.x)), min(q.y, float(1).sub(q.y)));
            const cap = mix(12, 1.1, smoothstep(.12, .42, rough)); hitC.assign(hc.mul(min(1, cap.div(luminance(hc).add(1e-4))))); // rough metal: stop single bright hits showing as specks
            const gap = end.z.negate().sub(hb.z), slack = pix.mul(4).add(.012); // a real hit closes to nothing; a ray that slipped behind something does not
            hitW.assign(smoothstep(slack.mul(2.5), slack, gap).mul(smoothstep(pix.mul(2), pix.mul(6), hi)).mul(smoothstep(0, .25, facing)).mul(smoothstep(0, .05, edge)).mul(smoothstep(.72, .45, rough)).mul(smoothstep(1.7, 1.1, hi)).mul(a.a));
          });
        });
        const so = mix(float(1), saturate(ao.mul(1.15)), smoothstep(.06, .5, rough));
        spec.mulAssign(so); under.assign(spec); mirror.assign(vec4(hitC, 1).mul(hitW.mul(U.ssr))); // laid over the highlight in the next pass, once it is smooth
        const l = luminance(diffuse), albedoish = diffuse.div(l.add(.02)).min(3);
        col.assign(diffuse.mul(ao).add(spec).add(bounce.mul(k.mul(1.15)).mul(U.gi).mul(mix(albedoish.mul(l.add(.03).min(.6)), F.mul(.5), saturate(luminance(F).mul(1.4))))));
      });
      const G = texture(this.glassRT.textures[0], st).toVar(), Gd = texture(this.glassRT.textures[1], st).toVar();
      col.assign(col.mul(float(1).sub(G.a)).add(G.rgb)); clear.assign(float(1).sub(G.a));
      If(S.haze.greaterThan(0), () => { // smoke: one point along each line of sight per sub-frame, lit by every lamp and shadowed by the object, so beams appear
        const from = max(U.focus.sub(5), .2).toVar(), to = min(select(A.a.greaterThan(.5), depth, 1000), from.add(10)).toVar(), run = max(to.sub(from), 0).toVar(), t = ign(S, 61).mul(run).toVar(), X = U.camW.mul(vec4(vpos(st, from.add(t)), 1)).xyz.toVar(), look = normalize(X.sub(U.camW.mul(vec4(0, 0, 0, 1)).xyz)).toVar(), lit = vec3(0).toVar();
        const L0 = normalize(S.pos.element(0).xyz.sub(X)), L1 = normalize(S.pos.element(1).xyz.sub(X)), k0 = hazeKey(X, L0).mul(flagTerm(S, X)).toVar(), k1 = hazeRim(X, L1).toVar();
        Loop({ start: 0, end: S.count, type: 'int' }, ({ i }) => { const L = normalize(S.pos.element(i).xyz.sub(X)).toVar(), f = saturate(dot(look, L)); lit.addAssign(softboxDiffuse(S, i, X, L).mul(float(.35).add(pow(f, 6).mul(1.6))).mul(select(i.equal(0), k0, select(i.equal(1), k1, 1)))); });
        clear.mulAssign(exp(S.haze.mul(run).negate())); col.assign(col.mul(exp(S.haze.mul(run).negate())).add(lit.mul(S.hazeColor).mul(S.haze).mul(run).mul(exp(S.haze.mul(t).negate()))));
      });
      const z = mix(select(A.a.greaterThan(.5), depth, 1000), Gd.x.div(max(Gd.w, .001)), step(.05, Gd.x));
      const coc = clamp(z.sub(U.focus).div(z).mul(U.coc), U.maxCoc.negate(), U.maxCoc); // signed pixels
      return mat4(vec4(min(col, 60), coc), mirror, vec4(min(under, 60), clear), vec4(0));
    })().toVar();
    this.pTransport = quad(outputStruct(transport.element(0), transport.element(1), transport.element(2)));

    // --- reflections between parts, smoothed along the surface ---
    // One ray per pixel is a coin toss wherever a reflection ends. Share the answer with neighbours that face the same way, further on rougher surfaces, then swap it for the highlight it hides.
    this.pMirror = quad(Fn(() => {
      const [t0, t1, t2] = this.parts.textures, st = screenUV.toVar(), c = texture(t0, st).toVar(), B = texture(gB, st).toVar(), own = texture(t1, st).toVar();
      If(B.z.greaterThan(0), () => {
        const rough = texture(gC, st).a, N = octDecode(B.xy).toVar(), F = unpack3(B.w).toVar(), h = texture(t2, st).toVar(), R = smoothstep(.04, .4, rough).mul(6).add(.6).mul(U.res.y.div(1280)).toVar(), rot = ign(S, 23).mul(6.2832).toVar(), sum = own.toVar(), tot = float(1).toVar(), n = 14;
        for (let i = 0; i < n; i++) {
          const a = rot.add(i * 2.39996), q = st.add(vec2(cos(a), sin(a)).mul(R.mul(Math.sqrt((i + .7) / n))).mul(px)).toVar(), b = texture(gB, q).toVar();
          const w = smoothstep(.86, .97, dot(octDecode(b.xy), N)).mul(step(abs(b.z.sub(B.z)), B.z.mul(.012))).mul(step(abs(texture(gC, q).a.sub(rough)), .15)).toVar(); sum.addAssign(texture(t1, q).mul(w)); tot.addAssign(w);
        }
        sum.divAssign(tot); c.rgb.assign(max(c.rgb.add(sum.rgb.mul(F.mul(F)).sub(h.rgb.mul(sum.a)).mul(h.a)), 0));
      });
      return c;
    })());

    // copy of the opaque image for refraction, reusing the half-res mip chain
    const c0 = Fn(() => { const a = texture(gA, screenUV), c = texture(gC, screenUV); const v = select(a.a.greaterThan(.5), a.rgb.add(c.rgb), backdrop(S, screenUV)); return vec4(v, a.a); })();
    this.pCopy = quad(outputStruct(c0, vec4(0)));

    // --- travel ---
    // A sub-frame is a frozen instant. Smear it along the path it covers until the next one, so fast moves blur smoothly instead of in steps.
    this.pTravel = quad(Fn(() => {
      const st = screenUV.toVar(), raw = this.raw.texture, c = texture(raw, st).toVar(), d = select(texture(gA, st).a.greaterThan(.5), texture(gB, st).z, U.focus), P = vec4(vpos(st, d), 1).toVar();
      const to = (M) => { const q = M.mul(P).toVar(); return vec2(q.x.div(q.w).mul(.5).add(.5), float(.5).sub(q.y.div(q.w).mul(.5))); };
      const a = to(U.pathA).sub(st).toVar(), b = to(U.pathB).sub(st).toVar(), n = 8, sum = vec3(0).toVar(), near = c.a.toVar(), j = ign(S, 29).toVar();
      a.mulAssign(min(1, float(.12).div(length(a).add(1e-6)))); b.mulAssign(min(1, float(.12).div(length(b).add(1e-6))));
      for (let i = 0; i < n; i++) { const s = texture(raw, st.add(mix(a, b, j.add(i).div(n)))).level(0).toVar(); sum.addAssign(s.rgb); near.assign(min(near, s.a)); } // the nearest thing passing through decides the focus
      return vec4(sum.div(n), near);
    })());

    // --- residual lens blur ---
    const lit = this.lit.texture, h0 = this.half.textures[0], h1 = this.half.textures[1];
        const pre = Fn(() => {
      const c = vec4(0).toVar(), m = vec4(0).toVar(), w = float(0).toVar(), bg = backdrop(S, screenUV).toVar();
      for (const [x, y] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { const s = texture(lit, screenUV.add(vec2(x, y).mul(px))).toVar(), k = float(1).div(luminance(s.rgb).mul(.25).add(1)); c.addAssign(vec4(s.rgb, 1).mul(k)); w.addAssign(k); m.addAssign(vec4(max(s.a.negate(), 0), max(s.a, 0), step(luminance(bg).mul(.02).add(.0004), luminance(abs(s.rgb.sub(bg)))), 1)); }
      return mat4(vec4(c.rgb.div(w), 1), m.mul(.25), vec4(0), vec4(0));
    })().toVar();
    this.pHalf = quad(outputStruct(pre.element(0), pre.element(1)));
    // Each sub-frame is drawn a fraction of a pixel off centre. Look it up where it really landed and trust it most right there, and small frames add up to a picture sharper than any one of them.
    const gather = Fn(() => {
      const at = screenUV.add(U.jitter).toVar(), cell = at.mul(U.res).toVar(), spot = floor(cell).add(.5).toVar(), away = cell.sub(spot).toVar(), st = mix(at, spot.div(U.res), U.pull).toVar(), c = texture(lit, st).toVar(), own = abs(c.a).mul(U.residual).toVar();
      const near = max(texture(h1, st).level(2.5).x, max(texture(h1, st).level(4).x, texture(h1, st).level(5.2).x.mul(.9))).mul(U.residual).toVar();
      const R = max(own, near).min(U.maxCoc).toVar(), out = c.rgb.toVar();
      // Open backdrop as far as the blur can reach: blurring it changes nothing
      const busy = texture(h1, st).level(log2(max(R, 1)).ceil()).z.greaterThan(1e-6);
      If(R.greaterThan(.35).and(busy), () => {
        const tot = float(1).toVar(), n = clamp(R.mul(R).mul(1.5).add(8), 8, 34).floor().toVar(), rot = ign(S, 23).mul(6.2832).toVar(), lod = log2(R.mul(1.9).div(sqrt(n))).sub(.6).max(0).toVar();
        Loop({ start: 0, end: int(n), type: 'int' }, ({ i }) => {
          const f = sqrt(float(i).add(.6).div(n)).toVar(), a = rot.add(float(i).mul(2.39996)), q = st.add(vec2(cos(a).div(U.squeeze), sin(a)).mul(R.mul(f)).mul(px)).toVar();
          const s = select(lod.lessThan(.05), texture(lit, q).level(0).rgb, texture(h0, q).level(lod).rgb).toVar(), sc = texture(lit, q).level(0).a.toVar();
          const mg = abs(sc).mul(U.residual).toVar(), size = select(sc.greaterThan(c.a.add(.5)), min(mg, own.mul(1.6).add(.3)), mg), w = smoothstep(R.mul(f).sub(R.mul(.14).add(.5)), R.mul(f).add(.5), size);
          out.addAssign(mix(out.div(tot), s, w)); tot.addAssign(1);
        });
        out.divAssign(tot);
      });
      // Weighted by how bright it will look, not by raw light. Averaged raw, one mirror-bright sample in eight turns a pixel the edge barely touches white, and thin metal draws as a staircase.
      const w = float(1).div(max(luminance(out).mul(U.exposure).sub(.5), 0).mul(1.4).add(1)).mul(exp(dot(away, away).mul(U.snap).negate())).toVar();
      return vec4(min(out, 40).mul(w), w);
    })();
    this.pGather = quad(gather, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, transparent: true });

    // --- film ---
    const acc = this.accum.texture, at = (q) => { const a = texture(acc, q).toVar(); return a.rgb.div(max(a.a, 1e-4)); };
    this.pGlow = quad(Fn(() => { const c = at(screenUV).toVar(), l = luminance(c); return vec4(min(c.mul(smoothstep(.35, 1.8, l)), 12), 1); })());
    const film = Fn(() => {
      const st = screenUV.toVar(), o = st.sub(.5).toVar(), r2 = dot(o, o).toVar(), ab = o.mul(r2).mul(U.aberration.mul(4));
      const c = vec3(at(st.add(ab)).r, at(st).g, at(st.sub(ab)).b).toVar(), p = vec2(1).div(U.res).mul(.8);
      // Sampling noise is interleaved: any 3x3 block holds an even spread of it, so averaging similar neighbours cancels it. Edges and real texture differ by more and are left alone.
      // Specks first: a pixel may be no brighter than its second brightest neighbour. Lines survive (they have two bright neighbours), stray dots do not.
      const e = vec2(1).div(U.res), near = [], hi = float(0).toVar(), hi2 = float(0).toVar();
      for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) if (x || y) { const n = at(st.add(e.mul(vec2(x, y)))).toVar(), l = luminance(n).toVar(); near.push([n, l]); hi2.assign(max(hi2, min(hi, l))); hi.assign(max(hi, l)); }
      c.mulAssign(min(1, hi2.mul(1.04).add(.002).div(luminance(c).add(1e-5))));
      const sum = c.toVar(), tot = float(1).toVar(), l0 = luminance(c).add(.012).toVar();
      for (const [n, l] of near) { const w = smoothstep(U.clean, U.clean.mul(.4), l.sub(luminance(c)).abs().div(l0)); sum.addAssign(n.mul(w)); tot.addAssign(w); }
      c.assign(sum.div(tot));
      const blur = at(st.add(vec2(p.x, 0))).add(at(st.sub(vec2(p.x, 0)))).add(at(st.add(vec2(0, p.y)))).add(at(st.sub(vec2(0, p.y)))).mul(.25);
      const det = c.sub(blur); c.addAssign(clamp(det.mul(U.sharpen), luminance(c).mul(-.25), luminance(c).mul(.25))); c.assign(max(c, 0));
      const g = this.glow.texture, g1 = texture(g, st).level(1.5).rgb, g2 = texture(g, st).level(3).rgb, g3 = texture(g, st).level(4.6).rgb, g4 = texture(g, st).level(6).rgb;
      c.addAssign(g1.mul(.3).add(g2.mul(.3)).add(g3.mul(.25)).add(g4.mul(.3)).mul(U.bloom)); c.addAssign(vec3(1, .32, .08).mul(luminance(g2)).mul(U.bloom).mul(U.halation).mul(.6));
      c.mulAssign(U.exposure.mul(float(1).sub(U.vignette.mul(smoothstep(.08, .62, r2.mul(1.35))))));
      // Compress the brightest channel first, keeping hue, then a filmic curve.
      const pk = max(c.r, max(c.g, c.b)), ex = max(pk.sub(.35), 0); c.divAssign(sqrt(float(1).add(ex.mul(ex).mul(.7).div(ex.add(.5)))));
      const curve = (x) => float(1).sub(exp(pow(x, 1.12).mul(-1.32)));
      const top = max(c.r, max(c.g, c.b)).add(1e-5).toVar(), each = vec3(1).sub(exp(pow(max(c, 1e-6), vec3(1.12)).mul(-1.32))), t = saturate(mix(each, c.div(top).mul(curve(top)), .5)).toVar(), y = luminance(t);
      t.assign(max(mix(vec3(y), t, U.saturation), 0));
      const s = select(t.lessThan(.0031308), t.mul(12.92), pow(t, vec3(1 / 2.4)).mul(1.055).sub(.055)).toVar();
      s.assign(mix(s, s.mul(s).mul(float(3).sub(s.mul(2))), U.contrast.sub(1)));
      const h = fract(sin(dot(screenCoordinate.xy.add(S.seed.mul(1.37)), vec2(12.9898, 78.233))).mul(43758.5453)), h2 = fract(sin(dot(screenCoordinate.xy.add(S.seed.mul(2.11)), vec2(39.3468, 11.135))).mul(24634.6345));
      s.addAssign(h.add(h2).sub(1).mul(U.grain).mul(mix(1, .35, luminance(s))));
      return vec4(s.mul(U.fade), 1);
    })();
    this.pFilm = quad(film);

    // --- helper materials ---
    this.shadowMat = new THREE.NodeMaterial(); this.shadowMat.blending = THREE.NoBlending; this.shadowMat.lights = false; this.shadowMat.side = THREE.DoubleSide; this.shadowMat.fragmentNode = vec4(length(positionWorld.sub(cameraPosition)), 0, 0, 1);
    this.depthMat = new THREE.NodeMaterial(); this.depthMat.blending = THREE.NoBlending; this.depthMat.lights = false; this.depthMat.side = THREE.DoubleSide; this.depthMat.polygonOffset = true; this.depthMat.polygonOffsetFactor = .5; this.depthMat.polygonOffsetUnits = 4; this.depthMat.fragmentNode = outputStruct(vec4(0), vec4(0), vec4(0));
    this.backMat = new THREE.NodeMaterial(); this.backMat.blending = THREE.NoBlending; this.backMat.lights = false; this.backMat.side = THREE.BackSide; this.backMat.fragmentNode = vec4(normalize(normalWorldGeometry).negate(), cameraViewMatrix.mul(vec4(positionWorld, 1)).z.negate());
    this.shadowCam = new THREE.PerspectiveCamera(30, 1, 1, 60); this.shadowCam.layers.set(LAYER.caster);
  }
  setSize(w = 540, h = 960) {
    this.width = w; this.height = h; this.renderer.setSize(w, h, false);
    const a = Math.max(8, Math.round(w * this.scale / 2) * 2), b = Math.max(8, Math.round(h * this.scale / 2) * 2);
    for (const t of [this.g, this.glassRT, this.backRT, this.lit, this.raw, this.parts]) t.setSize(a, b);
    this.half.setSize(a / 2, b / 2); this.accum.setSize(w, h); this.outRT?.setSize(w, h); this.glow.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.u.res.value.set(a, b); this.u.out.value.set(w, h); this.S.aspect.value = w / h; this.camera.aspect = w / h; this.dirty();
  }
  dirty() { this.index = 0; }
  setLight(desc) { this.light = desc; }

  add(obj) { // register an object: sort meshes into layers
    obj.traverse((m) => {
      if (!m.isMesh) return; const d = m.material.userData;
      if (d.glass) { m.layers.set(LAYER.glass); if (d.solid) m.layers.enable(4); this.hasGlass = true; if (d.solid) this.hasSolid = true; if (!d.solid && m.userData.shadow) m.layers.enable(LAYER.caster); }
      else if (!d.decal && !d.floor && m.userData.shadow !== false) m.layers.enable(LAYER.caster);
      if (!d.glass && !d.decal) m.layers.enable(5);
      if (d.decal) m.renderOrder = 2;
      m.frustumCulled = false;
    });
    this.scene.add(obj); return obj;
  }
  placeCamera(lx = 0, ly = 0, jx = 0, jy = 0) {
    const v = this.view, c = this.camera, az = v.az * Math.PI / 180, el = v.el * Math.PI / 180;
    c.fov = v.fov; const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    // vertical fov is defined for a square crop so framing survives any aspect ratio
    const half = Math.tan(v.fov * Math.PI / 360), asp = this.width / this.height, hy = asp < 1 ? half / asp * Math.min(1, asp * 1.55) : half, hx = hy * asp;
    c.position.copy(v.target).addScaledVector(dir, v.dist); c.up.set(0, 1, 0); if (Math.abs(v.el) > 89) c.up.set(Math.sin(az), 0, -Math.cos(az)).multiplyScalar(-Math.sign(v.el)); c.lookAt(v.target); c.rotateZ((v.roll || 0) * Math.PI / 180); c.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 1), fwd = new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 2).negate();
    if (v.shift) c.position.addScaledVector(right, -v.shift[0] * v.dist * hx * 2).addScaledVector(up, -v.shift[1] * v.dist * hy * 2);
    let f = v.dist; if (v.focus != null) f = typeof v.focus === 'number' ? v.focus : Math.max(.3, new THREE.Vector3().copy(v.focus).sub(c.position).dot(fwd));
    const A = v.fstop > 0 ? .11 / v.fstop : 0; lx /= v.squeeze || 1; this.u.squeeze.value = v.squeeze || 1; // lens radius in scene units. A cinema lens squeezes the picture sideways, which leaves blurred lights as tall ovals
    c.position.addScaledVector(right, lx * A).addScaledVector(up, ly * A); c.updateMatrixWorld(true);
    const n = .1, r = this.u.res.value, l = (x, s) => (x + s) * n; // shear so the focal plane stays registered
    const ox = -lx * A / f + 2 * hx * jx / r.x, oy = -ly * A / f + 2 * hy * jy / r.y;
    c.projectionMatrix.makePerspective(l(-hx, ox), l(hx, ox), l(hy, oy), l(-hy, oy), n, 60, c.coordinateSystem, c.reversedDepth); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    const e = c.projectionMatrix.elements, U = this.u; U.p00.value = e[0]; U.p11.value = e[5]; U.p02.value = e[8]; U.p12.value = e[9]; U.cam.value.copy(c.matrixWorldInverse); U.camW.value.copy(c.matrixWorld);
    U.focus.value = f; U.coc.value = A / f / (2 * hy) * r.y; U.maxCoc.value = r.y * .06; this.focusDistance = f;
  }
  shadows(i, N) {
    const bend = this.hasSolid && (this.caustics ||= new Caustics(this.S)); if (bend) bend.begin(i, N); // solid glass is not in the shadow map: caustics.js works out what gets through
    const lights = this.compiled.lights, sc = this.shadowCam, r = this.renderer;
    for (let k = 0; k < 2; k++) {
      const L = lights[k], s = this.S.shadow[k]; if (!L || L.power <= 0) { s.on.value = 0; continue; } s.on.value = 1;
      const a = N > 1 ? halton(i + 1, 5) - .5 : 0, b = N > 1 ? halton(i + 1, 7) - .5 : 0, size = Math.sqrt(L.w * L.h);
      sc.position.copy(L.pos).addScaledVector(L.right, a * L.w * .92).addScaledVector(L.up, b * L.h * .92); const d = sc.position.distanceTo(L.target);
      sc.up.set(0, 1, 0); if (Math.abs(sc.position.x - L.target.x) + Math.abs(sc.position.z - L.target.z) < .01) sc.up.set(0, 0, 1);
      sc.lookAt(L.target); const half = Math.atan(this.radius / d); sc.fov = half * 360 / Math.PI; sc.near = Math.max(.1, d - this.radius * 2.2); sc.far = d + this.radius * 3; sc.updateProjectionMatrix(); sc.updateMatrixWorld(true);
      s.mat.value.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse); s.eye.value.copy(sc.position); s.texel.value = .5 / Math.tan(half); s.radius.value = Math.max(.02, size * .5 * (N > 1 ? 1.25 / Math.sqrt(N) : 1));
      r.setRenderTarget(s.rt); r.setClearColor(0xffffff, 1); this.scene.overrideMaterial = this.shadowMat; r.setClearColor(new THREE.Color(100, 100, 100), 1); r.render(this.scene, sc); this.scene.overrideMaterial = null; s.glass.value = 0; if (bend) bend.draw(r, this.scene, sc, k, 4);
    }
  }
  gbuffer() {
    const r = this.renderer, c = this.camera;
    r.setClearColor(0x000000, 0);
    // depth first, so the expensive surface shader runs once per visible pixel
    r.setRenderTarget(this.g);
    if (this.prepass) { c.layers.set(5); this.scene.overrideMaterial = this.depthMat; r.render(this.scene, c); this.scene.overrideMaterial = null; r.autoClear = false; }
    c.layers.set(LAYER.solid); r.render(this.scene, c); r.autoClear = true;
  }
  // Render sub-frame i of N. `onTime` lets the reel move the scene inside the shutter interval.
  lens(i, N) { if (N < 2) return [0, 0, 0, 0]; const q = Math.sqrt((i + .5) / N), a = i * 2.399963 + (this.rot || 0); return [q * Math.cos(a), q * Math.sin(a), halton(i + 1, 2) - .5, halton(i + 1, 3) - .5]; }
  // Where the object is on screen right now, for this lens position. `mover` is the group the reel is moving.
  pose(i, N) { this.placeCamera(...this.lens(i, N)); const c = this.camera, m = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.mover) { this.mover.updateMatrixWorld(true); m.multiply(this.mover.matrixWorld); } return m; }
  subframe(i, N, path) {
    const r = this.renderer, U = this.u, S = this.S, c = this.camera;
    S.seed.value = N > 1 ? i + (this.frame || 0) * 7 : 0; S.noise.value = N > 1 ? 1 : (this.liveNoise ?? .0) || 1;
    S.haze.value = (this.light.haze || 0) * .02; S.hazeColor.value.set(this.light.hazeColor || '#ffffff'); const at = this.lens(i, N); this.placeCamera(...at); U.jitter.value.set(-at[2] / U.res.value.x, at[3] / U.res.value.y); U.pull.value = N < 4 ? 0 : .75; U.taps.value = N < 12 ? 12 : 6; // many samples need less work each U.residual.value = N > 1 ? Math.min(1, 1.6 / Math.sqrt(N)) : 1; // wide enough to close the gaps between lens positions
    this.compiled = compileLighting(this.light, S, U, this.view.az); this.scene.updateMatrixWorld(true);
    this.shadows(i, N);
    this.gbuffer();
    if (this.hasGlass) {
      r.setRenderTarget(this.half); this.pCopy.render(r);
      if (this.hasSolid) { c.layers.set(4); this.scene.overrideMaterial = this.backMat; r.setRenderTarget(this.backRT); r.render(this.scene, c); this.scene.overrideMaterial = null; }
      c.layers.set(LAYER.glass); r.setRenderTarget(this.glassRT); r.render(this.scene, c);
    } else if (!this.glassClear) { c.layers.set(7); r.setRenderTarget(this.glassRT); r.render(this.scene, c); this.glassClear = true; }
    if (path) { // view space now -> object space -> the screen at either end of the interval
      const back = new THREE.Matrix4(); if (this.mover) back.copy(this.mover.matrixWorld).invert(); back.multiply(c.matrixWorld); U.pathA.value.multiplyMatrices(path[0], back); U.pathB.value.multiplyMatrices(path[1], back);
      r.setRenderTarget(this.parts); this.pTransport.render(r); r.setRenderTarget(this.raw); this.pMirror.render(r); r.setRenderTarget(this.lit); this.pTravel.render(r);
    } else { r.setRenderTarget(this.parts); this.pTransport.render(r); r.setRenderTarget(this.lit); this.pMirror.render(r); }
    r.setRenderTarget(this.half); this.pHalf.render(r);
    r.autoClear = i === 0; r.setRenderTarget(this.accum); this.pGather.render(r); r.autoClear = true;
  }
  develop(n) { const r = this.renderer; this.u.inv.value = 1 / n; this.u.clean.value = Math.min(.45, .5 / Math.sqrt(n)); r.setRenderTarget(this.glow); this.pGlow.render(r); r.setRenderTarget(this.outRT); this.pFilm.render(r); }
  // Offline frame: N sub-frames spread over the shutter.
  frameAt(t, { samples = 16, shutter = 1 / 60, update } = {}) {
    const map = samples < 12 ? 2048 : 1280; for (const s of this.S.shadow) if (s.rt.width !== map) s.rt.setSize(map, map); // the light moves between samples, so averaging hides the coarser map
    this.rot = this.frame * 1.1; // every sub-frame owns an equal slice of the shutter, visited in a scattered order, and is smeared a little past both ends so the slices melt together
    // (not the lens' golden ratio: with the same sequence for both, things that move and are out of focus draw corkscrews)
    const slot = [...Array(samples).keys()].sort((a, b) => a * .7548776662 % 1 - b * .7548776662 % 1).reduce((o, i, k) => (o[i] = k, o), []);
    for (let i = 0; i < samples; i++) {
      const at = (k) => t + shutter * ((slot[i] + k) / samples - .5); let path = null;
      if (update && samples > 1 && this.travel !== false) path = [-.75, 1.75].map((k) => { update(at(k)); return this.pose(i, samples); });
      update?.(at(.5)); this.subframe(i, samples, path);
    } this.develop(samples);
  }
  // The finished picture as ImageData. Needs offscreen: true. A headless browser cannot photograph a WebGPU canvas (it comes out black), so read it back with this.
  async image() {
    const W = this.width, H = this.height, px = await this.renderer.readRenderTargetPixelsAsync(this.outRT, 0, 0, W, H), row = px.length / H | 0, img = new ImageData(W, H), gl = this.renderer.backend.isWebGLBackend; // rows are padded, and WebGL hands them over bottom first
    for (let y = 0; y < H; y++) img.data.set(px.subarray(y * row, y * row + W * 4), (gl ? H - 1 - y : y) * W * 4); for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; return img;
  }
  // Live: one sub-frame while things move, then keep refining when still.
  live(moving, target = 48) {
    if (moving) this.index = 0;
    if (this.index === 0) { this.rot = 0; this.subframe(0, 1); this.develop(1); this.index = 1; return; }
    if (this.index > target) return; if (this.index === 1) { this.pending = true; }
    const i = this.index - 1; this.subframe(i, target); if (i > 10 || i === target - 1) this.develop(i + 1); this.index++;
  }
}
