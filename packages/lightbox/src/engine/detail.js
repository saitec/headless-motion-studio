// What a surface is made of and what has happened to it. Every effect here is off until a material asks for it.
// Each function takes `c`, the surface under construction, and changes its colour, roughness, normal and so on in place.
// Ideas and several constants come from glsl-studies by Gokay Aydogan (MIT, see THIRD-PARTY.md), rebuilt for area lights and sub-frame averaging.
import { Fn, attribute, Discard, float, vec2, vec3, vec4, dot, cross, normalize, max, min, mix, pow, abs, smoothstep, length, sqrt, exp, select, clamp, saturate, texture, floor, fract, sin, cos, sign, dFdx, dFdy, step, uv, fwidth } from 'three/tsl';
import * as THREE from 'three/webgpu';
import { ign } from './studio.js';
import { film, blackbody, absorb } from './optics.js';

const rgb = (c) => { const k = new THREE.Color().set(c); return vec3(k.r, k.g, k.b); };
// Hash without sine (Dave Hoskins, MIT)
export const hash3 = (p) => { const q = fract(p.mul(vec3(.1031, .103, .0973))).toVar(); q.addAssign(dot(q, q.yxz.add(33.33))); return fract(q.xxy.add(q.yxx).mul(q.zyx)); };
const hash1 = (p) => { const q = fract(p.mul(.1031)).toVar(); q.addAssign(dot(q, q.zyx.add(31.32))); return fract(q.x.add(q.y).mul(q.z)); };
// Smooth solid noise. xyz is the exact slope, w the value from 0 to 1. Solid, so a vein runs over an edge without a seam.
export const noise = Fn(([p]) => {
  const i = floor(p).toVar(), f = p.sub(i).toVar(), u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar(), du = f.mul(f).mul(30).mul(f.mul(f.sub(2)).add(1)).toVar();
  const h = (x, y, z) => hash1(i.add(vec3(x, y, z))).toVar(), a = h(0, 0, 0), b = h(1, 0, 0), c = h(0, 1, 0), d = h(1, 1, 0), e = h(0, 0, 1), g = h(1, 0, 1), k = h(0, 1, 1), l = h(1, 1, 1);
  const x1 = b.sub(a), y1 = c.sub(a), z1 = e.sub(a), xy = a.sub(b).sub(c).add(d), yz = a.sub(c).sub(e).add(k), zx = a.sub(b).sub(e).add(g), xyz = b.add(c).add(e).add(l).sub(a).sub(d).sub(g).sub(k);
  return vec4(du.mul(vec3(x1.add(xy.mul(u.y)).add(zx.mul(u.z)).add(xyz.mul(u.y).mul(u.z)), y1.add(yz.mul(u.z)).add(xy.mul(u.x)).add(xyz.mul(u.z).mul(u.x)), z1.add(zx.mul(u.x)).add(yz.mul(u.y)).add(xyz.mul(u.x).mul(u.y)))),
    a.add(x1.mul(u.x)).add(y1.mul(u.y)).add(z1.mul(u.z)).add(xy.mul(u.x).mul(u.y)).add(yz.mul(u.y).mul(u.z)).add(zx.mul(u.z).mul(u.x)).add(xyz.mul(u.x).mul(u.y).mul(u.z)));
}).setLayout({ name: 'solidNoise', type: 'vec4', inputs: [{ name: 'p', type: 'vec3' }] });
// Octaves drop out as they get smaller than a pixel, towards their average, so nothing shimmers.
const cloud = (p, px, oct = 4) => { let s = float(0), a = .5, k = 1, t = 0; for (let i = 0; i < oct; i++) { s = s.add(mix(noise(p.mul(k).add(i * 7.3)).w, .5, smoothstep(.35, 1, px.mul(k))).mul(a)); t += a; a *= .5; k *= 2.03; } return s.div(t).toVar(); };
// Share of a pixel covered by a repeating stripe of width w, exact at any distance.
export const stripes = (x, w, px) => { const I = (v) => floor(v).mul(w).add(min(fract(v), w)), f = max(px, 1e-4); return I(x.add(f.mul(.5))).sub(I(x.sub(f.mul(.5)))).div(f); };
// Height that only exists on screen becomes a tilt of the normal
const emboss = (c, h) => { const x = dFdx(c.P), y = dFdy(c.P), a = cross(y, c.N), b = cross(c.N, x), d = dot(x, a).toVar(); return normalize(c.N.mul(abs(d)).sub(a.mul(dFdx(h)).add(b.mul(dFdy(h))).mul(sign(d)))); };
// Solid position seen `depth` below the surface, bent the way a clear layer bends it
const below = (c, depth, ior = 1.5) => { const v = c.toO(c.V), n = c.nl, t = v.sub(n.mul(dot(v, n))).div(ior), k = sqrt(max(float(1).sub(dot(t, t)), .1)); return c.pl.sub(n.mul(depth)).sub(t.mul(depth.div(k))); };

// ---- what it is made of -----------------------------------------------------------------------
export const FINISH = {
  // Galvanised sheet: every zinc crystal reflects at its own angle
  spangle(c) { const g = c.tri(c.T.cells, c.pl, c.nl, c.s * .5), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 3), id = g.a, a = id.mul(151); c.bump.addAssign(vec3(sin(a), cos(a.mul(1.7)), sin(a.mul(2.3))).mul(.034 * c.g).add(q.slope.mul(.03))); c.albedo.mulAssign(float(.76).add(fract(id.mul(7.31)).mul(.3)).add(q.b.sub(.5).mul(.12))); c.rough.addAssign(fract(id.mul(3.7)).mul(.2).sub(.06)); },
  // Hand hammered: bowls that meet in soft ridges, polished where they stand proud
  hammered(c) { const g = c.tri(c.T.cells, c.pl, c.nl, c.s * .3), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 3.4); c.bump.subAssign(g.slope.mul(.34 * c.g)); c.bump.addAssign(q.slope.mul(.025)); c.rough.addAssign(smoothstep(0, .3, g.b).mul(.09).sub(.05)).toVar(); c.albedo.mulAssign(float(.93).add(g.a.mul(.1))); c.relief = [c.T.cells, c.s * .3, .012]; },
  // Sand cast iron or aluminium: lumps, fine skin and small pits
  cast(c) { const n = noise(c.pl.mul(9 * c.s)), m = noise(c.pl.mul(26 * c.s)), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 2.6), g = c.tri(c.T.cells, c.pl, c.nl, c.s * 1.5), pit = smoothstep(.8, .95, g.a).mul(smoothstep(.1, .8, g.b)).toVar(); c.bump.subAssign(n.xyz.mul(.03).add(m.xyz.mul(.045)).mul(c.g)); c.bump.addAssign(q.slope.mul(.16 * c.g).sub(g.slope.mul(pit).mul(.3))); c.albedo.mulAssign(float(.82).add(q.b.mul(.36)).mul(pit.mul(.55).oneMinus())); c.rough.addAssign(q.b.sub(.5).mul(.2).add(pit.mul(.2))); c.ao.mulAssign(pit.mul(.4).oneMinus()); },
  // Pattern-welded steel: warped layers through the solid, dark ones etched lower and duller
  damascus(c) { const W = noise(c.pl.mul(1.7 * c.s)), w2 = noise(c.pl.mul(4.6 * c.s).add(5)), h = c.pl.y.mul(5).add(c.pl.x.mul(1.2)).add(W.w.mul(9)).add(w2.w.mul(2.6)).mul(c.s * (c.o.layers ?? 1)).toVar(), k = stripes(h, .52, fwidth(h)).toVar(), q = c.tri(c.T.brushed, c.pl, c.nl, c.s * .8); c.albedo.mulAssign(mix(vec3(.2, .185, .165), vec3(1.02), k).mul(float(.9).add(q.b.mul(.2)))); c.rough.addAssign(mix(.3, 0, k)); c.metal.mulAssign(mix(.72, 1, k)); c.N.assign(emboss(c, k.mul(.0016 * c.g))); c.bump.addAssign(q.slope.mul(.05)); },
  // Overlapping polished discs, the finish inside a watch. Each disc hides part of the one before it.
  perlage(c) {
    const q = select(abs(c.nl.z).greaterThan(.6), c.pl.xy, select(abs(c.nl.y).greaterThan(.6), c.pl.xz, c.pl.zy)).mul(c.s * 5).toVar(), best = vec3(0, 0, -1).toVar(), row0 = floor(q.y.div(.76)).toVar(); // xy from the disc centre, z its place in the pile
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const r = row0.add(j), sh = fract(r.mul(.5)), x = floor(q.x.sub(sh)).add(i), d = q.sub(vec2(x.add(sh).add(.5), r.add(.5).mul(.76))).toVar(), z = r.sub(row0).mul(4).add(x.sub(floor(q.x))).add(10).toVar(); best.assign(select(dot(d, d).lessThan(.52).and(z.greaterThan(best.z)), vec3(d, z), best)); }
    const r = length(best.xy).toVar(), ring = texture(c.T.brushed, vec2(best.z.mul(.13), r.mul(.42))).level(0).toVar(), t = vec2(best.y.negate(), best.x).div(max(r, .02)); // brushed in circles
    c.tangent = select(abs(c.nl.z).greaterThan(.6), vec3(t, 0), select(abs(c.nl.y).greaterThan(.6), vec3(t.x, 0, t.y), vec3(0, t.y, t.x)));
    c.albedo.mulAssign(float(.86).add(ring.z.mul(.28)).mul(mix(1, .7, smoothstep(.66, .72, r)))); c.rough.addAssign(ring.w.sub(.5).mul(.12)); c.ao.mulAssign(mix(1, .8, smoothstep(.62, .72, r)));
  },
  stone(c) {
    const k = c.o.stone || 'marble', p = c.pl.mul(c.s).toVar(), px = c.px.mul(c.s), base = vec3(c.albedo).toVar();
    if (k === 'marble') { // veins sit a little below the polish, at a depth picked per sub-frame, so they soften and shift
      const q = below(c, ign(c.S, 41).mul(.05)).mul(c.s).toVar(), w = vec3(cloud(q.mul(1.3), px, 3), cloud(q.mul(1.3).add(9), px, 3), cloud(q.mul(1.3).add(17), px, 3)).sub(.5).mul(1.7).toVar();
      const v = abs(noise(q.mul(1.15).add(w)).w.sub(.5)).toVar(), f = abs(noise(q.mul(3.1).add(w.mul(2.2)).add(4)).w.sub(.5)).toVar(), fog = cloud(q.mul(1.9).add(w), px.mul(1.9), 4);
      const vein = exp(v.mul(-34)).mul(smoothstep(.35, .62, fog)).add(exp(f.mul(-60)).mul(.4)).toVar(); base.mulAssign(mix(vec3(1.03), vec3(.76, .78, .8), smoothstep(.45, .75, fog).mul(.55))); base.assign(mix(base, rgb(c.o.vein || '#5b5f66'), saturate(vein).mul(.72)));
    } else if (k === 'granite') {
      const a = c.tri(c.T.cells, c.pl, c.nl, c.s * .8), b = c.tri(c.T.cells, c.pl.add(.31), c.nl, c.s * 2.1), g = c.tri(c.T.grain, c.pl, c.nl, c.s * 2), t = a.a.mul(.72).add(b.a.mul(.28)).toVar(), mica = step(b.a, .14).toVar();
      base.assign(mix(mix(vec3(.3, .3, .31), base, smoothstep(.27, .31, t)), vec3(.74, .7, .64), smoothstep(.6, .64, t))); base.mulAssign(float(.78).add(g.b.mul(.3)).add(b.a.mul(.16))); base.assign(mix(base, vec3(.035, .032, .033), mica)); c.rough.addAssign(mica.mul(.1)); c.bump.addAssign(vec3(sin(b.a.mul(90)), cos(b.a.mul(130)), sin(b.a.mul(170))).mul(.03));
    } else if (k === 'travertine') {
      const w = cloud(p.mul(vec3(1.2, 2, 1.2)), px, 3), y = p.y.mul(5).add(w.mul(3.4)), band = cloud(vec3(p.x.mul(.5), y, p.z.mul(.5)), px.mul(5), 4), hole = smoothstep(.77, .8, noise(vec3(p.x.mul(9), y.mul(5.5), p.z.mul(9))).w.mul(.62).add(noise(vec3(p.x.mul(23), y.mul(9), p.z.mul(23))).w.mul(.22)).add(band.mul(.24))).toVar(), g = c.tri(c.T.grain, c.pl, c.nl, c.s * 2.4);
      base.mulAssign(mix(vec3(.74, .63, .5), vec3(1.1, 1.07, 1.02), smoothstep(.3, .68, band)).mul(float(.92).add(g.b.mul(.16)))); base.mulAssign(hole.mul(.72).oneMinus()); c.ao.mulAssign(hole.mul(.7).oneMinus()); c.N.assign(emboss(c, hole.mul(-.006))); c.rough.addAssign(hole.mul(.3));
    } else if (k === 'terrazzo') {
      const a = c.tri(c.T.cells, c.pl, c.nl, c.s * .36), b = c.tri(c.T.cells, c.pl.add(.47), c.nl, c.s * 1.1), big = smoothstep(.42, .46, a.a).mul(smoothstep(.12, .2, a.b)), small = smoothstep(.62, .66, b.a).mul(smoothstep(.14, .24, b.b)), tone = (t) => mix(mix(vec3(.78, .74, .66), vec3(.42, .16, .09), step(.5, t)), mix(vec3(.12, .15, .14), vec3(.86, .84, .8), step(.86, t)), step(.68, t));
      base.assign(mix(mix(base, tone(b.a.sub(.6).mul(2.5)), small), tone(a.a.sub(.42).mul(1.72)), big)); base.mulAssign(float(.9).add(c.tri(c.T.grain, c.pl, c.nl, c.s * 2.2).b.mul(.2)));
    } else { // concrete: grit at several sizes, clouds, air holes
      const g = c.tri(c.T.grain, c.pl, c.nl, c.s * 2.6), h = c.tri(c.T.grain, c.pl.add(.4), c.nl, c.s * .9), a = c.tri(c.T.cells, c.pl, c.nl, c.s * 1.1), pit = smoothstep(.9, .93, a.a).mul(smoothstep(.35, .95, a.b)).toVar(), m = cloud(p.mul(1.5), px, 4);
      base.mulAssign(float(.72).add(m.mul(.5)).add(g.b.sub(.5).mul(.3)).add(h.b.sub(.5).mul(.16))); base.mulAssign(pit.mul(.6).oneMinus()); c.ao.mulAssign(pit.mul(.55).oneMinus()); c.bump.addAssign(g.slope.mul(.16 * c.g).add(h.slope.mul(.05)).sub(a.slope.mul(pit).mul(.6)));
    }
    c.albedo.assign(base);
  },
  // Paper and card: matted fibres at crossing angles, a few darker flecks
  paper(c) { const turn = (p, a) => vec3(p.x.mul(Math.cos(a)).add(p.y.mul(Math.sin(a))), p.y.mul(Math.cos(a)).sub(p.x.mul(Math.sin(a))), p.z), f1 = c.tri(c.T.brushed, turn(c.pl, .5), c.nl, c.s * 2.4), f2 = c.tri(c.T.brushed, turn(c.pl.add(.3), 2.1), c.nl, c.s * 1.9), g = c.tri(c.T.grain, c.pl, c.nl, c.s * 3), fl = c.tri(c.T.wear, c.pl, c.nl, c.s * .9); const m = cloud(c.pl.mul(5 * c.s), c.px.mul(5 * c.s), 3);
    c.albedo.mulAssign(float(1).add(f1.b.add(f2.b).sub(1).mul(.17 * c.g)).add(g.b.sub(.5).mul(.14)).add(m.sub(.5).mul(.16))); c.albedo.mulAssign(fl.b.mul(.35 * c.g).oneMinus()); c.bump.addAssign(f1.slope.add(f2.slope).mul(.09 * c.g).add(g.slope.mul(.1))); c.density = f1.b.add(m).mul(.6).add(.4); },
  // Velvet, suede, plush: the pile leans in patches, and only its edge catches light
  pile(c) { const n = noise(c.pl.mul(2.3 * c.s)), m = noise(c.pl.mul(6.1 * c.s).add(3)), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 3); c.bump.addAssign(n.xyz.mul(.13).add(m.xyz.mul(.05)).mul(c.g).add(q.slope.mul(.18 * c.g))); c.albedo.mulAssign(float(.7).add(q.b.mul(.6))); c.ao.mulAssign(float(.75).add(q.b.mul(.35)).min(1)); },
  // Cork, foam, sponge: cells with walls
  cells(c) { const w = c.o.cell || {}, g = c.tri(c.T.cells, c.pl, c.nl, c.s * (w.size ?? .7)), h = c.tri(c.T.cells, c.pl.add(.23), c.nl, c.s * (w.size ?? .7) * 2.3), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 3), wall = smoothstep(.02, .3, g.b); c.bump.addAssign(g.slope.mul((w.open ? -.5 : .24) * c.g).add(h.slope.mul((w.open ? -.22 : .1) * c.g)).add(q.slope.mul(.07)));
    c.albedo.mulAssign(float(1).add(g.a.sub(.5).mul(w.vary ?? .5)).add(h.a.sub(.5).mul((w.vary ?? .5) * .5)).mul(mix(w.open ? 1.12 : .5, 1, wall))); const deep = w.open ? smoothstep(.1, .9, g.b).mul(.45) : wall.oneMinus().mul(.35); c.ao.mulAssign(deep.oneMinus()); },
  // Hair, drawn as many thin slices. Goes on geometry from kit.shells(); use kit.fur().
  fur(c) {
    const H = c.o.hair || {}, k = attribute('bake', 'vec4').w, r = attribute('root', 'vec3'), n = abs(c.nl), q = select(n.x.greaterThan(max(n.y, n.z)), r.zy, select(n.y.greaterThan(n.z), r.xz, r.xy)).mul(H.density ?? 46).toVar();
    const clump = noise(r.mul(6)), g = q.add(clump.xy.mul(k).mul(.55)).toVar(), id = floor(g).toVar(), h = hash3(vec3(id, 7)).toVar(), d = length(fract(g).sub(.5).sub(h.xy.sub(.5).mul(.6))), tall = float(.55).add(h.z.mul(.45));
    Discard(k.greaterThan(tall).or(d.greaterThan(mix(.42, .08, k.div(tall))))); const deep = smoothstep(0, .85, k);
    c.albedo.mulAssign(float(.7).add(h.x.mul(.5)).add(clump.w.sub(.5).mul(.3))); c.albedo.assign(mix(c.albedo.mul(.4), H.tip ? rgb(H.tip) : c.albedo.mul(1.25), deep)); c.ao.mulAssign(mix(.18, 1, deep)); c.tangent = attribute('lay', 'vec3'); c.lean = h.y.sub(.5).mul(.3); c.fibreK = deep; c.rough.assign(.8);
  },
  // Burnt wood, clinker, cooling lava: plates with cracks, and heat inside them if there is any
  crackle(c) { const g = c.tri(c.T.cracks, c.pl, c.nl, c.s * .42), n = cloud(c.pl.mul(3.2 * c.s), c.px.mul(3.2 * c.s), 4), q = c.tri(c.T.grain, c.pl, c.nl, c.s * 2.4), h = c.o.heat || {}; c.bump.addAssign(g.slope.mul(.7 * c.g).add(q.slope.mul(.2 * c.g))); c.albedo.mulAssign(float(.55).add(n.mul(.9)).add(q.b.sub(.5).mul(.5))); c.ao.mulAssign(g.b.mul(.8).oneMinus());
    if (c.o.heat) { const t = saturate(g.b.mul(float(.35).add(smoothstep(.35, .62, n).mul(.9))).add(smoothstep(.5, .72, n).mul(.42))).toVar(); c.emit.addAssign(blackbody(mix(h.cool ?? 640, h.hot ?? 1500, t)).mul(h.gain ?? 26)); c.albedo.mulAssign(t.mul(.6).oneMinus()); } },
};

// ---- what has happened to it ------------------------------------------------------------------
export function ageing(c) {
  const { o, T, S } = c, sm = c.tri(T.smudge, c.pl.add(.17), c.nl, c.s * .55), gr = c.tri(T.grain, c.pl, c.nl, c.s * 2.7), px = c.px;
  const crease = saturate(c.ao0.oneMinus().mul(1.5)).toVar(), up = c.Ng.y;
  const cover = (m, col, r, metal = 0) => { c.albedo.assign(mix(c.albedo, col, m)); c.rough.assign(mix(c.rough, r, m)); c.metal.assign(mix(c.metal, metal, m)); c.coat.mulAssign(m.oneMinus()); };
  if (o.dents) { const g = noise(c.pl.mul(1.9 * c.s).add(2)), k = smoothstep(.62, .85, g.w); c.N.assign(normalize(c.N.add(c.toW(g.xyz.mul(k).mul(.16 * o.dents))))); }
  if (o.chips) { // paint with a thickness: topcoat, a band of primer, bare metal, and a lit lip round every chip
    const q = o.chips === true ? {} : o.chips, n = cloud(c.pl.mul(4.4 * c.s), px.mul(4.4 * c.s), 5), big = noise(c.pl.mul(1.3 * c.s).add(6)).w, e = n.add(big.mul(.3)).add(c.edgeK.mul(.34)).sub(1.08 - .3 * (q.amount ?? .5)).toVar(), aa = max(fwidth(e), .002).toVar(), hit = smoothstep(0, aa.mul(1.5), e).toVar(), bare = smoothstep(0, aa.mul(1.5), e.sub(noise(c.pl.mul(7)).w.mul(.03).add(.008))).toVar();
    c.N.assign(emboss(c, hit.mul(-.006).add(bare.mul(-.004)))); c.albedo.mulAssign(exp(abs(e.add(.006)).mul(-160)).mul(.35).oneMinus()); cover(hit, rgb(q.primer || '#a9a59b'), .7); cover(bare, rgb(q.under || '#8d8f93').mul(gr.b.mul(.4).add(.8)), .34, 1);
  }
  if (o.rust) { // starts at edges, creases and scratches, with an orange front and an older dark middle
    const k = typeof o.rust === 'number' ? o.rust : .5, n = cloud(c.pl.mul(3.1 * c.s), px.mul(3.1 * c.s), 5), e = n.add(crease.mul(.16)).add(c.edgeK.mul(.1)).add(gr.b.sub(.5).mul(.09)).add(cloud(c.pl.mul(17 * c.s).add(6), px.mul(17 * c.s), 3).sub(.5).mul(.13)).sub(.74 - .42 * k).toVar(), m = smoothstep(-.012, .06, e).toVar(), halo = smoothstep(-.13, 0, e).mul(m.oneMinus()).toVar(), old = smoothstep(.03, .2, e.add(gr.b.sub(.5).mul(.12))).toVar();
    const tint = mix(mix(vec3(.34, .115, .03), vec3(.165, .056, .02), old), vec3(.06, .026, .016), smoothstep(.42, .7, cloud(c.pl.mul(9 * c.s).add(3), px.mul(9 * c.s), 4)).mul(old.mul(.7).add(.3))); c.albedo.mulAssign(mix(vec3(1), vec3(.78, .5, .3), halo.mul(.75))); c.rough.addAssign(halo.mul(.16)); cover(m, tint.mul(gr.b.mul(1.3).add(.4)), .86); c.N.assign(normalize(emboss(c, m.mul(.0025)).add(c.toW(gr.slope.mul(.2).add(noise(c.pl.mul(21 * c.s)).xyz.mul(-.05))).mul(m))));
  }
  if (o.patina) { // settles in the recesses, stays off the high spots
    const q = typeof o.patina === 'object' ? o.patina : { amount: o.patina }, n = cloud(c.pl.mul(vec3(3.4, 1.5, 3.4).mul(c.s)), px.mul(3.4 * c.s), 5).toVar(), f = n.add(crease.mul(.55)).sub(c.edgeK.mul(.3)).add(gr.b.sub(.5).mul(.12)).toVar(), m = smoothstep(.8 - .5 * (q.amount ?? .5), .98 - .5 * (q.amount ?? .5), f).toVar(); c.albedo.mulAssign(mix(vec3(1), vec3(.5, .42, .36), smoothstep(-.12, .1, f.sub(.8 - .5 * (q.amount ?? .5))))); cover(m.mul(.94), mix(rgb(q.deep || '#1c5a4e'), rgb(q.color || '#7fb6a2'), smoothstep(.35, .75, n.add(gr.b.sub(.5).mul(.5)))), .84); c.bump2.addAssign(gr.slope.mul(m).mul(.14));
  }
  if (o.grime) { const k = saturate(crease.mul(1.25).add(sm.b.sub(.45).mul(.5)).sub(c.edgeK.mul(.6))).mul(o.grime).toVar(); cover(smoothstep(.12, .7, k).mul(.9), rgb(o.grimeColor || '#1b140e'), .74); }
  if (o.polish) { const k = saturate(c.edgeK.add(sm.b.sub(.4).mul(.7))).mul(c.ao0).mul(o.polish).toVar(); c.rough.mulAssign(mix(1, .38, k)); c.albedo.mulAssign(k.mul(.16).add(1)); }
  if (o.runs) { // what rain leaves: dark tails under every ledge, each with a paler edge where it dried
    const w = c.pl.add(noise(c.pl.mul(2.2)).xyz.mul(.03)), n = noise(vec3(w.x.mul(11), w.y.mul(.9), w.z.mul(11))).w.mul(.7).add(noise(vec3(w.x.mul(27), w.y.mul(1.7), w.z.mul(27))).w.mul(.3)).add(crease.mul(.1)).toVar(), side = up.abs().oneMinus(), m = smoothstep(.55, .72, n).mul(side), lip = smoothstep(.47, .54, n).mul(smoothstep(.62, .55, n)).mul(side);
    c.albedo.mulAssign(mix(vec3(1), rgb(o.runsColor || '#5d4a38').mul(1.4), m.mul(.75 * o.runs))); c.albedo.addAssign(lip.mul(.05 * o.runs)); c.rough.addAssign(m.sub(lip).mul(.12 * o.runs));
  }
  if (o.stains) { // dried water: chalk pushed to the edge of the puddle, with fainter older edges inside
    const n = cloud(c.pl.mul(1.25 * c.s).add(8), px.mul(1.25 * c.s), 4).toVar(), at = (v, w) => exp(abs(n.sub(v)).mul(-w)), ring = max(at(.56, 150), max(at(.585, 260).mul(.35), at(.64, 200).mul(.12))).mul(smoothstep(.3, .6, noise(c.pl.mul(2.4)).w)).mul(gr.b.mul(.8).add(.5)).add(smoothstep(.55, .6, n).mul(.1)), m = saturate(ring.mul(o.stains)).toVar();
    c.albedo.assign(mix(c.albedo, vec3(.72, .69, .62), m.mul(.6))); c.rough.assign(mix(c.rough, .75, m.mul(.8))); c.coatR.addAssign(m.mul(.35)); c.metal.mulAssign(m.mul(.7).oneMinus());
  }
  if (o.craze) { const g = c.tri(T.cracks, c.pl, c.nl, c.s * (o.crazeSize ?? .75)); c.albedo.assign(mix(c.albedo, rgb(o.crazeColor || '#3a2a1c').mul(c.albedo.add(.2)), g.b.mul(o.craze))); }
  if (o.settle) { // dust as a layer that lies on top faces and in corners
    const load = saturate(up).pow(1.5).mul(.9).add(crease.mul(.7)).mul(o.settle), a = exp(load.mul(sm.b.mul(1.2).add(gr.b.mul(1.5)).add(.1)).mul(-1.9)).oneMinus().toVar(); cover(a.mul(.92), rgb(o.settleColor || '#8d8578').mul(gr.b.mul(.3).add(.85)), .93); c.coatR.addAssign(a.mul(.4)); c.N.assign(normalize(mix(c.N, c.Ng, a.mul(.5))));
  }
  if (o.wet) { // water fills the texture, darkens what it soaks and leaves a smooth skin; the damp runs on past the shine
    const k = typeof o.wet === 'number' ? o.wet : 1, n = cloud(c.pl.mul(1.6 * c.s), px, 3).add(crease.mul(.2)).sub(c.edgeK.mul(.1)), damp = k >= 1 ? float(1) : smoothstep(.68 - .4 * k, .76 - .4 * k, n), w = k >= 1 ? float(1) : smoothstep(.74 - .4 * k, .79 - .4 * k, n);
    c.albedo.mulAssign(mix(vec3(1), pow(max(c.albedo, .01), vec3(.45)).mul(.66), damp.mul(c.metal.oneMinus()))); c.rough.assign(mix(c.rough, c.rough.mul(.6), damp)); c.N.assign(normalize(mix(c.N, c.Ng, w.mul(.55)))); c.coat.assign(max(c.coat, w)); c.coatR.assign(mix(c.coatR, .06, w)); c.coatN.assign(normalize(mix(c.coatN, c.N, w.mul(.4)).add(c.Ng.mul(w.mul(1.6)))));
  }
  if (o.dew) { // each drop is a small lens: its own highlight, a dark rim, light gathered at the foot away from the lamp
    const g = c.tri(T.drops, c.pl, c.nl, c.s * (o.dewSize ?? .62)), k = smoothstep(.35, .65, g.a).mul(saturate(o.dew)).toVar(), t = c.toW(g.slope).toVar(), L = normalize(S.pos.element(0).xyz.sub(c.P)), foot = saturate(dot(t, L).negate());
    c.coatN.assign(normalize(mix(c.coatN, normalize(c.Ng.add(t.mul(1.25))), k))); c.coat.assign(mix(c.coat, 1, k)); c.coatR.assign(mix(c.coatR, .035, k)); c.N.assign(normalize(mix(c.N, c.Ng.sub(t.mul(.32)), k))); c.gain.mulAssign(mix(float(1), float(.62).add(foot.mul(foot).mul(2.1)).mul(smoothstep(0, .3, g.b).mul(.6).add(.4)), k)); c.rough.assign(mix(c.rough, max(c.rough.mul(.8), .1), k));
  }
  if (o.prints) { const g = c.tri(T.prints, c.pl.add(.08), c.nl, c.s * .44), k = saturate(g.b.mul(1.1).add(g.a.mul(.22)).mul(o.prints)).toVar(); c.rough.assign(mix(c.rough, max(c.rough, .5), k)); c.coatR.assign(mix(c.coatR, .5, k)); c.albedo.mulAssign(k.mul(.06).oneMinus()); }
}

// ---- layers -----------------------------------------------------------------------------------
// Slow waviness of sheet metal and glass, and the finer orange peel of sprayed lacquer. Both bend long reflections.
export const wavy = (c, k, size = .9) => c.toW(noise(c.pl.mul(size)).xyz.sub(0).mul(.03 * k).add(noise(c.pl.mul(size * 2.7).add(4)).xyz.mul(.008 * k))).negate();
export const peel = (c, k) => { const f = smoothstep(.5, .12, c.px.mul(34)); return c.toW(noise(c.pl.mul(15)).xyz.mul(.012).add(noise(c.pl.mul(34).add(2)).xyz.mul(.011).mul(f))).mul(-k); };
// Metal flakes in paint. One flake per point, with its own tilt; they blur into a wide sheen once they are smaller than a pixel.
export function flakes(c, q) {
  const near = 1 / (q.size ?? .009), two = step(.62, ign(c.S, 43)), k = mix(float(near), float(near * 1.7), two).toVar(), jit = vec3(ign(c.S, 45), ign(c.S, 47), ign(c.S, 49)).sub(.5).mul(.35);
  const cell = floor(c.pl.mul(k).add(jit)).add(two.mul(57)), h = hash3(cell).toVar(), seen = smoothstep(2.2, .5, c.px.mul(k)).toVar(), m = normalize(c.Ng.add(c.toW(h.sub(.5)).mul(2 * (q.tilt ?? .34)).mul(seen))).toVar();
  const R = c.V.negate().sub(m.mul(dot(c.V.negate(), m).mul(2))).toVar(), B = normalize(cross(m, c.V).add(1e-5)).toVar();
  return { R, B, T: cross(B, R).toVar(), w: mix(float((q.tilt ?? .34) * .7), .045, seen).toVar(), on: step(hash1(cell.add(3.1)), q.amount ?? .55).mul(float(.45).add(h.z.mul(1.1))), color: rgb(q.color || '#ffffff') };
}
// Thickness of a film at this point, in nanometres: a base, natural drift, and heat spreading from a spot or along an axis
export function filmDepth(c, q) {
  let d = float(q.nm ?? 120).add(cloud(c.pl.mul(1.7 * (q.scale ?? 1)), c.px, 3).sub(.5).mul(2 * (q.vary ?? 12)));
  if (q.heat) { const H = q.heat, t = H.axis ? c.pl[H.axis].sub(H.from ?? 0).div((H.to ?? 1) - (H.from ?? 0)) : length(c.pl.sub(vec3(...(H.at || [0, 0, 0])))).div(H.radius ?? 1).oneMinus(); d = d.add(saturate(t).pow(H.bend ?? 1).mul(H.nm ?? 100)); }
  return max(d, 0);
}
export { film, absorb, rgb };
// Rough matt surfaces look flatter than Lambert: Oren and Nayar's correction towards one light
export const chalk = (N, V, L, s) => { const A = 1 - .5 * s * s / (s * s + .33), B = .45 * s * s / (s * s + .09), nl = max(dot(N, L), 0), nv = max(dot(N, V), .02), t = dot(normalize(L.sub(N.mul(dot(N, L))).add(1e-5)), normalize(V.sub(N.mul(dot(N, V))).add(1e-5))), sl = sqrt(max(float(1).sub(nl.mul(nl)), 0)), sv = sqrt(max(float(1).sub(nv.mul(nv)), 0)); return float(A).add(max(t, 0).mul(B).mul(sl).mul(sv).div(max(max(nl, nv), .15))); };
// Relief that shades itself: one step towards the key, a new distance every sub-frame
export const selfShade = (c, L) => { const [map, scale, high] = c.relief, l = c.toO(L), up = dot(l, c.nl).toVar(), d = ign(c.S, 51).pow(1.5).mul(.55 / 32 / scale * 2).add(.0004).toVar(), h0 = c.tri(map, c.pl, c.nl, scale).b, h1 = c.tri(map, c.pl.add(l.mul(d)), c.nl, scale).b; return smoothstep(-.3, .3, up.mul(d).sub(h1.sub(h0).mul(high)).div(d)); };
