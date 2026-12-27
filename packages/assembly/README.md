# The car that builds itself

A 24 second film. Four tyres roll in, a two seat robotaxi builds itself around them part by part, the doors swing shut and it drives off. One take, no cuts, no sound. All of it is code: 1,780 parts, no downloaded models or pictures.

It is an unofficial study of the Tesla Cybercab, made from public photos and articles. It is not made with, for or endorsed by Tesla, and it carries no logos.

## Make it

    npm run car:still -- out/car/a.jpg '[{"t":8.8},{"t":21.6}]' --w 540 --h 960 --samples 10
    npm run car -- out/car/draft.mp4 --w 540 --h 960 --fps 30 --samples 9
    npm run car -- out/car/film.mp4 --w 1080 --h 1920 --fps 60 --samples 32

Finished frames wait in `<output>.frames`, so a stopped render carries on where it left off. It can't tell that you changed the code, so delete that folder or use a new name after an edit. Part of the film: `--from 8 --to 11`.

To look around, give a still its own camera: `{"t":10,"view":{"az":25,"el":38,"dist":3.6,"at":[1.4,0.55,0]}}`. `az` 0 is the nose, 90 the right side, 180 the tail.

## Where things are

| File in `src` | What it does |
| --- | --- |
| `car.js` | every part, where it goes and when it lands |
| `skin.js`, `surf.js` | the body: two smooth surfaces, cut into panels |
| `parts.js` | wheels, seats, bolts, springs, ribbed castings |
| `looks.js` | paint, metal, rubber, glass, and the floor |
| `camera.js` | the camera path. Parts read it too, so none flies in past the lens |
| `film.js` | how long it runs, the doors, the wheels, driving off |
| `stage.js` | the light, and how one frame is made |

Units are metres. x points forward, y up, z to the right. The middle of the car on the ground is zero.

## How a frame is made

Each frame is the average of many quick ones. Every quick one gets its own moment in time, its own spot on the sun and one random direction of sky, each with a shadow map. Averaged, that gives motion blur, soft shadows, dark corners and clean edges together. More `samples` means smoother. Under 9 you will see separate ghosts behind fast parts.

This is a different renderer from the instruments. That one traces light for a few objects in the dark. This one draws two million triangles in daylight.

## What is real and what is a guess

Real, from the sources below: 1,754 mm wide and 1,408 mm high, one motor at the front, four separate battery modules with 528 cells, coloured body panels, doors that swing up, no rear window, no mirrors, no steering wheel.

Guessed: the length (about 4.33 m) and wheelbase (2.72 m) were measured off a side photo. The insides are simplified, and the order they arrive in is made up for the film.

- Battery and motor: https://www.notateslaapp.com/news/4937
- Size: https://www.digitaltoday.co.kr/en/view/100203/tesla-unveils-cybercab-without-steering-wheel-or-pedals-future-has-arrived-in-austin
- Battery and motor specs: https://electrek.co/2026/06/15/tesla-cybercab-epa-specs-curb-weight-battery-motor-power/
- Parts seen in public: https://insideevs.com/news/813774
- Overview: https://en.wikipedia.org/wiki/Tesla_Cybercab

The idea of a car building itself in one take on a pale floor came from a reel at https://www.instagram.com/reel/DhaCSEwxsXU/. No footage, model or logo from it is used.
