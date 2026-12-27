// npm run check. Uses the built page the way a visitor would, then renders every instrument once. Fails with one plain sentence.
import fs from 'fs'; import { execFileSync } from 'child_process'; import { example } from '../render/example.mjs'; import { PAGE, serve, launch } from './browser.mjs';
const NAMES = ['mridangam', 'thavil', 'nadaswaram', 'tabla', 'veena', 'yazh', 'parai'], HEAVIEST = 2.4e6, must = (ok, why) => { if (!ok) throw new Error(why); };
let failed = 0; const check = async (name, f) => { const t = Date.now(); try { await f(); console.log(`ok    ${name}  ${((Date.now() - t) / 1000).toFixed(0)}s`); } catch (e) { failed++; console.log(`FAIL  ${name}  ${e.message.split('\n')[0]}`); } };
const site = await serve(), browser = await launch();

await check('page weight', () => { const n = fs.statSync(PAGE).size; must(n < HEAVIEST, `the page is ${(n / 1e6).toFixed(2)} MB, the limit is ${HEAVIEST / 1e6}`); });

await check('reels name real things', () => { for (const f of fs.readdirSync('reels')) { const r = JSON.parse(fs.readFileSync('reels/' + f, 'utf8')); must(r.shots?.length, `${f} has no shots`); for (const o of r.objects) must(fs.existsSync(`packages/lightbox/src/objects/${o}.js`), `${f} asks for ${o}, which does not exist`); for (const s of r.shots) must(s.dur > 0 && (!s.use || r.objects.includes(s.use)), `${f} has a shot of ${s.use}, which is not in its objects list`); for (const o of Object.values(r.options || {})) if (o.glb) must(fs.existsSync(o.glb), `${f} points at ${o.glb}, which is missing`); } });

for (const [w, h] of [[360, 740], [1440, 900]]) await check(`page at ${w}`, async () => {
  const p = await browser.newPage({ viewport: { width: w, height: h } }), errors = []; p.setDefaultTimeout(120000);
  try {
    p.on('pageerror', (e) => errors.push(e.message)); p.on('response', (r) => r.status() > 399 && errors.push('missing ' + r.url().replace(site.url, '')));
    await p.goto(site.url + '?webgl#tabla'); await p.waitForFunction(() => window.appReady, null, { timeout: 120000 });
    const r = await p.evaluate(() => { const st = appReady.st; st.playing = false; st.busy = true; document.getElementById('panel').hidden = false; return { wide: document.documentElement.scrollWidth - innerWidth, name: st.name, cast: [...document.querySelectorAll('#cast button')].map((b) => b.dataset.v), tiny: [...document.querySelectorAll('button,label,p,legend')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 13).length, off: [...document.querySelectorAll('#acts button')].filter((b) => { const q = b.getBoundingClientRect(); return q.right > innerWidth + 1 || q.left < 0 || q.bottom > innerHeight + 1; }).map((b) => b.textContent) }; });
    must(r.wide <= 0, `scrolls sideways by ${r.wide} px`); must(r.name === 'tabla', 'the #tabla link did not open the tabla'); must(!r.tiny, `${r.tiny} pieces of text are under 13 px`); must(!r.off.length, 'buttons off the screen: ' + r.off); for (const n of NAMES) must(r.cast.includes(n), `${n} has no button`); must(!errors.length, errors.join('; '));
  } finally { await p.close(); }
});

await check('no 3D at all still says so', async () => {
  const b = await launch(['--disable-gpu', '--disable-3d-apis', '--disable-software-rasterizer']), p = await b.newPage(); try { await p.goto(site.url); await p.waitForFunction(() => /could not start/.test(document.getElementById('msg').textContent), null, { timeout: 30000 }).catch(() => { throw new Error('a browser with no 3D gets no message'); }); } finally { await b.close(); }
});
await browser.close(); site.close();

await check('every instrument renders', () => {
  fs.mkdirSync('out/check', { recursive: true }); const shots = NAMES.map((use) => ({ use, from: { az: 30, el: 14, dist: 11 } }));
  const log = execFileSync('node', ['packages/render/shot.mjs', NAMES.join(','), 'out/check/a.jpg', JSON.stringify({ samples: 2, w: 216, h: 384, shots })], { encoding: 'utf8', timeout: 600000 }); must(!/ERR|\[error\]/.test(log), log.split('\n').find((l) => /ERR|\[error\]/.test(l)));
  // an empty studio is a smooth backdrop and compresses to almost nothing, so a small file means nothing was drawn
  NAMES.forEach((n, i) => { const s = fs.statSync(`out/check/a_${i}.jpg`).size; must(s > 9000, `${n} came out blank (${s} bytes)`); });
});
await check('the realism folder works on its own', async () => {
  const dir = 'packages/lightbox/src/engine/', code = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(dir + f, 'utf8')).join('\n'), guide = fs.readFileSync(dir + 'README.md', 'utf8');
  for (const row of guide.split('## Where each effect lives')[1].split('\n## ')[0].split('\n').filter((l) => l.startsWith('| ') && l.includes('.js'))) for (const [, n] of row.matchAll(/`([^`]+)`/g)) must(n.endsWith('.js') ? fs.existsSync(dir + n) : n.split('.').every((w) => new RegExp(`\\b${w}\\b`).test(code)), `the guide mentions ${n}, which is gone`);
  for (const [, f] of fs.readFileSync('llms.txt', 'utf8').matchAll(/headless-motion-studio\/main\/([^)\s]+)/g)) must(fs.existsSync(f), `llms.txt links to ${f}, which is missing`);
  for (const [, f] of guide.matchAll(/\]\((\.\.[^)]+)\)/g)) must(fs.existsSync(dir + f), `the guide links to ${f}, which is missing`);
  await example('out/check/kettle.jpg', 'still=2'); const s = fs.statSync('out/check/kettle.jpg').size; must(s > 14000, `the kettle came out blank (${s} bytes)`);
});
await check('every finish draws', () => { // tiny pictures: this only catches a shader that no longer compiles or a blank result
  const log = execFileSync('node', ['packages/render/looks.mjs', 'out/check/looks', 'all', JSON.stringify({ samples: 1, size: 96 })], { encoding: 'utf8', timeout: 900000 }); must(!/ERROR/.test(log), log.split('\n').find((l) => /ERROR/.test(l)));
  for (const f of fs.readdirSync('out/check/looks')) { const s = fs.statSync('out/check/looks/' + f).size; must(s > 1500, `${f} came out blank (${s} bytes)`); }
});
console.log(failed ? `\n${failed} failed` : '\nall good'); process.exit(failed ? 1 : 0);
