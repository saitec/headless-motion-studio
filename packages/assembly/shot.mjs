// Stills. node packages/assembly/shot.mjs out.jpg '[{"t":25,"view":{"az":40,"el":15,"dist":9}}]' --w 720 --h 1280 --samples 12
import { open } from './page.mjs'; import fs from 'node:fs';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : +a[i + 1]; }, out = a[0], shots = JSON.parse(a[1]);
const { page, close, info } = await open(opt('w', 720), opt('h', 1280)); console.log(JSON.stringify(info));
for (let i = 0; i < shots.length; i++) { const t0 = Date.now(), d = await page.evaluate((s) => assembly.frame(s.t ?? 25, s), { samples: opt('samples', 12), ...shots[i] }), f = shots.length > 1 ? out.replace(/(\.\w+)$/, `_${i}$1`) : out; fs.writeFileSync(f, Buffer.from(d, 'base64')); console.log(f, Date.now() - t0, 'ms'); }
await close();
