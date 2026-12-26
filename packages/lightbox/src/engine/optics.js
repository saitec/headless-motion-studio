// Colour that comes from physics instead of paint: thin films, fine gratings and heat.
import * as THREE from 'three/webgpu';
import { float, vec2, vec3, texture, exp, max, pow, saturate } from 'three/tsl';

// Colour matching curves (Wyman, Sloan and Shirley 2013), then linear sRGB.
const bell = (x, m, a, b) => { const t = (x - m) * (x < m ? a : b); return Math.exp(-.5 * t * t); };
const xyz = (l) => [1.056 * bell(l, 599.8, .0264, .0323) + .362 * bell(l, 442, .0624, .0374) - .065 * bell(l, 501.1, .049, .0382), .821 * bell(l, 568.8, .0213, .0247) + .286 * bell(l, 530.9, .0613, .0322), 1.217 * bell(l, 437, .0845, .0278) + .681 * bell(l, 459, .0385, .0725)];
export const wavelengthRGB = (l) => { const [x, y, z] = xyz(l); return [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z]; };
const BANDS = Array.from({ length: 41 }, (_, i) => 400 + i * 7.5), RGB = BANDS.map(wavelengthRGB), WHITE = [0, 1, 2].map((c) => RGB.reduce((s, v) => s + v[c], 0));

// What the film sits on. n is the film, then the body under it (n and k at 450, 550 and 650 nm).
const BODIES = {
  titanium: { n: [2.56, 2.41, 2.34], b: [2.2, 2.48, 2.72], k: [2.95, 3.36, 3.8] },   // anodised titanium
  steel: { n: [2.75, 2.42, 2.35], b: [2.55, 2.93, 2.87], k: [2.85, 2.99, 3.3] },      // tempered steel
  soap: { n: [1.34, 1.333, 1.331], b: [1, 1, 1], k: [0, 0, 0] },                       // a free film: bubbles, oil on water
  coated: { n: [1.39, 1.38, 1.375], b: [1.53, 1.52, 1.515], k: [0, 0, 0] },            // one coat on a lens
  pearl: { n: [2.7, 2.5, 2.42], b: [1.5, 1.5, 1.5], k: [0, 0, 0] },                    // titania flakes in lacquer
};
const at3 = (t, l) => l < 550 ? t[0] + (t[1] - t[0]) * (l - 450) / 100 : t[1] + (t[2] - t[1]) * (l - 550) / 100;
const C = { add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], div: (a, b) => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }, sqrt: (a) => { const r = Math.hypot(...a); return [Math.sqrt((r + a[0]) / 2), Math.sign(a[1] || 1) * Math.sqrt(Math.max(0, (r - a[0]) / 2))]; } };
// Reflected share of one wavelength from air, through a film d nm thick, off the body. Both polarisations, all internal bounces.
export function filmReflectance(kind, d, cos, l) {
  const B = BODIES[kind], n1 = at3(B.n, l), n2 = [at3(B.b, l), at3(B.k, l)], s2 = 1 - cos * cos, c1 = Math.sqrt(1 - s2 / (n1 * n1)), c2 = C.sqrt(C.sub([1, 0], C.div([s2, 0], C.mul(n2, n2))));
  const ph = 4 * Math.PI * n1 * d * c1 / l, e = [Math.cos(ph), Math.sin(ph)]; let R = 0;
  for (const p of [0, 1]) {
    const r01 = p ? (n1 * cos - c1) / (n1 * cos + c1) : (cos - n1 * c1) / (cos + n1 * c1), a = p ? C.mul(n2, [c1, 0]) : [n1 * c1, 0], b = p ? C.mul([n1, 0], c2) : C.mul(n2, c2), r12 = C.div(C.sub(a, b), C.add(a, b)), q = C.mul(r12, e);
    const r = C.div(C.add([r01, 0], q), C.add([1, 0], C.mul([r01, 0], q))); R += (r[0] ** 2 + r[1] ** 2) / 2;
  }
  return R;
}
const cache = {}, MAXNM = { titanium: 260, steel: 160, soap: 900, coated: 400, pearl: 420 };
// Table of colours: thickness across, viewing angle up. Built once per kind.
export const filmTable = (kind) => cache[kind] ??= (() => {
  if (!BODIES[kind]) throw new Error(`Unknown film: ${kind}. Try ${Object.keys(BODIES).join(', ')}`);
  const W = 256, H = 24, out = new Float32Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = [0, 0, 0], d = x / (W - 1) * MAXNM[kind], cos = Math.max(.04, y / (H - 1)); BANDS.forEach((l, i) => { const R = filmReflectance(kind, d, cos, l); for (let j = 0; j < 3; j++) c[j] += R * RGB[i][j]; });
    const k = (x + y * W) * 4; for (let j = 0; j < 3; j++) out[k + j] = Math.max(0, c[j] / WHITE[j]); out[k + 3] = 1;
  }
  const h = new Uint16Array(out.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(out[i]);
  const t = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.name = 'film ' + kind; t.needsUpdate = true; return t;
})();
export const film = (kind, nm, nv) => texture(filmTable(kind), vec2(saturate(nm.div(MAXNM[kind])).mul(255 / 256).add(.5 / 256), saturate(nv).mul(23 / 24).add(.5 / 24))).level(0).rgb;

// A few wavelengths for gratings: [nm, colour], weighted so together they make white.
const pickBands = (n) => { const b = Array.from({ length: n }, (_, i) => { const l = 430 + 210 * (i + .5) / n; return [l, wavelengthRGB(l).map((v) => Math.max(0, v))]; }), w = [0, 1, 2].map((c) => b.reduce((s, v) => s + v[1][c], 0)); return b.map(([l, c]) => [l, c.map((v, i) => v / w[i])]); };
export const GRATING = pickBands(4);

// Light of a hot body at t kelvin, relative to the same body at `top` kelvin. Red goes last, so it cools from yellow to cherry.
export const blackbody = (t, top = 1900) => { const c = vec3(14388 / .61, 14388 / .55, 14388 / .465), white = [1, .46, .13]; return exp(c.mul(float(1 / top).sub(float(1).div(max(t, 300))))).mul(vec3(...white)); };
// Beer's law with the colour chosen at one unit of depth.
export const absorb = (colour, depth) => pow(max(colour, vec3(.004)), vec3(depth));
