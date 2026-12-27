// node studio/render.mjs scene.html out.mp4 [audio.wav]
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [scene, out = 'out.mp4', audio] = process.argv.slice(2);
const chrome = process.env.CHROME || [
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync);
if (!scene || !chrome) throw new Error('Usage: render.mjs scene.html out.mp4. Set CHROME if Chrome is not found.');

const browser = await puppeteer.launch({ executablePath: chrome, args: ['--no-sandbox', '--allow-file-access-from-files'] });
const page = await browser.newPage();
page.on('pageerror', e => { console.error('PAGE ERROR', e.message); process.exitCode = 1; });
await page.goto(pathToFileURL(resolve(scene)).href);
await page.waitForFunction('window.STUDIO && window.STUDIO.ready');
const { width, height, fps, duration } = await page.evaluate(() => {
  const { width, height, fps, duration } = window.STUDIO; return { width, height, fps, duration };
});
await page.setViewport({ width, height });
const total = Math.round(fps * duration);

const args = ['-nostdin', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(fps), '-i', 'pipe:0'];
if (audio) args.push('-i', audio, '-c:a', 'aac', '-b:a', '192k', '-shortest');
args.push('-vf', 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out);
const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
const closed = once(ff, 'close');
for (let i = 0; i < total; i++) {
  await page.evaluate(t => window.STUDIO.seek(t), i / fps);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
  if (!ff.stdin.write(jpg)) await once(ff.stdin, 'drain');
  if (i % fps === 0) console.log(`${i}/${total}`);
}
ff.stdin.end();
const [code] = await closed;
await browser.close();
if (code) throw new Error('ffmpeg failed');
console.log(`done: ${out}, ${total} frames, ${width}x${height} at ${fps} fps`);
