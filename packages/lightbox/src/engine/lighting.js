// Light setups are plain data, so they can be blended, animated and saved with a reel.
// Every light is a softbox: az/el (degrees) + dist place it, w/h size it, `at` is what it points to.
// The first light is the key and the second is the kicker; those two cast shadows. The flag cuts the key and, by `all`, every card from the fourth on.
import * as THREE from 'three/webgpu';
import { MAX_LIGHTS } from './studio.js';

const box = (az, el, dist, w, h, power, o = {}) => ({ az, el, dist, w, h, power, color: '#ffffff', roll: 0, soft: .012, hot: .6, diffuse: 1, ...o });

export const PRESETS = {
  // Overhead key and two dim cards, all cut by one flag so the front can fall to black, and a wide orange panel low on the
  // left that wraps every surface facing down or away. `swing` is how far the rig slides round when you turn the object.
  signature: { exposure: 1.42, room: [.026, .013, .008], flag: { az: 40, el: 46, at: .1, soft: 1.15, all: .94 }, swing: 78, lights: [
    box(26, 50, 7.5, 5, 3, 5.6, { color: '#fff5ec', roll: 10, diffuse: 1.6 }), box(-112, -34, 5.6, 3.6, 4.6, 5.4, { color: '#ff6a1c', roll: -18, hot: 1, diffuse: 1.15 }), box(140, 24, 6, .8, 5, 9, { color: '#dfe9ff' }),
    box(-52, 14, 7, 3.8, 5.4, 2.4, { color: '#eef2ff', roll: -10, hot: 1, diffuse: .2 }), box(46, -8, 7.4, 3, 5, 1.4, { color: '#fff3e6', roll: 14, hot: 1, diffuse: .16 }), box(4, 82, 7, 6, 1, 2), box(-70, -52, 6, 4, 1.4, 3.2, { color: '#ff5512', hot: 1, diffuse: .9 }) ] },
  // Crisp bright packshot.
  packshot: { exposure: .96, room: [.34, .24, .16], flag: null, lights: [
    box(34, 48, 7, 4.6, 3.6, 4.4, { color: '#fffaf4' }), box(-150, 30, 6, 1.2, 5, 6, { color: '#f2f6ff' }), box(-54, 12, 7, 3.6, 5.4, 1.35, { color: '#f0f4ff', hot: 1 }), box(0, 84, 7, 6, 2, 3), box(150, 4, 7, 1, 5, 4), box(50, 0, 7.4, 1.6, 5, 1.1, { hot: 1 }), box(-2, -30, 8, 6, 1.4, .5) ] },
  // Only edges.
  rim: { exposure: 1.05, room: [.012, .006, .004], flag: { az: 70, el: 20, at: .1, soft: 1.3 }, lights: [
    box(78, 28, 6.5, 2.2, 4.4, 7, { color: '#f4f7ff' }), box(-132, 20, 6, 1, 6, 18, { color: '#dbe6ff' }), box(148, -16, 6.2, .8, 5, 15, { color: '#ff8c42', roll: 18, diffuse: .8, hot: 1 }), box(178, 60, 6, 5, .8, 8), box(-60, 6, 7, 1.6, 6, .24, { hot: 1 }), box(52, -10, 7, 1.2, 5, .16, { hot: 1 }) ] },
  // One hard-ish side light, everything else falls away.
  dramatic: { exposure: 1.05, room: [.016, .008, .005], flag: { az: -55, el: 35, at: -.3, soft: 1.3 }, lights: [
    box(-58, 34, 6.8, 2.6, 3, 9, { color: '#fff1e0', roll: -10, hot: 1 }), box(128, 22, 6, .7, 5.5, 13, { color: '#cfe0ff' }), box(50, 2, 8, .8, 6, .7, { hot: 1 }), box(-4, 82, 7, 5, .7, 2.4), box(-160, -14, 6.2, 1.2, 4, 8, { color: '#ff7a3a' }) ] },
  // Two-colour gel look for tech and music.
  gel: { exposure: 1.05, room: [.014, .010, .012], flag: null, lights: [
    box(-54, 26, 6.6, 2.4, 4.8, 3.4, { color: '#7fa8ff', roll: 8, hot: 1 }), box(124, 26, 6, 1.1, 5.4, 15, { color: '#ff4d6a' }), box(40, 50, 7.4, 3, 1.6, 2.8, { color: '#fff4ea' }), box(-150, -8, 6, 1, 5, 11, { color: '#3b6bff' }), box(4, 82, 7, 6, .8, 1.6, { color: '#ffd9e2' }), box(52, -6, 7, 1.6, 5, .5, { color: '#ff6f8a', hot: 1 }) ] },
  // One small bare lamp, for sharp shadows and the bright lines glass throws on a table.
  lamp: { exposure: 1, room: [.05, .04, .035], flag: null, lights: [
    box(-140, 42, 9, .5, .5, 620, { color: '#fff0dc', hot: 0 }), box(112, -20, 6, 3, 4, 1.6, { color: '#ff6a1c', hot: 1 }), box(40, 30, 7, 3, 5, 1, { hot: 1 }), box(-52, 14, 7, 3, 5, .8, { color: '#e6eeff', hot: 1 }) ] },
  // Late sun through a window.
  golden: { exposure: 1, room: [.075, .045, .022], flag: { az: 40, el: 30, at: -.6, soft: 1.4 }, lights: [
    box(54, 30, 7.6, 2.8, 3.4, 9, { color: '#ffd2a0', roll: 6 }), box(-138, 34, 6, 1.2, 5, 6, { color: '#cfe0ff' }), box(-54, 8, 7, 3, 5, .7, { color: '#cbdcff', hot: 1 }), box(0, 82, 7, 5, 1.2, 1.8, { color: '#ffe7c9' }), box(146, -4, 6.4, 1, 5, 8, { color: '#ff9550' }) ] },
};
export const BACKDROPS = {
  black: { a: '#030406', b: '#07080b', c: '#0b0c10', pool: [.5, .5, .55, .7] }, graphite: { a: '#17181b', b: '#2a2c30', c: '#3a3c41', pool: [.5, .46, .6, .5] }, mist: { a: '#a9abae', b: '#c4c6c8', c: '#dfe0e1', pool: [.5, .48, .7, .12] },
  sand: { a: '#9d8f7d', b: '#c3b5a0', c: '#ddd2bf', pool: [.5, .48, .7, .15] }, ember: { a: '#120605', b: '#2c0d07', c: '#5a1a0a', pool: [.62, .5, .6, .7] }, ink: { a: '#05070f', b: '#0b1226', c: '#152347', pool: [.45, .45, .6, .7] }, teal: { a: '#03100f', b: '#07201f', c: '#0e3a37', pool: [.5, .5, .6, .8] }, plum: { a: '#0d060d', b: '#1c0c1a', c: '#34162c', pool: [.5, .5, .6, .8] }, rust: { a: '#0e0503', b: '#240c05', c: '#46190a', pool: [.5, .5, .6, .7] }, forest: { a: '#060b08', b: '#0f1c14', c: '#1d3325', pool: [.5, .45, .6, .6] },
};
const C = new THREE.Color(), lerp = (a, b, t) => a + (b - a) * t, V = () => new THREE.Vector3();
export const dirOf = (az, el) => { az *= Math.PI / 180; el *= Math.PI / 180; return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); };
const arc = (a, b, t) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;
const mixHex = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

export function resolveLight(l) { const p = typeof l === 'string' ? { preset: l } : (l || {}); const base = PRESETS[p.preset || 'signature']; return { backdrop: 'black', spin: 0, power: 1, follow: 1, swing: 0, dark: 0, haze: 0, hazeColor: '#ffffff', ...base, ...p, flag: p.flag ? { ...base.flag, ...p.flag } : p.flag === undefined ? base.flag : null, lights: p.lights || base.lights, backdropData: typeof (p.backdrop ?? 'black') === 'string' ? BACKDROPS[p.backdrop ?? 'black'] : p.backdrop }; }
export function blendLight(A, B, t) {
  if (t <= 0) return A; if (t >= 1) return B; const n = Math.max(A.lights.length, B.lights.length), lights = [];
  for (let i = 0; i < n; i++) { const a = A.lights[i] || { ...B.lights[i], power: 0 }, b = B.lights[i] || { ...A.lights[i], power: 0 }; const o = { color: mixHex(a.color, b.color, t), az: arc(a.az, b.az, t), roll: arc(a.roll, b.roll, t) }; for (const k of ['el', 'dist', 'w', 'h', 'power', 'soft', 'hot', 'diffuse']) o[k] = lerp(a[k], b[k], t); lights.push(o); }
  const x = A.backdropData, y = B.backdropData, fl = (f, o) => f || { ...(o || { az: 0, el: 90, soft: 1 }), at: -9 }, fa = fl(A.flag, B.flag), fb = fl(B.flag, A.flag), out = { lights, room: A.room.map((v, i) => lerp(v, B.room[i], t)), flag: { az: arc(fa.az, fb.az, t), el: lerp(fa.el, fb.el, t), at: lerp(Math.max(fa.at, -4), Math.max(fb.at, -4), t), soft: lerp(fa.soft, fb.soft, t), all: lerp(fa.all ?? 0, fb.all ?? 0, t) }, backdropData: { a: mixHex(x.a, y.a, t), b: mixHex(x.b, y.b, t), c: mixHex(x.c, y.c, t), pool: x.pool.map((v, i) => lerp(v, y.pool[i], t)) } };
  for (const k of ['exposure', 'spin', 'power', 'follow', 'swing', 'dark', 'home', 'haze', 'fill']) if (A[k] != null || B[k] != null) out[k] = lerp(A[k] ?? B[k], B[k] ?? A[k], t); out.hazeColor = mixHex(A.hazeColor || '#ffffff', B.hazeColor || '#ffffff', t); return out;
}
// How a thing on a wire moves: slow turn, small tilt. `dark` rides on the turn, so it swings into the flag's shadow and out again.
export const hang = (t, k = 1) => { const a = Math.sin(t * .8 + .4), b = Math.sin(t * .57 + 2); return { ry: k * (11 * a + 3 * b), rx: k * 4 * Math.sin(t * .66 + 1), rz: k * 2.6 * Math.sin(t * .49), y: k * .05 * Math.sin(t * .9), dark: k * (.42 * a + .12 * b) }; };
// `home` is the camera angle the rig was set up for. Turning away from it slides the lights by up to `swing` degrees, so the same
// object has a lit side, a dark side and an orange side. `dark` moves the flag: -.5 is fully lit, +1 leaves almost only the orange, and turning away from home adds some by itself.
// `follow` 1 keeps the rig attached to the camera (turntable look), 0 leaves it standing in the room.
// `fill` lets the room's own colour reach matt surfaces too. 0 keeps the shadows deep, 1 opens them up.
export function compileLighting(desc, S, U, viewAz = 0) {
  const d = desc.backdropData ? desc : resolveLight(desc), out = [], target = d.target || V(), off = (viewAz - (d.home ?? viewAz)) * Math.PI / 180, turn = (d.spin || 0) + (d.follow ?? 1) * viewAz - (d.swing || 0) * Math.sin(off);
  d.lights.slice(0, MAX_LIGHTS).forEach((l, i) => {
    const dir = dirOf(l.az + turn, l.el), pos = dir.clone().multiplyScalar(l.dist).add(target), n = dir.clone().negate();
    let right = V().crossVectors(new THREE.Vector3(0, 1, 0), dir); if (right.lengthSq() < 1e-4) right.set(1, 0, 0); right.normalize(); let up = V().crossVectors(dir, right).normalize();
    const a = (l.roll || 0) * Math.PI / 180, r2 = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)), u2 = up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right, -Math.sin(a));
    C.set(l.color); const p = l.power * (d.power ?? 1);
    S.pos.array[i].set(pos.x, pos.y, pos.z, l.soft); S.nrm.array[i].set(n.x, n.y, n.z, l.hot); S.ux.array[i].set(r2.x, r2.y, r2.z, l.w / 2); S.uy.array[i].set(u2.x, u2.y, u2.z, l.h / 2); S.col.array[i].set(C.r * p, C.g * p, C.b * p, l.diffuse);
    out.push({ pos, right: r2, up: u2, w: l.w, h: l.h, power: p, target });
  });
  S.count.value = out.length; const [c, h, f] = d.room; S.ceil.value.setRGB(c, c, c * 1.03); S.horizon.value.setRGB(h, h, h * 1.05); S.floor.value.setRGB(f, f, f); S.fill.value = d.fill ?? 0;
  if (d.flag) { const n = dirOf(d.flag.az + turn, d.flag.el); S.flag.value.set(n.x, n.y, n.z, d.flag.at + 2 * ((d.dark || 0) + (d.swing ? .42 * (1 - Math.cos(off)) : 0))); S.flagSoft.value = d.flag.soft; S.flagAll.value = d.flag.all ?? 0; } else { S.flag.value.set(0, 1, 0, -90); S.flagSoft.value = 1; S.flagAll.value = 0; }
  const b = d.backdropData; S.bgA.value.set(b.a); S.bgB.value.set(b.b); S.bgC.value.set(b.c); S.pool.value.set(...b.pool); S.bgAngle.value = b.angle ?? -.9; U.exposure.value = d.exposure ?? 1;
  return { lights: out };
}
