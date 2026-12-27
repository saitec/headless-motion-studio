# Headless Motion Studio

Make videos with code. No editing app, no timeline to drag. You write a scene, a hidden browser draws every frame, and you get an MP4.

| Type, line art, charts, ready-made looks | Realistic 3D objects |
| --- | --- |
| ![One dot plans a path towards a far point](docs/thirty-years.gif) | ![The whole family on a dark floor](docs/stills/ensemble.jpg) |
| **The motion studio.** One HTML file in, one video out. [Start with this](studio/README.md), or [see the styles](docs/styles.md). | **Lightbox.** Studio light and real-looking surfaces for 3D objects. [Use it in another project](packages/lightbox/src/engine/README.md). |

    npm ci
    npm run studio:render -- studio/examples/thirty-years.html out/first.mp4

You need Node 22 or later, Chrome and ffmpeg.

## Lightbox and its seven instruments

Seven instruments of Tamil Nadu, redesigned as if a very careful gadget company had made them, and the studio that photographs them.

**Live: https://saitec.github.io/headless-motion-studio/**

Turn an instrument and the light changes. One side is lit, one side falls almost to black, and one side is soaked in orange. Leave it alone and it sways a little, as if it hung from a wire. You can pull it apart, move the shadow, save a still, or save a vertical video for a reel.

It runs in the browser on three.js, with WebGPU where the browser has it and WebGL 2 where it doesn't. Nothing is a photo and nothing is pre-rendered. Every shape, surface and light is code.

Here's what a finished one looks like: [a 20 second reel of all seven](docs/reel.mp4), silent, drawn entirely by this code.

## The instruments

| | |
| --- | --- |
| ![Mridangam](docs/stills/mridangam.jpg) | ![Thavil](docs/stills/thavil.jpg) |
| **Mridangam**, the concert drum. The leather lacing became rails, the wooden pegs became knurled rollers, and a small computer on the waist counts the tala. | **Thavil**, the temple drum. An orange shell inside tension rods, with a needle meter for each hand. |
| ![Nadaswaram](docs/stills/nadaswaram.jpg) | ![Tabla](docs/stills/tabla.jpg) |
| **Nadaswaram**, the temple oboe. Seven dished keys, each with a lamp that lights when its note plays. | **Tabla**, the hand drum pair, sitting on soft orange rings in one dock. |
| ![Veena](docs/stills/veena.jpg) | ![Yazh](docs/stills/yazh.jpg) |
| **Veena**. Twenty four frets, a spun metal soundboard, and the yali at the head kept as a scroll with an eye. | **Yazh**, the harp of the Sangam poems that nobody plays any more. Fourteen strings, a tuner on each. |
| ![Parai](docs/stills/parai.jpg) | ![Mridangam in shadow](docs/stills/mridangam-dark.jpg) |
| **Parai**, one of the oldest drums of all, with its long thin stick and its short thick one. | The same mridangam with the shadow pulled over it. |

More pictures, close up and on a phone: [docs/tour.md](docs/tour.md).

## Start the instrument page

You need Node 22 or later.

    npm ci
    npm run dev

Open http://localhost:4173. Save a file, refresh the page, see the change.

## Where things are

    apps/web/                    the page people visit
    packages/lightbox/src/engine the studio: light, surfaces, lens, film, reel director
    packages/lightbox/src/objects one file per instrument, plus the parts they share
    studio/                      the motion studio: titles, edits, loops, with a skill for agents
    packages/assembly/           a separate film: a car that builds itself, with its own README
    packages/render/             makes stills and videos from the command line
    packages/checks/             checks, screenshots and product stills
    reels/                       shot lists, plain JSON
    examples/                    a small lamp model for trying your own file
    docs/                        how to make things, and all the pictures

## Three more ways to make a video

**The motion studio** in `studio` turns one HTML file into an MP4: titles, captions, charts, edits, loops. It comes with a skill file, so an agent opened in this repo knows the whole method. [How to use it](studio/README.md).

**Ready-made styles.** The studio also makes 13 known looks from a small text file: a growing graph, planets in a row, a voxel cottage, old video games. [See them before and after](docs/styles.md).

**The car that builds itself** is a 24 second film made of 1,780 parts, all in code. It's an unofficial study of a robotaxi, and the draft below is half size. [How it works](packages/assembly/README.md), [full draft](docs/car.mp4).

![A small gold car assembling itself from its tyres up, then driving off](docs/car.gif)

## I want to change something

| I want to | Go to |
| --- | --- |
| Change a name or a description on the page | `CAST` near the top of `apps/web/app.js` |
| Change the orange, the metal or the leather | the top of `packages/lightbox/src/objects/hardware.js` |
| Change one instrument | its file in `packages/lightbox/src/objects/` |
| Change the light or the darkness | `packages/lightbox/src/engine/lighting.js` |
| Change the reel | `reels/tamil-instruments.json` |
| Add an instrument | [docs/making.md](docs/making.md) |
| Put my own product in this light | press **Your model** on the live page, or see below |

Step by step versions of these are in [CONTRIBUTING.md](CONTRIBUTING.md), including how to change words without installing anything.

## Making a reel

From the live page: press **Save video**. It renders 1080 by 1920 in your browser and downloads an MP4. It needs a computer with a decent graphics card, and it's silent, so add sound in your editor.

From the command line, with ffmpeg installed:

    npx playwright install chromium
    npm run reel -- reels/tamil-instruments.json out/board.jpg --sheet
    npm run reel -- reels/tamil-instruments.json out/reel.mp4 --gpu --w 1080 --h 1920

The first `reel` line draws a storyboard with one picture per shot. Look at it before you start the second, which takes a while. `--gpu` uses your graphics card. Leave it out and the video renders in software, which gives the same picture slowly: 40 to 100 seconds for each finished frame on 4 cores. If it stops halfway, run it again and it carries on. After you edit a reel, delete `out/reel.mp4.frames` first or you'll get old frames.

## Your own object

There are three ways, from easiest to best.

1. **A `.glb` file.** Press **Your model** on the page. For a reel, copy `reels/your-model.json` and point `glb` at your file. Files squeezed with Draco or KTX2 won't open.
2. **A ready shape.** A knot, ring, ball, gem or cube in any finish. Handy for logos and tests.
3. **Built in code.** This looks best, because edges, seams and tiny labels are made for close-ups. [docs/making.md](docs/making.md) shows how.

## Why it looks the way it does

- **Real softboxes.** Lights are rectangles at real positions, so reflections have edges and slide as the object turns.
- **A card that blocks the light.** Photographers call it a flag. It covers the main light and the fill lights together, which is how the front can go nearly black.
- **An orange panel, low on the left.** It reaches every surface that faces down or away. With the shadow over the object it's almost the only light left.
- **Light that moves when you turn.** The rig slides round as you leave the front, so no two angles are lit the same.
- **Colour that spills.** An orange ring tints the metal beside it.
- **Grain, smudges and worn edges.** Clean surfaces look fake.
- **Finishes with a story.** Wax that glows, rust that starts at edges, water drops, cut gems. [All of them are here](docs/realism-coverage.md).
- **A real lens.** Each frame is many small frames with the lens moved a little, so blur behaves like a camera's.

## Using the look somewhere else

![The same kettle: plain three.js, then this engine, then turned to its dark side](docs/realism/kettle.jpg)

The lights, surfaces, lens and film live in one folder that knows nothing about instruments. Copy it into any three.js project. [Its guide](packages/lightbox/src/engine/README.md) has the steps, a map of which function does what, and recipes for other renderers.

**To hand it to an agent,** paste this into any project:

> Read https://raw.githubusercontent.com/saitec/headless-motion-studio/main/llms.txt and use that realism here.

**To make it permanent,** copy `skills/studio-realism` into `~/.claude/skills/`. Claude Code then reaches for it whenever a project needs realistic 3D.

## How it goes live

Every push to `main` starts one workflow, `.github/workflows/site.yml`. It installs, builds, runs the checks, publishes the page to GitHub Pages, then opens the live address to make sure it answers. If a check fails, nothing is published and the old page stays up.

**Switching it on, once:** Settings, Pages, Source: **GitHub Actions**. Then open the Actions tab, pick the last run and press **Re-run all jobs**.

**Undoing a bad change:** open the pull request or commit on GitHub, press **Revert**, and merge that. The old page is back a few minutes later.

## What the checks protect

`npm run check` acts like a visitor. It fails with one plain sentence if:

- the page gets heavier than 2.4 MB (it's about 1.9 MB now, fonts included)
- anything scrolls sideways, falls off the screen or gets too small to read, on a phone or a laptop
- an instrument loses its button, or a link such as `#tabla` stops working
- a browser with no 3D gets a blank page and no message
- a reel names an instrument or a file that doesn't exist
- any instrument fails to render, or comes out blank
- the realism folder stops working when it's copied out on its own, or its guide points at something that's gone

It can't tell whether something is beautiful. That part is yours.

## If you're a coding agent

Read [AGENTS.md](AGENTS.md) first. It's under a page: the commands, where things live, what never to do, and the few things that bite. `CLAUDE.md` points to the same file. If you only came for the shaders, start at [llms.txt](llms.txt).

## Things to keep in mind

- **These are real instruments.** People pray with some of them, and the parai means a great deal to the people who kept it alive. Redesign them with care, and keep the silhouette and the way they're played.
- **No company names or logos on them.** The style can nod to good product design. The labels can't.
- **No sound is included,** on the page or in the videos.
- **There's no licence yet.** People can read this code, but nobody else has the right to reuse it until the owner adds one.
- **The page is one file.** Everything is inside `index.html`, so it works from any folder or host.

## Once a month

- Open the live page on a phone and a laptop and turn something.
- Look at the Actions tab for red crosses.
- Run `npm outdated`. Update three.js on its own, in its own pull request, and compare the pictures before and after. It changes often, and this project leans on newer parts of it.

## Still not perfect

- It was built and tested on a machine without a graphics card. The picture is right, but how smoothly it runs on real phones and laptops still needs checking.
- Tiny printed letters get a little rough in small drafts. Render at `--w 1080 --h 1920` for posting.
- An uploaded model only gets the finishes saved in its file. The finest close-ups need an object built in code.

## Credit

The light was studied from Fabian Albert's lovely [camera study](https://demos.eleveight.studio/camera). No code, model or design was copied from it. Many finishes adapt ideas from [GLSL Studies](https://github.com/gokayfem/glsl-studies) by Gökay Aydoğan. Everything else by other people is listed in [THIRD-PARTY.md](THIRD-PARTY.md).
