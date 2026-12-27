# The realism, on its own

This folder is everything that makes the pictures look real: lights, surfaces, shadows, lens and film. It knows nothing about instruments. Copy it into another project and light something else.

Written for a coding agent. Read this page, then only the file you need.

![The same kettle: plain three.js, then this folder, then turned to its dark side](../../../../docs/realism/kettle.jpg)

## Put it in a project

    git clone --depth 1 https://github.com/saitec/headless-motion-studio /tmp/headless-motion-studio
    cp -r /tmp/headless-motion-studio/packages/lightbox/src/engine src/realism
    npm install three@0.188 three-mesh-bvh

Keep three on 0.188 until you have compared pictures on a newer one. This code leans on parts of three that change often.

    import { createRealism } from './realism/index.js';

    const R = await createRealism(canvas, { width: 1080, height: 1920, light: { preset: 'signature', backdrop: 'black' } });
    R.add(anyThreeObject, { looks: { steel: 'steel', Handle: 'rubber', Knob: { look: 'lacquer', color: '#ff5a14' } } });   // mesh or material names
    R.camera({ az: 34, el: 14, dist: 9.2, fov: 24, fstop: 2.8 });
    R.start((t) => false);          // live. Return true on frames where something moved
    // or one finished picture: R.still({ samples: 24 })

A whole page that does this: [`examples/realism`](../../../../examples/realism). `npm run example -- out/kettle.jpg "still=16"` in this repo draws it from a copy of this folder alone.

## Choose how much to take

| You have | Take |
| --- | --- |
| A new product shot, hero or reel | The whole folder, through `createRealism` |
| A GLB or an existing three.js model | The same, `R.add(gltf.scene)`. `dress.js` translates its materials |
| Parts that must keep moving | `R.add(object, { keep: true })`. The object must already be 3 to 4 units big, with no scaling on its nodes |
| A timed, directed video | `Reel` from `reel.js`, with a JSON shot list. Keys are in [`docs/making.md`](../../../../docs/making.md) |
| Your own renderer, or GLSL, WGSL, Unity, Blender | The recipes below, and the named functions as reference |

The materials are not drop-in for a normal three.js scene. They write three images at once (diffuse, normal and depth, reflections) and `Studio` puts them together. The other way round is true too: a normal three.js material inside `Studio` will not draw properly, so everything goes through `R.add`, `M.look` or `M.make`.

## Where each effect lives

| Effect | File | Look for |
| --- | --- | --- |
| Softbox reflections with real edges | `studio.js` | `softbox` |
| Soft light from the same boxes | `studio.js` | `softboxDiffuse` |
| Shadows that sharpen near contact | `studio.js` | `makeShadow` |
| The front falling to black | `studio.js`, `lighting.js` | `flagTerm`, `dark`, `home`, `swing` |
| Orange bounce from below | `lighting.js` | `PRESETS.signature`, second light |
| Metal, plastic, wood, hide, leather, cloth | `materials.js` | `finish` branches in `build` |
| Smudges, dust, scratches, worn edges | `materials.js` | `wearK`, `edgeWear` |
| Wax, soap, porcelain: light through the body | `materials.js`, `bake.js` | `translucent`, `thickness` |
| Heat tint, anodising, oil, soap film, disc rainbow | `optics.js` | `filmReflectance`, `GRATING`, `blackbody` |
| Stone, hammered and cast metal, cork, foam, fur | `detail.js` | `FINISH` |
| Rust, patina, chips, grime, water, dust, fingerprints | `detail.js` | `ageing` |
| Paint flakes, orange peel, chalky surfaces | `detail.js` | `flakes`, `peel`, `chalk` |
| Woven, twill, satin and knitted cloth | `textures.js` | `loom`, `knit` |
| Glass that bends light | `materials.js` | `buildGlass` |
| Bright patterns light throws through glass | `caustics.js`, `studio.js` | `Caustics`, `makeLight` |
| Cut gems with light bouncing inside | `materials.js`, `kit.js` | `facets`, `brilliant`, `facetsOf` |
| Smoke and light beams | `renderer.js` | `haze` |
| Ready finishes | `looks.js` | `LOOKS` |
| Colour spilling between parts | `renderer.js` | `transport` |
| Reflections of neighbouring parts | `renderer.js` | `transport` traces, `pMirror` smooths |
| Real lens blur, motion blur | `renderer.js` | `placeCamera`, `pTravel`, `gather` |
| Bloom, film curve, grain | `renderer.js` | `film` |
| Bevelled shapes, printed labels, sewn seams, fur | `kit.js` | `solid`, `revolve`, `label`, `stitches`, `fur` |
| Darkness in creases | `bake.js` | `bakeAO` |

## Pick a finish

![Every finish](../../../../docs/realism/looks.jpg)

Use a name from `looks.js`, then change what you like: `{ look: 'lacquer', color: '#0a5', dew: 1 }`. Useful options, most from 0 to 1:

- **Body:** `translucent: { color, depth, amount }`, `chalk`, `kelvin` (glow in degrees)
- **Coat:** `clearcoat`, `coatTint`, `coatDepth`, `peel`, `craze`, `flakes: { color, amount }`, `film: { kind, nm, vary }` with kind `titanium` `steel` `soap` `coated` `pearl`
- **Shape of the surface:** `wave`, `dents`, `relief`
- **Age:** `wear`, `chips`, `rust`, `patina`, `grime`, `polish`, `runs`, `stains`, `settle`, `prints`
- **Water:** `wet`, `dew`
- **Glass:** `frost`, `milk`, `seeds` (air bubbles), `film`, `shade` (light lost on the way through). For sharp patterns on a table use the `lamp` preset, a big softbox blurs them as it would in real life
- **Light, not material:** `haze` from 0 to 1, for example `R.light({ haze: .3 })`

Two or three at a time look real. All of them look like a costume. `translucent` needs its thickness baked, which `R.add` does. A gem needs flat faces: `M.look('ruby', { facets: facetsOf(geometry) })`, after the shape is turned and moved. Fur is `kit.fur(geometry, M, { color, length })`.

What was learned from another shader library, and what was left out, is in [`docs/realism-coverage.md`](../../../../docs/realism-coverage.md).

## The recipes, most valuable first

Enough to rebuild the look somewhere else.

**1. Light with rectangles, not an environment map.** Five to seven boxes, each with a position, size and slight edge softness. For a reflection ray `R` leaving point `P`, work in the box's own frame. Along each of its two axes, take the sine of the angle to the near edge, the far edge and `R`. Coverage on that axis is `S((far - R) / w) - S((near - R) / w)`, where `S` is a smooth step from 0 to 1 and `w` is the width of the blurred reflection, about roughness squared. Multiply the two axes. Mix in 18% of a wider version for a soft skirt. No sampling, so no noise. Make each box brighter in the middle, because real diffusion cloth is.

**2. Block the light with one card.** `flag = smoothstep(-soft, soft, dot(P, n) - at)`. Multiply the key light fully by it, and the fill cards by 94%. Leave the back edge light and the orange light alone. Raise `at` and the front goes black while the orange stays. This is most of the mood.

**3. Put a strong orange panel low, behind the left side.** Azimuth -112, elevation -34, colour `#ff6a1c`, nearly as strong as the key. It only reaches surfaces facing down or away, so it reads as bounce. A thin cool light behind the right side separates the other edge.

**4. Slide the lights as the object turns.** Shift the whole rig by `-78 * sin(angle away from home)` degrees and raise the card a little. Every angle then has its own lit side, dark side and orange side.

**5. Spoil the surfaces.** Keep each effect just under noticeable. Fine grain in the normals. Roughness that wanders by about .1 from smudges. A few hairlines. Dust that is rough and slightly grey. Metal edges worn brighter. Use at least three materials of different roughness.

**6. Average many small frames.** For each picture, draw 8 to 24 frames, each with a slightly different point on the lens, point on the light, position inside the pixel and moment in the shutter. Add them up before the film curve, in linear light. When adding, undo each frame's shift inside the pixel and trust it most where it really landed. Then frames drawn at two thirds size add up to full-size detail, for less than half the pixels. That one loop gives lens blur, soft shadows, smooth edges and motion blur that all agree.

**7. Smear each small frame along its own movement.** Otherwise fast slides show as ghost lines. Order the shutter moments with a different sequence from the lens points, or moving blurred things draw corkscrews.

**8. Hold down stray highlights.** In each small frame, no reflection pixel may be brighter than its second brightest neighbour. Do it before any blur, or thin metal edges turn into dashes. Reflections of neighbouring parts need the same care: level the fine grain out of the normal before following the ray, throw away hits that slipped behind something or landed right next to the start, keep the result in its own layer and share it with neighbours that face the same way. Skip any of these and brushed metal looks dirty.

**9. Finish like film.** Tiny bloom (.05) with a warm rim, a curve that compresses the brightest channel first so orange stays orange, a light vignette, and grain that is stronger in the dark.

**10. Let light into soft things.** For wax, soap or thin china, give each colour its own soft edge where light turns to shadow, widest in red. Then add light from behind, times `exp(-thickness / depth)` per colour. Measure thickness once per vertex with rays into the body.

**11. Age things for a reason.** Work out two numbers per point: how tucked in it is, and how exposed. Dirt and patina follow the first, polish and chips the second, rust starts at the second and creeps. Break both up with noise. Paint chips need a lit lip and a band of primer, or they look printed.

**12. Colour thin layers with physics.** Bake a small table of reflected colour by layer thickness and angle, then vary the thickness slowly over the surface. Hand-picked rainbows always look wrong.

## Numbers that matter

- **Size:** objects are 3 to 4 units tall, centred on the origin, front facing +z. Grain, lens and shadows are tuned to that. `R.add` scales for you unless you pass `keep`.
- **Camera:** `az`, `el` in degrees, `dist` 9 to 12, `fov` about 24. `fstop` 1.8 for close-ups, 2.4 to 5 for the whole object. `focus` is a `THREE.Vector3` or a distance.
- **Light:** `dark` from -.5 (fully lit) to 1 (almost only orange). Presets: `signature`, `packshot`, `rim`, `dramatic`, `gel`, `golden`, `lamp`. For a bright shop picture use `packshot` with the `mist` backdrop.
- **Samples:** 8 for a full-size draft, 12 at `scale: .67` for finished video, 16 to 24 for a still.
- **Extras that cost no time:** `squeeze` 1.5 on the camera for oval lens blur, `fill` 0 to 1 on the light to open up the shadows, and the film settings in `studio.u` (`bloom`, `halation`, `grain`, `vignette`, `contrast`, `saturation`).

## What makes a model hold up

The shading can't rescue a bare model. Bevel every edge, because the thin highlight there is most of the realism. Leave real gaps between parts. Put one dense patch of small detail next to calm surfaces. One accent colour, one small light.

## Things that bite

- **Black screenshots.** A headless browser can't photograph a WebGPU canvas. Pass `offscreen: true`, then `await R.still().blob()`. Without a graphics card launch Chromium with `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-features=Vulkan --ignore-gpu-blocklist`.
- **`update(t)` runs many times per picture** in `still` and `Reel`, in a scattered order. Set positions from `t`. Never add to them.
- In `materials.js` and `studio.js`, `pow`, `min`, `mix` and friends are shader functions. For plain numbers use `**` and `Math.min`.
- The order of the lights matters: 0 is the key, 1 is the orange one, both cast shadows. Light 2 is never cut by the card. Nine at most.
- One object casts and blurs at a time (`studio.mover`). For several, put them in one group.
- Skinned and instanced meshes haven't been tried. If a mesh has several materials, only the first is used.
- Speed on real phones and graphics cards hasn't been measured. While things move it draws one small frame per picture, then refines when still.

## Check your work

Draw it from the front, from 90 degrees round, and close up. You should see a lit side, a side that is nearly black, orange on what faces down, reflections with edges, and a thin highlight on every corner. If the front looks flat and grey, the card isn't cutting: check `home` and `dark`. If it looks like plastic, add wear and vary the roughness.

## Whose it is

The code belongs to the owner of `saitec/headless-motion-studio`, who reuses it in their own projects. There's no licence for anyone else yet. The lighting approach was studied from Fabian Albert's [camera study](https://demos.eleveight.studio/camera), and no code was copied from it. Many of the finishes adapt ideas from [GLSL Studies](https://github.com/gokayfem/glsl-studies) by Gökay Aydoğan, and the hash in `detail.js` is Dave Hoskins'. Both are MIT, with notices in [`THIRD-PARTY.md`](../../../../THIRD-PARTY.md). Take those notices with you. Keep that credit, and don't copy that site's code or model.
