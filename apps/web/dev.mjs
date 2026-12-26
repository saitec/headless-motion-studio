// npm run dev -> http://localhost:4173, rebuilt whenever a source file is saved. Refresh the page to see it.
import http from 'http'; import fs from 'fs'; import { execFileSync } from 'child_process'; process.chdir(new URL('../../', import.meta.url).pathname);
const make = () => { try { execFileSync('node', ['apps/web/build.mjs'], { stdio: 'inherit' }); } catch { console.log('That did not build. Fix the line above and save again.'); } }; make(); let t;
for (const d of ['apps/web', 'packages/lightbox/src', 'reels']) fs.watch(d, { recursive: true }, (_, f) => { if (String(f).includes('dist')) return; clearTimeout(t); t = setTimeout(make, 150); });
http.createServer((q, s) => { s.setHeader('content-type', 'text/html; charset=utf-8'); s.end(fs.readFileSync('apps/web/dist/index.html')); }).listen(4173, () => console.log('http://localhost:4173'));
