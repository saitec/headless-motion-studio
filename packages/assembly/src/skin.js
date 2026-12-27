// Every outer panel, as an outline on one of the two surfaces.
import { panel, mirror, ring, top, sx, arc, railY, railZ, beltY, SMAX, AXLE, WR, ARCH, NOSE, TAIL } from './surf.js';
const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
const xsOf = (pts) => pts.map(([x, y, r]) => [sx(x), y, r]);
// arch as seen from the side, in ring coordinates
const archPts = (cx, a0, a1) => arc(cx, WR, ARCH, a0, a1, 40).map(([x, y]) => [sx(x), y]);
const railLine = (a, b, d, n = 40) => range(a, b, n).map((x) => [sx(x), railY(x) - d]);

export function skin() {
  const P = {}, both = (name, pts, S, o, extra) => { const p = panel(pts, S, o); P[name + 'R'] = { ...p, ...extra }; P[name + 'L'] = { out: mirror(p.out), inn: mirror(p.inn), ...extra }; }, one = (name, pts, S, o, extra) => { P[name] = { ...panel(pts, S, o), ...extra }; };
  const SILL = .3, FC = 1.05; // sill top; front door cut at its widest
  // front door cut: from the A pillar foot, forward, then back under. rear cut leans back towards the top
  const fcut = [[.955, .885, .03], [1.0, .74, .1], [FC - .05, .62, .1], [.915, SILL, .02]], rcut = [[-.36, SILL, .02], [-.5, .955]];
  both('fender', [...xsOf([[.955, .885]]), ...railLine(.985, 1.93, .002, 40), ...xsOf([[1.93, .47, .02], [1.8, .3]]), ...archPts(AXLE, 0, 180).filter(([, y]) => y > .3), ...xsOf([[.915, SILL], [FC - .05, .62, .1], [1.0, .74, .1]])], ring);
  both('door', [...xsOf([...rcut, [-.2, .945], [.2, .932], [.6, .915], [.955, .885], [1.0, .74, .1], [FC - .05, .62, .1], [.915, SILL, .02]])], ring, { th: .02 });
  both('doorGlass', [...xsOf([[-.505, .965, .02], [-.6, 1.25, .03]]), ...railLine(-.53, .88, .03, 40).filter((_, i) => i), ...xsOf([[.945, .9, .02], [.6, .925], [.2, .942], [-.2, .955]])], ring, { th: .005, lift: -.004, r: .002 });
  both('quarterGlass', [...xsOf([[-.53, .97, .02], [-.625, 1.25, .03]]), ...railLine(-.7, -1.2, .03, 20), ...xsOf([[-1.24, 1.1, .02], [-.9, 1.01, .05]])], ring, { th: .005, lift: -.004, r: .002 });
  both('quarter', [...xsOf([[-.36, SILL, .02], [-.5, .955], [-.51, .965], [-.9, 1.0], [-1.25, 1.09]]), ...railLine(-1.29, -2.0, .002, 30), [sx(-2.0) + .1, .92], [sx(-2.0) + .1, .5, .01], ...xsOf([[-1.95, .47]]), ...archPts(-AXLE, 180, 0).filter(([, y]) => y > SILL)], ring);
  both('sill', [...xsOf([[.92, SILL, .01], [-.94, SILL, .01], [-.93, .165, .02], [.93, .165, .02]])], ring, { th: .02 });
  const f = sx(1.93), t = 2 * SMAX - 2 * sx(-2.0) - .2, ts = SMAX - t / 2;
  one('nose', [[-f, .47, .01], ...range(-f + .001, f - .001, 60).map((s) => [s, .612]).map(([s]) => [s, .612 + .02 * (Math.abs(s) / f) ** 2]), [f, .47, .01], [f - .02, .335, .01], [-f + .02, .335, .01]], ring, { grid: .022 });
  one('lightbar', [[-f + .01, .635 + .0, .004], ...range(-f + .05, f - .05, 50).map((s) => [s, .634]), [f - .01, .634, .004], [f - .02, .614, .004], ...range(f - .05, -f + .05, 50).map((s) => [s, .612]), [-f + .02, .614, .004]], ring, { th: .02, lift: -.006, gap: .001, r: .002, grid: .012 });
  one('chin', [[-sx(1.8), .32, .02], [sx(1.8), .32, .02], [sx(1.8), .17, .03], [-sx(1.8), .17, .03]], ring, { th: .02 });
  one('tail', [[ts, .845, .006], [ts + t, .845, .006], [ts + t, .47, .01], [ts, .47, .01]], ring);
  one('tailbar', [[ts - .02, .9, .01], [ts + t + .02, .9, .01], [ts + t + .02, .852, .01], [ts - .02, .852, .01]], ring, { th: .02, lift: -.008, gap: .001, r: .002, grid: .016 });
  one('taillight', [[ts, .872, .003], [ts + t, .872, .003], [ts + t, .858, .003], [ts, .858, .003]], ring, { th: .01, lift: -.004, gap: .001, r: .002, grid: .012 });
  const rb = SMAX - sx(-1.8); one('bumper', [[SMAX - rb, .455, .02], [SMAX + rb, .455, .02], [SMAX + rb, .2, .04], [SMAX - rb, .2, .04]], ring, { th: .02, lift: .004 });
  // top panels in x, z
  const side = (a, b, d, n = 50) => range(a, b, n).map((x) => [x, railZ(x)[0] - d]), flip = (l) => l.map(([x, z, r]) => [x, -z, r]).reverse(), sym = (l) => [...l, ...flip(l)];
  const base = range(0, 1, 14).map((k) => [1.16 - .16 * k * k, k * (railZ(1.0)[0] - .045)]), head = range(0, 1, 14).map((k) => [.3 - .07 * k * k, k * (railZ(.23)[0] - .06)]);
  one('windscreen', sym([...base, ...side(.98, .24, .05), ...head.slice().reverse()]), top, { th: .006, lift: -.003, r: .002 });
  one('hood', sym([[NOSE - .012, .0], ...side(NOSE - .016, 1.03, .004, 90), ...range(1, 0, 14).map((k) => [1.185 - .155 * k * k, k * (railZ(1.03)[0] - .004)])]), top, { grid: .03 });
  one('roof', sym([...head.map(([x, z]) => [x - .004, z]), ...side(.21, -.72, .05), ...range(1, 0, 10).map((k) => [-.74 + .015 * k * k, k * (railZ(-.72)[0] - .05)])]), top);
  both('cant', [...side(.98, -.72, .004), ...side(-.72, .98, .047)], top, { grid: .02 });
  one('deck', sym([...range(0, 1, 10).map((k) => [-.744 + .015 * k * k, k * (railZ(-.73)[0] - .004)]), ...side(-.735, TAIL + .03, .003, 80), [TAIL + .01, 0]]), top, { grid: .03 });
  return P;
}
