---
name: animation-styles
description: Makes the animation-skills looks (graph, dan-koe, kurzgesagt, minecraft, low-poly, ps2, sims, roblox, map-route, breakdown, minimalistic-graphics, anthropic, vox) through the motion studio in this repo, and judges changes to them blind. Use when the person names one of those styles, asks for a reel in one, or wants a style improved.
---

# Animation styles in the studio

The `opused` skill runs the job; the house rules in `studio/README.md` win over it. This adds the looks from the animation-skills pack (by Artem Novitckii, MIT) as studio scenes.

## Make one
1. The pack must be on the computer: `git clone https://github.com/artemnovitckii/claude-animation-skills.git ~/claude-animation-skills`, or its plugin. Read the style's own `SKILL.md` in the pack for its spec fields and taste rules. `python3 studio/style.py list` names the styles.
2. Write `<name>.json` with the spec, then:
```bash
python3 studio/style.py kurzgesagt studio/specs/kurzgesagt.json out/scenes/planets
npm run studio:check -- out/scenes/planets/scene.html
npm run studio:render -- out/scenes/planets/scene.html out/planets.mp4
```
Styles are 1080x1920, 30 fps, about 4 s. `--original` ignores the judged version in `studio/styles/`.
For a new story in a style, copy its template, edit it, and put `"template": "my-scene.html"` in the spec.

`stick-figure` and `zach-d-films` have their own engines. Run them from their own skills, not from here.

## Sound
Silent by default. Do not use `studio/sound.mjs`: no generated hits, whooshes or music. If the owner asks for sound, use the files they supply.

## What the judge taught us
Three styles are improved this way (graph, kurzgesagt, minecraft). Originals averaged 6.1 with the blind judges; the first accepted versions 7.5. The dan-koe version passed too, but the owner wasn't convinced, so the original is back: a judge's yes never outranks the owner's eye. For a dan-koe idea that isn't one thing turning into many, start from `studio/examples/thirty-years.html`. What moved the scores, for use in any style:
- **Put the promise in frame 0.** The originals opened nearly empty and scored 2 to 4 on the first frame; a full one scored 7 to 8. A faint preview of the finished shape (the dotted curve, the ghost tree) beat both an empty start and starting part-way through, even though it gives away the ending.
- **Keep the starting object visible.** Skipping the single dot in dan-koe was rejected.
- **Make text phone-sized.** Captions at 64 px or more, headline words 84 px or more, labels 33 px or more. Fewer axis labels, larger.
- **Keep true scale and gaps.** Waiting planets that overlapped and shrank on the way in lost points until they were separated at real size.

Known weak spots still in: the count jumps ahead of the dot in the first quarter second (graph), chimney smoke crosses "home." (minecraft), tags crowd the stack (kurzgesagt).

`vox` and `anthropic` need a real graphics card: on a CPU-only machine vox takes over 20 s a frame and can pass the renderer's 30 s start limit.

## Change a style: the judge decides
1. Render the version in use now as `before.mp4` and yours as `after.mp4`.
2. `python3 studio/judge.py prep <name> before.mp4 after.mp4` (files go to `out/judge/`), one name at a time: runs side by side overwrite each other's key.
3. Give `r1` and `r2` to two fresh agents with `studio/judge-rubric.md`, the folder and the style's name. Say nothing about what changed or which side is new.
4. `python3 studio/judge.py verdict <name>`. Only on ACCEPT does the template go into `studio/styles/<style>.html`. On REJECT keep the old one. Fix the complaint both judges share first.
