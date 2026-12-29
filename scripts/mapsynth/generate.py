#!/usr/bin/env python3
"""Grow the game's natural textures with MapSynth and pack them for the web. Run by hand, on a desktop; the game ships only the pictures.

  git clone https://github.com/xirtus/mapsynth && cd mapsynth && git checkout 8b407c5f54c63415d3c180255ff3d35b8b10f9b9
  cargo build --release --locked            # Rust 1.95 or newer
  pip install pillow numpy
  python3 scripts/mapsynth/generate.py --mapsynth ../mapsynth/target/release/mapsynth

Same recipes (materials.txt) + same commit = the same pictures. For each recipe and size (256, 512, 1024) it writes to public/assets/tex/ms/:
  <name>_c_<size>.webp   colour, sRGB
  <name>_s_<size>.webp   grey, two squares side by side: height | roughness
Ambient occlusion (what lies deep gets less sky) is worked into the colour. src/fps/mapsynthData.ts gets the numbers the shader needs.
The normal map is not shipped: src/fps/mapsynth.ts works it out from the height when it loads, sharper than a lossy picture of it and free to download.
Everything is grown once at 1024 and scaled down, so the three sizes are the same ground."""
import argparse, os, re, subprocess, tempfile
from multiprocessing import Pool
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--mapsynth', required=True, help='path to the built mapsynth program'); ap.add_argument('--out', default=os.path.join(ROOT, 'public/assets/tex/ms'))
ap.add_argument('--only', default='', help='comma list of recipe names'); ap.add_argument('--sizes', default='256,512,1024'); ap.add_argument('--png', default='', help='also keep the full-quality maps in this folder')
a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); GROW = 2048   # grown twice as fine as the largest size, then averaged: no jaggies

def recipes():
    out, cur = {}, None
    for line in open(os.path.join(HERE, 'materials.txt'), encoding='utf8'):
        line = line.split('#')[0].strip()
        if not line: continue
        if m := re.fullmatch(r'\[(\w+)\]', line): cur = out.setdefault(m[1], {'text': []}); continue
        k, v = line.split(' ', 1)
        if k in ('tile', 'relief', 'cavity'): cur[k] = float(v)
        else: cur['text'].append(line)
    return out

lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
def shrink(x, n):   # box average, in whole steps
    k = x.shape[0] // n; return x.reshape(n, k, n, k, *x.shape[2:]).mean((1, 3)) if k > 1 else x
def blur(x, r):     # wraps round, as the tile does
    f = np.fft.fftfreq(x.shape[0]); g = np.exp(-2 * (np.pi * r) ** 2 * (f[:, None] ** 2 + f[None] ** 2)); return np.real(np.fft.ifft2(np.fft.fft2(x) * g))

def grow(name, r):
    sizes = {}
    with tempfile.TemporaryDirectory() as tmp:
        p = os.path.join(tmp, name + '.preset'); open(p, 'w').write('\n'.join(['mapsynth 1', 'name ' + name, 'scan ' + name, *r['text']]) + '\n')
        subprocess.run([a.mapsynth, 'preset', p, '--size', str(GROW), '--out', tmp], check=True, stderr=subprocess.DEVNULL)
        rd = lambda s: np.asarray(Image.open(os.path.join(tmp, f'{name}_{s}_{GROW // 1024}k.png')), dtype=np.float64)
        col, h, ro = lin(rd('diff') / 255), rd('disp') / 65535, rd('rough') / 255
    lo, hi = np.percentile(h, [0.2, 99.8]); h = np.clip((h - lo) / (hi - lo), 0, 1)
    # ambient occlusion: what lies below its surroundings (at three reaches, metres) gets less light, what stands out a little more
    open_ = np.zeros_like(h); px = GROW / r['tile']
    for reach, k in ((0.012, 0.35), (0.04, 0.35), (0.12, 0.3)): open_ += k * np.clip((h - blur(h, reach * px)) * r['relief'] / reach * 1.6, -1, 0.45)
    col = np.clip(col * np.clip(1 + r.get('cavity', 0.62) * open_, 0.25, 1.5)[..., None], 0, 1)
    for n in map(int, a.sizes.split(',')):
        c8 = (srgb(shrink(col, n)) * 255 + 0.5).clip(0, 255).astype(np.uint8)
        s8 = (np.concatenate([shrink(h, n), shrink(ro, n)], 1) * 255 + 0.5).clip(0, 255).astype(np.uint8)
        for kind, im, q in (('c', Image.fromarray(c8), 66 if n > 512 else 74), ('s', Image.fromarray(s8).convert('RGB'), 62 if n > 512 else 74)):
            f = os.path.join(a.out, f'{name}_{kind}_{n}.webp'); im.save(f, 'WEBP', quality=q, method=6); sizes[n] = sizes.get(n, 0) + os.path.getsize(f)
            if a.png: os.makedirs(a.png, exist_ok=True); im.save(os.path.join(a.png, f'{name}_{kind}_{n}.png'))
    m = shrink(col, 1)[0, 0]; print(f"{name:8} mean colour (linear) {m[0]:.4f}, {m[1]:.4f}, {m[2]:.4f}   roughness {ro.mean():.2f}", flush=True)
    return name, (r['tile'], r['relief'], [round(float(v), 4) for v in m], round(float(ro.mean()), 2)), sizes

with Pool(4) as pool: done = pool.starmap(grow, [(n, r) for n, r in recipes().items() if not a.only or n in a.only.split(',')], 1)   # (about 2.5 GB of memory at its widest)
data = {n: d for n, d, _ in done}; total = {}
for _, _, z in done:
    for k, v in z.items(): total[k] = total.get(k, 0) + v
if not a.only:
    with open(os.path.join(ROOT, 'src/fps/mapsynthData.ts'), 'w', encoding='utf8') as f:
        f.write('// Written by scripts/mapsynth/generate.py from materials.txt. [metres the texture covers, metres from its lowest to its highest point, mean colour (linear), mean roughness]\n')
        f.write('export const MAPSYNTH: Record<string, [tile: number, relief: number, mean: [number, number, number], rough: number]> = {\n' + ''.join(f'  {k}: [{v[0]}, {v[1]}, [{", ".join(map(str, v[2]))}], {v[3]}],\n' for k, v in data.items()) + '};\n')
print({k: f'{v / 1024:.0f} KB' for k, v in total.items()})
