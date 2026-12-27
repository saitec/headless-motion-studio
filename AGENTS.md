# For coding agents

Read this before you change anything. People have `CONTRIBUTING.md`. Only here to reuse the shaders in another project? Read `packages/lightbox/src/engine/README.md` instead.

## Commands

    npm ci                 install
    npm run dev            http://localhost:4173, rebuilds on save
    npm run check          build, open the page at two widths, render every instrument and finish (about 4 minutes)
    npm run shot -- tabla out/a.jpg '{"samples":6,"light":{"backdrop":"black"},"shot":{"from":{"az":-18,"el":27,"dist":11}}}'
    npm run reel -- reels/tamil-instruments.json out/board.jpg --sheet     one still per shot, always do this before a full render
    npm run example -- out/k.jpg "still=16"     the engine folder on its own, lighting an ordinary three.js kettle
    npm run looks -- out/looks wax,silk '{"az":150}'     finishes on a test shape, or all of them with no names
    npm run screens        photograph the built page into docs/screens
    npm run stills         render docs/stills (slow)

If Chromium is missing: `npx playwright install chromium`. Full renders also need ffmpeg.

## Where things are

- `packages/lightbox/src/engine`: light, surfaces, lens, reel director. No instrument knowledge in here, and no imports from outside it: other projects copy this folder. Its `README.md` is the guide they follow, so keep it true.
- `packages/lightbox/src/objects`: one file per instrument. `hardware.js` holds the shared finishes and parts.
- `apps/web`: the public page. `packages/render`: command line rendering. `packages/checks`: checks and pictures.
- `packages/assembly`: a film of a car building itself, with its own renderer. Only borrows `engine/kit.js`. Read its `README.md` first.
- `studio`: HTML scenes to MP4, for type, edits and loops. The method is `.claude/skills/opused/SKILL.md`; the house rules in `studio/README.md` win over it. `studio/style.py` makes 13 ready looks (`.claude/skills/animation-styles/SKILL.md`). Only replace a file in `studio/styles` after `studio/judge.py` accepts it.
- `reels/*.json`: shot lists. `docs/making.md`: how to model an object and direct a reel.

## Never

- Commit `apps/web/dist`, `out` or rendered frames. They are generated.
- Put a real company's name or logo on an instrument.
- Copy code, models or designs from the camera study named in `THIRD-PARTY.md`.
- Add sound to a reel unless the owner asks for it.
- Rename a part without searching `reels/` and `packages/checks/stills.mjs`. They focus on parts by name.
- Add Claude credits to commits, docs or videos.

## Things that bite

- In `materials.js`, `pow`, `min`, `max` and friends are shader functions. For plain numbers use `**` and `Math.min`.
- In `solid()`, a corner radius must be more than 2.4 times the bevel, or the corner folds over itself.
- Lathe and revolve outlines have a direction. A part that vanishes is usually wound backwards.
- The light order matters: 0 is the key, 1 is the orange kicker, both cast shadows. The flag cuts light 0, and lights 3 and up by its `all` share. Light 2 is never cut.
- `home` is the camera angle a light setup was made for. Turning away from it slides the lights. Reels use the middle of the shot unless told otherwise.
- `dark` moves the shadow: -.5 is fully lit, 1 leaves almost only orange. The hanging sway adds a little of its own.
- Grit that stays when you raise `samples` is a bug, not noise. First check the channel's step in `STEP` (`studio.js`): channels used together need different ones, and a small step never averages out.
- Render reels for posting with `--w 1080 --h 1920`. The default 720 is for drafts, and thin edges look stepped. At 1080 it picks 12 samples at `--scale .67` by itself. Each one is shifted by part of a pixel and put back where it belongs, so they add up to full-size detail. More small samples beat fewer big ones for the same wait, so raise `--samples` before `--scale`.
- Video is the product, not the live page. When the two pull apart, pick what makes a better or quicker render.
- Judge a speed or noise change with numbers: the same frame against one with 64 samples at double size, and three frames of a frozen shot (`hang` 0, no camera move) for flicker. A still can hide crawling grain.
- Finished frames are reused from `<output>.frames`. Delete that folder after changing a reel.
- Without a graphics card everything draws in software. Pictures match, but a frame takes 10 to 60 seconds.

## Done means

`npm run check` passes, you have looked at a picture of what you changed from the front, the back and close up, and the docs still tell the truth.
