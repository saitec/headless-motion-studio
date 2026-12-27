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

## Which tool for which video

| You want | Use |
| --- | --- |
| Type, shapes, charts, captions, cutting footage | this studio |
| One object, dark room, orange edge, close-ups | `reels/` and `npm run reel` |
| The same light on your own three.js object | [the engine folder](../packages/lightbox/src/engine/README.md) |
| Lots of parts in daylight | [the car film](../packages/assembly/README.md) |

They mix. Render a reel or the car first, then load its frames as pictures in a studio scene and put type on top. Load them all before setting `ready`.

## House rules that win over the skill

- No sound unless the owner asks. The skill has it on by default. `sound.mjs` makes computer-written hits and whooshes, and the owner doesn't want those: use their own sound files.
- No Claude credits in videos, docs or commits.
- Videos go in `out/`, which git ignores. Only small finished ones go in `docs/`.
- The helper skills listed in section 1 are other people's work. Show the owner the list before installing any.
