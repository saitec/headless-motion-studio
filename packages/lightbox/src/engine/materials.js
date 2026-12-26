// Surface shading. One physically based model covers metal, plastic, leather, fabric, rubber, glass and screens.
// Usage: const M = createMaterials(S); const mat = M.make({ color, metalness, roughness, finish, ... })
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, vec3, vec4, uniform, Loop, If, dot, cross, normalize, max, min, mix, pow, abs, smoothstep, length, sqrt, exp, reflect, refract,
  select, clamp, saturate, texture, floor, sign, fract, sin, cos, atan, property, outputStruct, positionWorld, positionGeometry, normalWorldGeometry, normalGeometry, modelWorldMatrix, cameraPosition,
  cameraViewMatrix, faceDirection, attribute, uv, screenUV, dFdx, dFdy, Discard, vertexColor, step, mat3, mat4, luminance, fwidth, log2 } from 'three/tsl';
import { softbox, softboxDiffuse, room, makeShadow, flagTerm, backdrop, ign } from './studio.js';
import { maps } from './textures.js';
import { LOOKS } from './looks.js';

export const LAYER = { solid: 0, glass: 1, caster: 3 };

export const octEncode = (n) => { const p = n.xy.div(abs(n.x).add(abs(n.y)).add(abs(n.z))), w = float(1).sub(abs(p.yx)).mul(vec2(select(p.x.greaterThanEqual(0), 1, -1), select(p.y.greaterThanEqual(0), 1, -1))); return select(n.z.lessThan(0), w, p); };
export const octDecode = (e) => { const z = float(1).sub(abs(e.x)).sub(abs(e.y)).toVar(), t = saturate(z.negate()).toVar(); return normalize(vec3(e.x.add(select(e.x.greaterThanEqual(0), t.negate(), t)), e.y.add(select(e.y.greaterThanEqual(0), t.negate(), t)), z)); };
const pack3 = (c) => { const q = floor(saturate(c).mul(127).add(.5)); return q.x.add(q.y.mul(128)).add(q.z.mul(16384)); };
export const unpack3 = (f) => { const z = floor(f.div(16384)), r = f.sub(z.mul(16384)), y = floor(r.div(128)); return vec3(r.sub(y.mul(128)), y, z).div(127); };

// Karis' analytic fit of the split-sum BRDF table
const dfg = (nv, r) => { const c0 = vec4(-1, -.0275, -.572, .022), c1 = vec4(1, .0425, 1.04, -.04), q = c0.mul(r).add(c1).toVar(); const a = min(q.x.mul(q.x), pow(2, nv.mul(-9.28))).mul(q.x).add(q.y); return vec2(-1.04, 1.04).mul(a).add(q.zw); };

export function createMaterials(S, { transmitted } = {}) {
  const T = maps(), keyShadow = makeShadow(S, 0), rimShadow = makeShadow(S, 1);

  // Object-space triplanar lookup with one fetch: the projection axis is picked per pixel in proportion to
  // its weight, and sub-frame averaging turns that into a smooth blend. Returns slope (object space), b, a.
  let pick; // shared by all lookups of one material, set at the top of each shader
  const setPick = (n) => { const w0 = pow(abs(n), vec3(6)), w = w0.div(dot(w0, vec3(1))).toVar(), r = ign(S, 29).mul(.98).add(.01).toVar(); pick = { x: r.lessThan(w.x).toVar(), y: r.lessThan(w.x.add(w.y)).toVar() }; };
  const tri = (map, p, n, scale) => {
    const q = p.mul(scale).toVar(), ax = (v) => select(pick.x, v.zy, select(pick.y, v.xz, v.xy));
    const gx = ax(dFdx(q)), gy = ax(dFdy(q)), lod = log2(max(dot(gx, gx), dot(gy, gy)).mul(map.image.width ** 2).add(1e-9)).mul(.5).add(ign(S, 31)).sub(.55); // dithered mip level instead of a second fetch
    const t = texture(map, ax(q).add(select(pick.x, vec2(.31, .44), select(pick.y, vec2(.57, .71), vec2(.16, .27))))).level(max(lod, 0)).toVar(), s = t.xy.sub(.5).mul(2).toVar();
    return { slope: select(pick.x, vec3(0, s.y, s.x), select(pick.y, vec3(s.x, 0, s.y), vec3(s.x, s.y, 0))).toVar(), b: t.z, a: t.w };
  };

  function build(o) {
    const U = o.uniforms, mat = new THREE.NodeMaterial(); mat.lights = false; mat.fog = false; mat.side = o.side ?? THREE.FrontSide;
        const main = Fn(() => {
      const P = positionWorld.toVar(), toCam = cameraPosition.sub(P), V = normalize(toCam).toVar();
      const face = o.side === THREE.DoubleSide ? faceDirection : float(1);
      const Ng = normalize(normalWorldGeometry).mul(face).toVar(), N = Ng.toVar();
      const pl = positionGeometry.toVar(), nl = normalize(normalGeometry).toVar(); setPick(nl);
      const toW = (v) => modelWorldMatrix.mul(vec4(v, 0)).xyz;
      const bake = o.bake ? attribute('bake', 'vec4').toVar() : vec4(1, 0, 0, 0); // x occlusion, y edge exposure
      const ao = bake.x.toVar(), edgeK = bake.y;
      const albedo = vec3(U.color).toVar(), rough = float(U.roughness).toVar(), metal = float(U.metalness).toVar(), coat = float(U.clearcoat).toVar(), coatR = float(U.clearcoatRoughness).toVar();
      const emit = vec3(0).toVar(), aniso = float(U.anisotropy).toVar(), specLevel = float(o.specular ?? .04).toVar(), bump = vec3(0).toVar();
      if (o.map) albedo.mulAssign(texture(o.map, uv()).rgb);
      if (o.vertexTint) albedo.mulAssign(attribute('color', 'vec3'));
      const s = o.scale ?? 1;

      // ---- finishes -------------------------------------------------------
      const f = o.finish;
      if (f === 'blasted' || f === 'moulded' || f === 'soft') {
        const g = tri(T.grain, pl, nl, s * (f === 'blasted' ? 5.2 : 6.4)), g2 = tri(T.grain, pl.add(.37), nl, s * 1.9);
        const k = { blasted: .1, moulded: .055, soft: .085 }[f] * (o.grain ?? 1);
        bump.addAssign(g.slope.mul(k).add(g2.slope.mul(k * .22)));
        albedo.mulAssign(float(1).add(g.b.sub(.5).mul(f === 'blasted' ? .34 : .16)).add(g2.b.sub(.5).mul(.05)));
        rough.addAssign(g.b.sub(.5).mul(.16).add(g2.a.sub(.5).mul(.07)));
      } else if (f === 'leather') {
        const g = tri(T.leather, pl, nl, s * 1.6), g2 = tri(T.grain, pl, nl, s * 5);
        bump.addAssign(g.slope.mul(.62 * (o.grain ?? 1)).add(g2.slope.mul(.07)));
        albedo.mulAssign(mix(1.06 - .34 * Math.min(1, o.grain ?? 1), 1.06, g.a).mul(float(1 - .18 * (o.grain ?? 1)).add(g.b.mul(.32 * (o.grain ?? 1))))); rough.addAssign(float(1).sub(g.a).mul(.2).add(g2.b.sub(.5).mul(.12))); ao.mulAssign(mix(.78, 1, g.a));
      }
      else if (f === 'wood') { // solid timber: growth rings around a pith line, pores and figure stretched along the grain
        const W = o.wood || {}, k = W.axis || 'z', ln = { x: pl.x, y: pl.y, z: pl.z }[k], pp = { x: pl.yz, y: pl.xz, z: pl.xy }[k], nn = { x: nl.yz, y: nl.xz, z: nl.xy }[k];
        const v = select(nn.x.mul(nn.x).greaterThan(ign(S, 37).mul(.5).add(.25).mul(dot(nn, nn))), pp.y, pp.x).mul(s).toVar(), l = ln.mul(s).toVar();
        const warp = texture(T.smudge, vec2(l.mul(.11), v.mul(.21).add(.37))).toVar(), fine = texture(T.brushed, vec2(l.mul(.32), v.mul(.72).add(warp.b.mul(.03)))).toVar();
        const ring = length(pp.mul(s).sub(vec2(...(W.pith || [1.1, -.7])))).mul(W.rings || 7).add(warp.b.mul(1.5)).add(warp.a.mul(.8)).add(l.mul(.22)).toVar(), fr = fract(ring).toVar();
        const late = smoothstep(.25, .9, fr).mul(float(1).sub(smoothstep(.93, 1, fr))).toVar(), tone = saturate(late.mul(.55).add(fine.z.sub(.5).mul(1.1)).add(warp.a.mul(.22))).toVar();
        albedo.assign(mix(albedo.mul(1.18), albedo.mul(albedo.div(max(max(albedo.r, albedo.g), albedo.b))).mul(.42), tone));
        rough.addAssign(tone.mul(.1)); bump.addAssign(vec3(fine.y.sub(.5).mul(.05 * (o.grain ?? 1))));
      } else if (f === 'skin') { // stretched hide: cloudy, faintly fibrous
        const turn = (p, c, q) => vec3(p.x.mul(c).add(p.y.mul(q)), p.y.mul(c).sub(p.x.mul(q)), p.z); // each layer lies at its own angle, so no grid shows
        const g1 = tri(T.smudge, turn(pl.add(.61), .62, .785), nl, s * 1.45), g = tri(T.smudge, turn(pl, .87, -.49).add(g1.slope.mul(.16)), nl, s * .38), g2 = tri(T.grain, pl, nl, s * 3), g3 = tri(T.leather, pl, nl, s * 2.6);
        const cloud = smoothstep(.12, .85, g.b.mul(.5).add(g1.b.mul(.3)).add(g3.b.mul(.2))).toVar(), vein = smoothstep(.05, 0, g1.b.sub(.5).abs()).mul(.07); albedo.assign(albedo.mul(mix(vec3(.8, .7, .56), vec3(1.08), cloud)).mul(vein.oneMinus()).mul(float(.93).add(g2.b.mul(.14))));
        bump.addAssign(g2.slope.mul(.06).add(g3.slope.mul(.05))); rough.addAssign(g1.a.sub(.4).mul(.16));
      }
      // tangent frame for brushing, turning marks and cloth
      const axis = { x: vec3(1, 0, 0), y: vec3(0, 1, 0), z: vec3(0, 0, 1) }[o.brush?.axis ?? 'x'];
      let tl = o.brush?.kind === 'radial' ? cross(vec3(0, 0, 1), vec3(pl.xy, 0)).add(vec3(1e-5, 0, 0))   // concentric, around local z
        : o.brush?.kind === 'sun' ? vec3(pl.xy, 0).add(vec3(1e-5, 0, 0)) : axis;                       // rays from the centre
      const Tw = toW(tl).toVar(); Tw.assign(normalize(Tw.sub(N.mul(dot(Tw, N))).add(vec3(1e-6, 0, 0)))); const Bw = cross(N, Tw).toVar();
      if (f === 'brushed') {
        const k = o.grain ?? 1; let q;
        if (o.brush?.kind === 'radial' || o.brush?.kind === 'sun') { const r = length(pl.xy), a = atan(pl.y, pl.x).div(6.28318); q = o.brush.kind === 'radial' ? vec2(a.mul(3), r.mul(s * 1.5)) : vec2(r.mul(s * .4), a.mul(o.brush.rays ?? 6)); }
        else q = vec2(dot(pl, axis).mul(s * .35), dot(pl, abs(nl.y).greaterThan(.7).select(vec3(1).sub(axis).mul(vec3(1, 0, 1)), vec3(1).sub(axis).mul(vec3(0, 1, 1)).add(vec3(.001)))).mul(s * 1.5));
        const g = texture(T.brushed, q).toVar();
        N.assign(normalize(N.add(Bw.mul(g.y.sub(.5).mul(.2 * k))))); albedo.mulAssign(float(1).add(g.z.sub(.5).mul(.22 * k))); rough.addAssign(g.w.sub(.5).mul(.14 * k));
      }
      if (f === 'weave') {
        const q = o.uvSpace ? uv().mul(vec2(...o.uvSpace)) : null;
        if (q) {
          const g = texture(T.weave, q).toVar(), sl = g.xy.sub(.5).mul(2);
          N.assign(normalize(N.add(Tw.mul(sl.x).add(Bw.mul(sl.y)).mul(.62 * (o.grain ?? 1)))));
          albedo.mulAssign(float(.35).add(g.z.mul(1.05))); ao.mulAssign(mix(.5, 1, smoothstep(.1, .6, g.z)));
          aniso.assign(g.w.mul(2).sub(1).mul(aniso)); rough.addAssign(float(.5).sub(g.z).mul(.18));
        } else {
          const g = tri(T.weave, pl, nl, s, 10); bump.addAssign(g.slope.mul(.6 * (o.grain ?? 1))); albedo.mulAssign(float(.4).add(g.b.mul(1))); ao.mulAssign(mix(.55, 1, g.b));
        }
      }
      N.assign(normalize(N.add(toW(bump))));

      // ---- handling: smudges, dust, hairlines, bright worn edges ----------
      const wearK = o.wear ?? .5, coatN = N.toVar();
      if (o.coatFlat) coatN.assign(Ng);
      if (wearK > 0) {
        const sm = tri(T.smudge, pl.add(o.offset ?? 0), nl, s * .33), w = tri(T.wear, pl.add(o.offset ?? 0), nl, s * .42);
        const scr = w.a.mul(wearK), dust = w.b.mul(wearK * (o.dust ?? 1));
        rough.addAssign(sm.b.sub(.5).mul(.16 * wearK).add(sm.a.mul(.05 * wearK)).add(scr.mul(.16)).add(dust.mul(.3)));
        coatR.addAssign(sm.b.mul(.06 * wearK).add(sm.a.mul(.06 * wearK)).add(scr.mul(.2)).add(dust.mul(.35)));
        const wn = toW(w.slope).mul(.35 * wearK); N.assign(normalize(N.add(wn))); coatN.assign(normalize(coatN.add(wn)));
        albedo.assign(mix(albedo, vec3(.72, .7, .67), dust.mul(.2)));
        if (o.edgeWear) { const e = smoothstep(.45, 1, edgeK.add(sm.b.sub(.5).mul(.9)).add(w.a.mul(.6))).mul(o.edgeWear); albedo.assign(mix(albedo, vec3(...(o.under ?? [.78, .77, .75])), e)); metal.assign(mix(metal, 1, e)); rough.assign(mix(rough, .28, e)); coat.mulAssign(float(1).sub(e)); }
      }

      // ---- printed / engraved artwork ------------------------------------
      let alpha = float(1);
      if (o.art) {
        const m = o.art, ts = vec2(1 / m.image.width, 1 / m.image.height), at = (d) => texture(m, uv().add(ts.mul(d))).a;
        const ink = texture(m, uv()).toVar();
        if (o.engraved) {
          const d = o.engraved, gx = at(vec2(d, 0)).sub(at(vec2(-d, 0))), gy = at(vec2(0, d)).sub(at(vec2(0, -d))), fine = float(1).sub(smoothstep(.45, 1.1, length(fwidth(uv().mul(vec2(m.image.width, m.image.height)))).mul(.5))), sh = smoothstep(.15, .9, length(vec2(gx, gy))).mul(fine); // the bright cut edge only exists while it is bigger than a pixel; smaller, it would eat the strokes
          alpha = max(ink.a, sh.mul(.8)); N.assign(normalize(N.add(toW(vec3(gx, gy, 0)).mul(.55)))); albedo.assign(mix(albedo, vec3(.62), sh.mul(.6))); rough.subAssign(sh.mul(.12)); ao.mulAssign(mix(1, .6, ink.a.mul(float(1).sub(sh))));
        } else { alpha = ink.a; if (o.artColor) albedo.assign(ink.rgb.div(max(ink.a, .01)).pow(2.2)); }
        Discard(alpha.lessThan(ign(S, 7).mul(.9).add(.05)));  // stochastic coverage: resolves to smooth edges once sub-frames are averaged
      }

      // ---- display under glass -------------------------------------------
      if (o.screen) {
        const sc = o.screen, res = vec2(sc.width, sc.height), nv = saturate(dot(N, V));
        const off = vec2(dot(V, Tw), dot(V, Bw)).mul(sc.depth ?? .006).div(sqrt(nv.mul(nv).add(1.28)));
        const quv = uv().sub(off.div(vec2(...sc.size))).toVar(), cell = quv.mul(res).toVar(), fw = max(length(dFdx(cell)), length(dFdy(cell))).toVar();
        const c = texture(sc.map, quv).rgb.pow(2.2).toVar();
        const lo = fract(cell).sub(.5), row = float(1).sub(smoothstep(.36, .46, abs(lo.y))), sub = vec3(1, 0, -1).add(lo.x.mul(3));
        const win = vec3(1).sub(smoothstep(vec3(.3), vec3(.46), abs(sub))).mul(row).mul(3.6);
        const mask = mix(win, vec3(1), smoothstep(.22, .6, fw));
        const inside = step(0, quv.x).mul(step(quv.x, 1)).mul(step(0, quv.y)).mul(step(quv.y, 1));
        emit.addAssign(c.mul(mask).add(vec3(.0018, .0024, .0038)).mul(inside).mul(mix(.35, 1, smoothstep(0, .7, nv))).mul(U.emissiveIntensity));
      } else if (o.emissive) emit.addAssign(vec3(U.emissive).mul(U.emissiveIntensity).mul(o.emissiveCore ? mix(.35, 1, pow(saturate(dot(N, V)), 1.6)) : 1));

      // ---- lighting -------------------------------------------------------
      // Fold sub-pixel normal variation into roughness so distant grain does not sparkle.
      const dn = dFdx(N), dm = dFdy(N), va = dot(dn, dn).add(dot(dm, dm));
      rough.assign(clamp(sqrt(rough.mul(rough).add(min(va.mul(.12), .05))), .045, 1)); coatR.assign(clamp(coatR, .03, 1));
      const nv = max(dot(N, V), .035).toVar(), a = rough.mul(rough).toVar();
      const F0 = mix(vec3(specLevel), albedo, metal).toVar(), diff = albedo.mul(float(1).sub(metal)).toVar();
      const ab = dfg(nv, rough).toVar(), ess = ab.x.add(ab.y), F = F0.mul(ab.x).add(ab.y).mul(F0.mul(float(1).div(ess).sub(1)).add(1)).toVar();
      const R0 = reflect(V.negate(), N), R = normalize(mix(R0, N, a.mul(.42))).toVar();
      // lobe frame: across and along the plane of incidence, then anisotropy
      const sIn = a.mul(1.06).add(.004), sOut = sIn.mul(max(nv, .3));
      let Lt, Lb, s1, s2;
      if (o.anisotropy) {
        const an = aniso, hT = normalize(Tw.sub(N.mul(dot(Tw, N)))), hB = cross(N, hT);
        Lt = normalize(hT.sub(R.mul(dot(hT, R)))).toVar(); Lb = normalize(hB.sub(R.mul(dot(hB, R)))).toVar();
        s1 = sIn.mul(exp(an.mul(-1.7))).toVar(); s2 = sIn.mul(exp(an.mul(1.35))).toVar();
      } else { const side = cross(N, V); Lb = normalize(side.add(vec3(1e-5, 2e-5, 0))).toVar(); Lt = normalize(cross(Lb, R)).toVar(); s1 = sIn.toVar(); s2 = sOut.toVar(); }
      const horizon = saturate(float(1.05).add(dot(R, Ng).mul(1.6))).toVar();
      const flag = flagTerm(S, P).toVar(), k0 = keyShadow(P, Ng).mul(flag).toVar(), k1 = rimShadow(P, Ng).toVar(), kc = ao.mul(mix(1, flag, S.flagAll)).toVar();
      const spec = vec3(0).toVar(), dif = vec3(0).toVar(), coatS = vec3(0).toVar(), shn = vec3(0).toVar();
      const useCoat = !!o.clearcoat, Rc = useCoat ? reflect(V.negate(), coatN).toVar() : null, ca = coatR.mul(coatR);
      Loop({ start: 0, end: S.count, type: 'int' }, ({ i }) => {
        const vis = select(i.equal(0), k0, select(i.equal(1), k1, select(i.greaterThan(2), kc, ao))).toVar();
        spec.addAssign(softbox(S, i, P, R, Lt, Lb, s1, s2).mul(vis));
        if (o.metalness !== 1) { const E = softboxDiffuse(S, i, P, N).mul(vis).toVar(); dif.addAssign(E); }
        if (useCoat) coatS.addAssign(softbox(S, i, P, Rc, normalize(cross(coatN, V).add(1e-5)), normalize(cross(Rc, cross(coatN, V)).add(1e-5)), ca.add(.003), ca.mul(max(nv, .3)).add(.003)).mul(vis));
        if (o.sheen) shn.addAssign(S.col.element(i).rgb.mul(vis).mul(softboxDiffuse(S, i, P, normalize(N.add(V.mul(.3)))).r).mul(.0).add(softboxDiffuse(S, i, P, N).mul(vis)));
      });
      const so = saturate(pow(nv.add(ao), exp(a.mul(-8).sub(1).mul(1))).sub(1).add(ao)).toVar();
      spec.addAssign(room(S, R, rough).mul(so)); dif.addAssign(room(S, N, float(1)).mul(ao));
      spec.mulAssign(horizon);
      const specular = spec.mul(F).toVar(), base = diff.mul(dif).toVar();
      if (o.sheen) { const fr = pow(float(1).sub(nv), 3.2); base.addAssign(shn.mul(vec3(U.sheen)).mul(fr.mul(1.5).add(.06))); }
      const refl = F.toVar(), effR = rough.toVar();
      if (useCoat) {
        coatS.addAssign(room(S, Rc, coatR).mul(so));
        const cv = max(dot(coatN, V), .02), Fc = float(.04).add(float(.96).mul(pow(float(1).sub(cv), 5))).mul(coat).toVar(), keep = float(1).sub(Fc);
        base.mulAssign(keep.mul(keep)); specular.assign(specular.mul(keep).mul(keep).add(coatS.mul(Fc))); refl.assign(refl.mul(keep).add(Fc)); effR.assign(mix(rough, coatR, saturate(coat.mul(o.metalness > .5 ? .3 : 1))));
      }
      if (o.floor) { // infinite sweep: only relative light and shadow, so it merges with the backdrop
        const bg = backdrop(S, screenUV).toVar(), open = vec3(0).toVar(), lit = vec3(0).toVar();
        Loop({ start: 0, end: S.count, type: 'int' }, ({ i }) => { const E = softboxDiffuse(S, i, P, N).toVar(); open.addAssign(E); lit.addAssign(E.mul(select(i.equal(0), k0.div(max(flag, .05)).min(1), select(i.equal(1), k1, 1)))); });
        const amb = room(S, N, float(1)).add(.02), ratio = luminance(lit.add(amb)).div(luminance(open.add(amb))), fade = smoothstep(o.floor.radius, o.floor.radius * .45, length(P.xz)).toVar();
        base.assign(bg.mul(mix(1, ratio, fade.mul(o.floor.shadow ?? .9)))); specular.assign(vec3(0)); refl.assign(vec3(o.floor.reflect ?? .16).mul(float(1).sub(nv).pow(2).mul(1.6).add(.55)).mul(fade)); effR.assign(o.floor.rough ?? .3); emit.assign(vec3(0));
        N.assign(Ng);
      }
      const depth = cameraViewMatrix.mul(vec4(P, 1)).z.negate();
      return mat4(vec4(min(base.add(emit), 60), 1), vec4(octEncode(N), depth, pack3(sqrt(refl))), vec4(min(specular, 60), effR), vec4(0));
    })().toVar();
    mat.fragmentNode = outputStruct(main.element(0), main.element(1), main.element(2));
    if (o.lift) { mat.polygonOffset = true; mat.polygonOffsetFactor = -o.lift; mat.polygonOffsetUnits = -2 * o.lift; }
    return mat;
  }

  // Thin or solid glass. Drawn after everything opaque; reads the finished opaque image for refraction.
  function buildGlass(o) {
    const U = o.uniforms, mat = new THREE.NodeMaterial(); mat.lights = false; mat.fog = false; mat.side = THREE.FrontSide;
    mat.transparent = true; mat.depthWrite = !!o.solid; mat.depthTest = true;
    mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendSrcAlpha = THREE.OneFactor; mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
        const main = Fn(() => {
      const P = positionWorld.toVar(), V = normalize(cameraPosition.sub(P)).toVar(), N = normalize(normalWorldGeometry).toVar(), pl = positionGeometry, nl = normalize(normalGeometry); setPick(nl);
      const depth = cameraViewMatrix.mul(vec4(P, 1)).z.negate().toVar(), opaque = texture(transmitted.depth, screenUV).z;
      Discard(opaque.greaterThan(0).and(depth.greaterThan(opaque.add(.002))));
      const k = o.wear ?? .5, s = o.scale ?? 1, w = tri(T.wear, pl.add(o.offset ?? .3), nl, s * .42), sm = tri(T.smudge, pl.add(.2), nl, s * .33);
      const marks = w.a.mul(.8).add(w.b.mul(.7)).mul(k).toVar(), Nc = normalize(N.add(modelWorldMatrix.mul(vec4(w.slope, 0)).xyz.mul(.25 * k))).toVar();
      const nv = max(dot(Nc, V), .02).toVar(), R = reflect(V.negate(), Nc).toVar(), r = float(U.roughness).add(marks.mul(.3)).add(sm.b.mul(.07 * k)).add(sm.a.mul(.05 * k)).toVar(), a = r.mul(r).add(.003).toVar();
      const B = normalize(cross(Nc, V).add(1e-5)).toVar(), Tn = normalize(cross(B, R)).toVar(), sp = vec3(0).toVar(), haze = vec3(0).toVar();
      const thru = vec3(0).toVar();
      const f0 = (((o.ior ?? 1.5) - 1) / ((o.ior ?? 1.5) + 1)) ** 2, F = float(f0).add(float(1 - f0).mul(pow(float(1).sub(nv), 5))).toVar();
      let alpha = saturate(F.mul(1.2).add(marks.mul(.07)).add(o.tint ?? .02));
      const flag = flagTerm(S, P).toVar(), k0 = keyShadow(P, N).mul(flag).toVar();
      Loop({ start: 0, end: S.count, type: 'int' }, ({ i }) => { const v = select(i.equal(0), k0, select(i.greaterThan(2), mix(1, flag, S.flagAll), 1)); sp.addAssign(softbox(S, i, P, R, Tn, B, a, a.mul(max(nv, .3))).mul(v)); haze.addAssign(softboxDiffuse(S, i, P, Nc).mul(v)); });
      sp.addAssign(room(S, R, r));
      if (o.solid) {
        const eta = 1 / (o.ior ?? 1.5), Th = o.thickness ?? .3, col = vec3(U.color);
        const trace = (e) => {
          const d1 = normalize(refract(V.negate(), Nc, float(e))).toVar(), back = texture(transmitted.back, screenUV.add(cameraViewMatrix.mul(vec4(d1, 0)).xy.mul(vec2(1, -1)).mul(Th * .1))).toVar();
          const len = select(back.w.greaterThan(0), clamp(back.w.sub(depth), .02, Th * 3), Th).toVar(), P2 = P.add(d1.mul(len)).toVar(), N2 = select(back.w.greaterThan(0), normalize(back.xyz.add(1e-5)), Nc.negate().mul(-1)).toVar();
          const cosi = dot(d1, N2), kk = float(1).sub(float(1 / (e * e)).mul(float(1).sub(cosi.mul(cosi)))).toVar();
          const d2 = select(kk.greaterThan(0), refract(d1, N2.negate(), float(1 / e)), reflect(d1, N2)).toVar();
          const q = P2.add(d2.mul(.35)), cv = cameraViewMatrix.mul(vec4(q, 1)).toVar(), st = vec2(cv.x.mul(transmitted.p00), cv.y.mul(transmitted.p11)).div(cv.z.negate()).mul(vec2(.5, -.5)).add(.5);
          const sc = texture(transmitted.color, clamp(st, .002, .998)).level(float(U.roughness).mul(6)).toVar();
          const env = room(S, d2, float(.12)).toVar(), bb = normalize(cross(d2, vec3(.3, 1, .2))).toVar(), tt = cross(bb, d2);
          Loop({ start: 0, end: S.count, type: 'int' }, ({ i }) => env.addAssign(softbox(S, i, P2, d2, tt, bb, float(.03), float(.03)).mul(.55)));
          const vis = mix(env.add(sc.rgb.mul(float(1).sub(smoothstep(1.5, 6, sc.r)).mul(select(kk.greaterThan(0), .6, .12)))), sc.rgb, sc.a.mul(select(kk.greaterThan(0), 1, .3)));
          return vis.mul(exp(col.max(.002).log().mul(len.div(Th)))).mul(float(1).sub(F).mul(.96));
        };
        if (o.dispersion) { thru.assign(vec3(trace(eta * (1 + o.dispersion)).r, trace(eta).g, trace(eta * (1 - o.dispersion)).b)); } else thru.assign(trace(eta));
        alpha = float(1);
      }
      const out = sp.mul(F).mul(o.gain ?? 1).add(haze.mul(marks).mul(.05)).add(thru);
      if (o.coating) out.addAssign(sp.mul(vec3(...o.coating)).mul(F).mul(1.4));
      return mat4(vec4(min(out, 60), alpha), vec4(o.solid ? depth : 0, 0, 0, o.solid ? 1 : 0), vec4(0), vec4(0));
    })().toVar();
    mat.fragmentNode = outputStruct(main.element(0), main.element(1));
    return mat;
  }

  const defaults = { color: '#888888', metalness: 0, roughness: .5, clearcoat: 0, clearcoatRoughness: .08, anisotropy: 0, emissive: null, emissiveIntensity: 1, sheen: null };
  function make(opts) {
    const o = { ...defaults, ...opts };
    const col = (c) => new THREE.Color().set(c);
    o.uniforms = { color: uniform(col(o.color)), metalness: uniform(o.metalness), roughness: uniform(o.roughness), clearcoat: uniform(o.clearcoat), clearcoatRoughness: uniform(o.clearcoatRoughness), anisotropy: uniform(o.anisotropy), emissive: uniform(col(o.emissive || '#000')), emissiveIntensity: uniform(o.emissiveIntensity), sheen: uniform(col(o.sheen || '#000')) };
    const m = o.glass ? buildGlass(o) : build(o);
    m.userData = { options: o, u: o.uniforms, glass: !!o.glass, solid: !!o.solid, decal: !!o.art, floor: !!o.floor };
    return m;
  }
  const look = (name, over = {}) => { if (!LOOKS[name]) throw new Error(`Unknown look: ${name}. Try ${Object.keys(LOOKS).join(', ')}`); return make({ ...LOOKS[name], bake: true, ...over }); };
  return { make, look };
}
