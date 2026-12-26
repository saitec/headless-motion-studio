// Procedural surface detail. Everything tiles, everything is generated once at load.
// Channel layout for every map: R,G = surface slope (x,y), B = height or dust, A = auxiliary mask.
import * as THREE from 'three/webgpu';

export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// Tiling value noise: `cells` lattice cells across the tile.
function lattice(cells, seed, cellsY = cells) {
  const r = rng(seed), g = Float32Array.from({ length: cells * cellsY }, r);
  return (x, y) => {
    x *= cells; y *= cellsY;
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => g[((i % cells) + cells) % cells + cells * (((j % cellsY) + cellsY) % cellsY)];
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function fbm(cells, oct, seed) {
  const l = Array.from({ length: oct }, (_, i) => lattice(cells << i, seed + i * 7));
  return (x, y) => { let s = 0, a = .5, t = 0; for (const f of l) { s += a * f(x, y); t += a; a *= .5; } return s / t; };
}

function pack(size, height, { slope = 1, aux, dust, name }) {
  const out = new Uint8Array(size * size * 4), m = size - 1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = x + y * size, k = i * 4;
    const dx = height[((x - 1) & m) + y * size] - height[((x + 1) & m) + y * size];
    const dy = height[x + ((y - 1) & m) * size] - height[x + ((y + 1) & m) * size];
    out[k] = Math.max(0, Math.min(255, 127.5 + 127.5 * slope * dx));
    out[k + 1] = Math.max(0, Math.min(255, 127.5 + 127.5 * slope * dy));
    out[k + 2] = Math.max(0, Math.min(255, 255 * (dust ? dust[i] : height[i])));
    out[k + 3] = aux ? Math.max(0, Math.min(255, 255 * aux[i])) : 255;
  }
  const t = new THREE.DataTexture(out, size, size);
  t.name = name; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = ['grain', 'wear', 'smudge', 'leather', 'cells', 'cracks', 'prints'].includes(name) ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true;
  return t;
}
const field = (n, f) => { const a = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) a[x + y * n] = f((x + .5) / n, (y + .5) / n, x, y); return a; };

// Bead-blasted / anodised metal, also used as the micro texture on moulded plastic.
function grain() {
  const n = 512, a = lattice(256, 3), b = lattice(128, 5), c = lattice(48, 9), d = fbm(4, 4, 21);
  const h = field(n, (x, y) => .52 * a(x, y) + .33 * b(x, y) + .15 * c(x, y));
  return pack(n, h, { slope: 1.7, aux: field(n, (x, y) => d(x, y)), name: 'grain' });
}
// Unidirectional brushing: long streaks along x.
function brushed() {
  const n = 512, l = [lattice(3, 31, 512), lattice(7, 33, 256), lattice(2, 35, 128), lattice(17, 37, 512)];
  const h = field(n, (x, y) => .4 * l[0](x, y) + .3 * l[1](x, y) + .15 * l[2](x, y) + .15 * l[3](x, y));
  return pack(n, h, { slope: 1.3, aux: field(n, (x, y) => .6 * l[2](x, y) + .4 * l[0](x, y)), name: 'brushed' });
}
// Handling marks. RG slope of hairline scratches, B dust, A scratch coverage.
function wear() {
  const n = 1024, h = new Float32Array(n * n), aux = new Float32Array(n * n), dust = new Float32Array(n * n), r = rng(77), m = n - 1;
  const dab = (buf, x, y, rad, v) => {
    const u = rad + .7;
    for (let j = Math.ceil(y - u); j <= y + u; j++) for (let i = Math.ceil(x - u); i <= x + u; i++) {
      const q = ((i - x) ** 2 + (j - y) ** 2) / (u * u); if (q >= 1) continue;
      const k = (i & m) + (j & m) * n; buf[k] = Math.max(buf[k], v * (1 - q) ** 2);
    }
  };
  for (let i = 0; i < 1300; i++) dab(dust, r() * n, r() * n, .3 + 1.5 * r() ** 6, .16 + .8 * r() ** 2);
  for (let i = 0; i < 26; i++) { // lint
    let x = r() * n, y = r() * n, a = r() * 6.28; const L = 10 + 34 * r(), w = (r() - .5) * .12;
    for (let k = 0; k < L; k++) { dab(dust, x, y, .35, .5); a += w; x += Math.cos(a); y += Math.sin(a); }
  }
  for (let i = 0; i < 74; i++) { // hairlines: short, straight, mostly faint; a few travel in pairs
    let x = r() * n, y = r() * n, a = r() * Math.PI * 2; const L = 8 + 88 * r() ** 2.6, w = (r() - .5) * .003, s = .08 + .62 * r() ** 3.2, wid = .16 + .26 * r();
    for (let k = 0; k < L; k += .8) {
      const e = Math.sin(Math.PI * k / L) ** .6 * (.7 + .3 * Math.sin(k * .21 + i)); dab(aux, x, y, wid, s * e); dab(h, x, y, wid + .3, s * e);
      a += w; x += .8 * Math.cos(a); y += .8 * Math.sin(a);
    }
  }
  return pack(n, h, { slope: 1, aux, dust, name: 'wear' });
}
// Slow variation: smudges, oil, uneven oxide. Sampled at low frequency.
function smudge() {
  const n = 256, a = fbm(3, 5, 41), b = fbm(5, 5, 43), c = lattice(9, 47, 40);
  const h = field(n, (x, y) => smooth(.32, .68, a(x + .12 * b(x, y), y)));
  return pack(n, h, { slope: 1, aux: field(n, (x, y) => smooth(.42, .7, b(x, y)) * (.5 + .5 * c(x, y))), name: 'smudge' });
}
// Pebbled leather: worley cells with creases between them.
function leather() {
  const n = 512, G = 34, r = rng(91), px = [], g = fbm(8, 4, 93), f = lattice(180, 95), big = fbm(3, 3, 97);
  for (let i = 0; i < G * G; i++) px.push([r(), r(), r()]);
  const crease = new Float32Array(n * n);
  const h = field(n, (x0, y0, X, Y) => {
    const x = x0 + .012 * (g(x0, y0) - .5), y = y0 + .012 * (g(y0, x0) - .5), cx = Math.floor(x * G), cy = Math.floor(y * G);
    let d1 = 9, d2 = 9, id = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const p = px[((cx + i) % G + G) % G + G * (((cy + j) % G + G) % G)], dx = cx + i + p[0] - x * G, dy = (cy + j + p[1] - y * G) * 1.18, d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
    }
    const e = smooth(0, .62, d2 - d1); crease[X + Y * n] = e;
    return e * (.4 + .16 * id) + .34 * Math.max(0, 1 - d1 * d1 * 1.5) + .1 * f(x0, y0) + .12 * big(x0, y0);
  });
  return pack(n, h, { slope: 1.25, aux: crease, name: 'leather' });
}
// Woven cloth. `over(i, j)` is the loom's rule: does lengthways thread i pass over crossways thread j? A says which thread is on top, so the highlight can turn between them.
function loom(name, T, over) {
  const n = 512, f = lattice(256, 51), jit = lattice(T, 53), top = new Float32Array(n * n), lift = (i, v) => { const j = Math.floor(v - .5), k = smooth(.18, .82, v - .5 - j); return (over(i, j) ? 1 : 0) * (1 - k) + (over(i, j + 1) ? 1 : 0) * k; }, dip = (u, j) => { const i = Math.floor(u - .5), k = smooth(.18, .82, u - .5 - i); return (over(i, j) ? 0 : 1) * (1 - k) + (over(i + 1, j) ? 0 : 1) * k; };
  const h = field(n, (x, y, X, Y) => {
    const u = x * T, v = y * T, i = Math.floor(u), j = Math.floor(v), a = u - i - .5, b = v - j - .5;
    const warp = Math.sqrt(Math.max(0, 1 - 4.1 * a * a)) * (.1 + .9 * lift(i, v)), weft = Math.sqrt(Math.max(0, 1 - 4.1 * b * b)) * (.1 + .9 * dip(u, j)), isWarp = warp > weft; top[X + Y * n] = isWarp ? 1 : 0;
    const ply = isWarp ? Math.sin((a * 5 + v * 3.2) * 6.283) : Math.sin((b * 5 + u * 3.2) * 6.283); return Math.max(warp, weft) * (.78 + .1 * jit(x, y)) + .05 * ply + .06 * f(x, y);
  });
  return pack(n, h, { slope: 1.4, aux: top, name });
}
const mod = (a, b) => ((a % b) + b) % b, weave = () => loom('weave', 32, (i, j) => (i + j) & 1), twill = () => loom('twill', 32, (i, j) => mod(i + j, 4) < 2), satin = () => loom('satin', 40, (i, j) => mod(i + 2 * j, 5) < 4);
// Stocking stitch: columns of V shapes. A says which way the yarn leans.
function knit() {
  const n = 512, W = 16, H = 20, f = lattice(256, 57), side = new Float32Array(n * n);
  const h = field(n, (x, y, X, Y) => {
    const u = x * W, v = y * H, a = u - Math.floor(u) - .5; let best = 0, lean = .5;
    for (let j = -1; j <= 1; j++) for (const s of [-1, 1]) { const w = v - Math.floor(v) - j, d = Math.hypot((a - s * (.1 + .27 * w)) / .19, (w - .5) / .8); if (d < 1) { const z = Math.sqrt(1 - d * d) * (1 - .3 * w); if (z > best) { best = z; lean = s < 0 ? 0 : 1; } } }
    side[X + Y * n] = lean; return best * .82 + (best > 0 ? .07 * Math.sin((u * 9 + (lean ? 1 : -1) * v * 6) * 2.2) : 0) + .08 * f(x, y);
  });
  return pack(n, h, { slope: 1.5, aux: side, name: 'knit' });
}

// ---- the maps below are only drawn when a surface asks for them ----
// Round cells packed together. RG slope of a dome in each, B distance from the border, A a random number per cell.
function cells() {
  const n = 512, G = 20, r = rng(131), px = Array.from({ length: G * G }, () => [r(), r(), r()]), id = new Float32Array(n * n), edge = new Float32Array(n * n), w = fbm(6, 3, 133);
  const h = field(n, (x0, y0, X, Y) => {
    const x = x0 + .014 * (w(x0, y0) - .5), y = y0 + .014 * (w(y0, x0) - .5), cx = Math.floor(x * G), cy = Math.floor(y * G); let d1 = 9, d2 = 9, k = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = px[((cx + i) % G + G) % G + G * (((cy + j) % G + G) % G)], d = Math.hypot(cx + i + .1 + .8 * p[0] - x * G, cy + j + .1 + .8 * p[1] - y * G); if (d < d1) { d2 = d1; d1 = d; k = p[2]; } else if (d < d2) d2 = d; }
    id[X + Y * n] = k; edge[X + Y * n] = Math.min(1, (d2 - d1) * 1.5); return Math.max(0, 1 - 1.05 * d1 * d1);
  });
  return pack(n, h, { slope: 3, aux: id, dust: edge, name: 'cells' });
}
// A net of cracks at two sizes, fading in and out. B how open the crack is, A a random number per plate.
function cracks() {
  const n = 512, w = fbm(5, 4, 151), v = fbm(4, 3, 153), nets = [[9, 157, 1], [23, 163, .5]].map(([G, sd, k]) => { const r = rng(sd); return { G, k, px: Array.from({ length: G * G }, () => [r(), r(), r()]) }; }), line = new Float32Array(n * n), id = new Float32Array(n * n);
  const h = field(n, (x0, y0, X, Y) => {
    const x = x0 + .06 * (w(x0, y0) - .5), y = y0 + .06 * (w(y0, x0) - .5); let open = 0;
    nets.forEach(({ G, px, k }, lv) => {
      const cx = Math.floor(x * G), cy = Math.floor(y * G), at = (i, j) => { const p = px[((cx + i) % G + G) % G + G * (((cy + j) % G + G) % G)]; return [cx + i + p[0] - x * G, cy + j + p[1] - y * G, p[2]]; }; let best = [9, 9, 0], bd = 99, e = 9;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = at(i, j), d = p[0] ** 2 + p[1] ** 2; if (d < bd) { bd = d; best = p; } }
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = at(i, j), dx = p[0] - best[0], dy = p[1] - best[1], l = Math.hypot(dx, dy); if (l > 1e-4) e = Math.min(e, (.5 * (p[0] + best[0]) * dx + .5 * (p[1] + best[1]) * dy) / l); }
      const wide = (lv ? .035 : .024) * (.4 + 1.2 * v(x0, y0)), keep = lv ? smooth(.42, .66, v(y0, x0)) : smooth(.18, .4, v(x0, y0)); open = Math.max(open, k * keep * (1 - smooth(wide * .35, wide + .02, e))); if (!lv) id[X + Y * n] = best[2];
    });
    line[X + Y * n] = open; return 1 - open;
  });
  return pack(n, h, { slope: 1.2, aux: id, dust: line, name: 'cracks' });
}
// Finger marks: ridges of a loop pattern inside a few pressed ovals. B the oily ridges, A the pressed area.
function prints() {
  const n = 1024, m = n - 1, r = rng(171), oil = new Float32Array(n * n), area = new Float32Array(n * n), patch = fbm(24, 3, 173), pore = lattice(220, 177);
  for (let k = 0; k < 15; k++) {
    const cx = r() * n, cy = r() * n, a = r() * 6.28, L = 74 + 22 * r(), W = L * (.62 + .12 * r()), press = .5 + .5 * r(), ca = Math.cos(a), sa = Math.sin(a), smear = r() < .3 ? 1.6 : 1, fx = (r() - .5) * .5, turn = r() * 6;
    for (let j = -L * 1.7 | 0; j <= L * 1.7; j++) for (let i = -L * 1.7 | 0; i <= L * 1.7; i++) {
      const u = (i * ca + j * sa) / W, v = (j * ca - i * sa) / (L * smear), q = Math.hypot(u, v), X = (cx + i) & m, Y = (cy + j) & m, x = X / n, y = Y / n, e = 1 - smooth(.78, 1.02, q + .5 * (patch(x, y) - .5)); if (e <= 0) continue;
      const loop = Math.hypot(u - fx, (v + .25) * (v > -.25 ? .62 : 1)) + .06 * Math.sin(3 * Math.atan2(v + .25, u - fx) + turn) + .1 * (patch(y, x) - .5), rid = .5 + .5 * Math.sin(loop * W * 1.02), p = X + Y * n;
      area[p] = Math.max(area[p], e * press); oil[p] = Math.max(oil[p], e * press * smooth(.35, .7, rid) * smooth(.24, .5, patch(x, y)) * (pore(x, y) > .16 ? 1 : .35));
    }
  }
  return pack(n, oil, { slope: .5, aux: area, dust: oil, name: 'prints' });
}
// Drops standing on a surface, big ones first, small ones filling the gaps. RG tilt of the water, B its height, A where there is water.
function drops() {
  const n = 1024, m = n - 1, r = rng(191), out = new Uint8Array(n * n * 4), list = [], grid = new Map(), cell = 32, key = (x, y) => ((x / cell) & 31) + ((y / cell) & 31) * 32;
  for (let i = 0; i < out.length; i += 4) { out[i] = out[i + 1] = 127.5; }
  const wrap = (d) => d - n * Math.round(d / n);
  for (const [count, lo, hi] of [[70, 13, 25], [420, 5, 12], [5200, 1.7, 4.6]]) for (let k = 0; k < count; k++) {
    const x = r() * n, y = r() * n, R = lo + (hi - lo) * r() ** 2; let ok = true;
    for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1 && ok; i++) for (const d of grid.get(key(x + i * cell + n, y + j * cell + n)) || []) if (Math.hypot(wrap(d[0] - x), wrap(d[1] - y)) < d[2] + R + .7) { ok = false; break; }
    if (!ok) continue; const d = [x, y, R], q = key(x, y); list.push(d); (grid.get(q) || grid.set(q, []).get(q)).push(d);
    const wob = r() * 6, sq = .1 * r();
    for (let j = -R - 2 | 0; j <= R + 2; j++) for (let i = -R - 2 | 0; i <= R + 2; i++) {
      const X = Math.floor(x + i), Y = Math.floor(y + j), dx = X + .5 - x, dy = Y + .5 - y, t = Math.atan2(dy, dx), rr = R * (1 + sq * Math.sin(2 * t + wob)), l = Math.hypot(dx, dy) / rr, cov = Math.min(1, Math.max(0, (1 - l) * rr + .5)); if (cov <= 0) continue;
      const s = Math.min(1, l) ** 1.6, p = ((X & m) + (Y & m) * n) * 4; out[p] = 127.5 + 127 * s * Math.cos(t); out[p + 1] = 127.5 + 127 * s * Math.sin(t); out[p + 2] = 255 * Math.sqrt(Math.max(0, 1 - Math.min(1, l) ** 2)); out[p + 3] = 255 * cov;
    }
  }
  const t = new THREE.DataTexture(out, n, n); t.name = 'drops'; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const cache = {}, draw = { grain, brushed, wear, smudge, leather, weave, twill, satin, knit, cells, cracks, prints, drops };
export const maps = () => Object.defineProperties({}, Object.fromEntries(Object.entries(draw).map(([k, f]) => [k, { get: () => cache[k] ??= f() }])));
