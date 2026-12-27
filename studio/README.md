# The motion studio

For videos that are drawn rather than lit: titles, captions, charts, edits, loops, product clips. One HTML file per scene, rendered to MP4 frame by frame, so it comes out the same every time.

The full method is in [`.claude/skills/opused/SKILL.md`](../.claude/skills/opused/SKILL.md). Claude Code picks it up by itself in this folder. Any other agent, or a person, can just read it.

## Try it

    npm ci
    npm run studio:check -- studio/test/circle.html loop
    npm run studio:render -- studio/test/circle.html out/test.mp4

You need Node 20 or newer, ffmpeg and Google Chrome. If Chrome is somewhere unusual, set `CHROME` to its path first. The check saves six frames in `review/`. Open them.

| File | What it does |
| --- | --- |
| `render.mjs` | scene in, MP4 out. Add a WAV as the third word for sound |
| `check.mjs` | first frame is a picture, something moves early, same time gives the same frame, the loop closes |
| `sound.mjs` | writes a simple track from a list of times |
| `test/circle.html` | the smallest scene that works. Copy it to start |

## Ready-made styles

![Graph, planets and voxel cottage, each as the original and as the version here](../docs/styles/before-after.gif)

`style.py` turns 13 looks from the [animation-skills pack](https://github.com/artemnovitckii/claude-animation-skills) by Artem Novitckii into studio scenes: graph, dan-koe, kurzgesagt, minecraft, low-poly, ps2, sims, roblox, map-route, breakdown, minimalistic-graphics, anthropic and vox. You need the pack too:

    git clone https://github.com/artemnovitckii/claude-animation-skills.git ~/claude-animation-skills
    python3 studio/style.py list
    python3 studio/style.py graph studio/specs/graph.json
    npm run studio:render -- out/scenes/graph/scene.html out/graph.mp4

Change the words and numbers in the file from `studio/specs`. The numbers in `graph.json` are made up, so put in real ones.

Three styles (graph, kurzgesagt, minecraft) have an improved version in `studio/styles`, used by default. Add `--original` for the pack's own. [How they were tested, with videos](../docs/styles.md).

The tree in `dan-koe` only suits one thing turning into many. For another idea, draw a new picture in the same look. [`examples/thirty-years.html`](examples/thirty-years.html) does that for a planning lesson: one dot, one line, one far point. [Watch it](../docs/thirty-years.mp4).

    npm run studio:render -- studio/examples/thirty-years.html out/thirty-years.mp4

| File | What it does |
| --- | --- |
| `style.py` | a style and a small JSON file in, a studio scene out |
| `styles/` | improved templates that beat the original in a blind test |
| `examples/` | finished scenes to copy from |
| `specs/` | an example JSON file for each style |
| `judge.py`, `judge-rubric.md` | the blind before and after test. Use it before replacing a style |

## Which tool for which video

| You want | Use |
| --- | --- |
| Type, shapes, charts, captions, cutting footage | this studio |
| A known look, fast: planets, voxel house, growing line, old game | `style.py`, above |
| One object, dark room, orange edge, close-ups | `reels/` and `npm run reel` |
| The same light on your own three.js object | [the engine folder](../packages/lightbox/src/engine/README.md) |
| Lots of parts in daylight | [the car film](../packages/assembly/README.md) |

They mix. Render a reel or the car first, then load its frames as pictures in a studio scene and put type on top. Load them all before setting `ready`.

## House rules that win over the skill

- No sound unless the owner asks. The skill has it on by default. `sound.mjs` makes computer-written hits and whooshes, and the owner doesn't want those: use their own sound files.
- No Claude credits in videos, docs or commits.
- Videos go in `out/`, which git ignores. Only small finished ones go in `docs/`.
- The helper skills listed in section 1 are other people's work. Show the owner the list before installing any.
