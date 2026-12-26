// The way in. Copy this whole folder into any project that has three and three-mesh-bvh, then read README.md beside this file.
import { Studio } from './renderer.js';
import { createMaterials } from './materials.js';
import { resolveLight } from './lighting.js';
import { dress } from './dress.js';
export { Studio } from './renderer.js';
export { createMaterials, LAYER } from './materials.js';
export { LOOKS } from './looks.js';
export { PRESETS, BACKDROPS, resolveLight, blendLight, hang } from './lighting.js';
export { Reel, EASE } from './reel.js';
export { bakeAO } from './bake.js';
export { dress, translate } from './dress.js';
export * as kit from './kit.js';

export async function createRealism(canvas, { width = canvas.clientWidth || 1080, height = canvas.clientHeight || 1920, light = 'signature', forceWebGL = false, ...rest } = {}) {
  const gpu = !forceWebGL && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null);
  const studio = await new Studio(canvas, { width, height, forceWebGL: !gpu, ...rest }).init(), M = createMaterials(studio.S, { transmitted: studio.transmitted }); studio.frame = 0;
  let desc, home, raf = 0, moved = true; const shown = [];
  const api = {
    studio, M,
    // a three.js object (it gets dressed), or { group, radius } already made with M
    add(object, options) { const o = object.isObject3D ? dress(object, M, options) : object; studio.add(o.group); shown.push(o.group); studio.radius = o.radius ?? 2.1; studio.mover = o.group; moved = true; return o; },
    // take everything out again, for showing the next object
    clear() { for (const o of shown.splice(0)) { studio.scene.remove(o); o.traverse((m) => m.geometry?.dispose()); } studio.hasGlass = studio.hasSolid = studio.glassClear = false; moved = true; return api; },
    light(l) { desc = resolveLight(l); studio.setLight({ ...desc, home: desc.home ?? home }); moved = true; return api; },
    // the first angle you ask for becomes the one the lights are arranged around; turn away from it and the front falls dark
    camera({ target, ...v }) { Object.assign(studio.view, v); if (target) studio.view.target.set(...target); if (home == null) { home = studio.view.az; api.light(desc); } moved = true; return api; },
    size(w, h) { studio.setSize(w, h); moved = true; return api; },
    // one finished picture on the canvas. update(t) places moving things for that instant and is called many times, so it must only depend on t
    still({ t = 0, samples = 16, shutter = 1 / 60, update } = {}) { studio.frame = Math.round(t * 30); studio.frameAt(t, { samples, shutter, update }); return api; },
    // the last still as a file. Pass offscreen: true to createRealism for this; nothing shows on the canvas then
    async blob(type = 'image/jpeg', quality = .95) { const c = new OffscreenCanvas(studio.width, studio.height); c.getContext('2d').putImageData(await studio.image(), 0, 0); return c.convertToBlob({ type, quality }); },
    // live view: update(seconds) returns true while something moves. When all is still the picture keeps getting cleaner
    start(update = () => false) { const go = (ms) => { raf = requestAnimationFrame(go); const m = update(ms / 1000) || moved; moved = false; studio.live(m); }; raf = requestAnimationFrame(go); return api; },
    stop() { cancelAnimationFrame(raf); return api; },
  };
  return api.light(light);
}
