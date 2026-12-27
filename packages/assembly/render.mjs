// The film. node packages/assembly/render.mjs out/car/film.mp4 --w 1080 --h 1920 --fps 60 --samples 32
// Finished frames stay in <output>.frames, so a stopped render picks up where it left off.
import { open } from './page.mjs'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const a = process.argv.slice(2), out = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : +a[i + 1]; };
const w = opt('w', 1080), h = opt('h', 1920), fps = opt('fps', 60), samples = opt('samples', 32), from = opt('from', 0), dir = out + '.frames', tag = JSON.stringify({ w, h, fps, samples, from, to: opt('to', 0) });
if (fs.existsSync(dir) && (fs.existsSync(dir + '/settings') ? fs.readFileSync(dir + '/settings', 'utf8') : '') !== tag) throw Error(`${dir} holds frames made with other settings. Use another output name, or delete that folder.`);
fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(dir + '/settings', tag);
const { page, close, info } = await open(w, h); console.log(JSON.stringify(info)); const len = await page.evaluate(() => assembly.length), n = Math.round(((opt('to', 0) || len) - from) * fps), t0 = Date.now(); let made = 0;
for (let i = 0; i < n; i++) { const f = `${dir}/${String(i).padStart(5, '0')}.jpg`; if (fs.existsSync(f)) continue; const d = await page.evaluate(([t, o]) => assembly.frame(t, o), [from + i / fps, { samples, shutter: .55 / Math.min(fps, 40), seed: i }]); fs.writeFileSync(f + '.tmp', Buffer.from(d, 'base64')); fs.renameSync(f + '.tmp', f); if (!(++made % 20)) console.log(`${i + 1}/${n}  ${((Date.now() - t0) / made / 1000).toFixed(2)}s/frame`); }
await close(); execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', fps, '-i', `${dir}/%05d.jpg`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out].map(String), { stdio: 'inherit' }); console.log('done', out);
