// npm run example -- out/kettle.jpg "still=16&az=34"     draws examples/realism the way another project would use it:
// the engine folder is copied out on its own and built against nothing but three and three-mesh-bvh. "plain" as the query gives the picture without the studio.
import { build } from 'esbuild'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
process.chdir(new URL('../../', import.meta.url).pathname);
// Copies the engine out alone, builds a page against it, opens it and hands it to use(page).
export async function withExample(from, query, w, h, use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'realism-')); let b, srv;
  try {
    fs.cpSync('packages/lightbox/src/engine', dir + '/realism', { recursive: true }); fs.cpSync(from, dir, { recursive: true }); fs.mkdirSync(dir + '/node_modules');
    for (const n of ['three', 'three-mesh-bvh']) fs.symlinkSync(path.resolve('node_modules', n), `${dir}/node_modules/${n}`, 'dir');
    fs.writeFileSync(dir + '/main.js', fs.readFileSync(dir + '/main.js', 'utf8').replace('../../packages/lightbox/src/engine/index.js', './realism/index.js'));
    const js = (await build({ entryPoints: [dir + '/main.js'], bundle: true, write: false, format: 'esm', target: 'esnext', preserveSymlinks: true, logLevel: 'silent' })).outputFiles[0].text, html = fs.readFileSync(dir + '/index.html');
    srv = http.createServer((q, s) => { const j = q.url.startsWith('/main.js'); s.setHeader('content-type', j ? 'text/javascript' : 'text/html'); s.end(j ? js : html); }).listen(0);
    b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: w, height: h } }), errors = [];
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text() + m.location().url) && errors.push(m.text()));
    await p.goto(`http://localhost:${srv.address().port}/?${query}`); await use(p, errors); if (errors.length) throw new Error(errors[0]);
  } finally { await b?.close(); srv?.close(); fs.rmSync(dir, { recursive: true, force: true }); }
}
export const example = (out, query = 'still=16', w = 540, h = 675, from = 'examples/realism') => withExample(from, query, w, h, async (p, errors) => {
  await p.waitForFunction(() => window.picture, null, { timeout: 300000 }).catch(() => { throw new Error(errors[0] || 'the example never finished'); });
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from((await p.evaluate(() => window.picture)).split(',')[1], 'base64'));
});
if (process.argv[1] === new URL(import.meta.url).pathname) { const [, , out = 'out/example.jpg', query] = process.argv; await example(out, query); console.log(out); }
