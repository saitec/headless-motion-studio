// The car's skin. Two smooth surfaces meet along a rail: `ring` wraps the nose, sides and tail,
// `top` covers hood, windscreen, roof and deck. Panels are outlines cut from them.
// Metres. x forward, y up, z to the right side. Origin on the ground, half way between the axles.
import * as THREE from 'three';
import Delaunator from 'delaunator';
const { hypot, abs, max, min, PI, sin, cos } = Math;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const AXLE = 1.36, WR = .362, ARCH = .425;

// natural cubic spline, so reflections flow without kinks
export function spline(pts) {
  const n = pts.length, x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), m = Array(n).fill(0), c = Array(n).fill(0), d = Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) { const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], a = 2 * (h0 + h1) - h0 * (c[i - 1] || 0), r = 6 * ((y[i + 1] - y[i]) / h1 - (y[i] - y[i - 1]) / h0); c[i] = h1 / a; d[i] = (r - h0 * d[i - 1]) / a; }
  for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
  return (t) => { t = min(x[n - 1], max(x[0], t)); let i = 0; while (i < n - 2 && t > x[i + 1]) i++; const h = x[i + 1] - x[i], a = (x[i + 1] - t) / h, b = 1 - a; return a * y[i] + b * y[i + 1] + ((a ** 3 - a) * m[i] + (b ** 3 - b) * m[i + 1]) * h * h / 6; };
}

// ---- plan outline, measured as distance s from the nose, round the right side to the tail ----
const half = [[2.13, 0], [2.095, .36], [1.985, .62], [1.76, .795], [1.36, .872], [.45, .858], [-.5, .858], [-1.36, .876], [-1.86, .83], [-2.07, .7], [-2.165, .4], [-2.185, 0]];
const loop = [...half.slice(1, 5).reverse().map(([x, z]) => [x, -z]), ...half, ...half.slice(-5, -1).reverse().map(([x, z]) => [x, -z])];
let acc = 0; const cum = loop.map((p, i) => (acc += i ? hypot(p[0] - loop[i - 1][0], p[1] - loop[i - 1][1]) : 0)), s0 = cum[4];
const PX = spline(loop.map((p, i) => [cum[i] - s0, p[0]])), PZ = spline(loop.map((p, i) => [cum[i] - s0, p[1]]));
export const SMAX = cum[4 + half.length - 1] - s0;
const plan = (s) => { const f = s < 0 ? -1 : 1; let a = abs(s), g = 1; if (a > SMAX) { a = 2 * SMAX - a; g = -1; } const e = 1e-3, x = PX(a), z = PZ(a), dx = PX(a + e) - PX(a - e), dz = PZ(a + e) - PZ(a - e), l = hypot(dx, dz); return [x, z * f * g, dz / l, -dx / l * f * g]; };
const inv = []; for (let i = 0; i <= 800; i++) inv.push([plan(i / 800 * SMAX)[0], i / 800 * SMAX]);
export const sx = (x) => { let a = 0, b = 800; while (b - a > 1) { const m = (a + b) >> 1; inv[m][0] > x ? a = m : b = m; } const [p, q] = [inv[a], inv[b]]; return q[0] === p[0] ? p[1] : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); };

// ---- heights along the car ----
export const railY = spline([[-2.19, .925], [-1.62, 1.065], [-1.14, 1.185], [-.77, 1.275], [-.37, 1.33], [.03, 1.32], [.32, 1.25], [.66, 1.11], [1.0, .955], [1.36, .86], [1.75, .775], [1.97, .7], [2.09, .665], [2.135, .655]]);
export const topC = spline([[-2.19, .935], [-1.62, 1.14], [-1.14, 1.265], [-.77, 1.352], [-.37, 1.406], [.03, 1.4], [.32, 1.325], [.66, 1.185], [1.0, 1.005], [1.36, .905], [1.75, .81], [1.97, .725], [2.09, .672], [2.135, .656]]);
export const beltY = spline([[-2.19, .9], [-1.36, .96], [-.5, .955], [.4, .925], [1.1, .885], [1.5, .86], [2.135, .68]]);
// how far the skin sits inside the plan outline at a height
function inset(x, y, nx) {
  const b = beltY(x), w = .6; let d = y < w ? .05 * ((w - y) / .32) ** 2 : .05 * (min(y, b) - w) ** 2 / (b - w) ** 2; if (y > b) { const h = y - b; d += .3 * h + .36 * h * h / (h + .05); }
  const nose = .5 * max(0, y - .5) ** 1.5 * 1.6 + .25 * max(0, .5 - y) ** 2, tail = y > .5 ? .05 * (1 - ss(.5, .92, y)) : .05 * ss(.4, .5, y) + .3 * max(0, .36 - y) ** 1.5;
  const k = ss(.35, .95, abs(nx)); d += ((nx > 0 ? nose : tail) - d) * k;
  const r = hypot(abs(x) - AXLE, y - WR); d -= .016 * ss(ARCH + .11, ARCH, r) * (1 - k); return d;
}
export const ring = (s, y) => { const [x, z, nx, nz] = plan(s), d = inset(x, y, nx); return V(x - nx * d, y, z - nz * d); };
// the rail, tabulated against x so `top` can find its own edge
const rail = []; for (let i = 0; i <= 1200; i++) { const s = i / 1200 * SMAX, p = ring(s, railY(plan(s)[0])); if (!rail.length || p.x < rail.at(-1).x - 1e-6) rail.push(p); }
export const railZ = (x) => { let a = 0, b = rail.length - 1; if (x >= rail[0].x) return [rail[0].z, rail[0].y]; while (b - a > 1) { const m = (a + b) >> 1; rail[m].x > x ? a = m : b = m; } const p = rail[a], q = rail[b], t = min(1, max(0, (x - p.x) / (q.x - p.x))); return [p.z + (q.z - p.z) * t, p.y + (q.y - p.y) * t]; };
export const NOSE = rail[0].x, TAIL = rail.at(-1).x;
export const top = (x, z) => { const [zr, yr] = railZ(x), c = topC(x), k = min(1.02, abs(z) / max(zr, 1e-3)); return V(x, c + (yr - c) * k ** 2.6, z); };

// ---- cutting ----
export const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * PI / 180; return [cx + r * cos(a), cy + r * sin(a)]; });
// round marked corners [u, v, radius], then walk the loop in even steps
export function outline(pts, step = .012) {
  const o = [], n = pts.length;
  pts.forEach((c, i) => { const r = c[2]; if (!r) return o.push([c[0], c[1]]); const p = pts[(i + n - 1) % n], q = pts[(i + 1) % n], u = [p[0] - c[0], p[1] - c[1]], v = [q[0] - c[0], q[1] - c[1]], lu = hypot(...u), lv = hypot(...v), t = min(r, lu * .48, lv * .48), A = [c[0] + u[0] / lu * t, c[1] + u[1] / lu * t], B = [c[0] + v[0] / lv * t, c[1] + v[1] / lv * t]; for (let k = 0; k <= 7; k++) { const a = k / 7, b = 1 - a; o.push([b * b * A[0] + 2 * a * b * c[0] + a * a * B[0], b * b * A[1] + 2 * a * b * c[1] + a * a * B[1]]); } });
  const w = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], l = hypot(b[0] - a[0], b[1] - a[1]), k = max(1, Math.round(l / step)); if (l < 1e-5) continue; for (let j = 0; j < k; j++) w.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); }
  let area = 0; w.forEach((a, i) => { const b = w[(i + 1) % w.length]; area += a[0] * b[1] - a[1] * b[0]; }); return area < 0 ? w.reverse() : w;
}
const edgeN = (L, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], x = b[1] - a[1], y = a[0] - b[0], l = hypot(x, y) || 1; return [x / l, y / l]; };
const shrink = (L, g) => L.map((p, i) => { const n = edgeN(L, i); return [p[0] - n[0] * g, p[1] - n[1] * g]; });
const inside = (p, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
// Cut a panel. Returns the outer face with a rolled edge, and the dark inner face.
export function panel(pts, S, { gap = .0022, r = .004, th = .012, grid = .026, step = .012, lift = 0 } = {}) {
  const e = 1e-3, L = outline(pts, step), E = shrink(L, gap), M = shrink(E, r), Q = M.slice(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of M) { x0 = min(x0, p[0]); x1 = max(x1, p[0]); y0 = min(y0, p[1]); y1 = max(y1, p[1]); }
  const near = new Map(), key = (a, b) => a * 7919 + b, G = grid; for (const p of M) { const k = key(Math.floor(p[0] / G), Math.floor(p[1] / G)); near.has(k) ? near.get(k).push(p) : near.set(k, [p]); }
  let row = 0; for (let y = y0 + G / 2; y < y1; y += G * .866, row++) for (let x = x0 + (row % 2 ? G / 2 : 0); x < x1; x += G) { const p = [x, y]; if (!inside(p, M)) continue; const a = Math.floor(x / G), b = Math.floor(y / G); let ok = true; for (let i = -1; i < 2 && ok; i++) for (let j = -1; j < 2 && ok; j++) for (const q of near.get(key(a + i, b + j)) || []) if (hypot(q[0] - x, q[1] - y) < G * .5) { ok = false; break; } if (ok) Q.push(p); }
  const D = Delaunator.from(Q).triangles, F = []; for (let i = 0; i < D.length; i += 3) { const [a, b, c] = [Q[D[i]], Q[D[i + 1]], Q[D[i + 2]]]; if (inside([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3], M)) F.push(D[i], D[i + 1], D[i + 2]); }
  const frame = (p) => { const P = S(p[0], p[1]), U = S(p[0] + e, p[1]).sub(S(p[0] - e, p[1])).divideScalar(2 * e), W = S(p[0], p[1] + e).sub(S(p[0], p[1] - e)).divideScalar(2 * e), N = V().crossVectors(U, W).normalize(); return { P, U, W, N }; };
  const m = frame(Q[Q.length >> 1]), sg = m.N.dot(V(m.P.x * .25, m.P.y - .55, m.P.z)) < 0 ? -1 : 1;
  const pos = [], nor = [], uv = [], idx = [], ip = [], inn = [], iu = [], ii = []; const put = (P, N, u) => { pos.push(P.x, P.y, P.z); nor.push(N.x, N.y, N.z); uv.push(...u); return pos.length / 3 - 1; };
  for (const p of Q) { const f = frame(p); f.N.multiplyScalar(sg); f.P.addScaledVector(f.N, lift); put(f.P, f.N, p); const B = f.P.clone().addScaledVector(f.N, -th); ip.push(B.x, B.y, B.z); inn.push(-f.N.x, -f.N.y, -f.N.z); iu.push(...p); }
  const tri = (a, b, c, arr, f) => f ? arr.push(a, c, b) : arr.push(a, b, c); { // winding from the first triangle that has area
    const g = (i) => V(...pos.slice(i * 3, i * 3 + 3)), n = V(...nor.slice(F[0] * 3, F[0] * 3 + 3)), flip = g(F[1]).sub(g(F[0])).cross(g(F[2]).sub(g(F[0]))).dot(n) < 0; for (let i = 0; i < F.length; i += 3) { tri(F[i], F[i + 1], F[i + 2], idx, flip); tri(F[i], F[i + 1], F[i + 2], ii, !flip); }
    const n0 = M.length, rows = [M.map((_, i) => i)], fr = M.map((p, i) => { const f = frame(p), t = edgeN(M, i); f.N.multiplyScalar(sg); f.P.addScaledVector(f.N, lift); f.T = f.U.clone().multiplyScalar(t[0]).addScaledVector(f.W, t[1]); f.T.addScaledVector(f.N, -f.T.dot(f.N)).normalize(); return f; });
    for (const [o, d, a] of [[r * .38, r * .08, .39], [r * .71, r * .29, .785], [r * .92, r * .62, 1.18], [r, r, 1.57], [r, th, 1.57]]) rows.push(fr.map((f, i) => put(f.P.clone().addScaledVector(f.T, o).addScaledVector(f.N, -d), f.N.clone().multiplyScalar(cos(a)).addScaledVector(f.T, sin(a)), M[i])));
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < n0; i++) { const k = (i + 1) % n0, a = rows[j - 1][i], b = rows[j - 1][k], c = rows[j][i], d = rows[j][k]; tri(a, c, b, idx, flip); tri(b, c, d, idx, flip); }
  }
  const mk = (p, n, u, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(i); return g; };
  return { out: mk(pos, nor, uv, idx), inn: mk(ip, inn, iu, ii) };
}
export function mirror(g) { const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, i = m.index.array; for (let k = 0; k < p.count; k++) { p.setZ(k, -p.getZ(k)); n.setZ(k, -n.getZ(k)); } const j = Array.from(i); for (let k = 0; k < j.length; k += 3) [j[k + 1], j[k + 2]] = [j[k + 2], j[k + 1]]; m.setIndex(j); return m; }
