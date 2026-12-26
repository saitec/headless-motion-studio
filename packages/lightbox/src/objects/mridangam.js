// மிருதங்கம் / Mridangam. The double-headed barrel drum of Carnatic music, rebuilt as one machined object.
// What each part was: leather lacing -> V-shaped inlaid rails, wooden dowels -> knurled tuning rollers, the black tuned
// paste on the right head -> a grooved disc, the open bass head -> a speaker face, the player's lap -> a leather waist.
import { solid, lathe, roundRect, circle, merge, at, mesh, group } from '../engine/kit.js';
import { hardware, profileOf, strapOn, explodeWith, INK, PAPER, AMBER } from './hardware.js';

export default function mridangam({ M, THREE, options = {} }) {
  const K = hardware(M), { mats } = K, g = group('Mridangam'), parts = {}, ex = [], add = (n, o, d, a) => { o.name = n; g.add(o); parts[n] = o; o.userData.anchor = a; ex.push([o, d, o.position.clone()]); return o; };
  const L = 1.72, R = profileOf([[-L, .73], [-1.1, .93], [-.35, 1.03], [.5, .96], [1.2, .78], [L, .62]]); // fattest left of centre, like the real one
  const w0 = -.86, w1 = .44; // leather waist
  add('Left shell', mesh(K.sleeve(R, -L + .02, w0 - .012), mats.alloy), [0, 0, -.45], [.6, .6, -1.2]); add('Right shell', mesh(K.sleeve(R, w1 + .012, L - .02), mats.alloy), [0, 0, .45], [.6, .5, 1.1]);
  add('Waist', group('', mesh(K.sleeve(R, w0 + .03, w1 - .03, -.006), mats.leather), mesh(K.sleeve(R, w0 - .03, w1 + .03, -.035), mats.dark), ...[w0 + .009, w1 - .009].map((z) => mesh(at(K.ring(R(z) + .006, .03, .04, .006), 0, 0, z), mats.trim))), [0, 0, 0], [.7, .7, -.2]);
  // rails: the old zigzag lacing, now flush inlays that meet in pairs
  const S = [], n = 28; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, d = (i % 2 ? 1 : -1) * .062; S.push(strapOn(R, -L + .15, w0 - .1, a, a + d, .024, .012, .0025, 30), strapOn(R, w1 + .1, L - .15, a, a + d, .024, .012, .0025, 30)); } add('Rails', mesh(merge(S), mats.key), [0, 0, 0], [.6, .75, .9]);

  const head = (r, right) => { // local +Z looks away from the drum
    const h = group(''); h.add(mesh(at(K.knurl(r + .075, .15), 0, 0, -.03), mats.graphite), mesh(at(K.ring(r + .06, .035), 0, 0, -.13), mats.dark), mesh(at(K.ring(r + .082, .026, .05, .008), 0, 0, .06), mats.trim));
    const halo = K.lamp(at(K.ring(r + .064, .012, .02, .004), 0, 0, -.115), AMBER, 2.2); h.add(halo.mesh); h.ring = halo;
    if (right) { h.add(mesh(lathe([[r + .05, .03], [r + .045, .085, .025], [r * .66, .078, .01], [r * .64, .05]], { seg: 200, bevelSeg: 8 }), mats.pad)); const rec = K.record(r * .635); rec.position.z = .052; h.add(rec, K.arc('மிருதங்கம்', r * .83, Math.PI / 2, .0815, { size: .062, weight: 700, spacing: 0 }), K.arc('RIGHT  C#', r * .84, -Math.PI / 2, .0815, { size: .034 })); }
    else { h.add(mesh(lathe([[r + .05, .03], [r + .045, .085, .025], [r * .9, .08, .01], [r * .88, .05]], { seg: 200, bevelSeg: 8 }), mats.pad)); const gr = K.grille(r * .87, { n: 340, hole: .0165 }); gr.position.z = .045; h.add(gr); } return h;
  };
  const A = head(R(L), true); A.position.z = L; add('Right head', A, [0, 0, .95], [.1, .2, .1]); const B = head(R(-L), false); B.rotation.y = Math.PI; B.position.z = -L; add('Left head', B, [0, 0, -.95], [0, .1, .1]);
  // tuning rollers let into the right shell; one is live
  const dw = group('Rollers'); for (let i = 0; i < 14; i++) { const a = (i * 2 + .5) / 28 * Math.PI * 2 + .11, z = .98, r = R(z), p = group('', mesh(K.knurl(.05, .16, { pitch: .022, d: .006 }), i === 13 ? mats.orange : mats.trim), mesh(at(solid(circle(.034, 32), { h: .2, bevel: .006, back: .006 }), 0, 0, -.1), mats.dark)); p.position.set((r - .012) * Math.cos(a), (r - .012) * Math.sin(a), z); p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.sin(a), Math.cos(a), 0)); dw.add(p); } add('Rollers', dw, [0, 0, .7], [0, .85, .98]);

  // tala computer: one slab growing out of the waist, facing +X
  const P = group('Tala computer'), pw = 1.2, ph = .7, pd = .26, bz = -.21; P.position.set(R(bz) - .1, 0, bz); P.rotation.y = Math.PI / 2; P.add(K.pod(pw, ph, pd, { mat: mats.alloy, r: .12, bevel: .04, holes: [roundRect(.7, .36, .08, -.17, .095, 12)] }));
  const syl = ['தா', 'தி', 'தோம்', 'நம்', 'தா', 'கி', 'ட', 'தோம்'];
  const ui = K.oled(.68, .34, (c, w, h, t) => { const b = t * 2.4, i = Math.floor(b) % 8, f = b % 1; K.text(c, 'ஆதி', 8, 14, 9, {}); K.text(c, '144', w - 8, 14, 9, { color: '#8b8f95', align: 'right' }); K.text(c, syl[i], w / 2, 43, 27, { align: 'center', weight: 700 });
    for (let k = 0; k < 8; k++) { const x = 10 + k * (w - 20) / 7, on = k === i, big = k === 0 || k === 4 || k === 6; c.fillStyle = on ? '#ff5a1f' : k < i ? '#e6e8ec' : '#3a3c41'; const H = big ? 7 : 4; c.fillRect(x - 1.5 - (on ? 1.2 * (1 - f) : 0), h - 7 - H, 3 + (on ? 2.4 * (1 - f) : 0), H); } }, { px: 200, r: .07 }); ui.position.set(-.17, .095, pd - .012); P.add(ui);
  const kn = K.knob(.125, { h: .12 }); kn.position.set(.4, .13, pd); const tg = K.stick(.044); tg.position.set(.4, -.17, pd); tg.rotation.y = .32; P.add(kn, tg); for (let i = 0; i < 4; i++) { const k = K.key(.125, .085, i ? mats.key : mats.orange, .05); k.position.set(-.395 + i * .15, -.205, pd - .01); P.add(k); }
  P.add(K.legend('சுருதி', .4, .3, pd, { size: .034, spacing: 0 }), K.legend('தாளம்', .4, -.27, pd, { size: .034, spacing: 0 })); add('Tala computer', P, [1, 0, 0], [-.1, .1, pd]);
  g.add(K.bent('M—32   DOUBLE HEAD DRUM', R(-1.02), .0, -.98, { size: .04 }).rotateZ(0));
  const root = group('', g), pull = explodeWith(ex); root.rotation.order = 'YXZ';
  return { group: root, parts, radius: 2.25, focus: [1.1, .1, -.1], pose: { rx: 0, ry: 0, rz: 0 }, update(t, p = {}, hold = t) { pull(p.explode); ui.paint(hold); const f = (t * 2.4) % 1, e = Math.exp(-f * 4), i = Math.floor(t * 2.4) % 8; A.ring.level(.25 + e * (i % 2 ? .4 : 1)); B.ring.level(.25 + e * (i % 4 ? .1 : 1)); kn.rotation.z = -.6 + .3 * Math.sin(t * .8); tg.rotation.y = .32 * Math.cos(t * 1.2); } };
}
