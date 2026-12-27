// Builds the bundle and opens it in Chromium. On a Mac it draws with the graphics chip, elsewhere in software.
import esbuild from 'esbuild'; import { chromium } from 'playwright'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
export async function open(w, h) {
  const b = await esbuild.build({ entryPoints: [path.join(here, 'src/main.js')], bundle: true, format: 'esm', write: false, minify: true, logLevel: 'error' }), mac = process.platform === 'darwin';
  const br = await chromium.launch({ headless: true, args: mac ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...(mac ? { channel: 'chromium' } : {}) });
  const page = await br.newPage({ viewport: { width: 400, height: 400 } }); page.setDefaultTimeout(0); const said = new Set(); page.on('console', (m) => { const s = m.text().slice(0, 1200); if (/GPU stall|will no longer/.test(s) || said.has(s) || said.size > 6) return; if (/error|warn/i.test(m.type()) || /gl error/.test(s)) { said.add(s); console.log('[page]', s); } }); page.on('pageerror', (e) => console.log('[page]', e.stack?.slice(0, 900)));
  await page.setContent('<!doctype html><body style="margin:0;background:#000"></body>'); await page.addScriptTag({ type: 'module', content: b.outputFiles[0].text }); await page.waitForFunction(() => window.assembly);
  const info = await page.evaluate(([w, h]) => assembly.init(w, h), [w, h]); return { page, info, close: () => br.close() };
}
