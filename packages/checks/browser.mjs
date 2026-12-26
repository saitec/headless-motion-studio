// Shared by the checks and the screenshots: a server for the built page, and a browser that can draw without a graphics card.
import http from 'http'; import fs from 'fs'; import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
process.chdir(new URL('../../', import.meta.url).pathname); export const PAGE = 'apps/web/dist/index.html';
// served under a folder, the way GitHub Pages does it
export const serve = () => new Promise((ok) => { const s = http.createServer((q, r) => { const u = q.url.split('?')[0]; if (u !== '/lightbox/' && u !== '/lightbox/index.html') { r.statusCode = 404; return r.end(); } r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(fs.readFileSync(PAGE)); }).listen(0, () => ok({ url: `http://localhost:${s.address().port}/lightbox/`, close: () => s.close() })); });
export const launch = (args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']) => chromium.launch({ args });
