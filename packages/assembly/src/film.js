// One take: where the camera is, what the car does, when the lamps come on.
import * as THREE from 'three';
import { V, ss } from './surf.js';
import { look } from './looks.js';
import { T } from './car.js';
import { eye } from './camera.js';
export const LENGTH = 24.3;
const { PI, sin, cos } = Math, one = new THREE.Matrix4();
const drive = (t) => { const u = Math.max(0, t - T.go); return u < 1.4 ? 1.9 * u ** 3 / 1.4 : 1.9 * (1.4 ** 2 + 3 * 1.4 * (u - 1.4) + 2.6 * (u - 1.4) ** 2); };
export const live = {
  drive,
  spin(t, c) { const d = drive(t); if (!d) return one; return new THREE.Matrix4().makeTranslation(...c).multiply(new THREE.Matrix4().makeRotationZ(-d / .362)).multiply(new THREE.Matrix4().makeTranslation(-c[0], -c[1], -c[2])); },
  door(t, s) { const u = ss(0, 1, (t - T.doors - (s > 0 ? 0 : .12)) / .95), k = 1 - u; if (k <= 0) return one; const h = [.93, .86, s * .74]; return new THREE.Matrix4().makeTranslation(...h).multiply(new THREE.Matrix4().makeRotationX(-s * .36 * k)).multiply(new THREE.Matrix4().makeRotationZ(-1.02 * k)).multiply(new THREE.Matrix4().makeTranslation(-h[0], -h[1], -h[2])); },
};
export function direct(P, stage) {
  const lamps = ['lampW', 'lampR', 'screen'].map(look);
  return (t) => {
    P.update(t); const d = drive(t); P.root.position.x = d; P.root.updateMatrixWorld(true);
    const on = ss(0, .12, t - T.lights) * (t < T.lights + .2 ? .55 + .45 * Math.sign(sin((t - T.lights) * 60)) : 1); lamps[0].emissiveIntensity = 5 * on; lamps[1].emissiveIntensity = 2.6 * on; lamps[2].emissiveIntensity = .5 * ss(0, .3, t - 13.6);
    return { ...eye(t), centre: V(d * .85, 0, 0) };
  };
}
