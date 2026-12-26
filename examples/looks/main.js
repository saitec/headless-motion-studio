// Draws one finish at a time on a test piece with a dome, a groove, a thin lip and sharp edges. Used by `npm run looks`.
import * as THREE from 'three/webgpu';
import { createRealism, LOOKS, kit, bakeAO } from '../../packages/lightbox/src/engine/index.js';
const { lathe, withBake, group, mesh, sphere } = kit, q = new URLSearchParams(location.search), size = +(q.get('size') || 360), R = await createRealism(document.querySelector('canvas'), { width: size, height: size, light: { preset: 'signature', backdrop: 'graphite' }, offscreen: true, forceWebGL: q.has('webgl') });
const piece = () => { const g = lathe([[.0004, -1.15], [1.1, -1.15, .08], [1.14, -.86, .05], [.8, -.74, .06], [.86, -.6, .05], [1.28, -.42, .1], [1.34, .22, .5], [.98, .86, .4], [.5, 1.02, .05], [.44, .93, .03], [.0004, .96]], { seg: 180, bevelSeg: 9 }); g.rotateX(-Math.PI / 2); return withBake(g); };
window.names = Object.keys(LOOKS);
window.draw = async (look, { az = 26, el = 16, dist = 9.4, fov = 22, samples = 8, material = {}, light, table, ball, target = [0, 0, 0] } = {}) => {
  R.clear(); const stone = ['diamond', 'ruby'].includes(look) && kit.brilliant(1.5).rotateX(-1.15).translate(0, .1, 0); if (stone) stone.userData.facets = kit.facetsOf(stone);
  const m = look === 'fur' ? null : R.M.look(look, { ...(stone ? { facets: stone.userData.facets } : {}), ...material }), g = m ? group('Swatch', mesh(stone || (ball ? sphere(1.05, 128) : piece()), m)) : kit.fur(sphere(1.15, 96), R.M, { color: '#a5713e', tip: '#e3b98a', length: .3, ...material }); if (m && !m.userData.glass) bakeAO(g, { radius: .8, rays: 24 });
  if (table) { const t = mesh(withBake(new THREE.BoxGeometry(7, .2, 7)), R.M.look('paper', { color: '#d9d2c4', ...(table === true ? {} : table) }), 'Table'); t.position.y = -(ball || 1.32) - .1; g.add(t); } // something for shadows and bent light to land on
  if (light) R.light(light); R.add({ group: g, radius: 1.9 }); R.camera({ az: 26, el, dist, fov, fstop: 0, target }); R.camera({ az }); R.still({ samples });
  const b = await R.blob(), f = new FileReader(); return new Promise((ok) => { f.onload = () => ok(f.result); f.readAsDataURL(b); });
};
window.ready = true;
