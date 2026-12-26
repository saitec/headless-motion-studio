// An ordinary three.js model with ordinary materials. Nothing in here knows about the studio.
import * as THREE from 'three/webgpu';
export function kettle() {
  const g = new THREE.Group(), v = (l) => l.map(([x, y]) => new THREE.Vector2(x, y)), add = (name, geo, mat) => { const m = new THREE.Mesh(geo, mat); m.name = name; g.add(m); };
  const steel = new THREE.MeshStandardMaterial({ name: 'steel', color: '#b4b6ba', metalness: 1, roughness: .28 }), black = new THREE.MeshStandardMaterial({ name: 'black', color: '#1c1d20', roughness: .5 }), orange = new THREE.MeshStandardMaterial({ name: 'orange', color: '#ff5a14', roughness: .4 });
  const curve = (l) => new THREE.CatmullRomCurve3(l.map((p) => new THREE.Vector3(...p)));
  add('Body', new THREE.LatheGeometry(new THREE.SplineCurve(v([[1.12, -.95], [1.14, -.7], [1.05, -.2], [.86, .35], [.7, .72]])).getPoints(60), 128), steel);
  add('Base', new THREE.LatheGeometry(v([[0, -1.2], [1.18, -1.2], [1.22, -1.18], [1.24, -1.14], [1.24, -1.02], [1.22, -.98], [1.18, -.96], [0, -.96]]), 128), black);
  add('Lid', new THREE.LatheGeometry(v([[.72, .7], [.74, .72], [.74, .78], [.72, .81], [.6, .87], [.3, .93], [0, .95]]), 128), steel);
  add('Knob', new THREE.LatheGeometry(v([[.08, .93], [.08, 1.02], [.17, 1.05], [.2, 1.09], [.2, 1.17], [.17, 1.21], [0, 1.23]]), 96), orange);
  add('Spout', new THREE.TubeGeometry(curve([[.85, -.55, 0], [1.3, -.35, 0], [1.42, .15, 0], [1.72, .55, 0]]), 80, .13, 32), steel);
  add('Lip', new THREE.TorusGeometry(.13, .022, 20, 64).rotateX(-Math.PI / 2).rotateZ(-.64).translate(1.72, .55, 0), steel); add('Mouth', new THREE.CircleGeometry(.128, 48).rotateX(-Math.PI / 2).rotateZ(-.64).translate(1.715, .543, 0), black);
  add('Handle', new THREE.TubeGeometry(curve([[-.72, .6, 0], [-1.25, .78, 0], [-1.6, .4, 0], [-1.52, -.2, 0], [-1.02, -.5, 0]]), 100, .12, 32), black);
  return g;
}
