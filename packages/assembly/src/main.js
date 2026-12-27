import * as THREE from 'three';
import { Stage, Parts } from './stage.js';
import { look } from './looks.js';
import { V } from './surf.js';
import { buildCar } from './car.js';
import { direct, live, LENGTH } from './film.js';
window.assembly = {
  length: LENGTH,
  async init(w, h) { const c = document.createElement('canvas'); document.body.append(c); this.c = c; const s = this.s = new Stage(c, w, h), p = this.p = new Parts(); const t0 = performance.now(); buildCar(p, live); p.build(); s.scene.add(p.root); this.film = direct(p, s); const g = s.r.getContext(), d = g.getExtension('WEBGL_debug_renderer_info'); return { parts: p.list.length, tris: p.tris, gpu: d && g.getParameter(d.UNMASKED_RENDERER_WEBGL), model: performance.now() - t0 | 0 }; },
  async frame(t, o = {}) { const s = this.s, view = o.view; s.frame(t, { samples: 16, ...o, apply: (x) => { const a = this.film(x); if (view) { const e = view.el * Math.PI / 180, z = view.az * Math.PI / 180, f = V(...(view.at || [0, .6, 0])); a.pos = V(Math.cos(e) * Math.cos(z), Math.sin(e), Math.cos(e) * Math.sin(z)).multiplyScalar(view.dist).add(f); a.focus = f; a.fov = view.fov || 26; } return a; } }); const e = s.r.getContext().getError(); if (e) console.log('gl error', e); const b = await new Promise((r) => this.c.toBlob(r, o.type || 'image/jpeg', .96)); const u = new Uint8Array(await b.arrayBuffer()); let q = ''; for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(q); },
};
