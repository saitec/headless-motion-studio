// npm run stills [-- name ...]. Renders the product stills in docs/stills. Slow without a graphics card, about a minute each.
import fs from 'fs'; import { execFileSync } from 'child_process'; process.chdir(new URL('../../', import.meta.url).pathname); fs.mkdirSync('docs/stills', { recursive: true });
const tall = { backdrop: 'black', dark: -.25 }, black = { backdrop: 'black' }, grey = { backdrop: 'graphite' };
const S = {
  mridangam: ['mridangam', { az: 50, el: 15, dist: 10.2, roll: -14 }, black], 'mridangam-close': ['mridangam', { az: 70, el: 14, dist: 4.4, target: [1.1, 0, -.1], fstop: 2.4 }, black, 'Tala computer'],
  thavil: ['thavil', { az: 52, el: 16, dist: 9.6 }, grey], 'thavil-close': ['thavil', { az: 80, el: 12, dist: 4.9, target: [1.1, 0, 0], fstop: 2.4 }, black, 'Meter bridge'],
  nadaswaram: ['nadaswaram', { az: -16, el: -4, dist: 10.6, roll: 14 }, tall], 'nadaswaram-close': ['nadaswaram', { az: -10, el: 6, dist: 4.8, target: [-.1, .6, 0], fstop: 2.6 }, tall, 'Finger holes'],
  tabla: ['tabla', { az: -18, el: 27, dist: 11 }, grey], 'tabla-close': ['tabla', { az: -8, el: 34, dist: 5.6, target: [.2, -.7, .7], fstop: 2.4 }, black, 'Controls'],
  veena: ['veena', { az: -20, el: 10, dist: 11, roll: -16, target: [0, .1, 0] }, tall], 'veena-close': ['veena', { az: -16, el: 10, dist: 5, target: [0, -1.4, 0], fstop: 2.6 }, tall, 'Raga display'],
  'mridangam-dark': ['mridangam', { az: 50, el: 15, dist: 10.2, roll: -14 }, { backdrop: 'black', dark: .9 }], 'thavil-dark': ['thavil', { az: -68, el: 12, dist: 9.6 }, black, null, 52],
  yazh: ['yazh', { az: -14, el: 8, dist: 10.4 }, { preset: 'packshot', backdrop: 'mist' }], parai: ['parai', { az: -26, el: 10, dist: 9.4 }, grey],
  ensemble: ['ensemble', { az: -4, el: 9, dist: 15.6, fstop: 6, shift: [0, .02] }, { backdrop: 'black', exposure: 1.6, dark: -.4 }],
}, want = process.argv.slice(2);
for (const [f, [o, from, light, focus, home]] of Object.entries(S)) if (!want.length || want.includes(f)) process.stdout.write(execFileSync('node', ['packages/render/shot.mjs', o, `docs/stills/${f}.jpg`, JSON.stringify({ w: 1080, h: 1350, samples: 12, light, shot: { from, focus, home, hang: 0 } })], { encoding: 'utf8' }));
