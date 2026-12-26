// Any geometry in the studio look: a built-in form, your own BufferGeometry, or a GLB file.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { withBake, mesh, group, solid, sphere, roundRect, brilliant, facetsOf } from '../engine/kit.js';
import { LOOKS } from '../engine/looks.js';
import { bakeAO } from '../engine/bake.js';
import { dress } from '../engine/dress.js';
export const FORMS = {
  knot: (T) => new T.TorusKnotGeometry(1, .36, 420, 56), torus: (T) => new T.TorusGeometry(1.1, .46, 72, 200), sphere: () => sphere(1.35, 160), gem: (T) => new T.IcosahedronGeometry(1.45, 0),
  brilliant: () => brilliant(1.6).rotateX(-1.15), cube: () => solid(roundRect(2, 2, .32, 0, 0, 14), { h: 2, bevel: .13, back: .13, seg: 14 }).translate(0, 0, -1),
};
export default async function shape({ M, THREE, options = {} }) {
  const g = group('Shape'), parts = {}, look = options.look || 'chrome', mat = () => M.look(look, options.material || {});
  if (options.glb) {
    const L = new GLTFLoader(), d = options.glb instanceof ArrayBuffer ? await L.parseAsync(options.glb, '') : await L.loadAsync(options.glb);
    return dress(d.scene, M, { look: options.look, looks: options.looks, material: options.look ? options.material : {}, ao: options.ao !== false });
  } else { const geo = withBake(options.geometry || (FORMS[options.form] || FORMS.knot)(THREE)); if (['gem', 'brilliant'].includes(options.form) && LOOKS[look]?.solid) options.material = { facets: facetsOf(geo), ...options.material }; parts.Form = mesh(geo, mat(), 'Form'); g.add(parts.Form); if (options.ao !== false && !parts.Form.material.userData.glass) bakeAO(g, { radius: .9 }); }
  return { group: g, parts, radius: 2.1, focus: null, pose: { rx: 0, ry: 0, rz: 0 }, update() { } };
}
