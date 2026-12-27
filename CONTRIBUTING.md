# For people

You don't need to be a 3D person to change this.

## Change some words without installing anything

1. Open the file on GitHub. The names and descriptions on the page are near the top of `apps/web/app.js`, in the list called `CAST`. Reel captions are the `title` and `sub` lines in `reels/tamil-instruments.json`.
2. Click the pencil, change the words, and choose **Commit changes**.
3. Pick **Create a new branch** and open the pull request.
4. Wait for the green tick, then merge. The site updates itself a few minutes later.

## The proper way

    git clone https://github.com/saitec/headless-motion-studio && cd headless-motion-studio
    npm ci
    npx playwright install chromium
    npm run dev

Open http://localhost:4173, save a file, refresh. Run `npm run check` before you push.

## Common jobs

**Change a colour.** The shared finishes are at the top of `packages/lightbox/src/objects/hardware.js`. `HOT` is the orange. Change it once and every knob, key and label follows.

**Make the light darker or warmer.** Open `packages/lightbox/src/engine/lighting.js` and find `signature`. The second light in the list is the orange panel: its power is the last plain number. In `flag`, `at` sets how much of the object sits in shadow.

**Change a shot in the reel.** Edit `reels/tamil-instruments.json`, then draw a storyboard with `npm run reel -- reels/tamil-instruments.json out/board.jpg --sheet`. The keys are explained in `docs/making.md`.

**Add an instrument.** Copy the closest file in `packages/lightbox/src/objects`, add it to `index.js` there, to `CAST` in `apps/web/app.js`, and to the list in `packages/checks/check.mjs`. Then read `docs/making.md`.

**Use your own model.** On the live page press **Your model** and pick a `.glb` file. It stays on your computer; nothing is uploaded.

## Looking at someone else's change

- Is the tick green?
- Is there a picture? Changes to how something looks need one from before and one from after.
- Does the instrument still read as itself? A mridangam with a perfect knob and the wrong silhouette is a worse mridangam.
- Are the Tamil words spelt right? Ask someone who reads Tamil.

## When something looks wrong

| You see this | Do that |
| --- | --- |
| The page says the studio could not start | Update the browser, or turn on hardware acceleration in its settings |
| It moves in steps | The page lowers its quality by itself after a few seconds. Close other tabs, or lower **Blur** |
| Everything is nearly black | Move **Shadow** to the left, or turn the instrument back to the front |
| A reel uses old pictures | Delete the `.frames` folder next to the output file |
| `Executable doesn't exist` | `npx playwright install chromium` |
| The site did not change | Open the **Actions** tab. A red cross names what failed in one sentence |
