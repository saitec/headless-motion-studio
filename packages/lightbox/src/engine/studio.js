// The studio: a small set of finite, rectangular softboxes evaluated analytically at every pixel.
// There is no baked environment map, so reflections stay sharp, move with correct parallax and
// can be animated freely (light sweeps are just moving a rectangle).
import * as THREE from 'three/webgpu';
import { Fn, float, vec2, vec3, vec4, uniform, uniformArray, Loop, If, int, dot, cross, normalize, atan, tanh, exp, max, min, mix,
  smoothstep, length, sqrt, abs, select, clamp, saturate, texture, sin, cos, fract, screenCoordinate, inverseSqrt } from 'three/tsl';

import { bentTarget } from './caustics.js';

export const MAX_LIGHTS = 9;
const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

export function createStudioUniforms() {
  const shadowRT = () => { const t = new THREE.RenderTarget(2048, 2048, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); t.texture.generateMipmaps = false; return t; };
  return {
    count: uniform(0, 'int'),
    pos: uniformArray(v4s(MAX_LIGHTS), 'vec4'),   // xyz centre, w edge softness (radians)
    nrm: uniformArray(v4s(MAX_LIGHTS), 'vec4'),   // xyz facing, w hot-spot amount
    ux: uniformArray(v4s(MAX_LIGHTS), 'vec4'),    // xyz axis, w half size
    uy: uniformArray(v4s(MAX_LIGHTS), 'vec4'),
    col: uniformArray(v4s(MAX_LIGHTS), 'vec4'),   // rgb radiance, w diffuse share
    ceil: uniform(new THREE.Color(.1, .1, .1)), horizon: uniform(new THREE.Color(.05, .05, .05)), floor: uniform(new THREE.Color(.03, .03, .03)),
    flag: uniform(new THREE.Vector4(0, 1, 0, -9)), flagSoft: uniform(1), flagAll: uniform(0),
    // backdrop: three-stop ramp plus a pool of light behind the subject
    bgA: uniform(new THREE.Color()), bgB: uniform(new THREE.Color()), bgC: uniform(new THREE.Color()),
    bgAngle: uniform(.6), pool: uniform(new THREE.Vector4(.5, .55, .5, 0)),
    aspect: uniform(1), fill: uniform(0),
    haze: uniform(0), hazeColor: uniform(new THREE.Color(1, 1, 1)),   // smoke in the room, per unit of depth
    seed: uniform(0), noise: uniform(1),
    shadow: [0, 1].map(() => ({ rt: shadowRT(), bent: bentTarget(), glass: uniform(0), mat: uniform(new THREE.Matrix4()), eye: uniform(new THREE.Vector3()), radius: uniform(.5), texel: uniform(1), on: uniform(1) })),
  };
}

// Interleaved gradient noise in space, a golden-ratio style sequence in time: every pixel is
// stratified over the sub-frames, so soft shadows and printed edges settle with very few of them.
// How far each random channel moves per sub-frame. Channels used together need different steps, and each step has to spread 8 samples over the whole range: a small one leaves every pixel stuck in its own corner, which shows as grit that more samples do not remove.
const STEP = { 3: .6180340, 5: .7548777, 11: .8191725, 13: .6710436, 17: .5497005, 19: .6180340, 29: .7548777, 31: .5698403, 71: .7548777, 73: .5698403 };
export const ign = (S, k = 0) => fract(fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy.add(k * 17.13), vec2(.06711056, .00583715))))).add(S.seed.mul(STEP[k] ?? .6180340))).mul(S.noise);

export const backdrop = (S, uvN) => {
  const p = uvN.sub(.5).mul(vec2(min(S.aspect, 1), min(float(1).div(S.aspect), 1))).toVar();
  const t = saturate(dot(p, vec2(cos(S.bgAngle), sin(S.bgAngle))).add(.5));
  const g = mix(mix(S.bgA, S.bgB, smoothstep(0, .5, t)), S.bgC, smoothstep(.5, 1, t));
  const d = length(uvN.sub(S.pool.xy).mul(vec2(S.aspect, 1))).div(S.pool.z);
  return g.mul(float(1).add(S.pool.w.mul(exp(d.mul(d).mul(-1.4)))));
};

// Room colour for a direction, softened by roughness.
export const room = (S, d, rough) => {
  const k = mix(float(.18), float(1), rough), y = d.y;
  const up = smoothstep(k.mul(-.35), k.add(.35), y), dn = smoothstep(k.mul(-.35), k.add(.35), y.negate());
  return mix(mix(S.horizon, S.ceil, up), S.floor, dn);
};

const core = (x) => { const t = clamp(x.mul(.3), -.5, .5); return t.mul(float(1.5).sub(t.mul(t).mul(2))).add(.5); };   // compact bell, integrated
const tail = (x) => x.mul(inverseSqrt(x.mul(x).add(1.6))).mul(.5).add(.5);                                              // long-tailed bell, integrated

// Radiance of softbox i seen through a glossy lobe centred on R from point P.
// In the rectangle's own frame the projection is separable, so the lobe integral is a difference of
// two cumulative curves per axis. s1/s2 are the lobe widths along T/B. No trigonometry, no sampling.
export const softbox = (S, i, P, R, T, B, s1, s2) => {
  const c = S.pos.element(i).toVar(), n = S.nrm.element(i).toVar(), X = S.ux.element(i).toVar(), Y = S.uy.element(i).toVar();
  const q = P.sub(c.xyz).toVar(), h = max(dot(q, n.xyz), .0001).toVar(), h2 = h.mul(h).toVar();
  const pu = dot(q, X.xyz).toVar(), pv = dot(q, Y.xyz).toVar(), Rn = dot(R, n.xyz).negate().toVar(), Ru = dot(R, X.xyz).toVar(), Rv = dot(R, Y.xyz).toVar(), behind = Rn.lessThan(0).toVar(), Rn2 = Rn.mul(Rn).add(1e-6).toVar(), c2 = c.w.mul(c.w).add(s1.mul(s2).mul(.08)).toVar();
  const sine = (r) => { const v = r.mul(inverseSqrt(r.mul(r).add(Rn2))).toVar(); return select(behind, select(v.greaterThan(0), float(2).sub(v), float(-2).sub(v)), v).toVar(); };
  const axis = (A, p, a, half) => {
    const t = dot(T, A).mul(s1), b = dot(B, A).mul(s2), s = inverseSqrt(t.mul(t).add(b.mul(b)).add(c2)).toVar();
    const l = half.negate().sub(p).toVar(), r = half.sub(p).toVar(), lo = l.mul(inverseSqrt(l.mul(l).add(h2))).sub(a).mul(s).toVar(), hi = r.mul(inverseSqrt(r.mul(r).add(h2))).sub(a).mul(s).toVar();
    return [s, core(hi).sub(core(lo)), tail(hi.mul(.42)).sub(tail(lo.mul(.42)))];
  };
  const [su, cu, tu] = axis(X.xyz, pu, sine(Ru), X.w), [sv, cv, tv] = axis(Y.xyz, pv, sine(Rv), Y.w);
  const cover = cu.mul(cv).mul(.82).add(tu.mul(tv).mul(.18));
  // Diffusion cloth is brighter in front of the lamp. Fade the hot spot as the lobe gets wider than the box.
  const tt = h.div(max(Rn, .05)), hx = clamp(pu.add(Ru.mul(tt)).div(X.w), -1.2, 1.2), hy = clamp(pv.add(Rv.mul(tt)).div(Y.w), -1.2, 1.2);
  const r2 = hx.mul(hx).add(hy.mul(hy)), keep = n.w.div(float(1).add(float(1).div(su).add(float(1).div(sv)).mul(3)));
  const hot = mix(float(1), exp(r2.mul(-1.5)).mul(1.75), keep);
  return S.col.element(i).rgb.mul(cover.mul(hot).mul(smoothstep(0, .02, dot(q, n.xyz))));
};

const edge = (a, b) => { const x = dot(a, b), y = abs(x); // integral of a spherical edge, polynomial fit
  const v = float(.8543985).add(float(.4965155).add(y.mul(.0145206)).mul(y)).div(float(3.417594).add(float(4.1616724).add(y).mul(y)));
  return cross(a, b).mul(select(x.greaterThan(0), v, inverseSqrt(max(float(1).sub(x.mul(x)), 1e-7)).mul(.5).sub(v))); };

// Diffuse irradiance / pi from softbox i.
export const softboxDiffuse = (S, i, P, N) => {
  const c = S.pos.element(i).xyz, X = S.ux.element(i), Y = S.uy.element(i), u = X.xyz.mul(X.w), v = Y.xyz.mul(Y.w), d = c.sub(P).toVar();
  const a = normalize(d.sub(u).sub(v)).toVar(), b = normalize(d.add(u).sub(v)).toVar(), e = normalize(d.add(u).add(v)).toVar(), f = normalize(d.sub(u).add(v)).toVar();
  const F = edge(a, b).add(edge(b, e)).add(edge(e, f)).add(edge(f, a)).toVar(), l = max(length(F), 1e-5).toVar();
  const z = dot(F, N).mul(select(dot(F, d).greaterThan(0), 1, -1));
  return S.col.element(i).rgb.mul(S.col.element(i).w).mul(max(l.mul(l).add(z).div(l.add(1)), 0));
};

// Contact-hardening shadow from a small patch of the light.
export const makeShadow = (S, k) => {
  const s = S.shadow[k], map = s.rt.texture;
  return (P, N) => Fn(() => {
    const toL = s.eye.sub(P).toVar(), dist = length(toL).toVar(), L = toL.div(dist);
    const result = float(1).toVar();
    If(dot(N, L).greaterThan(-.12), () => { // faces turned away get nothing from this light anyway
    const bias = float(.0035).add(float(1).sub(saturate(dot(N, L))).mul(.012));
    const cp = s.mat.mul(vec4(P.add(N.mul(bias)), 1)).toVar(), c = cp.xyz.div(cp.w);
    const uv0 = vec2(c.x.mul(.5).add(.5), float(.5).sub(c.y.mul(.5))).toVar();
    const rot = ign(S, k).mul(6.2832).toVar(), ref = dist.sub(bias.mul(1.4)).toVar();
    const jit = ign(S, k + 23).toVar(), vogel = (i, n) => { const a = rot.add(i * 2.39996); return vec2(cos(a), sin(a)).mul(sqrt(jit.add(i).div(n))); }; // the ring radii move every sub-frame too, so penumbrae settle into a gradient, not dots
    const worldToUv = s.texel.div(dist); // uv per world unit at this distance
    let blk = float(0).toVar(), nb = float(0).toVar();
    const search = s.radius.mul(.22).mul(worldToUv).toVar();
    for (let i = 0; i < 4; i++) { const z = texture(map, uv0.add(vogel(i, 4).mul(search))).level(0).r.toVar(), hit = select(z.lessThan(ref), 1, 0); blk.addAssign(z.mul(hit)); nb.addAssign(hit); }
    const avg = blk.div(max(nb, 1)), pen = s.radius.mul(ref.sub(avg)).div(max(avg, .1)).toVar();
    const rad = clamp(select(nb.greaterThan(0), pen, search.div(worldToUv).mul(.4)), .004, s.radius.mul(.3).add(.004)).mul(worldToUv).toVar();
    const lit = float(0).toVar(), n = 5;
    for (let i = 0; i < n; i++) lit.addAssign(smoothstep(-.004, .004, texture(map, uv0.add(vogel(i, n).mul(rad))).level(0).r.sub(ref)));
    const inside = saturate(float(1).sub(smoothstep(.46, .5, max(abs(uv0.x.sub(.5)), abs(uv0.y.sub(.5))))));
    result.assign(mix(float(1), lit.div(n), inside.mul(s.on)));
    });
    return result;
  })();
};
// The same shadow in colour, plus the light that solid glass bends onto this point. For surfaces; glass itself uses makeShadow.
export const makeLight = (S, k) => {
  const s = S.shadow[k], plain = makeShadow(S, k);
  return (P, N) => Fn(() => {
    const out = vec3(plain(P, N)).toVar();
    If(s.glass.greaterThan(.5), () => {
      const c = s.mat.mul(vec4(P, 1)).toVar(), uv = vec2(c.x.div(c.w).mul(.5).add(.5), float(.5).sub(c.y.div(c.w).mul(.5))).toVar(), ref = length(s.eye.sub(P)).sub(.01), sum = vec3(0).toVar(), n = 4;
      const inside = select(max(abs(uv.x.sub(.5)), abs(uv.y.sub(.5))).lessThan(.497), 1, 0);
      for (let i = 0; i < n; i++) { const a = ign(S, k + 41).mul(6.2832).add(i * 2.39996), t = texture(s.bent.texture, uv.add(vec2(cos(a), sin(a)).mul(Math.sqrt((i + .5) / n) * .0016))).level(0).toVar(); sum.addAssign(t.rgb.add(select(t.a.lessThan(ref), 0, 1))); }
      out.mulAssign(mix(vec3(1), sum.div(n), inside));
    });
    return out;
  })();
};
export const flagTerm = (S, P) => smoothstep(S.flagSoft.negate(), S.flagSoft, dot(P, S.flag.xyz).sub(S.flag.w));
