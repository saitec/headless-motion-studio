// node studio/check.mjs scene.html [loop]
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [scene, loop] = process.argv.slice(2);
const chrome = process.env.CHROME || [
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
if (!scene || !chrome) throw new Error('Usage: check.mjs scene.html [loop]. Set CHROME if Chrome is not found.');
// one browser per page: Chrome does not paint tabs in the background
const browsers = [];
const newPage = async () => {
  const b = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--allow-file-access-from-files'] });
  browsers.push(b); return b.newPage();
};
const open = async () => {
  const p = await newPage();
  await p.goto(pathToFileURL(resolve(scene)).href);
  await p.waitForFunction('window.STUDIO && window.STUDIO.ready');
  const s = await p.evaluate(() => ({ w: STUDIO.width, h: STUDIO.height, fps: STUDIO.fps, d: STUDIO.duration }));
  await p.setViewport({ width: s.w, height: s.h });
  return [p, s];
};
const shot = async (p, t) => {
  await p.evaluate(x => STUDIO.seek(x), t);
  return Buffer.from(await p.screenshot({ type: 'png' }));
};
const [a, s] = await open();
const [b] = await open();
const lab = await newPage();
// mean difference 0..255 and spread of brightness, measured on a 270px copy
const measure = (x, y) => lab.evaluate(async (x, y) => {
  const px = async src => {
    const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode();
    const c = document.createElement('canvas'); c.width = 270; c.height = Math.round(270 * i.height / i.width);
    const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height).data;
  };
  const p = await px(x), q = await px(y); let d = 0, m = 0, v = 0; const n = p.length / 4;
  for (let i = 0; i < p.length; i += 4) { d += Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]); m += p[i + 1]; }
  m /= n; for (let i = 0; i < p.length; i += 4) v += (p[i + 1] - m) ** 2;
  return { diff: d / n / 3, spread: Math.sqrt(v / n) };
}, x.toString('base64'), y.toString('base64'));

let bad = 0;
const say = (ok, name, info) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${info}`); };
const first = await shot(a, 0);
say((await measure(first, first)).spread > 12, 'first frame has a picture', '');
say((await measure(first, await shot(a, 0.5))).diff > 0.15, 'something moves in the first half second', '');

// page B jumps straight to a time, page A arrives there after other frames
let same = true;
for (const k of [0.23, 0.61, 0.87]) {
  const t = Math.round(s.d * s.fps * k) / s.fps;
  await shot(a, s.d * (1 - k));
  if (!(await shot(a, t)).equals(await shot(b, t))) { same = false; console.log('      differs at', t); }
}
say(same, 'same time gives the same frame', '');

if (loop) {
  const step = 1 / s.fps, steps = [];
  for (let i = 1; i <= 12; i++) { const t = Math.floor(s.d * s.fps * i / 14) * step; steps.push((await measure(await shot(a, t), await shot(a, t + step))).diff); }
  steps.sort((x, y) => x - y);
  const seam = (await measure(await shot(a, s.d - step), first)).diff;
  say(seam <= steps[10] * 1.3 + 0.05, 'loop closes', `seam ${seam.toFixed(2)}, normal step up to ${steps[10].toFixed(2)}`);
}
mkdirSync('review', { recursive: true });
for (let i = 0; i < 6; i++) writeFileSync(`review/${i}.png`, await shot(a, s.d * (i + 0.5) / 6));
console.log('Six frames saved in review/. Open every one and look at it.');
await Promise.all(browsers.map(b => b.close()));
process.exit(bad ? 1 : 0);
