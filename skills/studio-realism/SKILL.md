---
name: studio-realism
description: Give any 3D object realistic studio lighting and surfaces in three.js WebGPU, using the engine from github.com/saitec/headless-motion-studio. Use when a project needs a realistic 3D product, hero object, GLB render or 3D reel, when three.js looks flat or plastic, or when the user mentions lightbox, the lightbox shaders, softbox reflections, the orange bounce, or "the realism from the instruments".
---

# Studio realism

1. Get the engine and its guide:

       git clone --depth 1 https://github.com/saitec/headless-motion-studio /tmp/headless-motion-studio

2. Read `/tmp/headless-motion-studio/packages/lightbox/src/engine/README.md` in full. It is the only guide you need, and it is newer than this file.
3. Pick from its "Choose how much to take" table. Usually: copy the engine folder to `src/realism`, install `three@0.188` and `three-mesh-bvh`, and call `createRealism`. Don't rewrite the shaders from memory. For another renderer, follow the recipes in order.
   Pick finishes by name from the guide's "Pick a finish" before writing new ones.
4. Leave the instruments, reels and web page behind unless asked for them.
5. Finish with the guide's "Check your work": look at real pictures from the front, 90 degrees round, and close up.

Can't clone? Every file is also linked from https://raw.githubusercontent.com/saitec/headless-motion-studio/main/llms.txt
