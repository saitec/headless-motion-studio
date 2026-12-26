// Pocket tape recorder. Hard-surface reference object: blasted alloy, turned dial, OLED, soft keys, woven strap.
import { solid, lathe, rim, pocket, flutes, roundRect, circle, pill, poly, tube, ribbon, merge, at, screw, label, mesh, group, canvasTexture, FONT, sphere } from '../engine/kit.js';

export default function recorder({ M, THREE, options = {} }) {
  const W = 2, H = 3.3, F = .27, tint = { silver: '#b9babb', graphite: '#3a3b3e', sand: '#b7a68c' }[options.finish || 'silver'] || options.finish, accent = options.accent || '#e8420f';
  const dark = options.finish === 'graphite', ink = dark ? '#d9dadb' : '#161718';
  const alloy = M.make({ color: tint, metalness: 1, roughness: .44, finish: 'blasted', wear: .75, edgeWear: .55, under: [.86, .85, .83], bake: true });
  const trim = M.make({ color: '#a9aaad', metalness: 1, roughness: .2, wear: .5, bake: true });
  const inner = M.make({ color: '#0d0e10', roughness: .55, finish: 'moulded', wear: .5, bake: true });
  const turned = M.make({ color: '#c4c5c8', metalness: 1, roughness: .3, finish: 'brushed', brush: { kind: 'radial' }, anisotropy: .82, wear: .45, bake: true });
  const black = M.make({ color: '#15161a', metalness: 1, roughness: .38, finish: 'blasted', grain: .6, wear: .8, edgeWear: .8, bake: true });
  const key = M.make({ color: '#2e2f33', roughness: .46, finish: 'soft', wear: .7, specular: .045, bake: true });
  const orange = M.make({ color: accent, roughness: .4, finish: 'moulded', wear: .6, clearcoat: .25, clearcoatRoughness: .3, bake: true });
  const steel = M.make({ color: '#8f9094', metalness: 1, roughness: .27, wear: .7, bake: true });
  const rubber = M.make({ color: '#0f1011', roughness: .72, finish: 'moulded', wear: .6, bake: true });

  const dial = { x: -.2, y: -.27, r: .615 }, scr = { x: 0, y: .985, w: 1.68, h: .98 }, fad = { x: .73, y: -.27, w: .1, h: .98 }, keys = [-.69, -.23, .23, .69], ky = -1.27, kw = .39, kh = .33;
  const body = roundRect(W, H, .27, 0, 0, 22), g = group('Recorder'), parts = {}, ex = [];
  const part = (name, obj, off, anchor) => { obj.name = name; g.add(obj); parts[name] = obj; obj.userData.anchor = anchor; ex.push([obj, off, obj.position.clone()]); return obj; };

  const holes = [roundRect(scr.w, scr.h, .1, scr.x, scr.y, 12), circle(dial.r + .035, 128, dial.x, dial.y), pill(fad.w, fad.h, fad.x, fad.y), ...keys.map((x) => roundRect(kw, kh, .075, x, ky, 10)), ...Array.from({ length: 5 }, (_, i) => circle(.014, 20, .6 + i * .065, 1.557))];
  part('Front shell', group('', mesh(solid(body, { h: F, bevel: .045, holes, holeBevel: .012, seg: 8 }), alloy), mesh(at(solid(roundRect(W - .06, H - .06, .24), { h: .02, bevel: .003 }), 0, 0, -.012), inner)), [0, 0, .55], [.98, 1.2, .1]);
  part('Back shell', group('', mesh(at(solid(body, { h: F, bevel: .06, seg: 8 }), 0, 0, -.022, 0, Math.PI), alloy), mesh(at(solid(roundRect(W - .024, H - .024, .26), { h: .024, bevel: .001 }), 0, 0, -.024), inner)), [0, 0, -.5]);

  // display: black glass, bonded OLED, polished lip
  const ui = canvasTexture(336, 196, () => { }, { res: 1008 }); const uiW = 336, uiH = 196;
  const paint = (t) => {
    const c = ui.userData.g, k = ui.userData.k; c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, uiW, uiH);
    const T = (s, x, y, z, col = '#fff', a = 'left', w = 600) => { c.fillStyle = col; c.font = `${w} ${z}px ${FONT}`; c.textAlign = a; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); };
    const p = Math.max(0, t), mm = String(Math.floor((p + 754) / 60) % 60).padStart(2, '0'), ss = String(Math.floor(p + 754) % 60).padStart(2, '0'), cs = String(Math.floor((p % 1) * 100)).padStart(2, '0');
    if (Math.floor(p * 2) % 2 === 0) { c.fillStyle = '#ff3a1a'; c.beginPath(); c.arc(25, 24, 5.4, 0, 7); c.fill(); } T('REC', 37, 29, 14); T('48 kHz   24 bit', 92, 28.5, 12, '#8b9198', 'left', 500);
    c.strokeStyle = '#d9dee3'; c.lineWidth = 1.6; c.beginPath(); c.roundRect(287, 16, 28, 14, 3.5); c.stroke(); c.fillStyle = '#fff'; c.fillRect(290.5, 19.5, 16, 7); c.fillRect(316.5, 20.5, 2, 5);
    c.font = `600 47px ${FONT}`; c.letterSpacing = '-1.5px'; T(`${mm}:${ss}`, 17, 78, 47); const w = c.measureText(`${mm}:${ss}`).width; T(`.${cs}`, 18 + w, 78, 25, '#7f868d', 'left', 500); c.letterSpacing = '0px';
    const n = 76, x0 = 19, dx = 3.95, mid = 124; for (let i = 0; i < n; i++) { const u = i + p * 14, e = Math.abs(Math.sin(u * .21) * Math.sin(u * .083 + 1)) * .7 + Math.abs(Math.sin(u * 1.7 + Math.sin(u * .6) * 3)) * .38, h = 2.5 + 27 * e * e * (i < 58 ? 1 : 0), hot = i === 57; c.fillStyle = hot ? '#ff4a22' : i < 57 ? '#f3f6f8' : '#3b4046'; if (hot) c.fillRect(x0 + i * dx, mid - 31, 1.8, 62); else c.fillRect(x0 + i * dx, mid - h, 2, h * 2); }
    for (const [r, l] of [[0, 'L'], [1, 'R']]) { const y = 169 + r * 11; T(l, 18, y + 5.5, 8.5, '#8b9198'); const lv = .55 + .22 * Math.sin(p * 7.3 + r) + .16 * Math.sin(p * 17.1 + r * 2); for (let i = 0; i < 48; i++) { c.fillStyle = i / 48 < lv ? (i > 40 ? '#ff4a22' : '#e9edf0') : '#24282c'; c.fillRect(30 + i * 5.96, y, 4.1, 5); } }
    ui.needsUpdate = true;
  };
  const glass = M.make({ color: '#040506', roughness: .1, specular: .034, wear: .55, dust: .8, bake: true, screen: { map: ui, width: 336, height: 196, size: [scr.w - .1, scr.h - .07], depth: .012 }, emissiveIntensity: 1.9 });
  part('OLED display', group('', mesh(at(solid(roundRect(scr.w - .035, scr.h - .035, .085, 0, 0, 12), { h: .05, bevel: .018, seg: 6 }), scr.x, scr.y, F - .062), glass), mesh(at(rim(roundRect(scr.w, scr.h, .1, 0, 0, 12), [[-.016, -.05, 0, .1], [-.016, -.012, .002, .4], [-.002, -.004, .004]]), scr.x, scr.y, F), trim)), [0, 0, 1.15], [scr.x + .5, scr.y + .3, F]);

  // dial: fluted black skirt, spun face, finger dimple
  const D = group('Jog dial'); D.position.set(dial.x, dial.y, F - .05); const dr = dial.r, dim = [.33, .235];
  D.add(mesh(rim(flutes(dr, 132, .011, { per: 8, sharp: 1.2 }), [[0, -.05], [0, .118, .012], [-.032, .126, .004]]), black),
    mesh(lathe([[dr - .02, .1], [dr - .02, .142, .012], [dr - .055, .15, .006], [dr - .07, .15]], { seg: 192, bevelSeg: 7 }), trim),
    mesh(at(solid(circle(dr - .052, 160), { h: .02, bevel: .001, holes: [circle(.15, 96, ...dim)], holeBevel: .004, floor: false }), 0, 0, .1312), turned));
  const dimple = lathe(Array.from({ length: 15 }, (_, i) => { const r = .1535 * (1 - i / 14) + .0003; return [r, .1495 - .048 * (1 - (r / .1535) ** 2), .02]; }), { seg: 96, bevelSeg: 3 });
  const dm = group('', mesh(dimple, turned), mesh(lathe([[.1635, .1495], [.163, .1535, .003], [.146, .1535, .003], [.146, .148]], { seg: 96 }), trim)); dm.position.set(...dim, 0); D.add(dm);
  D.add(mesh(at(solid(pill(.02, .16), { h: .004, bevel: .001 }), 0, dr - .16, .1495), M.make({ color: accent, roughness: .4, wear: .2, bake: true })));
  part('Jog dial', D, [0, 0, 1.7], [-.3, .2, .15]);
  g.add(mesh(at(pocket(circle(dr + .035, 128), { d: .2, lip: .002, ao: .15 }), dial.x, dial.y, F - .012), inner));

  // fader
  const fcap = group('Fader', mesh(solid(roundRect(.2, .3, .045, 0, 0, 10), { h: .12, bevel: .02, seg: 6 }), key), mesh(at(solid(pill(.15, .016), { h: .003, bevel: .001 }), 0, 0, .1185), M.make({ color: '#f1f1ee', roughness: .5, bake: true })), ...[-1, 1].flatMap((s) => [.06, .09, .12].map((y) => mesh(at(tube([[-.07, 0, 0], [.07, 0, 0]], .0055, { seg: 4, sides: 10 }), 0, s * y, .1195), key)))); fcap.position.set(fad.x, fad.y + .15, F + .012);
  part('Fader', fcap, [0, 0, 1.35], [.1, 0, .1]);
  g.add(mesh(at(pocket(pill(fad.w, fad.h), { d: .14, lip: .002, ao: .2 }), fad.x, fad.y, F - .012), inner));

  // keys with cut icons
  const icon = (d) => ({ w: .2, h: .2, res: 256, draw: (c, w, h) => { c.translate(w / 2, h / 2); c.lineWidth = 1.7; d(c); } });
  const icons = [(c) => { c.beginPath(); c.arc(0, 0, 4.6, 0, 7); c.fill(); }, (c) => { c.beginPath(); c.moveTo(-3.4, -5); c.lineTo(5.2, 0); c.lineTo(-3.4, 5); c.closePath(); c.fill(); }, (c) => { c.fillRect(-4.2, -4.2, 8.4, 8.4); }, (c) => { for (const x of [-4.6, 1]) { c.beginPath(); c.moveTo(x, -4.4); c.lineTo(x + 5, 0); c.lineTo(x, 4.4); c.closePath(); c.fill(); } }];
  const ks = group('Keys'); keys.forEach((x, i) => { const k = group('key' + i, mesh(solid(roundRect(kw - .03, kh - .03, .065, 0, 0, 12), { h: .14, bevel: .028, seg: 7 }), i ? key : orange)); const l = label(M, '', { ...icon(icons[i]), color: i ? '#dfe1e2' : '#fff4ec', roughness: .45 }); l.position.z = .1414; k.add(l); k.position.set(x, ky, F - .07); ks.add(k); });
  part('Keys', ks, [0, 0, .95], [.69, ky, F]);

  // legends, screws, side hardware
  const legend = (s, x, y, o = {}) => { const l = label(M, s, { size: .05, color: ink, engraved: 1.3, weight: 600, spacing: .06, ...o }); l.position.set(x, y, F + .0012); g.add(l); return l; };
  legend('LB—1', -.8, 1.557, { size: .062, align: 'left', w: .3 }).position.x = -.68; legend('FIELD RECORDER', -.22, 1.556, { size: .044 });
  ['REC', 'PLAY', 'STOP', 'SKIP'].forEach((s, i) => legend(s, keys[i], ky + .222, { size: .04 }));
  legend('GAIN', fad.x, fad.y + .575, { size: .04 }); for (let i = 0; i <= 10; i++) { const y = fad.y - .4 + i * .08; g.add(mesh(at(solid(pill(i % 5 ? .028 : .046, .007), { h: .0015, bevel: .0004 }), fad.x + .125, y, F), M.make({ color: ink, roughness: .5, wear: 0, bake: true }))); }
  const ticks = label(M, '', { w: 1.6, h: 1.6, res: 1500, color: ink, engraved: 1.2, draw: (c, w, h) => { c.translate(w / 2, h / 2); for (let i = 0; i < 60; i++) { c.save(); c.rotate(i * Math.PI / 30); c.fillRect(-.35, -72.5, i % 5 ? .7 : 1.1, i % 5 ? 2.6 : 4.4); c.restore(); } } }); ticks.position.set(dial.x, dial.y, F + .0012); g.add(ticks);
  for (const [x, y] of [[-.9, -1.55], [.9, -1.55]]) { g.add(mesh(at(screw(.042), x, y, F - .004), steel)); }
  const wheel = mesh(at(rim(flutes(.3, 72, .014, { per: 8, sharp: 1.1 }), [[-.02, -.07], [0, -.055, .008], [0, .055, .008], [-.02, .07], [-.29, .07]]), 0, 0, 0, Math.PI / 2 * 0), black); wheel.position.set(.84, .98, .0); wheel.rotation.x = 0; part('Level wheel', group('', wheel), [.5, 0, 0], [1.14, .98, 0]);
  const side = group('Side key', mesh(at(solid(pill(.13, .42), { h: .05, bevel: .018, seg: 6 }), 0, 0, 0, 0, -Math.PI / 2, 0), orange)); side.position.set(-.985, .75, .1); part('Side key', side, [-.5, 0, 0], [-.05, 0, 0]);
  for (const [x, r] of [[-.55, .085], [-.28, .085], [.06, .05]]) { const j = group('', mesh(at(lathe([[r * 1.35, -.02], [r * 1.35, .012, .005], [r * 1.02, .016, .005], [r, -.12, 0, .1]], { seg: 64 }), 0, 0, 0, -Math.PI / 2), steel), mesh(at(solid(circle(r * 1.01, 48), { h: .01, bevel: .001 }), 0, 0, 0, -Math.PI / 2).translate(0, -.09, 0), inner)); j.position.set(x, H / 2, .02); g.add(j); }

  // strap: pin, ring, webbing
  const cloth = M.make({ color: options.strap || '#a3170e', roughness: .72, finish: 'weave', uvSpace: [3.6, 3.6], anisotropy: .5, sheen: '#ff8a70', wear: .5, side: THREE.DoubleSide, bake: true });
  const st = group('Strap'); st.position.set(.72, H / 2, 0);
  st.add(mesh(at(lathe([[.075, -.02], [.075, .02, .008], [.045, .03, .01], [.036, .06, .01], [.036, .1]], { seg: 48 }), 0, 0, 0, -Math.PI / 2), steel), mesh(tube(Array.from({ length: 24 }, (_, i) => [.085 * Math.cos(i / 24 * 6.2832), .17 + .085 * Math.sin(i / 24 * 6.2832), 0]), .02, { closed: true, seg: 72, sides: 14, caps: false }), steel));
  const loop = [[0, .235, .012], [.045, .36, .045], [.17, .49, .09], [.34, .46, .1], [.45, .24, .07], [.485, -.12, .03], [.47, -.55, .01], [.41, -.95, .03], [.31, -1.12, .08], [.225, -.96, .14], [.215, -.55, .17], [.235, -.12, .15], [.235, .16, .1], [.17, .32, .02], [.08, .33, -.04], [.015, .235, -.03]];
  const web = group('', mesh(ribbon(loop, .2, .02, { seg: 260, across: (t) => [Math.sin(t * 3.1) * .5, .1, 1] }), cloth)); st.add(web); part('Strap', st, [.4, .4, 0], [.76, -.35, .05]);

  paint(0); let last = -1;
  return {
    group: g, parts, radius: 2.1, focus: [0, .3, F],
    pose: { rx: 0, ry: 0, rz: 0 },
    update(t, p = {}, hold = t) {
      const e = p.explode || 0; for (const [o, d, b] of ex) o.position.set(b.x + d[0] * e, b.y + d[1] * e, b.z + d[2] * e);
      if (hold !== last) { paint(hold); last = hold; }
      D.rotation.z = -(p.turn ?? t * 1.1) + .5; web.rotation.z = .03 * Math.sin(t * 1.3); fcap.position.y = ex.find((q) => q[0] === fcap)[2].y + .08 * Math.sin(t * .9);
      ks.children[0].position.z = F - .07 - (p.press ?? .028);
    },
  };
}
