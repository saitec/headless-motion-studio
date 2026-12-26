// The whole family on one dark sweep, as a poster shot.
import mridangam from './mridangam.js'; import thavil from './thavil.js'; import nadaswaram from './nadaswaram.js'; import tabla from './tabla.js'; import veena from './veena.js'; import yazh from './yazh.js'; import parai from './parai.js';
import { group, mesh, withBake } from '../engine/kit.js';
export default function ensemble(ctx) {
  const { M, THREE } = ctx, g = group('Ensemble'), parts = {}, all = [], put = (f, x, y, z, s, rx = 0, ry = 0, rz = 0) => { const o = f(ctx), h = group(o.group.name, o.group); h.position.set(x, y, z); h.scale.setScalar(s); h.rotation.set(rx, ry, rz, 'YXZ'); g.add(h); all.push(o); for (const k in o.parts) parts[`${f.name}/${k}`] = o.parts[k]; };
  put(parai, .1, 1.95, -1.25, .88, -.1, 0, 0); put(yazh, -1.3, 1.35, -.35, .6, 0, .3, 0); put(veena, 1.36, 1.35, -.3, .6, -.06, .22, -.12); put(nadaswaram, .1, .95, .15, .52, 0, 0, 0); put(thavil, -.98, -.42, .35, .56, 0, -.85, 0); put(mridangam, .98, -.5, .45, .56, 0, -.95, 0); put(tabla, 0, -1.2, 1.4, .5, 0, .12, 0);
  const f = withBake(new THREE.PlaneGeometry(40, 40)); f.rotateX(-Math.PI / 2); const fl = mesh(f, M.make({ color: '#888', roughness: .5, floor: { radius: 6, shadow: .95, reflect: .2, rough: .3 }, wear: 0, bake: true })); fl.position.y = -1.8; g.add(fl);
  return { group: g, parts, radius: 3.2, hang: 0, focus: [0, 0, .7], pose: {}, update(t, p, hold) { all.forEach((o) => o.update(t, {}, hold)); } };
}
