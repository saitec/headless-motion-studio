// Turns ordinary three.js meshes into studio ones: same shape and colours, but with the surfaces, grain and wear from materials.js.
import * as THREE from 'three/webgpu';
import { withBake, group, mesh } from './kit.js';
import { bakeAO } from './bake.js';

// Any three.js material -> options for M.make
export const translate = (s) => ({ color: '#' + (s.color?.getHexString() ?? '888888'), map: s.map || null, metalness: s.metalness ?? 0, roughness: Math.max(.05, s.roughness ?? .5), clearcoat: s.clearcoat || 0, clearcoatRoughness: s.clearcoatRoughness || .05, emissive: s.emissive && s.emissive.getHex() ? '#' + s.emissive.getHexString() : null, emissiveIntensity: (s.emissiveIntensity ?? 1) * 2, finish: (s.metalness ?? 0) > .5 ? 'blasted' : 'moulded', grain: .5, wear: .5, bake: true, side: s.side });

// look: one finish for everything. looks: { 'mesh or material name': 'brass' or { look: 'brass', roughness: .3 } }.
// By default the object is centred, scaled to `size` units and flattened, because grain and lens are tuned for that size.
// keep: true leaves the hierarchy alone so parts can still be animated. The object must then already be 3 to 4 units big, with no scaling on its nodes.
export function dress(root, M, { look, looks = {}, material = {}, size = 3.4, ao = true, keep = false } = {}) {
  root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), c = box.getCenter(new THREE.Vector3()), k = size / Math.max(...box.getSize(new THREE.Vector3()).toArray());
  const g = keep ? root : group(root.name || 'Object'), parts = {}, list = [], cache = new Map(); root.traverse((m) => { if (m.isMesh) list.push(m); });
  list.forEach((m, i) => {
    const s = Array.isArray(m.material) ? m.material[0] : m.material, pick = looks[m.name] || looks[s.name], over = typeof pick === 'string' ? { look: pick } : pick, key = s.uuid + (over ? m.name + s.name : ''); let mt = cache.get(key);
    if (!mt) { mt = over ? M.look(over.look || look || 'plastic', over) : look ? M.look(look, material) : s.transmission > .2 ? M.look('glass', { color: translate(s).color, roughness: translate(s).roughness, ior: s.ior || 1.5 }) : M.make({ ...translate(s), ...material }); cache.set(key, mt); }
    const geo = m.geometry.clone(); if (!keep) geo.applyMatrix4(m.matrixWorld).translate(-c.x, -c.y, -c.z).scale(k, k, k); if (!geo.attributes.normal) geo.computeVertexNormals(); withBake(geo);
    let name = m.name || 'part' + i; while (parts[name]) name += '_'; if (keep) { m.geometry = geo; m.material = mt; parts[name] = m; } else g.add(parts[name] = mesh(geo, mt, name));
  });
  if (ao) bakeAO(g, { radius: .7 });
  return { group: g, parts, radius: keep ? box.getSize(new THREE.Vector3()).length() / 2 : size * .62, focus: null, pose: { rx: 0, ry: 0, rz: 0 }, update() { } };
}
