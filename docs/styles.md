# The styles, before and after

The studio can draw 13 looks from Artem Novitckii's [animation-skills pack](https://github.com/artemnovitckii/claude-animation-skills). We tried to improve some of them, and let judges who didn't know which version was new decide.

![Three styles, each with the original on the left and the new version on the right](styles/before-after.gif)

| Style | Original | New | What changed | Video |
| --- | --- | --- | --- | --- |
| Graph | 6.0 | 7.5 | A dotted preview of the curve, bigger labels | [watch](styles/graph.mp4) |
| Planets (`kurzgesagt`) | 5.6 | 7.3 | The planets wait at the edges, where there was an empty sky | [watch](styles/kurzgesagt.mp4) |
| Voxel cottage (`minecraft`) | 6.6 | 7.6 | Opens with the build under way, bigger text and house | [watch](styles/minecraft.mp4) |

Scores are out of 10, averaged over two rounds. The planets were changed once more after this, and that version beat the one in the table 7.1 to 6.1 in a separate test. It was never scored against the original directly.

## How a change gets in

Two judges each see both versions, with left and right swapped between them. The new one has to score higher in both rounds, gain at least half a point on average, and still look like the style. A second try at the graph failed this, so it was thrown away.

The one-dot tree (`dan-koe`) passed, 7.4 against 6.2, but it looked less like the style and the owner wasn't convinced. It's back to the original.

The judges here were AI agents looking at still frames, not people watching video. Trust your own eyes over the numbers.

To run it on your own change, see `studio/judge.py` and `studio/judge-rubric.md`.

## Still not perfect

- **Graph:** the number runs ahead of the dot for the first quarter second. The figures shown are made up.
- **Cottage:** the chimney smoke crosses the word "home."
- **Planets:** the name tags crowd the stack.
- **`vox` and `anthropic`:** their frames draw correctly, but neither has been rendered start to finish. Use a computer with a graphics card.
- **`sims`:** one frame came out slightly different when drawn twice.

The names describe a look. None of this is made or endorsed by the people or companies behind them.
