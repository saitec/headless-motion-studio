// One design language for the whole family: bead-blasted alloy, graphite, pebbled leather, soft-touch pads, knurled rings,
// grooved black discs, black glass and a single hot accent. Pods, displays, knobs, lamps, grilles and engraved type live here.
// Everything here faces +Z with its seat at z=0.
import * as THREE from 'three/webgpu';
import { solid, lathe, revolve, withBake, rim, pocket, flutes, roundRect, circle, pill, tube, ribbon, merge, at, screw, label, mesh, group, canvasTexture, FONT } from '../engine/kit.js';

export const INK = '#141416', PAPER = '#eceef0', AMBER = '#ff6a24', HOT = '#f2450f';
export function hardware(M) {
  const cache = {}, one = (k, f) => cache[k] ??= f();
  const mats = {
    get alloy() { return one('alloy', () => M.look('alloy', { color: '#d6d6d4', roughness: .5, grain: 1.5, wear: .5, edgeWear: .35 })); }, get graphite() { return one('graphite', () => M.look('graphite', { color: '#3c3d41', roughness: .46, grain: 1.5, wear: .6, edgeWear: .7 })); },
    get anodised() { return one('anodised', () => M.look('alloy', { color: '#f04a10', roughness: .46, grain: 1.3, wear: .45, edgeWear: .5, under: [.95, .62, .45] })); }, get leather() { return one('leather', () => M.look('leather', { color: '#232326', roughness: .5, scale: 1.7, grain: .8, wear: .5, sheen: '#3a3b40' })); },
    get pad() { return one('pad', () => M.look('rubber', { color: '#d9d8d4', roughness: .62, grain: .9, wear: .45, dust: .4 })); }, get vinyl() { return one('vinyl', () => M.make({ color: '#0c0c0e', roughness: .3, specular: .06, finish: 'brushed', brush: { kind: 'radial' }, anisotropy: .85, grain: 1.5, scale: 1.6, wear: .4, bake: true })); },
    get dark() { return one('dark', () => M.look('plastic', { color: '#0e0e10', roughness: .55 })); }, get key() { return one('key', () => M.look('rubber', { color: '#2a2a2d', roughness: .48 })); },
    get trim() { return one('trim', () => M.look('polished', { roughness: .18 })); }, get orange() { return one('orange', () => M.look('plastic', { color: HOT, roughness: .36, clearcoat: .4, clearcoatRoughness: .2 })); },
    get spun() { return one('spun', () => M.make({ color: '#cbcac6', metalness: 1, roughness: .3, finish: 'brushed', brush: { kind: 'radial' }, anisotropy: .82, wear: .45, bake: true })); },
    get steel() { return one('steel', () => M.look('polished', { color: '#96979b', roughness: .27, wear: .7 })); }, get black() { return one('black', () => M.look('graphite', { color: '#17181b', roughness: .38, grain: .6 })); },
  };
  // lamp whose level can be animated: returns { mesh, level(v) }
  const lamp = (geo, color = AMBER, power = 5) => { const m = M.make({ color: '#1c0d05', roughness: .4, emissive: color, emissiveIntensity: power, wear: 0, bake: true }), u = m.userData.u.emissiveIntensity; return { mesh: mesh(geo, m), level: (v) => { u.value = power * v; } }; };
  // display under glass with a polished lip. draw(ctx, w, h, t) works in pixels of a w*h grid.
  const oled = (w, h, draw, { px = 200, r = .06, gain = 1.9, res = 1100 } = {}) => {
    const W = Math.round(w * px), H = Math.round(h * px), tex = canvasTexture(W, H, () => { }, { res }), { g, k } = tex.userData;
    const paint = (t) => { g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.letterSpacing = '0px'; draw(g, W, H, t); tex.needsUpdate = true; };
    const glass = M.make({ color: '#040506', roughness: .1, specular: .034, wear: .45, dust: .7, bake: true, screen: { map: tex, width: W, height: H, size: [w - .03, h - .03], depth: .012 }, emissiveIntensity: gain });
    const o = group('Display', mesh(at(solid(roundRect(w, h, r, 0, 0, 12), { h: .05, bevel: .016, seg: 6 }), 0, 0, -.034), glass), mesh(rim(roundRect(w + .03, h + .03, r + .012, 0, 0, 12), [[0, -.03], [0, .02, .008], [-.018, .02, .006], [-.02, -.02]]), mats.trim)); o.paint = paint; paint(0); return o;
  };
  const text = (g, s, x, y, size, { color = '#fff', align = 'left', weight = 600, spacing = 0 } = {}) => { g.fillStyle = color; g.font = `${weight} ${size}px ${FONT}`; g.textAlign = align; g.letterSpacing = spacing + 'px'; g.fillText(s, x, y); };
  // spun knob with a fluted skirt and pointer
  const knob = (r, { h = .12, face, accent = HOT, n } = {}) => { const k = group('Knob', mesh(rim(flutes(r, n || Math.max(28, Math.round(r * 200)), r * .03, { sharp: 1.2 }), [[0, 0], [0, h * .8, r * .04], [-r * .08, h * .86, r * .02]]), mats.black), mesh(lathe([[r * .95, h * .7], [r * .95, h * .98, r * .04], [r * .84, h, r * .02], [r * .8, h]], { seg: 128, bevelSeg: 7 }), mats.trim), mesh(lathe([[r * .85, h + .0006], [.0004, h + .0006]], { seg: 96 }), face || mats.spun), mesh(at(solid(pill(r * .07, r * .34), { h: .004, bevel: .001 }), 0, r * .6, h), M.make({ color: accent, roughness: .4, wear: 0, bake: true }))); return k; };
  // push key
  const key = (w, h, mat = mats.key, d = .07) => mesh(solid(roundRect(w, h, Math.min(w, h) * .2, 0, 0, 10), { h: d, bevel: Math.min(.024, d * .3), seg: 7 }), mat);
  // housing: rounded slab with a polished waist line and corner screws
  const pod = (w, h, d, { mat = mats.alloy, r = .12, holes = [], screws = true, bevel = .035 } = {}) => { const g = group('Pod', mesh(solid(roundRect(w, h, r, 0, 0, 16), { h: d, bevel, holes, holeBevel: .01, seg: 7 }), mat), mesh(at(solid(roundRect(w - .03, h - .03, r - .01, 0, 0, 12), { h: .02, bevel: .003 }), 0, 0, Math.max(.02, d - .16)), mats.dark), mesh(rim(roundRect(w + .012, h + .012, r + .006, 0, 0, 16), [[0, d * .3], [0, d * .3 + .025, .006], [-.02, d * .3 + .03]]), mats.trim)); if (screws) for (const x of [-1, 1]) for (const y of [-1, 1]) g.add(mesh(at(screw(.026), x * (w / 2 - r * .62), y * (h / 2 - r * .62), d - .003), mat === mats.alloy ? mats.graphite : mats.steel)); return g; };
  const legend = (s, x, y, z, o = {}) => { const l = label(M, s, { size: .05, color: INK, engraved: 1.2, weight: 600, spacing: .05, res: 900, ...o }); l.position.set(x, y, z + .0012); return l; };
  // ---- shared parts ----
  // body panel between z=a and z=b on a surface of revolution R(z), with softly broken edges
  const sleeve = (R, a, b, lift = 0) => { const n = 9, q = (z) => R(z) + lift, P = [[q(a) - .03, a], [q(a) - .005, a + .004], [q(a), a + .016]]; for (let i = 1; i < n; i++) { const z = a + (b - a) * i / n; P.push([q(z), z]); } P.push([q(b), b - .016], [q(b) - .005, b - .004], [q(b) - .03, b]); return revolve(P, { seg: 220, div: Math.max(90, Math.round((b - a) * 190)) }); };
  // finely ribbed grip ring around z, like a lens barrel
  const knurl = (r, h, { pitch = .034, d = .009 } = {}) => rim(flutes(r, Math.round(r * 6.2832 / pitch), d, { sharp: 1.4 }), [[-.02, -h / 2], [0, -h / 2, .008], [0, h / 2, .008], [-.02, h / 2]]);
  const ring = (r, h, t = .03, b = .01) => lathe([[r - t, -h / 2], [r, -h / 2, b], [r, h / 2, b], [r - t, h / 2]], { seg: 220 });
  // sunflower pattern of n points inside radius r
  const seeds = (n, r) => Array.from({ length: n }, (_, i) => { const q = r * Math.sqrt((i + .5) / n), a = i * 2.399963; return [q * Math.cos(a), q * Math.sin(a)]; });
  // round speaker face: real holes over a dark cavity
  const grille = (r, { n = 180, hole = .018, h = .03, mat = mats.alloy, keep = .9 } = {}) => group('', mesh(solid(circle(r, 160), { h, bevel: .01, holes: seeds(n, r * keep).map(([x, y]) => circle(hole, 14, x, y)), holeBevel: .003 }), mat), mesh(at(solid(circle(r * .97, 96), { h: .004, bevel: .001 }), 0, 0, -.03), mats.dark));
  // black tuned disc: grooves with a lead-out and a small label
  const record = (r, { label: lab = mats.orange } = {}) => { const g = group('', mesh(lathe([[r, 0], [r, .026, .01], [r * .94, .026, .003], [r * .93, .021, .002], [r * .66, .021, .002], [r * .65, .017, .002], [r * .62, .017, .002], [r * .61, .021, .002], [r * .32, .021, .002], [r * .3, .018, .003], [r * .24, .018]], { seg: 220 }), mats.vinyl), mesh(lathe([[r * .24, .016], [r * .24, .024, .004], [r * .05, .024, .003], [r * .045, .012], [.0004, .012]], { seg: 96 }), lab)); return g; };
  // ball-topped toggle, the one thing you want to touch
  const stick = (r = .05) => group('Toggle', mesh(lathe([[r * 1.25, 0], [r * 1.25, .012, .005], [r * .9, .014, .004], [r * .85, 0]], { seg: 72 }), mats.trim), mesh(lathe([[r * .5, 0], [r * .3, r * 1.1, r * .2], [r * .26, r * 2]], { seg: 40 }), mats.key), mesh(at(lathe([[.0005, -r * .9], [r * .5, -r * .84, r * .3], [r * .9, -r * .1, r * .8], [r * .5, r * .82, r * .5], [.0004, r * .9]], { seg: 64, bevelSeg: 12 }), 0, 0, r * 2.6), mats.orange));
  // engraved type bent round a barrel (axis z, centred on angle a) or along an arc on a flat face
  const bent = (s, r, a, z, o = {}) => { const l = legend(s, 0, 0, 0, o), { width: W, height: Hh } = l.geometry.parameters, q = withBake(new THREE.PlaneGeometry(W, Hh, 64, 1)), P = q.attributes.position, N = q.attributes.normal; for (let i = 0; i < P.count; i++) { const t = a + P.getX(i) / r, y = P.getY(i); P.setXYZ(i, (r + .0014) * Math.cos(t), (r + .0014) * Math.sin(t), z + y); N.setXYZ(i, Math.cos(t), Math.sin(t), 0); } l.geometry = q; l.position.set(0, 0, 0); return l; };
  const arc = (s, r, a, z, o = {}) => { const l = legend(s, 0, 0, 0, o), { width: W, height: Hh } = l.geometry.parameters, q = withBake(new THREE.PlaneGeometry(W, Hh, 64, 1)), P = q.attributes.position; for (let i = 0; i < P.count; i++) { const t = a - P.getX(i) / r, y = r + P.getY(i); P.setXYZ(i, y * Math.cos(t), y * Math.sin(t), z + .0014); } l.geometry = q; l.position.set(0, 0, 0); return l; };
  return { sleeve, knurl, ring, seeds, grille, record, stick, bent, arc, ...Object.fromEntries(Object.keys(mats).map((k) => [k, null])), mats, lamp, oled, text, knob, key, pod, legend };
}
// linear interpolation through [[z, r], ...]
export const profileOf = (pts) => { const c = new THREE.CatmullRomCurve3(pts.map(([z, r]) => new THREE.Vector3(z, r, 0)), false, 'centripetal').getSpacedPoints(300); return (z) => { if (z <= c[0].x) return c[0].y; for (let i = 1; i < c.length; i++) if (z <= c[i].x) { const a = c[i - 1], b = c[i]; return a.y + (b.y - a.y) * (z - a.x) / (b.x - a.x || 1); } return c.at(-1).y; }; };
// flat strap lying on a surface of revolution, from angle a0 at z0 to a1 at z1
export const strapOn = (R, z0, z1, a0, a1, w, t = .02, lift = .012, n = 26) => { const P = Array.from({ length: n }, (_, i) => { const k = i / (n - 1), z = z0 + (z1 - z0) * k, a = a0 + (a1 - a0) * k, r = R(z) + (typeof lift === 'function' ? lift(z) : lift); return [r * Math.cos(a), r * Math.sin(a), z]; }); return ribbon(P, w, t, { seg: 44, across: (k) => { const a = a0 + (a1 - a0) * k; return [-Math.sin(a), Math.cos(a), 0]; } }); };
export const turnX = (g, a = Math.PI / 2) => { g.rotation.y = a; return g; };
export const explodeWith = (ex) => (e = 0) => { for (const [o, d, b] of ex) o.position.set(b.x + d[0] * e, b.y + d[1] * e, b.z + d[2] * e); };
