// npm run build -> apps/web/dist/index.html, one self-contained page (engine, fonts, instruments, exporter).
import { build } from 'esbuild'; import fs from 'fs';
process.chdir(new URL('../../', import.meta.url).pathname); // paths below are relative to the repo root
const js = (await build({ entryPoints: ['apps/web/app.js'], bundle: true, write: false, format: 'esm', target: 'es2022', minify: true, loader: { '.woff2': 'dataurl' }, logLevel: 'error' })).outputFiles[0].text;
fs.mkdirSync('apps/web/dist', { recursive: true }); fs.writeFileSync('apps/web/dist/index.html', fs.readFileSync('apps/web/index.html', 'utf8').replace('<!--APP-->', () => `<script type="module">${js.replace(/<\/script/g, '<\\/script')}</script>`)); console.log('apps/web/dist/index.html', (fs.statSync('apps/web/dist/index.html').size / 1e6).toFixed(2) + ' MB');
