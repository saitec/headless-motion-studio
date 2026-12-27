// Shapes the car reuses, on top of the lightbox modelling kit.
import * as THREE from 'three';
import { solid, lathe, tube, circle, roundRect, poly, merge, at, pill, screw } from '../../lightbox/src/engine/kit.js';
import { V, WR } from './surf.js';
export { solid, lathe, tube, circle, roundRect, poly, merge, at, pill };
const { PI, cos, sin, max } = Math, TAU = PI * 2;
export const cyl = (r, h, b = .003, seg = 40) => at(solid(circle(r, seg), { h, bevel: b, back: b }), 0, 0, -h / 2);
export const box = (x, y, z, b = .004, r = .01) => at(solid(roundRect(x, y, max(r, b * 2.5), 0, 0, 5), { h: z, bevel: b, back: b, seg: 3 }), 0, 0, -z / 2);
// An open casting: a thin floor, a wall round it and a lattice of ribs. Faces +z.
export function ribs(w, h, d, nx = 4, ny = 3, { t = .006, diag = true, r = .02 } = {}) {
  const l = [solid(roundRect(w, h, r, 0, 0, 5), { h: t, bevel: .002, back: .002, seg: 2 }), solid(roundRect(w, h, r, 0, 0, 5), { h: d, bevel: .0014, back: .001, seg: 2, holes: [roundRect(w - t * 2.8, h - t * 2.8, r * .7, 0, 0, 5)], holeBevel: .001, floor: false })], bar = (x, y, a, len, k = .8) => l.push(at(solid(roundRect(len, t * .8, t * .39, 0, 0, 2), { h: d * k, bevel: .0008, seg: 1, floor: false }), x, y, 0, 0, 0, a));
  for (let i = 1; i < nx; i++) bar(-w / 2 + w * i / nx, 0, PI / 2, h - t * 2); for (let j = 1; j < ny; j++) bar(0, -h / 2 + h * j / ny, 0, w - t * 2);
  if (diag) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = Math.atan2(h / ny, w / nx) * ((i + j) % 2 ? 1 : -1); bar(-w / 2 + w * (i + .5) / nx, -h / 2 + h * (j + .5) / ny, a, Math.hypot(w / nx, h / ny) * .94, .62); }
  return merge(l);
}
export const bolt = (r = .007) => merge([at(solid(circle(r * 1.7, 20), { h: r * .35, bevel: r * .1, seg: 2 }), 0, 0, 0), at(solid(Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU; return [r * cos(a), r * sin(a), cos(a), sin(a)]; }), { h: r * .9, bevel: r * .12, seg: 2 }), 0, 0, r * .3), at(cyl(r * .55, r * 4, r * .1, 12), 0, 0, -r * 2)]);
export const nut = (r = .012) => solid(Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU; return [r * cos(a), r * sin(a), cos(a), sin(a)]; }), { h: r * 1.2, bevel: r * .15, seg: 2, holes: [circle(r * .5, 16)] });
export function spring(r, h, turns, w = .007) { const n = turns * 18; return tube(Array.from({ length: n + 1 }, (_, i) => { const a = i / 18 * TAU, k = i / n; return [r * cos(a), r * sin(a), h * (k + .03 * sin(k * TAU))]; }), w, { seg: n, sides: 10 }); }
export const arm = (a, b, r = .014, flat = 1) => tube([a, a.map((v, i) => v + (b[i] - v) * .33), a.map((v, i) => v + (b[i] - v) * .66), b], (t) => r * (1 + .35 * Math.abs(2 * t - 1) ** 6), { seg: 12, sides: 12, squash: flat });
export const bush = (p, r = .02, w = .04, rot = [PI / 2, 0, 0]) => at(cyl(r, w, .003, 22), ...p, ...rot);

export const wheel = () => {
  const w = .1, g = (z, d = .007) => [[WR, z - .006, .002], [WR - d, z - .004, .001], [WR - d, z + .004, .001], [WR, z + .006, .002]];
  const tyre = lathe([[.262, -.088, .003], [.268, -w, .01], [.318, -w - .012, .03], [.35, -.093, .02], [WR - .004, -.074, .012], ...g(-.045), ...g(-.015), ...g(.015), ...g(.045), [WR - .004, .074, .012], [.35, .093, .02], [.318, w + .012, .03], [.268, w, .01], [.262, .088, .003], [.285, .07, .01], [.346, .07, .01], [.346, -.07, .01], [.285, -.07, .01], [.262, -.088]], { seg: 144, bevelSeg: 3 });
  const barrel = lathe([[.25, -.092, .002], [.268, -.096, .004], [.27, -.088, .003], [.245, -.07, .01], [.24, .05, .01], [.262, .082, .004], [.27, .09, .003], [.266, .097, .003], [.24, .085, .006], [.232, .05, .01], [.236, -.07, .01], [.25, -.092]], { seg: 96, bevelSeg: 3 });
  const sp = []; for (let i = 0; i < 5; i++) for (const k of [-1, 1]) sp.push(at(solid(poly([[.045, -.013, .004], [.15, -.009, .01], [.242, -.016, .004], [.242, .016, .004], [.15, .009, .01], [.045, .013, .004]]), { h: .028, bevel: .003, back: .002, seg: 2 }), 0, 0, .035, 0, 0, i / 5 * TAU + k * .16)); sp.push(at(lathe([[.075, 0, .003], [.075, .03, .006], [.03, .04, .004], [.03, .02]], { seg: 48 }), 0, 0, .03));
  const cover = lathe([[.316, -.004, .001], [.318, .004, .003], [.306, .012, .004], [.226, .024, .008], [.214, .017, .006], [.05, .014, .01], [.03, .006, .006], [.013, .004, .003], [.011, .008, .002], [0.0005, .009]], { seg: 128, bevelSeg: 4 });
  const disc = merge([lathe([[.075, .0, .002], [.165, 0, .002], [.165, .024, .002], [.075, .024, .002], [.075, .0]].map(([r, z, f]) => [r, z, f]), { seg: 96, bevelSeg: 2 }), lathe([[.078, 0, .002], [.078, .045, .004], [.035, .046, .003], [.035, 0]], { seg: 48 })]);
  const cal = merge([at(solid(poly([[-.06, .115, .01], [.06, .115, .01], [.075, .185, .02], [-.075, .185, .02]]), { h: .085, bevel: .006, back: .005 }), 0, 0, -.03), at(cyl(.024, .1, .004, 26), 0, .145, .012), at(box(.05, .06, .05, .004), 0, .14, -.055)]);
  const knuckle = merge([at(cyl(.045, .07, .005, 36), 0, 0, -.02), at(solid(poly([[-.05, -.13, .02], [.05, -.13, .02], [.035, 0, .02], [.045, .2, .02], [-.02, .24, .015], [-.055, .02, .03]]), { h: .028, bevel: .005, back: .004 }), 0, 0, -.055), at(ribs(.07, .1, .02, 2, 2), .0, .08, -.056, 0, PI, 0)]);
  return { tyre, barrel, spokes: merge(sp), cover, disc, cal, knuckle };
};
export const seat = () => { // cushion and back as stacked soft pads; faces +x, sits on y = 0
  const pad = (w, l, t, x, y, z, a, b = .02) => at(solid(roundRect(l, w, .045, 0, 0, 8), { h: t, bevel: b, back: b * .8, seg: 7 }).rotateX(-PI / 2), x, y, z, 0, 0, a), c = [], i = [], s = [];
  const W = .5, back = 1.92; // back recline
  for (let k = 0; k < 3; k++) i.push(pad(W - .15, .15, .062, -.14 + k * .152, .075 + k * .012, 0, .09, .022)); for (const z of [-1, 1]) c.push(pad(.085, .5, .085, .01, .08, z * (W / 2 - .038), .08, .032)); c.push(pad(W - .02, .52, .085, 0, .0, 0, .08, .03));
  const bx = -.235, by = .11, up = (d, off = 0) => [bx + cos(back) * d + sin(back) * off, by + sin(back) * d - cos(back) * off];
  for (let k = 0; k < 4; k++) { const [x, y] = up(.1 + k * .142, .035); i.push(pad(W - .16 - k * .012, .14, .05, x, y, 0, back - PI, .02).clone()); }
  for (const z of [-1, 1]) { const [x, y] = up(.3, .035); c.push(pad(.08, .6, .085, x, y, z * (W / 2 - .042), back - PI, .03)); } { const [x, y] = up(.31, -.045); c.push(pad(W - .02, .66, .085, x, y, 0, back - PI, .03)); }
  { const [x, y] = up(.755, .0); c.push(pad(.27, .17, .1, x, y, 0, back - PI, .038)); for (const z of [-.05, .05]) { const [a, b] = up(.62, .01), [e, f] = up(.74, .02); s.push(tube([[a, b, z], [(a + e) / 2, (b + f) / 2, z], [e, f, z]], .006, { seg: 6, sides: 10 })); } }
  return { shell: merge(c), insert: merge(i), posts: merge(s) };
};
