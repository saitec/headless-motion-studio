// Modelling kit. Everything is a loft: a closed 2D outline swept through a bevelled profile, with
// exact analytic normals. Real objects never have razor edges, and those small fillets catch the light.
// Local convention: parts are drawn in XY and face +Z.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { PI, cos, sin, hypot, sign, abs, max, min, round } = Math, TAU = PI * 2;

// ---- outlines: arrays of [x, y, nx, ny], counter-clockwise, normals outward --------------------
export const circle = (r, seg = 96, x = 0, y = 0) => Array.from({ length: seg }, (_, i) => { const a = i / seg * TAU; return [x + r * cos(a), y + r * sin(a), cos(a), sin(a)]; });
export function roundRect(w, h, r, x = 0, y = 0, seg = 14) {
  r = min(r, w / 2 - 1e-4, h / 2 - 1e-4); const o = [], cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]];
  // superelliptic corner: curvature ramps in, like tooled aluminium
  for (const [cx, cy, q] of cs) for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * PI / 2; o.push([x + cx + r * cos(a), y + cy + r * sin(a), cos(a), sin(a)]); }
  return o;
}
export const pill = (w, h, x = 0, y = 0, seg = 18) => roundRect(w, h, min(w, h) / 2, x, y, seg);
// closed polygon with optional fillet radius per point: [[x,y,r],...] counter-clockwise
export function poly(pts, seg = 6) {
  const o = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[(i + n - 1) % n], c = pts[i], q = pts[(i + 1) % n], a = [c[0] - p[0], c[1] - p[1]], b = [q[0] - c[0], q[1] - c[1]], la = hypot(...a), lb = hypot(...b);
    a[0] /= la; a[1] /= la; b[0] /= lb; b[1] /= lb; const na = [a[1], -a[0]], nb = [b[1], -b[0]], turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]);
    let r = c[2] || 0; if (abs(turn) < 1e-3) { o.push([c[0], c[1], ...na]); continue; }
    const tl = min(abs(Math.tan(turn / 2)) * r, la * .499, lb * .499); r = tl / abs(Math.tan(turn / 2));
    if (r < 1e-5) { o.push([c[0], c[1], ...na], [c[0], c[1], ...nb]); continue; }
    const s = sign(turn), cx = c[0] - a[0] * tl - na[0] * r * s, cy = c[1] - a[1] * tl - na[1] * r * s, a0 = Math.atan2(na[1], na[0]), k = max(2, round(seg * abs(turn) / (PI / 2)));
    for (let j = 0; j <= k; j++) { const t = a0 + turn * j / k; o.push([cx + cos(t) * r * s, cy + sin(t) * r * s, cos(t), sin(t)]); }
  }
  return o;
}
// fluted rim: n scallops of given depth. sharp > 1 narrows the grooves.
export function flutes(r, n, depth, { per = 8, sharp = 1.6, diamond = false } = {}) {
  const N = n * per, f = (a) => { const t = (a * n / TAU) % 1, v = .5 + .5 * cos(t * TAU); return r - depth * (diamond ? 1 - abs(2 * t - 1) : v ** sharp); };
  return Array.from({ length: N }, (_, i) => { const a = i / N * TAU, e = 1e-4, R = f(a), d = (f(a + e) - f(a - e + TAU)) / (2 * e), l = hypot(R, d); return [R * cos(a), R * sin(a), (cos(a) * R + sin(a) * d) / l, (sin(a) * R - cos(a) * d) / l]; });
}
const flip = (o) => o.slice().reverse().map(([x, y, a, b]) => [x, y, -a, -b]);

// ---- profile: open polyline [offset, z, fillet, shade] -> dense rings with normals ----------------
export function profile(pts, seg = 5) {
  const o = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const c = pts[i], p = pts[i - 1], q = pts[i + 1], ao = c[3] ?? 1;
    const dir = (u, v) => { const l = hypot(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l, l]; };
    if (!p) { const b = dir(c, q); o.push([c[0], c[1], b[1], -b[0], ao, 0]); continue; }
    const a = dir(p, c), na = [a[1], -a[0]]; if (!q) { o.push([c[0], c[1], ...na, ao, 0]); continue; }
    const b = dir(c, q), nb = [b[1], -b[0]], turn = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); let r = c[2] || 0;
    if (abs(turn) < 1e-3) { o.push([c[0], c[1], ...na, ao, 0]); continue; }
    const tl = min(abs(Math.tan(turn / 2)) * r, a[2] * .49, b[2] * .49); r = tl / abs(Math.tan(turn / 2)); const convex = turn > 0 ? 1 : 0;
    if (r < 1e-5) { o.push([c[0], c[1], ...na, ao, 0], [c[0], c[1], ...nb, ao, 0]); continue; }
    const s = sign(turn), P = [c[0] - a[0] * tl, c[1] - a[1] * tl], Q = [c[0] + b[0] * tl, c[1] + b[1] * tl], C = [P[0] - na[0] * r * s, P[1] - na[1] * r * s], a0 = Math.atan2(na[1], na[0]);
    const lead = min(tl * 1.2, a[2] - tl * 1.05); if (lead > 1e-4) o.push([P[0] - a[0] * lead, P[1] - a[1] * lead, ...na, 1 - (1 - ao) * .5, 0]);
    for (let j = 0; j <= seg; j++) { const t = a0 + turn * j / seg, e = sin(PI * j / seg); o.push([C[0] + cos(t) * r * s, C[1] + sin(t) * r * s, cos(t), sin(t), ao, convex * (.35 + .65 * e)]); }
    const tail = min(tl * 1.2, b[2] - tl * 1.05); if (tail > 1e-4) o.push([Q[0] + b[0] * tail, Q[1] + b[1] * tail, ...nb, 1 - (1 - ao) * .5, 0]);
  }
  return o;
}

class Soup {
  constructor() { this.p = []; this.n = []; this.t = []; this.b = []; this.i = []; }
  v(x, y, z, a, b, c, u, v, ao = 1, e = 0) { this.p.push(x, y, z); this.n.push(a, b, c); this.t.push(u, v); this.b.push(ao, e, 0, 0); return this.p.length / 3 - 1; }
  loft(out, prof) { const n = out.length, rows = []; for (const [r, z, nr, nz, ao, e] of prof) rows.push(out.map(([x, y, a, b], k) => this.v(x + a * r, y + b * r, z, a * nr, b * nr, nz, k / n, z, ao, e))); for (let j = 1; j < rows.length; j++) for (let k = 0; k < n; k++) { const m = (k + 1) % n, a = rows[j - 1][k], b = rows[j - 1][m], c = rows[j][k], d = rows[j][m]; this.i.push(a, b, d, a, d, c); } return rows.at(-1); }
  cap(out, r, z, up = 1, holes = [], hr = 0, ao = 1) { // flat face; box-mapped uv 0..1
    const L = out.map(([x, y, a, b]) => new THREE.Vector2(x + a * r, y + b * r)), H = holes.map((h) => h.map(([x, y, a, b]) => new THREE.Vector2(x - a * hr, y - b * hr)));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of L) { x0 = min(x0, q.x); x1 = max(x1, q.x); y0 = min(y0, q.y); y1 = max(y1, q.y); }
    const all = L.concat(...H), base = all.map((q) => this.v(q.x, q.y, z, 0, 0, up, (q.x - x0) / (x1 - x0), (q.y - y0) / (y1 - y0), ao));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(L, H)) up > 0 ? this.i.push(base[a], base[b], base[c]) : this.i.push(base[a], base[c], base[b]);
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('bake', new THREE.Float32BufferAttribute(this.b, 4)); g.setIndex(this.i); return g; }
}
// CCW clean-up: ShapeUtils wants unique points
const uniq = (o) => o.filter((p, i) => { const q = o[(i + 1) % o.length]; return hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });

// A slab: outline raised from z=0 to z=h. bevel = fillet on the front edge, back = on the rear edge,
// Keep the outline's corner radius above 2.4 x bevel, or the cap folds over itself at the corners.
// chamfer = flat 45 degree cut with its own tiny fillets, holes = through-cut outlines, steps = extra profile points.
export function solid(outline, { h = .1, bevel = .01, back = 0, chamfer = 0, holes = [], holeBevel, seg = 5, floor = true, z = 0 } = {}) {
  const s = new Soup(), hb = holeBevel ?? min(bevel, .008), f = min(chamfer * .3, .01);
  const pr = chamfer ? [[back ? -back * 1.6 : 0, 0], ...(back ? [[0, 0, back]] : []), [0, h - chamfer, f], [-chamfer, h, f], [-chamfer - f * 2.5, h]] : [[back ? -back * 1.6 : 0, 0], ...(back ? [[0, 0, back]] : []), [0, h, bevel], [-bevel * 2.4, h]];
  const p = profile(pr, seg); s.loft(outline, p); const inset = p.at(-1)[0]; const hs = holes.map(uniq);
  s.cap(uniq(outline), inset, h, 1, hs, -hb * 2.4); if (floor) s.cap(uniq(outline), p[0][0], 0, -1, hs, 0);
  for (const o of holes) s.loft(flip(o), profile([[0, 0], [0, h, hb], [-hb * 2.4, h]], 3));
  const g = s.geo(); if (z) g.translate(0, 0, z); return g;
}
// Revolve [radius, z, fillet, shade] around Z. Path runs up the outside and then inward.
export function lathe(pts, { seg = 128, bevelSeg = 5, outline } = {}) { const s = new Soup(); s.loft((outline || circle(1, seg)).map(([x, y, a, b]) => outline ? [x, y, a, b] : [0, 0, a, b]), profile(pts, bevelSeg)); return s.geo(); }
// Smooth surface of revolution through [radius, z] points (barrels, bells, gourds). Path runs up the outside, then inward.
export function revolve(pts, { seg = 160, div = 90, ao } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map(([r, z]) => new THREE.Vector3(r, z, 0)), false, 'centripetal'), s = new Soup(), P = c.getSpacedPoints(div);
  s.loft(circle(1, seg).map(([, , a, b]) => [0, 0, a, b]), P.map((p, i) => { const a = P[max(0, i - 1)], b = P[min(div, i + 1)], l = hypot(b.x - a.x, b.y - a.y) || 1; return [max(p.x, 1e-4), p.y, (b.y - a.y) / l, -(b.x - a.x) / l, ao ? ao(i / div) : 1, 0]; })); return s.geo();
}
// Twisted cord bent into a ring of radius R around Z.
export function rope(R, r = .05, { strands = 3, turns = 24, sides = 10, per = 9 } = {}) {
  const l = []; for (let k = 0; k < strands; k++) { const n = turns * per; l.push(tube(Array.from({ length: n }, (_, i) => { const a = i / n * TAU, f = turns * a + k / strands * TAU, q = R + r * .52 * cos(f); return [q * cos(a), q * sin(a), r * .52 * sin(f)]; }), r * .54, { closed: true, seg: n * 2, sides, caps: false })); } return merge(l);
}
// Same, but the outline already has size (knurled rims): offsets are relative to it.
export function rim(outline, pts, bevelSeg = 4) { const s = new Soup(); s.loft(outline, profile(pts, bevelSeg)); return s.geo(); }
// Wall and floor of a pocket cut into a face at z=0, going down `d`.
export function pocket(outline, { d = .05, lip = .006, r = .01, ao = .45, floor = true } = {}) {
  const s = new Soup(); s.loft(flip(outline), profile([[r * 2.4, -d, 0, ao + .15], [0, -d, r, ao], [0, 0, lip], [-lip * 2.4, 0]], 4));
  if (floor) s.cap(uniq(outline), -r * 2.4, -d, 1, [], 0, ao + .25); return s.geo();
}
// Round tube along a curve. Give pts as [[x,y,z],...]; closed optional; r may be a function of t.
export function tube(pts, r = .03, { seg = 120, sides = 20, closed = false, caps = true, tension = .5, squash = 1 } = {}) {
  const c = pts.getPointAt ? pts : new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', tension), s = new Soup(), F = c.computeFrenetFrames(seg, closed), R = typeof r === 'function' ? r : () => r, len = c.getLength(), rows = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, P = c.getPointAt(t), n = F.normals[i], b = F.binormals[i], rr = R(t); rows.push(Array.from({ length: sides + 1 }, (_, k) => { const a = k / sides * TAU, x = cos(a), y = sin(a) * squash, N = n.clone().multiplyScalar(x / 1).addScaledVector(b, sin(a) / max(squash, .05)).normalize(), v = P.clone().addScaledVector(n, x * rr).addScaledVector(b, y * rr); return s.v(v.x, v.y, v.z, N.x, N.y, N.z, k / sides * TAU * rr, t * len); })); }
  for (let i = 1; i <= seg; i++) for (let k = 0; k < sides; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], d = rows[i][k], e = rows[i][k + 1]; s.i.push(a, b, e, a, e, d); }
  if (caps && !closed) for (const e of [0, 1]) { const P = c.getPointAt(e), T = c.getTangentAt(e).multiplyScalar(e ? 1 : -1), m = s.v(P.x, P.y, P.z, T.x, T.y, T.z, 0, 0), row = rows[e ? seg : 0].map((q) => s.v(s.p[q * 3], s.p[q * 3 + 1], s.p[q * 3 + 2], T.x, T.y, T.z, 0, 0)); for (let k = 0; k < sides; k++) e ? s.i.push(m, row[k], row[k + 1]) : s.i.push(m, row[k + 1], row[k]); }
  return s.geo();
}
// Flat webbing along a path. `across` gives the width direction at t.
export function ribbon(pts, width, thick, { seg = 160, closed = false, across = () => [1, 0, 0], tension = .5, taper = () => 1 } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'catmullrom', tension), s = new Soup(), len = c.getLength(), w = width / 2, t = thick / 2, sec = roundRect(width, thick, t * .96, 0, 0, 5), rows = [];
  const per = []; let acc = 0; sec.forEach((p, i) => { if (i) acc += hypot(p[0] - sec[i - 1][0], p[1] - sec[i - 1][1]); per.push(acc); });
  for (let i = 0; i <= seg; i++) { const k = i / seg, P = c.getPointAt(k), T = c.getTangentAt(k), A = new THREE.Vector3(...across(k)); A.addScaledVector(T, -A.dot(T)).normalize(); const B = new THREE.Vector3().crossVectors(T, A); rows.push([...sec, sec[0]].map(([x, y, a, b], j) => { const v = P.clone().addScaledVector(A, x * taper(k)).addScaledVector(B, y), N = A.clone().multiplyScalar(a).addScaledVector(B, b); return s.v(v.x, v.y, v.z, N.x, N.y, N.z, x, k * len, .7 + .3 * Math.sqrt(max(0, 1 - (x / w) ** 8))); })); }
  for (let i = 1; i <= seg; i++) for (let k = 0; k < sec.length; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], d = rows[i][k], e = rows[i][k + 1]; s.i.push(a, b, e, a, e, d); }
  return s.geo();
}
// A stone cut by planes [nx, ny, nz, distance]. The planes travel with the shape, so M.make({ glass, facets }) can bounce light between them.
export function cut(planes) {
  const N = planes.map(([x, y, z, d]) => { const l = hypot(x, y, z); return [x / l, y / l, z / l, d / l]; }), s = new Soup(), m = new THREE.Matrix3(), v = new THREE.Vector3(), pts = N.map(() => []);
  for (let i = 0; i < N.length; i++) for (let j = 0; j < i; j++) for (let k = 0; k < j; k++) { m.set(...N[i].slice(0, 3), ...N[j].slice(0, 3), ...N[k].slice(0, 3)); if (abs(m.determinant()) < 1e-5) continue; v.set(N[i][3], N[j][3], N[k][3]).applyMatrix3(m.invert()); if (N.every((p) => p[0] * v.x + p[1] * v.y + p[2] * v.z < p[3] + 1e-5)) for (const q of [i, j, k]) if (!pts[q].some((w) => w.distanceTo(v) < 1e-4)) pts[q].push(v.clone()); }
  const used = N.filter((_, i) => pts[i].length > 2);
  N.forEach((p, i) => { const L = pts[i]; if (L.length < 3) return; const n = new THREE.Vector3(...p), c = L.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(L.length), a = L[0].clone().sub(c).normalize(), b = n.clone().cross(a); L.sort((u, w) => Math.atan2(u.clone().sub(c).dot(b), u.clone().sub(c).dot(a)) - Math.atan2(w.clone().sub(c).dot(b), w.clone().sub(c).dot(a))); const id = L.map((q) => s.v(q.x, q.y, q.z, n.x, n.y, n.z, 0, 0)); for (let k = 2; k < id.length; k++) s.i.push(id[0], id[k - 1], id[k]); });
  const g = s.geo(); g.userData.facets = used; return g;
}
// The planes of any solid with flat faces and no hollows, read back from its triangles. Call it after moving or turning the shape.
export function facetsOf(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = [];
  for (let i = 0; i < P.count; i += 3) { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1).sub(a); c.fromBufferAttribute(P, i + 2).sub(a); b.cross(c); if (b.length() < 1e-9) continue; b.normalize(); const d = b.dot(a); if (!out.some((p) => p[0] * b.x + p[1] * b.y + p[2] * b.z > .99999 && abs(p[3] - d) < 1e-3)) out.push([b.x, b.y, b.z, d]); }
  return out;
}
// The round cut used for diamonds, face up along z. 57 facets and a girdle.
export function brilliant(r = 1) {
  const P = [[0, 0, 1, .335 * r]], ring = (n, turn, deg, z0, at = r) => { for (let i = 0; i < n; i++) { const a = (i + turn) / n * TAU, t = deg * PI / 180, u = Math.sin(t), w = Math.cos(t); P.push([u * cos(a), u * sin(a), w, u * at + w * z0]); } };
  ring(8, 0, 34.5, .02 * r); ring(8, .5, 22, .335 * r, .555 * r); ring(16, .5, 41, .02 * r, r * .995); ring(32, .5, 90, 0, r * .985); ring(8, 0, 180 - 40.75, -.02 * r); ring(16, .5, 180 - 42.4, -.02 * r, r * .997); return cut(P);
}
// Thread along a seam: each stitch rises out of one hole and dives into the next. Dress it in the `cord` look.
export function stitches(pts, { pitch = .11, r = .011, gap = .3, lift = .7, up = () => [0, 0, 1] } = {}) {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = Math.max(1, Math.round(c.getLength() / pitch)), l = [];
  for (let i = 0; i < n; i++) { const a = (i + gap / 2) / n, b = (i + 1 - gap / 2) / n, U = new THREE.Vector3(...up((a + b) / 2)); l.push(tube([0, .18, .5, .82, 1].map((k, j) => { const p = c.getPointAt(a + (b - a) * k).addScaledVector(U, [-1.6, .5, lift, .5, -1.6][j] * r); return [p.x, p.y, p.z]; }), (t) => r * (.82 + .18 * Math.sin(PI * t)), { seg: 14, sides: 10, caps: false })); }
  return merge(l);
}
// Layers of a coat of hair above a shape. `comb` leans it, `droop` lets the tips hang.
export function shells(geo, { length = .16, layers = 34, comb = [0, -.5, 0], droop = .5 } = {}) {
  const out = [], P = geo.attributes.position, N = geo.attributes.normal, n = P.count, root = new Float32Array(n * layers * 3), rn = new Float32Array(n * layers * 3), pos = new Float32Array(n * layers * 3), bake = new Float32Array(n * layers * 4), idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i), lay = new Float32Array(n * layers * 3), B = geo.attributes.bake;
  for (let j = 0; j < layers; j++) { const k = (j + 1) / layers, bend = k ** (1 + droop); for (let i = 0; i < n; i++) { const q = i + j * n, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), dn = comb[0] * nx + comb[1] * ny + comb[2] * nz, T = [comb[0] - nx * dn, comb[1] - ny * dn, comb[2] - nz * dn], up = k * Math.sqrt(max(.1, 1 - bend * bend * (T[0] ** 2 + T[1] ** 2 + T[2] ** 2)));
    [nx, ny, nz].forEach((a, m) => { const o = [P.getX(i), P.getY(i), P.getZ(i)][m]; root[q * 3 + m] = o; rn[q * 3 + m] = a; pos[q * 3 + m] = o + length * (a * up + T[m] * bend); lay[q * 3 + m] = a * (1 - k * .5) + T[m] * (.5 + k); }); bake[q * 4] = B ? B.getX(i) : 1; bake[q * 4 + 3] = k; } for (const v of idx) out.push(v + j * n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(rn, 3)); g.setAttribute('root', new THREE.BufferAttribute(root, 3)); g.setAttribute('lay', new THREE.BufferAttribute(lay, 3)); g.setAttribute('bake', new THREE.BufferAttribute(bake, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * layers * 2), 2)); g.setIndex(out); return g;
}
// A shape with a coat: the skin underneath casts the shadow, the hair is drawn over it.
export const fur = (geo, M, { color = '#8a6a48', tip, density = 46, length = .16, look = {}, ...o } = {}) => group('Fur', mesh(geo, M.look('leather', { color, grain: .3, wear: 0 }), 'Skin'), mesh(shells(geo, { length, ...o }), M.look('fur', { color, hair: { density, tip }, ...look }), 'Hair'));
export const merge = (l) => mergeGeometries(l.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'bake'].includes(k)) g.deleteAttribute(k); return g; }));
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.clone().rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
export const sphere = (r, seg = 64) => { const g = new THREE.SphereGeometry(r, seg, seg / 2 | 0); return withBake(g); };
export const withBake = (g) => { const n = g.attributes.position.count, b = new Float32Array(n * 4); for (let i = 0; i < n; i++) b[i * 4] = 1; g.setAttribute('bake', new THREE.BufferAttribute(b, 4)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); return g; };

// Screw with a hexalobular or slotted socket, sitting in a face at z=0
export function screw(r = .05, { slot = false } = {}) {
  const sock = Array.from({ length: 72 }, (_, i) => { const a = i / 72 * TAU, f = 1 + .17 * cos(6 * a), d = -1.02 * sin(6 * a), l = hypot(f, d); return [r * .46 * f * cos(a), r * .46 * f * sin(a), (cos(a) * f + sin(a) * d) / l, (sin(a) * f - cos(a) * d) / l]; });
  const hole = slot ? roundRect(r * 1.5, r * .24, r * .02, 0, 0, 3) : sock;
  return merge([solid(circle(r, 72), { h: r * .16, bevel: r * .09, holes: [hole], holeBevel: r * .03, floor: false }), at(solid(circle(r * .8, 40), { h: .001, bevel: .0003, floor: false }), 0, 0, -r * .3), rim(flip(hole), [[0, -r * .3, 0, .2], [0, 0]]) ]);
}

// ---- artwork ---------------------------------------------------------------------------------------
export function canvasTexture(w, h, draw, { res = 1024, srgb = false } = {}) {
  const k = res / max(w, h), c = document.createElement('canvas'); c.width = round(w * k); c.height = round(h * k); const g = c.getContext('2d'); g.scale(k, k); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.premultiplyAlpha = false; t.userData = { draw, k, g, w, h }; return t;
}
export const FONT = '"Anek Tamil","Inter","Helvetica Neue",Helvetica,Arial,sans-serif';
let ruler; // widest line in ems; measured, because Tamil and Latin glyph widths differ a lot
const measure = (lines, font, spacing) => { ruler ??= document.createElement('canvas').getContext('2d'); ruler.font = font; return max(...lines.map((l) => ruler.measureText(l).width / 100 + l.length * spacing)); };
// Legend printed on (or cut into) a surface. size in scene units.
export function label(M, text, { size = .06, color = '#111', engraved = 0, weight = 500, spacing = .02, draw, w, h, metalness = 0, roughness = .5, emissive, res = 1024, align = 'center', font = FONT, lift = .0012 } = {}) {
  const lines = String(text ?? '').split('\n'), W = w ?? measure(lines, `${weight} 100px ${font}`, spacing) * size + size * .8, H = h ?? size * (1.5 + (lines.length - 1) * 1.25);
  const t = canvasTexture(W * 100, H * 100, (g, a, b) => { g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = g.lineCap = 'round'; if (draw) return draw(g, a, b); g.font = `${weight} ${size * 100}px ${font}`; g.letterSpacing = spacing * size * 100 + 'px'; g.textAlign = align; g.textBaseline = 'middle'; lines.forEach((l, i) => g.fillText(l, align === 'center' ? a / 2 : 1, b / 2 + (i - (lines.length - 1) / 2) * size * 125)); }, { res });
  const m = new THREE.Mesh(withBake(new THREE.PlaneGeometry(W, H)), M.make({ color, metalness, roughness, art: t, engraved, wear: 0, lift: 1, emissive, emissiveIntensity: 1 })); m.position.z = lift; m.userData.label = text; return m;
}
export function mesh(geo, mat, name, pos, rot) { const m = new THREE.Mesh(geo, mat); if (name) m.name = name; if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); return m; }
export const group = (name, ...kids) => { const g = new THREE.Group(); g.name = name || ''; for (const k of kids.flat()) g.add(k); return g; };
