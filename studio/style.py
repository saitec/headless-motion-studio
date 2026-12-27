#!/usr/bin/env python3
"""Turn any quick skill from the animation-skills pack into a studio scene (section 3 contract).

  python3 studio/style.py list
  python3 studio/style.py <skill> [spec.json] [out_dir]     default out_dir: out/scenes/<skill>  -> out_dir/scene.html

studio/styles/<skill>.html, when there is one, is a judged improvement and is used first; --original skips it.
The pack is only read, never changed. "template" in the spec points to your own edited copy of a template.
Set ANIM_SKILLS if the pack is somewhere unusual.
"""
import glob, json, os, runpy, shutil, sys, types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ADAPTER = """
<script>
/* studio adapter: GSAP timelines and hf-seek scenes -> window.STUDIO */
(function () {
  const root = document.querySelector('[data-composition-id]');
  const S = window.STUDIO = { width: 1080, height: 1920, fps: 30, duration: parseFloat(root.dataset.duration), ready: false,
    seek(t) {
      const tl = (window.__timelines || {}).main;
      if (tl) tl.time(t, false);              // false: onUpdate callbacks must run, they draw counters and lines
      window.__hfThreeTime = t;
      window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: t } }));
    } };
  const go = async () => {
    const waits = Object.values((window.__hf && window.__hf.buildReady) || {});
    await Promise.all([document.fonts.ready, ...waits]);
    while (window.__ready === false) await new Promise(r => setTimeout(r, 30));
    if ((window.__timelines || {}).main) S.seek(S.duration);   // build every tween once, so jumping about gives the same frame
    if ((window.__timelines || {}).main) S.seek(0);
    await document.fonts.ready; S.ready = true;
  };
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
})();
</script>
"""


def pack():
    spots = [os.environ.get('ANIM_SKILLS', '')] + [str(ROOT / 'animation-skills'), str(Path.home() / 'claude-animation-skills')]
    spots += sorted(glob.glob(str(Path.home() / '.claude/plugins/**/animation-skills'), recursive=True))
    for s in spots:
        if s and (Path(s) / 'kit/anim.py').exists():
            return Path(s)
    sys.exit('animation-skills pack not found: git clone https://github.com/artemnovitckii/claude-animation-skills.git ~/claude-animation-skills')


def styles(p):
    return sorted(d.parent.name for d in p.glob('skills/*/build.py'))


def recipe(p, name):
    """run the skill's own build.py with a stand-in for its renderer, to get its template, defaults, length and checks"""
    got = {}
    stub = types.ModuleType('anim')
    real = runpy.run_path(str(p / 'kit/anim.py'))
    stub.__dict__.update({k: v for k, v in real.items() if not k.startswith('__')})
    def build(template, defaults, duration=lambda s: 4.0, three=False, check=None):
        got.update(template=template, defaults=defaults, duration=duration, check=check)
    stub.build = build
    sys.modules['anim'] = stub
    sys.dont_write_bytecode = True
    runpy.run_path(str(p / 'skills' / name / 'build.py'), run_name='__main__')
    return got


def put(src, dst):
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(src, dst)


def main():
    p = pack()
    if len(sys.argv) < 2 or sys.argv[1] == 'list':
        return print('\n'.join(styles(p)))
    name = sys.argv[1]
    argv = [a for a in sys.argv if a != '--original']
    if name not in styles(p):
        sys.exit(f'{name}: not a quick style. Available: {", ".join(styles(p))}')
    spec_path = Path(argv[2]).resolve() if len(argv) > 2 else None
    out = Path(argv[3] if len(argv) > 3 else f'out/scenes/{name}').resolve()
    r = recipe(p, name)
    spec = {**r['defaults'], **(json.loads(spec_path.read_text()) if spec_path else {})}
    if r['check']:
        r['check'](spec)
    dur = r['duration'](spec) + float(spec.get('hold', 0))
    mine = ROOT / 'studio/styles' / f'{name}.html'
    tpl = (spec_path.parent / spec['template']) if spec.get('template') else mine if mine.exists() and '--original' not in sys.argv else Path(r['template'])
    html = tpl.read_text(encoding='utf-8')
    html = html.replace('__SPEC__', json.dumps(spec, ensure_ascii=False).replace('</', '<\\/')).replace('__DURATION__', f'{dur:.3f}')
    html = html.replace('</body>', ADAPTER + '</body>')
    out.mkdir(parents=True, exist_ok=True)
    (out / 'scene.html').write_text(html, encoding='utf-8')
    for f in (p / 'kit/fonts').glob('*.woff2'):
        put(f, out / 'fonts' / f.name)
    nm = ROOT / 'node_modules'
    put(nm / 'gsap/dist/gsap.min.js', out / 'vendor/gsap.min.js')
    if 'three' in html:
        put(nm / 'three-styles/build/three.module.js', out / 'vendor/three/three.module.js')
        for rel in ['environments/RoomEnvironment.js', 'geometries/RoundedBoxGeometry.js', 'utils/BufferGeometryUtils.js']:
            put(nm / 'three-styles/examples/jsm' / rel, out / 'vendor/three/addons' / rel)
    print(f'{out}/scene.html  {dur:.2f}s')


main()
