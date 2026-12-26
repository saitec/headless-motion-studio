# What we took from GLSL Studies

[GLSL Studies](https://github.com/gokayfem/glsl-studies) by Gökay Aydoğan is 653 small shader studies of real things: metal, cloth, glass, stone, food, skin, weather. This page says which of its ideas are in our engine, which are only partly there, and which we left out and why.

![Every finish in the engine](realism/looks.jpg)

## How it was read

Honestly: all 44 collections, but not every line. Seven readers went through 659 files and wrote down each technique they found.

- Many files were read from top to bottom.
- Most of the rest were read for their light, colour, surface and filtering code. The code that builds the shapes was skipped.
- The terrain, street, everyday, growth, movement, microscope and space collections were read most lightly: their headers, plus the lines that deal with light and colour. An idea hiding on an unusual line there could have been missed.
- The 347 animated showcases mostly repeat the studies. Their shared library was read for light and camera ideas, and only three showcase scenes were skimmed.

Ideas and numbers were adapted into our own materials. Scenes and models were not copied.

## Added

| Idea | In our engine | Try the look |
| --- | --- | --- |
| Light passing through a body, by thickness | `translucent`, thickness baked by `bakeAO` | `wax` `silicone` `porcelain` `soap` `parchment` |
| Soft light that reddens as it fades | `translucent.soft` | `wax` |
| Thin film colours, worked out from real optics | `film` in `optics.js` | `anodised` `heatblue` `oilslick` `pearl` `bubble` |
| Rainbow from fine grooves | `grating` | `disc` |
| Flakes under paint | `flakes` | `flakepaint` `candy` |
| Coloured clear coat that pools in corners | `coatTint` `coatDepth` `coatPool` | `celadon` `candy` |
| Orange peel, wavy panels, dents | `peel` `wave` `dents` | `lacquer` `soap` |
| Cracked glaze | `craze` | `celadon` |
| Chipped paint with thickness and primer | `chips` | `chipped` |
| Rust from edges, patina in creases, polish on high spots | `rust` `patina` `polish` `grime` | `rusted` `verdigris` `bronze` |
| Rain streaks and dried water rings | `runs` `stains` | `weathered` |
| Settled dust, fingerprints | `settle` `prints` | `handled` |
| Wet surfaces and water drops | `wet` `dew` | `wetstone` `chilled` |
| Hammered, cast, zinc crystals, layered steel, spot polish | `finish` | `hammered` `castiron` `galvanised` `damascus` `perlage` |
| Coloured shine along a thread, cloth pile, fuzz | `fibre` `pile` | `silk` `velvet` `carbon` |
| Twill, satin and knitted stitches | `weave` | `denim` `silk` `knit` |
| Fur | `kit.fur` | `fur` |
| Sewn seams | `kit.stitches` | use `cord` |
| Stone, concrete, paper, cork, foam | `finish` | `marble` `granite` `travertine` `terrazzo` `concrete` `paper` `cork` `foam` |
| Wood pores, rays, end grain, glow that moves | `figure` | `walnut` |
| Chalky surfaces | `chalk` | `concrete` `paper` |
| Glow from real heat | `kelvin`, `crackle` | `ember` |
| Small bumps that shade themselves | `relief` | `knit` `hammered` |
| Frosted glass that blurs more with distance, milky glass | `frost` `milk` | `frosted` `opal` |
| Cut stones with light bouncing inside | `facets`, `kit.brilliant` | `diamond` `ruby` |
| Bubbles caught in glass | `seeds` | `seeded` |
| Bright coloured patterns light makes through glass (caustics) | `caustics.js` | `crystal` `ruby` with the `lamp` light |
| Glass where you see the far wall bend | `materials.js` | `glass` `crystal` |
| Smoke and light beams | `haze` on the light | any look |

![Seeded glass, ruby and crystal on a table](realism/glass.jpg)

The light through a glass ball was compared with exact ray tracing: the falloff from the centre to the edge of the shadow agrees closely. It follows light through two walls, so patterns from many bounces inside a gem, or from one glass through another, are missing.

## Already there, or there in part

| Idea | Where we stand |
| --- | --- |
| Reflections of nearby parts, colour spill, contact shade | Had it. Works from what is on screen, so it can't see behind things |
| Film curve, bloom, grain, real lens | Had it |
| Detail that fades as it gets too small to see | Had it for fine grain. New patterns fade by pixel size too |
| Scratches | Fine hairlines only. No deep gouges with raised lips |
| Shine with a long soft tail | Every softbox reflection has one. It isn't adjustable per material |

## Left out

| Idea | Why |
| --- | --- |
| Cracks inside glass | Not built yet. Bubbles are |
| Double reflection and green edge of thick sheet glass | Not built yet |
| Crumpled foil, frost crystals, lichen | Better as real geometry or a one-off texture |
| Halftone and ink on paper | Belongs in the printed artwork, through `label` |
| Dust motes floating in a beam | Smoke is there, single motes are not |
| Opal colour patches | `opal` here is milky glass, not the gemstone |
| Sky, sea, terrain, planets, fire, creatures, crowds, fluid motion | Whole scenes, not surfaces |

## Habits worth copying

These came from how the studies are made, and they improved ours more than any single effect.

1. Change one thing, then draw the same frame before and after.
2. Big shapes go in the model. Bumps you can see go in the normals. Bumps too small to see become roughness.
3. Look from the front, at a shallow angle, with the light behind, and close up. Most faults only show in one of them.
4. Wear has a cause. Rust starts at edges, dirt sits in corners, polish is where hands go.
5. For video, look at neighbouring frames after compression, not one still.
6. Say what is guessed.

Draw every look yourself with `npm run looks -- out/looks`, or a few from behind with `npm run looks -- out/looks wax,silk '{"az":150}'`.
