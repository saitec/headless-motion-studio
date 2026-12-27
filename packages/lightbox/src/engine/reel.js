// Reel director: plain-data shot lists -> camera, focus, light, object motion and captions at any time t.
import * as THREE from 'three/webgpu';
import { resolveLight, blendLight, hang } from './lighting.js';
import { FONT } from './kit.js';
export const EASE = { linear: (x) => x, inOut: (x) => x * x * x * (x * (6 * x - 15) + 10), out: (x) => 1 - (1 - x) ** 3, in: (x) => x ** 3, drift: (x) => x * .72 + .28 * (x * x * (3 - 2 * x)), snap: (x) => 1 - Math.pow(2, -9 * x) * (1 - x) };
const L = (a, b, t) => a + (b - a) * t, arr = (a, b, t) => a.map((v, i) => L(v, b[i], t));
const camKeys = ['az', 'el', 'roll', 'dist', 'fov', 'fstop', 'squeeze'];
const defCam = { az: 25, el: 14, roll: 0, dist: 9, fov: 22, fstop: 2.8, squeeze: 1, target: [0, 0, 0], shift: [0, 0] };

// The film stock, set for the whole reel and changed by any shot.
const STOCK = { bloom: .05, halation: .35, grain: .018, vignette: .32, contrast: 1.16, saturation: 1.04 };

export class Reel {
  // object: one object, or a map { name: object } that shots pick from with `use: 'name'`
  constructor(studio, object, spec) { this.studio = studio; this.cast = object.group ? { main: object } : object; this.object = Object.values(this.cast)[0]; this.load(spec); }
  select(name) { const o = this.cast[name] || this.cast.main || Object.values(this.cast)[0]; if (o !== this.object || !this.picked) { for (const k of Object.values(this.cast)) k.group.visible = k === o; this.object = o; this.picked = true; this.studio.radius = o.radius ?? 2; this.studio.mover = o.group; } }
  load(spec) {
    this.spec = spec; let t = 0; this.shots = spec.shots.map((s) => { const o = { ...s, start: t }; t += s.dur; return o; }); this.duration = t;
    for (const s of this.shots) { s.A = { ...defCam, ...(spec.camera || {}), ...(s.from || {}) }; s.B = { ...s.A, ...(s.to || {}) }; s.la = resolveLight(s.light || spec.light); s.lb = s.lightTo ? resolveLight(s.lightTo) : null; }
  }
  point(f) { // focus target: part name, [x,y,z] in object space, or null for the camera target
    if (f == null) return null; const g = this.object.group; if (typeof f === 'string') { const p = this.object.parts?.[f]; if (!p) throw new Error('Unknown part: ' + f); const a = p.userData.anchor; g.updateMatrixWorld(true); return a ? (p.userData.local === false ? g : p).localToWorld(new THREE.Vector3(...a)) : new THREE.Box3().setFromObject(p).getCenter(new THREE.Vector3()); } g.updateMatrixWorld(true); return g.localToWorld(new THREE.Vector3(...f));
  }
  shotAt(t) { t = Math.max(0, Math.min(this.duration - 1e-4, t)); return this.shots.find((s) => t >= s.start && t < s.start + s.dur) || this.shots.at(-1); }
  apply(t, clamp, hold = t) { // hold: frame time, for screens that refresh once per frame
    const s = clamp || this.shotAt(t), x = Math.min(1, Math.max(0, (t - s.start) / s.dur)), e = (EASE[s.ease || 'drift'])(x), v = this.studio.view, { A, B } = s; this.select(s.use);
    for (const k of camKeys) v[k] = L(A[k], B[k], e); v.target.set(...arr(A.target, B.target, e)); v.shift = arr(A.shift, B.shift, e);
    const P = { ...(this.object.pose || {}), ...(this.spec.object || {}), ...(s.object || {}) }, Q = { ...P, ...(s.objectTo || {}) }, oe = EASE[s.objectEase || s.ease || 'drift'](x), cur = {}; for (const k in Q) cur[k] = typeof Q[k] === 'number' ? L(P[k] ?? 0, Q[k], oe) : Q[k];
    const g = this.object.group, H = hang(t, s.hang ?? this.spec.hang ?? this.object.hang ?? 1), R = Math.PI / 180; g.rotation.set(((cur.rx || 0) + H.rx) * R, ((cur.ry || 0) + H.ry) * R, ((cur.rz || 0) + H.rz) * R, 'YXZ'); g.position.set(cur.x || 0, (cur.y || 0) + H.y, cur.z || 0); this.object.update?.(t, cur, hold);
    const fa = this.point(s.focus), fb = s.focusTo ? this.point(s.focusTo) : null; if (fa && fb) { const [a, b] = s.rack || [.35, .7]; const k = EASE.inOut(Math.min(1, Math.max(0, (x - a) / (b - a)))); v.focus = fa.lerp(fb, k); } else v.focus = fa;
    let l = s.lb ? blendLight(s.la, s.lb, EASE[s.lightEase || 'inOut'](x)) : { ...s.la }; l = { ...l, home: s.home ?? (A.az + B.az) / 2, dark: (l.dark || 0) + H.dark + (s.dark ? L(s.dark[0], s.dark[1], e) : 0) }; if (s.spin) l = { ...l, spin: L(s.spin[0], s.spin[1], e) }; if (s.power) l = { ...l, power: L(s.power[0], s.power[1], EASE.out(x)) }; this.studio.setLight(l);
    const film = { ...STOCK, ...this.spec.film, ...s.film }; for (const k in STOCK) this.studio.u[k].value = film[k];
    const fi = s.fadeIn ?? 0, fo = s.fadeOut ?? 0; this.studio.u.fade.value = Math.min(fi ? Math.min(1, (t - s.start) / fi) : 1, fo ? Math.min(1, (s.start + s.dur - t) / fo) : 1); this.current = s; return s;
  }
  // Captions and callouts, drawn on a 2D canvas above the image.
  overlay(ctx, t, w, h) {
    ctx.clearRect(0, 0, w, h); const s = this.shotAt(t), x = t - s.start, u = w / 1080, font = this.spec.font || FONT, ink = s.ink || this.spec.ink || '#f4f3f0';
    const env = (a, d) => EASE.out(Math.min(1, Math.max(0, (x - a) / .5))) * Math.min(1, Math.max(0, (s.start + s.dur - t) / .22));
    if (s.title) { const px = (s.titleSize || 92) * u, lines = s.title.split('\n'), y0 = (s.titleY ?? .79) * h; ctx.textAlign = s.align || 'left'; ctx.textBaseline = 'alphabetic'; const X = s.align === 'center' ? w / 2 : 84 * u;
      lines.forEach((l, i) => { const k = env(.12 + i * .1); ctx.globalAlpha = k; ctx.fillStyle = ink; ctx.font = `600 ${px}px ${font}`; ctx.letterSpacing = -.03 * px + 'px'; ctx.fillText(l, X, y0 + i * px * 1.04 + (1 - k) * 26 * u); }); ctx.letterSpacing = '0px';
      if (s.sub) { const k = env(.32), z = 38 * u; ctx.globalAlpha = k * .74; ctx.font = `400 ${z}px ${font}`; s.sub.split('\n').forEach((l, i) => ctx.fillText(l, X, y0 + (lines.length - 1) * px * 1.04 + 66 * u + i * z * 1.32 + (1 - k) * 18 * u)); } }
    for (const [i, c] of (s.callouts || []).entries()) { const p = this.point(c.part || c.at).project(this.studio.camera), k = env((c.delay ?? .35) + i * .16), a = [(p.x * .5 + .5) * w, (.5 - p.y * .5) * h], b = [c.x * w, c.y * h], right = b[0] > a[0]; if (k <= 0) continue;
      const m = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; ctx.globalAlpha = k * .9; ctx.strokeStyle = ink; ctx.lineWidth = 2 * u; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...m); ctx.stroke(); ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(...a, 6 * u, 0, 7); ctx.fill();
      ctx.textAlign = right ? 'left' : 'right'; const tx = b[0] + (right ? 14 : -14) * u, q = Math.max(0, k * 2 - 1); ctx.globalAlpha = q; ctx.font = `600 ${36 * u}px ${font}`; ctx.textBaseline = 'middle'; ctx.fillText(c.label, tx, b[1]); if (c.value) { ctx.globalAlpha = q * .68; ctx.font = `400 ${29 * u}px ${font}`; ctx.fillText(c.value, tx, b[1] + 40 * u); } }
    ctx.globalAlpha = 1;
  }
}
