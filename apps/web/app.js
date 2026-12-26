// Live studio. Same engine and same reel files as packages/render/render.mjs, driven by the pointer instead of a timeline.
import * as THREE from 'three/webgpu';
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, QUALITY_VERY_HIGH } from 'mediabunny';
import { loadFonts } from '../../packages/lightbox/src/fonts.js'; import { Studio } from '../../packages/lightbox/src/engine/renderer.js'; import { createMaterials } from '../../packages/lightbox/src/engine/materials.js'; import { Reel } from '../../packages/lightbox/src/engine/reel.js'; import { PRESETS, BACKDROPS, resolveLight, hang } from '../../packages/lightbox/src/engine/lighting.js'; import { OBJECTS } from '../../packages/lightbox/src/objects/index.js'; import spec from '../../reels/tamil-instruments.json';
const $ = (i) => document.getElementById(i), say = (s) => { $('msg').textContent = s; }, tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));
const CAST = {
  mridangam: ['மிருதங்கம்', 'Mridangam, the concert drum: leather waist, tuning rollers, tala computer', 'black', { az: 48, el: 15, dist: 10.4, roll: -12 }], thavil: ['தவில்', 'Thavil, the temple drum, with a needle meter for each hand', 'graphite', { az: 52, el: 16, dist: 9.8 }],
  nadaswaram: ['நாதஸ்வரம்', 'Nadaswaram, the temple oboe, with a lamp under every key', 'black', { az: -18, el: 6, dist: 11, roll: 14, tall: 1, dark: -.2 }], veena: ['வீணை', 'Veena, twenty four frets, a spun soundboard and a watching yali', 'black', { az: -24, el: 10, dist: 12.4, roll: -16, tall: 1, dark: -.55 }],
  tabla: ['தபலா', 'Tabla, a tuned pair seated in one dock', 'graphite', { az: -18, el: 28, dist: 11.6, dark: -.2 }],
  yazh: ['யாழ்', 'Yazh, the lost harp of the Sangam poems, fourteen strings', 'mist', { az: -18, el: 8, dist: 10.6, tall: 1, dark: -.2 }], parai: ['பறை', 'Parai, one of the oldest drums of all, with its two sticks', 'graphite', { az: -26, el: 10, dist: 9.6, tall: 1, dark: -.3 }], ensemble: ['குழு', 'The whole band', 'black', { az: -4, el: 9, dist: 15, fstop: 5, tall: 1, dark: -.3 }],
};
const saver = (async () => { try { return await window.claude?.use?.('downloads'); } catch { return null; } })();
async function save(blob, name) { const d = await saver; if (d) return d.save({ filename: name, data: blob }); if (window.claude) throw new Error('Saving is not available in this view.'); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }

(async () => {
  const view = $('view'), over = $('over'), q = new URLSearchParams(location.search), forceWebGL = q.has('webgl'); await loadFonts();
  const gpu = !forceWebGL && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null);
  const size = (s = 1) => { const d = Math.min(devicePixelRatio || 1, 2) * s; return [Math.max(2, Math.round(innerWidth * d / 2) * 2), Math.max(2, Math.round(innerHeight * d / 2) * 2)]; };
  const studio = await new Studio(view, { width: size()[0], height: size()[1], scale: 1, forceWebGL: !gpu }).init(), M = createMaterials(studio.S, { transmitted: studio.transmitted }), made = {};
  const get = async (n) => { if (!made[n]) { say('Building ' + n + '…'); await tick(); made[n] = await OBJECTS[n]({ M, THREE, options: {} }); studio.add(made[n].group); } return made[n]; };
  const st = window.studioState = { name: null, preset: 'signature', bg: 'teal', spin: 0, shade: 0, blur: 45, explode: 0, cam: { az: 40, el: 14, dist: 10, roll: 0 }, goal: null, focus: null, playing: true, reel: false, t: 0, busy: false, k: 1, res: 1, frames: 0 };
  const one = new Reel(studio, { group: new THREE.Group() }, { shots: [{ dur: 1 }] }); let film = null, moved = 2, last = performance.now(), slow = 0, fast = 0;
  const press = (box, v) => { for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.v === v); };
  const touch = () => { moved = 2; document.body.classList.toggle('pale', ['mist', 'sand'].includes(st.bg)); }; // dark type on light backdrops

  async function show(n) { const o = await get(n); for (const k in made) made[k].group.visible = made[k] === o; one.cast = { main: o }; one.object = o; one.picked = true; studio.radius = o.radius; const [ta, en, bg, cam] = CAST[n]; Object.assign(st, { name: n, bg, focus: null }); st.goal = { fstop: 2.8, roll: 0, ...cam }; st.cam = { ...st.goal, az: st.goal.az - 26, dist: st.goal.dist * 1.12 }; $('ta').textContent = ta; $('en').textContent = en; press('cast', n); $('cast').querySelector(`[data-v=${n}]`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); press('bg', bg); say(''); touch(); }

  for (const n in CAST) $('cast').append(Object.assign(document.createElement('button'), { textContent: CAST[n][0], title: n, onclick: () => !st.busy && show(n) }));
  [...$('cast').children].forEach((b, i) => { b.dataset.v = Object.keys(CAST)[i]; b.lang = 'ta'; });
  // your own model: the button at the end of the row, or drop a .glb anywhere
  const open = async (f) => { if (!f || st.busy) return; if (!/\.glb$/i.test(f.name)) { say('Use a .glb file.'); setTimeout(() => say(''), 3000); return; } st.busy = true; try { say('Reading ' + f.name + '…'); await tick(); const o = await OBJECTS.shape({ M, THREE, options: { glb: await f.arrayBuffer() } }); if (made.shape) made.shape.group.removeFromParent(); made.shape = o; studio.add(o.group); CAST.shape = [f.name.replace(/\.glb$/i, ''), 'Your model, in the same light', 'graphite', { az: 30, el: 12, dist: 10 }]; await show('shape'); } catch (e) { console.error(e); say('That file did not open. Draco and KTX2 compressed files are not supported.'); setTimeout(() => say(''), 5000); } finally { st.busy = false; } };
  $('cast').append(Object.assign(document.createElement('button'), { textContent: 'Your model', onclick: () => $('file').click() })); $('cast').lastChild.dataset.v = 'shape'; $('file').onchange = (e) => { open(e.target.files[0]); e.target.value = ''; }; addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); });
  for (const p in PRESETS) { const b = Object.assign(document.createElement('button'), { textContent: p[0].toUpperCase() + p.slice(1), onclick: () => { st.preset = p; press('lt', p); touch(); } }); b.dataset.v = p; $('lt').append(b); } press('lt', 'signature');
  for (const k in BACKDROPS) { const b = Object.assign(document.createElement('button'), { onclick: () => { st.bg = k; press('bg', k); touch(); } }), c = BACKDROPS[k]; b.dataset.v = k; b.ariaLabel = k; b.style.background = `linear-gradient(45deg,${c.a},${c.c})`; $('bg').append(b); }
  for (const [i, k] of [['spin', 'spin'], ['sh', 'shade'], ['ap', 'blur'], ['ex', 'explode']]) $(i).oninput = (e) => { st[k] = +e.target.value; touch(); };
  $('play').onclick = () => { st.playing = !st.playing; $('play').textContent = st.playing ? 'Pause' : 'Play'; touch(); };
  $('light').onclick = () => { $('panel').hidden = !$('panel').hidden; $('light').setAttribute('aria-pressed', !$('panel').hidden); };

  // pointer: one finger turns, two fingers or wheel zoom, a tap focuses
  const pts = new Map(); let pinch = 0, travel = 0; const g = () => st.goal;
  view.onpointerdown = (e) => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); travel = pts.size > 1 ? 99 : 0; };
  view.onpointermove = (e) => { const p = pts.get(e.pointerId); if (!p || !g()) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; travel += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { g().az -= dx * .32; g().el = Math.max(-70, Math.min(80, g().el + dy * .26)); g().roll *= .97; } else { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; } touch(); };
  view.onpointerup = view.onpointercancel = (e) => { if (e.type === 'pointerup' && travel < 6) focusAt(e.clientX, e.clientY); pts.delete(e.pointerId); pinch = 0; };
  const zoom = (k) => { g().dist = Math.max(2.8, Math.min(18, g().dist * k)); touch(); }; view.onwheel = (e) => { e.preventDefault(); if (g()) zoom(Math.exp(e.deltaY * .0011)); };
  view.onkeydown = (e) => { const d = { ArrowLeft: [6, 0], ArrowRight: [-6, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key]; if (d && g()) { e.preventDefault(); g().az += d[0]; g().el = Math.max(-70, Math.min(80, g().el + d[1])); touch(); } if (e.key === '+' || e.key === '=') zoom(.92); if (e.key === '-') zoom(1.09); };
  const ray = new THREE.Raycaster(); ray.layers.enableAll();
  function focusAt(x, y) { if (st.reel || st.busy || !g()) return; ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), studio.camera); const h = ray.intersectObject(made[st.name].group, true).find((h) => !h.object.material.userData.glass && !h.object.material.userData.floor); if (h) { st.focus = h.point.clone(); g().target = h.point.clone().multiplyScalar(g().dist > 7 ? .35 : .8); g().dist = Math.min(g().dist, 7.2); } else { const c = CAST[st.name][3]; st.focus = null; g().target = null; g().dist = c.dist; } touch(); }

  function pose(t, dt) {
    const H = hang(t, one.object.hang ?? 1), R = Math.PI / 180, grp = one.object.group; grp.rotation.set(H.rx * R, H.ry * R, H.rz * R, 'YXZ'); grp.position.y = H.y;
    const c = st.cam, G = st.goal, k = 1 - Math.exp(-dt * 5.5); let d = 0; for (const n of ['az', 'el', 'dist', 'roll', 'fstop']) { const v = (G[n] ?? 0) - (c[n] ?? 0); c[n] = (c[n] ?? 0) + v * k; d += Math.abs(v); } const T = c.target ??= new THREE.Vector3(), want = G.target || new THREE.Vector3(); d += T.distanceTo(want) * 10; T.lerp(want, k);
    const v = studio.view; Object.assign(v, { az: c.az, el: c.el, roll: c.roll, dist: c.dist * (innerWidth > innerHeight ? (CAST[st.name][3].tall ? 1.24 : 1.04) : 1.16) // room for the title and the buttons
     , fov: 22, fstop: 1.1 + 14 * (1 - st.blur / 100) ** 3 }); v.target.copy(T); v.shift = [0, innerWidth < 760 ? .045 : .035]; v.focus = st.focus || (() => { const f = one.object.focus; return f ? one.object.group.localToWorld(new THREE.Vector3(...f)) : null; })();
    studio.u.fade.value = 1; studio.setLight(resolveLight({ preset: st.preset, backdrop: st.bg, spin: st.spin, home: CAST[st.name][3].az, dark: H.dark + st.shade / 80 + (CAST[st.name][3].dark || 0) })); return d > .02;
  }
  const upd = (t, hold) => one.object.update?.(t, { ...(one.object.pose || {}), explode: st.explode / 100 }, hold);
  function fit() { const [w, h] = st.reel ? [720 * st.res & ~1, 1280 * st.res & ~1] : size(st.res); studio.setSize(w, h); view.style.cssText = st.reel ? 'width:auto;left:50%;right:auto;transform:translateX(-50%);height:100%;aspect-ratio:9/16;max-width:100vw' : 'width:100%;height:100%'; touch(); }
  addEventListener('resize', fit);
  function loop(now) {
    requestAnimationFrame(loop); if (st.busy || !st.name) return; const gap = now - last, dt = Math.min(.1, gap / 1000); last = now; st.frames++;
    // keep about 30 to 60 fps: add sub-frames when there is headroom, drop them and then resolution when there is not
    if (gap > 42) { slow++; fast = 0; } else if (gap < 21) { fast++; slow = 0; } else slow = fast = 0;
    if (slow > 5) { slow = 0; if (st.k > 1) st.k--; else if (st.res > .55) { st.res *= .85; fit(); } } if (fast > 40 && st.k < 8) { st.k++; fast = 0; }
    if (st.playing || st.reel) st.t += dt; studio.frame = st.frames;
    if (st.reel) { const t = st.t % film.duration, s = film.shotAt(t); studio.frameAt(t, { samples: st.k, shutter: 1 / 60, update: (x) => film.apply(x, s, t) }); film.overlay(over.getContext('2d'), t, over.width, over.height); return; }
    const moving = pose(st.t, dt) || moved > 0; if (moved > 0) moved--;
    if (st.playing || moving) { studio.frameAt(st.t, { samples: st.k, shutter: 1 / 60, update: (x) => upd(x, st.t) }); studio.index = 1; } else { if (studio.index <= 1) upd(st.t, st.t); studio.live(false, 64); }
  }

  // an uploaded model gets its own two-shot reel; everything else plays the instrument film
  const own = (name, bg) => ({ light: { preset: st.preset, backdrop: bg }, camera: { fov: 22, fstop: 2.4 }, shots: [{ use: 'shape', dur: 2, ease: 'out', from: { az: 62, el: 6, dist: 5.4, target: [0, .5, 0], fstop: 2 }, to: { az: 40, el: 4, dist: 6 }, spin: [-60, 0] }, { use: 'shape', dur: 3, from: { az: -28, el: 14, dist: 9.6, shift: [0, .06] }, to: { az: 22, el: 8, dist: 10.6 }, title: name, fadeOut: .25 }] });
  const loadFilm = async () => { const mine = st.name === 'shape', cast = {}; for (const n of mine ? ['shape'] : spec.objects) cast[n] = await get(n); for (const k in made) made[k].group.visible = false; film = new Reel(studio, cast, mine ? own(CAST.shape[0], st.bg) : spec); over.width = 1080; over.height = 1920; over.style.aspectRatio = '9/16'; say(''); };
  const leave = () => { st.reel = false; document.body.classList.remove('reel'); $('reel').setAttribute('aria-pressed', false); $('reel').textContent = 'Reel'; over.getContext('2d').clearRect(0, 0, over.width, over.height); fit(); for (const k in made) made[k].group.visible = k === st.name; studio.radius = made[st.name].radius; };
  $('reel').onclick = async () => { if (st.busy) return; if (st.reel) return leave(); st.busy = true; try { await loadFilm(); st.reel = true; st.t = 0; document.body.classList.add('reel'); $('reel').setAttribute('aria-pressed', true); $('reel').textContent = 'Close reel'; fit(); } finally { st.busy = false; } };

  const done = () => studio.renderer.backend.device?.queue?.onSubmittedWorkDone?.() ?? tick();
  $('still').onclick = async () => { if (st.busy || !st.name) return; st.busy = true; const reel = st.reel; try {
    say('Taking the picture…'); await tick(); const tall = innerWidth < innerHeight || reel, k = +q.get('scale') || 1, W = (tall ? 2160 : 3840) * k & ~1, H = (tall ? 3840 : 2160) * k & ~1; studio.setSize(W, H); const s = reel && film.shotAt(st.t % film.duration), t = reel ? st.t % film.duration : st.t; studio.rot = 0; const N = 48; for (let i = 0; i < N; i++) { reel ? film.apply(t, s, t) : upd(t, t); studio.subframe(i, N); if (i % 6 === 5) { await done(); say(`Taking the picture… ${Math.round((i + 1) / N * 100)}%`); } } studio.develop(N);
    const blob = await new Promise((r) => view.toBlob(r, 'image/png')); await save(blob, `${reel ? 'reel' : st.name}.png`); say(''); } catch (e) { say(e.message || 'That did not save. Try again.'); setTimeout(() => say(''), 4000); } finally { fit(); st.busy = false; } };
  let cancel = false; $('mp4').onclick = async () => { if ($('mp4').textContent === 'Cancel') { cancel = true; return; } if (st.busy) return; if (!('VideoEncoder' in window)) { say('This browser cannot encode video. Use Chrome, Edge or Safari 16.4 or later.'); setTimeout(() => say(''), 5000); return; } const was = st.reel; st.busy = true; cancel = false; try {
    await loadFilm(); $('mp4').textContent = 'Cancel'; const k = +q.get('scale') || 1, W = 1080 * k & ~1, H = 1920 * k & ~1, fps = 30, N = Math.round(film.duration * fps), comp = new OffscreenCanvas(W, H), c = comp.getContext('2d'), cap = new OffscreenCanvas(W, H); studio.setSize(W, H);
    const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() }), src = new CanvasSource(comp, { codec: 'avc', bitrate: 24e6 }); out.addVideoTrack(src, { frameRate: fps }); await out.start(); const t0 = performance.now();
    for (let i = 0; i < N && !cancel; i++) { const t = i / fps, s = film.shotAt(t); studio.frame = i; studio.frameAt(t, { samples: (+q.get('samples') || 16) * (s.samples || 1), shutter: .5 / fps, update: (x) => film.apply(x, s, t) }); c.drawImage(view, 0, 0, W, H); film.overlay(cap.getContext('2d'), t, W, H); c.drawImage(cap, 0, 0); await src.add(t, 1 / fps); if (i % 3 === 0) { const left = (performance.now() - t0) / (i + 1) * (N - i - 1) / 1000; say(`Rendering ${Math.round(i / N * 100)}%, about ${left > 90 ? Math.round(left / 60) + ' min' : Math.ceil(left) + ' s'} left`); await tick(); } }
    if (cancel) { await out.cancel(); say(''); } else { await out.finalize(); await save(new Blob([out.target.buffer], { type: 'video/mp4' }), st.name === 'shape' ? 'model.mp4' : 'tamil-instruments.mp4'); say(''); } } catch (e) { say(e.message || 'The video did not finish. Try again.'); setTimeout(() => say(''), 5000); } finally { $('mp4').textContent = 'Save video'; if (was) fit(); else leave(); st.busy = false; } };

  await show(location.hash.slice(1) in CAST ? location.hash.slice(1) : 'mridangam'); requestAnimationFrame(loop); window.appReady = { studio, st, show };
})().catch((e) => { console.error(e); say('The studio could not start here. It needs a browser with WebGPU or WebGL 2, such as a current Chrome, Edge or Safari.'); });
