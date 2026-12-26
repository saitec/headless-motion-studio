// Ambient occlusion for geometry that did not come from the kit. Casts a small cosine-weighted ray fan from every
// vertex against a BVH of the whole object and stores the result in the `bake` attribute.
// Parts that let light through also get their thickness, measured inwards the same way.
import * as THREE from 'three/webgpu';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export function bakeAO(root, { radius = .8, rays = 40, maxVertices = 160000 } = {}) {
  root.updateMatrixWorld(true); const list = [], geos = []; root.traverse((m) => { if (m.isMesh) list.push(m); });
  for (const m of list) { const g = new THREE.BufferGeometry(), s = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; g.setAttribute('position', s.attributes.position.clone()); if (!m.material.userData.glass) geos.push(g.applyMatrix4(m.matrixWorld)); }
  if (!geos.length) return; const all = mergeGeometries(geos), bvh = new MeshBVH(all), dirs = [], ray = new THREE.Ray(), n = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < rays; i++) { const u = (i + .5) / rays, a = i * 2.399963, r = Math.sqrt(u); dirs.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u))); }
  for (const m of list) { const { position: P, normal: N, bake: B } = m.geometry.attributes; if (!B || P.count > maxVertices) continue; const nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); q.setFromUnitVectors(up, n); ray.origin.copy(p).addScaledVector(n, .004); let o = 0; for (const d of dirs) { ray.direction.copy(d).applyQuaternion(q); const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (h && h.distance < radius) o += 1 - h.distance / radius; } B.setX(i, Math.max(.05, 1 - o / rays));
      if (m.material.userData.options?.translucent) { let t = 0, k = 0; ray.origin.copy(p).addScaledVector(n, -.004); for (let j = 0; j < rays; j += 3) { ray.direction.copy(dirs[j]).applyQuaternion(q).negate(); const h = bvh.raycastFirst(ray, THREE.DoubleSide), w = dirs[j].z; k += w; t += w * Math.min(h ? h.distance : 3, 3); } B.setZ(i, Math.max(.004, t / k)); } }
      B.needsUpdate = true; }
}
