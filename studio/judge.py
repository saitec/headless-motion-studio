#!/usr/bin/env python3
"""Blind before/after judge.

  python3 studio/judge.py prep <name> <before.mp4> <after.mp4>   -> out/judge/<name>/r1, r2: sides A and B, swapped at random
  python3 studio/judge.py verdict [name ...]                     -> reads out/judge/<name>/r1.json, r2.json and decides

Give each round folder to a fresh agent that has not seen the work, with studio/judge-rubric.md. It writes r1.json / r2.json:
  {"A": {axis: 1-10, ...}, "B": {...}, "prefer": "A|B|tie", "worst_A": "...", "worst_B": "..."}
The key (which side is which) is in out/judge/.keys.json. Never show it to a judge.

Rule, fixed before scoring. A change goes in only if ALL hold:
  - it scores higher than the original in both rounds
  - the mean gain over all axes is at least 0.5 points
  - style fidelity does not drop by more than 1 point
"""
import json, random, subprocess, sys
from pathlib import Path

J = Path('out/judge'); KEYS = J / '.keys.json'
AXES = ['first_frame', 'phone_legibility', 'motion', 'composition', 'style_fidelity']


def ff(*a):
    subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-y', *map(str, a)], check=True)


def frames(video, d, side):
    ff('-i', video, '-vf', "fps=4,scale=300:-1,tile=8x2:padding=6:color=gray", '-frames:v', 1, d / f'{side}_sequence.png')
    ff('-ss', 1.2, '-i', video, '-vf', "fps=15,scale=300:-1,tile=8x1:padding=6:color=gray", '-frames:v', 1, d / f'{side}_motion_closeup.png')
    ff('-i', video, '-vf', 'scale=540:-1', '-frames:v', 1, d / f'{side}_first_frame.png')
    ff('-sseof', -0.5, '-i', video, '-vf', 'scale=540:-1', '-frames:v', 1, d / f'{side}_end_frame.png')


def prep(name, before, after):
    keys = json.loads(KEYS.read_text()) if KEYS.exists() else {}
    a_first = random.random() < .5
    for r, flip in (('r1', a_first), ('r2', not a_first)):
        d = J / name / r; d.mkdir(parents=True, exist_ok=True)
        sides = {'A': 'after', 'B': 'before'} if flip else {'A': 'before', 'B': 'after'}
        for s, w in sides.items():
            frames(after if w == 'after' else before, d, s)
        keys[f'{name}/{r}'] = sides
    KEYS.parent.mkdir(parents=True, exist_ok=True)
    KEYS.write_text(json.dumps(keys, indent=1))
    print('ready:', J / name)


def verdict(names):
    keys = json.loads(KEYS.read_text())
    for n in names or sorted({k.split('/')[0] for k in keys}):
        gains, style, tot = [], [], {'before': [], 'after': []}; notes = []
        for r in ('r1', 'r2'):
            s = json.loads((J / n / f'{r}.json').read_text()); side = {v: k for k, v in keys[f'{n}/{r}'].items()}
            m = {w: sum(s[side[w]][x] for x in AXES) / len(AXES) for w in tot}
            for w in tot: tot[w].append(m[w])
            gains.append(m['after'] - m['before']); style.append(s[side['after']]['style_fidelity'] - s[side['before']]['style_fidelity'])
            notes.append(s['worst_' + side['after']])
        g = sum(gains) / 2; ok = min(gains) > 0 and g >= .5 and sum(style) / 2 >= -1
        print(f"{'ACCEPT' if ok else 'REJECT'}  {n}: before {sum(tot['before'])/2:.1f}, after {sum(tot['after'])/2:.1f}, rounds {gains[0]:+.1f} {gains[1]:+.1f}, style {sum(style)/2:+.1f}")
        for x in notes: print('        still weak:', x)


a = sys.argv[1:]
if a[:1] == ['prep'] and len(a) == 4: prep(*a[1:])
elif a[:1] == ['verdict']: verdict(a[1:])
else: sys.exit(__doc__)
