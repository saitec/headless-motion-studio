# Making a new object and a reel

Written for a person or a coding agent.

## 1. Model it

Create `packages/lightbox/src/objects/kettle.js` and add it to `packages/lightbox/src/objects/index.js`. Sizes are in studio units; keep the object about 3 to 4 units tall and centred on the origin. The front faces +z.

    import { group, mesh, revolve, solid, roundRect, tube } from '../engine/kit.js';
    import { hardware } from './hardware.js';
    export default function kettle({ M, THREE, options = {} }) {
      const g = group('Kettle'), parts = {}, H = hardware(M);
      const body = parts.Body = mesh(revolve([[0, -1], [1.1, -1], [1.3, -.4], [.9, .8], [0, .9]]), M.look('copper'), 'Body');
      body.rotation.x = -Math.PI / 2; g.add(body);           // revolve turns around z
      return { group: g, parts, radius: 1.8, focus: [0, 0, 1.2], pose: { explode: 0 },
        update(t, p, hold) { /* animate; p.explode runs 0 to 1; hold is the frame time for screens */ } };
    }

- `kit.js`: solid (bevelled slab with holes), revolve, lathe, tube, rope, ribbon. `hardware.js`: knobs, keys, screens, lamps, legends, control pods.
- In `solid`, the outline's corner radius must be more than 2.4 times the bevel.
- `parts` names are what a reel can focus on.

What makes an object hold up in close-up:

- No bare edges. Bevel everything; the thin highlight on an edge is most of the realism.
- Show how it is built: seams, screws, straps, a gap between parts.
- Three materials that differ in roughness, one bright accent, one small light source.
- One dense area of small detail for the macro shot, and calm surfaces elsewhere.

## 2. Look at it

    npm run shot -- kettle out/kettle.jpg '{"samples":6,"light":{"preset":"signature","backdrop":"black"},"shot":{"from":{"az":30,"el":12,"dist":10}}}'

Check a hero view, a close-up, and the back.

## 3. Direct the reel

A reel is a JSON file. Copy one from `reels/`.

| Key | Meaning |
| --- | --- |
| use, dur | Which object, seconds |
| from, to | Camera: az, el, roll, dist, fov, fstop, squeeze, target [x,y,z], shift [x,y] |
| focus, focusTo, rack | Part name or point, and when the focus pull runs (0 to 1) |
| light, lightTo | `{ "preset": "signature", "backdrop": "black" }`. Add `"fill": 0.5` to let some room light into the shadows. The default 0 keeps them black |
| film | The film stock, for the whole reel or one shot: `{ "bloom": 0.12, "halation": 0.7, "grain": 0.018, "vignette": 0.32, "contrast": 1.16, "saturation": 1.04 }`. Give only what you change |
| dark | Slide the shadow over the object, `[start, end]`. -.5 is fully lit, 1 leaves almost only the orange edge |
| home | The camera angle the lights were set up for. Default is the middle of the shot |
| hang | How much it sways, as if on a wire. 1 is normal, 0 holds it still |
| samples | Times the usual number of samples for this shot. Rarely needed, since fast moves blur smoothly on their own. Try 1.5 for a very shallow close-up |
| spin, power | Swing or dim the lights over the shot, `[start, end]` |
| object, objectTo | Object pose, for example `{ "explode": 1 }` |
| title, sub, titleY, ink | Caption, height (0 top to 1 bottom), colour |
| ease, fadeIn, fadeOut | Move shape and fades |

Rhythm that works: a macro of about 1.5 s that starts in shadow (`"dark": [1, -.2]`) while the light arrives, then the whole object for about 2 s with its name. Move the camera or the light, rarely both hard. Low fstop (1.8) for macros, 2.4 to 5 for heroes.

`squeeze` 1.5 to 1.8 is a cinema lens: blurred lights turn into tall ovals. It only shows at a low fstop. Neither this nor `film` adds render time.

Always run `--sheet` before the full render.

## 4. How long it takes

In software on 4 cores, a finished 1080 frame of the mridangam takes about 40 seconds and a full-screen macro about 100. That is roughly half of what it was, and small details are sharper:

![Before and after, zoomed in twice](realism/quicker.jpg)

- Samples are drawn at two thirds size, each shifted by part of a pixel, then put back exactly where they landed.
- Black background isn't blurred, and lights that are blocked aren't worked out.
- With 12 samples or more, each one does half the work on contact shade and uses a smaller shadow map. Measured against a 64-sample picture, that made no difference.

The habit of giving each shot its own lens, film and sample count came from studying *The Relay*, a Blender film by dereknee. No code was copied.
