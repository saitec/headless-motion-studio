// Any geometry in the studio look: a built-in form, your own BufferGeometry, or a GLB file.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { withBake, mesh, group, solid, sphere, roundRect } from '../engine/kit.js';
import { bakeAO } from '../engine/bake.js';
export const FORMS = {
  knot: (T) => new T.TorusKnotGeometry(1, .36, 420, 56), torus: (T) => new T.TorusGeometry(1.1, .46, 72, 200), sphere: () => sphere(1.35, 160), gem: (T) => new T.IcosahedronGeometry(1.45, 0),
  cube: () => solid(roundRect(2, 2, .32, 0, 0, 14), { h: 2, bevel: .13, back: .13, seg: 14 }).translate(0, 0, -1),
};
export default async function shape({ M, THREE, options = {} }) {
  const g = group('Shape'), parts = {}, look = options.look || 'chrome', mat = () => M.look(look, options.material || {});
  if (options.glb) {
    const L = new GLTFLoader(), d = options.glb instanceof ArrayBuffer ? await L.parseAsync(options.glb, '') : await L.loadAsync(options.glb), box = new THREE.Box3().setFromObject(d.scene), c = box.getCenter(new THREE.Vector3()), k = 3.4 / Math.max(...box.getSize(new THREE.Vector3()).toArray()); d.scene.updateMatrixWorld(true);
    let i = 0; const list = [], cache = new Map(); d.scene.traverse((m) => { if (m.isMesh) list.push(m); });
    for (const m of list) { // geometry is moved into studio units; materials are translated, or replaced when a look is given
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld).translate(-c.x, -c.y, -c.z).scale(k, k, k); if (!geo.attributes.normal) geo.computeVertexNormals(); withBake(geo);
      const s = Array.isArray(m.material) ? m.material[0] : m.material, over = options.looks?.[m.name] || options.looks?.[s.name], key = s.uuid + (over ? m.name + s.name : ''); let mt = cache.get(key);
      if (!mt) { const pbr = { color: '#' + (s.color?.getHexString() ?? '888888'), map: s.map || null, metalness: s.metalness ?? 0, roughness: Math.max(.05, s.roughness ?? .5), clearcoat: s.clearcoat || 0, clearcoatRoughness: s.clearcoatRoughness || .05, emissive: s.emissive && s.emissive.getHex() ? '#' + s.emissive.getHexString() : null, emissiveIntensity: (s.emissiveIntensity ?? 1) * 2, finish: (s.metalness ?? 0) > .5 ? 'blasted' : 'moulded', grain: .5, wear: .5, bake: true, side: s.side };
        mt = over ? M.look(over.look || look, over) : options.look ? mat() : s.transmission > .2 ? M.look('glass', { color: pbr.color, roughness: pbr.roughness, ior: s.ior || 1.5 }) : M.make(pbr); cache.set(key, mt); }
      const q = mesh(geo, mt, m.name || 'part' + i++); parts[q.name] = q; g.add(q); }
    if (options.ao !== false) bakeAO(g, { radius: .7 });
  } else { const geo = withBake(options.geometry || (FORMS[options.form] || FORMS.knot)(THREE)); parts.Form = mesh(geo, mat(), 'Form'); g.add(parts.Form); if (options.ao !== false && !parts.Form.material.userData.glass) bakeAO(g, { radius: .9 }); }
  return { group: g, parts, radius: 2.1, focus: null, pose: { rx: 0, ry: 0, rz: 0 }, update() { } };
}
