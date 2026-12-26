// Page used by packages/render/render.mjs. Exposes a tiny deterministic API on window.
import * as THREE from 'three/webgpu';
import { loadFonts } from './fonts.js'; import { Studio } from './engine/renderer.js'; import { createMaterials } from './engine/materials.js'; import { Reel } from './engine/reel.js'; import { OBJECTS } from './objects/index.js'; import * as kit from './engine/kit.js';
let studio, reel, canvas, over, comp;
window.lightbox = {
  async setup({ object, options, spec, width, height, scale, output }) {
    await loadFonts(); canvas = document.createElement('canvas'); document.body.append(canvas); studio = await new Studio(canvas, { width, height, scale, offscreen: true }).init(); studio.frame = 0;
    const M = createMaterials(studio.S, { transmitted: studio.transmitted }), cast = {}; for (const n of [].concat(object)) { cast[n] = await OBJECTS[n]({ M, THREE, kit, options: options?.[n] || options || {} }); studio.add(cast[n].group); } reel = new Reel(studio, cast, spec); comp = new OffscreenCanvas(width, height); over = new OffscreenCanvas(...(output || [width, height])); /* captions are always drawn at delivery size */ window.studio = studio; window.reel = reel; return reel.duration;
  },
  async frame(t, { samples = 16, shutter = 1 / 60, quality = .95, type = 'image/jpeg', captions = true } = {}) {
    const s = reel.shotAt(t); studio.frame = Math.round(t * 30); studio.frameAt(t, { samples: Math.round(samples * (s.samples || 1)), shutter, update: (q) => reel.apply(q, s, t) }); const W = comp.width, H = comp.height, px = await studio.renderer.readRenderTargetPixelsAsync(studio.outRT, 0, 0, W, H), row = px.length / H | 0, img = new ImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0, i = y * row, o = y * W * 4; x < W; x++, i += 4, o += 4) { img.data[o] = px[i]; img.data[o + 1] = px[i + 1]; img.data[o + 2] = px[i + 2]; img.data[o + 3] = 255; }
    comp.getContext('2d').putImageData(img, 0, 0); const full = new OffscreenCanvas(over.width, over.height), c = full.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(comp, 0, 0, full.width, full.height); if (captions) { reel.overlay(over.getContext('2d'), t, over.width, over.height); c.drawImage(over, 0, 0); }
    const b = await full.convertToBlob({ type, quality }); const r = new FileReader(); return new Promise((ok) => { r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(b); });
  },
};
window.ready = true;
