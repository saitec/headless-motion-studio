// npm run looks -- out/looks                      every finish, one picture each
// npm run looks -- out/looks wax,marble '{"az":150}'   some of them, from another angle. Options: az el dist fov samples size light material target
import fs from 'fs'; import { withExample } from './example.mjs';
const [, , out = 'out/looks', only, json = '{}'] = process.argv, { size = 360, tag = '', webgl, ...opt } = JSON.parse(json);
await withExample('examples/looks', `size=${size}${webgl ? '&webgl' : ''}`, size, size, async (p, errors) => {
  await p.waitForFunction(() => window.ready, null, { timeout: 60000 }).catch(() => { throw new Error(errors[0] || 'the page never started'); });
  const names = only && only !== 'all' ? only.split(',') : await p.evaluate(() => window.names); fs.mkdirSync(out, { recursive: true });
  for (const n of names) { const t = Date.now(), d = await p.evaluate(([n, o]) => window.draw(n, o), [n, opt]); fs.writeFileSync(`${out}/${n}${tag}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log(n, ((Date.now() - t) / 1000).toFixed(1) + 's', errors.length ? 'ERROR ' + errors[0].slice(0, 1500) : ''); errors.length = 0; }
});
