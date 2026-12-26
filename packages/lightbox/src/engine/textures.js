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
  t.minFilter = ['grain', 'wear', 'smudge', 'leather'].includes(name) ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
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
// Plain weave. A says which thread is on top, so the highlight can turn 90 degrees between them.
function weave() {
  const n = 512, T = 32, f = lattice(256, 51), jit = lattice(T, 53), top = new Float32Array(n * n);
  const h = field(n, (x, y, X, Y) => {
    const u = x * T, v = y * T, i = Math.floor(u), j = Math.floor(v), a = u - i - .5, b = v - j - .5, over = (i + j) & 1;
    const warp = Math.sqrt(Math.max(0, 1 - 4.1 * a * a)) * (.55 + (over ? .45 : -.45) * Math.cos(Math.PI * b));
    const weft = Math.sqrt(Math.max(0, 1 - 4.1 * b * b)) * (.55 + (over ? -.45 : .45) * Math.cos(Math.PI * a));
    const isWarp = warp > weft; top[X + Y * n] = isWarp ? 1 : 0;
    const ply = isWarp ? Math.sin((a * 5 + v * 3.2) * 6.283) : Math.sin((b * 5 + u * 3.2) * 6.283);
    return Math.max(warp, weft) * (.78 + .1 * jit(x, y)) + .05 * ply + .06 * f(x, y);
  });
  return pack(n, h, { slope: 1.4, aux: top, name: 'weave' });
}
let cache;
export const maps = () => cache ??= { grain: grain(), brushed: brushed(), wear: wear(), smudge: smudge(), leather: leather(), weave: weave() };
