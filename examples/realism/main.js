// The smallest useful page: an ordinary model in, a studio picture out. Drag to turn it. Add ?plain to see it without the studio.
import * as THREE from 'three/webgpu';
import { createRealism } from '../../packages/lightbox/src/engine/index.js'; // in your project: './realism/index.js'
import { kettle } from './kettle.js';
const canvas = document.querySelector('canvas'), q = new URLSearchParams(location.search), width = +q.get('w') || innerWidth, height = +q.get('h') || innerHeight, still = +q.get('still'), az = +(q.get('az') ?? 34);

if (q.has('plain')) { // what three.js gives you on its own
  const r = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: true }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, width / height, .1, 50); await r.init(); r.setSize(width, height, false); r.toneMapping = THREE.ACESFilmicToneMapping;
  s.background = new THREE.Color('#0b0c10'); const sun = new THREE.DirectionalLight('#fff', 4); sun.position.set(3, 5, 4); s.add(kettle(), sun, new THREE.HemisphereLight('#fff', '#443', 2)); c.position.setFromSphericalCoords(9, 1.33, az * Math.PI / 180); c.lookAt(0, 0, 0); r.render(s, c);
  window.picture = canvas.toDataURL('image/jpeg', .95);
} else {
  const R = await createRealism(canvas, { width, height, light: { preset: 'signature', backdrop: 'graphite' }, forceWebGL: q.has('webgl'), offscreen: !!still });
  R.add(kettle(), { looks: { steel: { look: 'steel', brush: { axis: 'y' } }, black: 'rubber', orange: { look: 'lacquer', color: '#ff5a14' } } });
  R.camera({ az: 34, el: 14, dist: 9.2, fov: 24, fstop: 2.8 }); R.camera({ az });
  if (still) { const b = await R.still({ samples: still }).blob(), f = new FileReader(); f.onload = () => { window.picture = f.result; }; f.readAsDataURL(b); }
  else {
    let down = null; canvas.onpointerdown = (e) => { down = e.clientX; canvas.setPointerCapture(e.pointerId); }; canvas.onpointerup = () => { down = null; };
    canvas.onpointermove = (e) => { if (down != null) { R.camera({ az: R.studio.view.az - (e.clientX - down) * .4 }); down = e.clientX; } };
    addEventListener('resize', () => R.size(innerWidth, innerHeight)); R.start();
  }
}
