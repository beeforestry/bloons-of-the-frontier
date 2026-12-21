#!/usr/bin/env python3
"""trellis2-generate.py - one-command Microsoft TRELLIS.2 image-to-3D via the free Hugging Face Space.

  python3 scripts/trellis2-generate.py IMAGE.png --out raw.glb [--seed N] [--resolution 512|1024|1536]
          [--decimate 300000] [--texture 2048] [--space microsoft/TRELLIS.2] [--retries 1]

Needs the gradio_client package (pip install gradio_client, or a venv). Uses HF_TOKEN from the environment
if set (higher ZeroGPU quota); otherwise calls anonymously.

Pipeline to a game-ready asset:
  python3 scripts/trellis2-generate.py ref.png --out /tmp/raw.glb
  node scripts/trellis2-optimize.mjs /tmp/raw.glb public/assets/props/name.glb --tris 12000 --tex 512

Space notes (2026-12-21):
  - microsoft/TRELLIS.2: its Gradio queue stream (/gradio_api/queue/data) answers every session with
    "session_not_found" (404), so API calls fail with CancelledError / a generic AppError before running.
  - prithivMLmods/TRELLIS.2-Text-to-3D and cpuai/TRELLIS-2 (single-replica TRELLIS.2 copies) accept the upload and
    preprocessing, but anonymous ZeroGPU generation hit the quota ("exceeded your ZeroGPU runs limit" /
    "180s requested vs. 144s left"). Set HF_TOKEN to use a free Hugging Face account's larger quota.
  - Feed a PNG WITH transparency (alpha = object mask). Without alpha the Space runs a background-removal model.
  --space selects the Space; the call sequence adapts to the endpoints that Space exposes.

TRELLIS.2 (Microsoft, MIT licence) outputs an unrigged GLB with PBR textures; the model is normalised to a unit
box centred at the origin, Y up. Keep a note in CREDITS_military.md for generated assets.
"""
import argparse, os, shutil, sys, time

ap = argparse.ArgumentParser()
ap.add_argument('image')
ap.add_argument('--out', required=True)
ap.add_argument('--space', default='microsoft/TRELLIS.2')
ap.add_argument('--seed', type=int, default=None, help='fixed seed (default: space randomises)')
ap.add_argument('--resolution', default='1024', choices=['512', '1024', '1536'])
ap.add_argument('--decimate', type=int, default=300000)
ap.add_argument('--texture', type=int, default=2048)
ap.add_argument('--retries', type=int, default=1)
a = ap.parse_args()

try:
    from gradio_client import Client, handle_file
except ImportError:
    sys.exit('gradio_client missing: pip install gradio_client')

def first_path(x):
    if isinstance(x, str):
        return x
    if isinstance(x, dict):
        if x.get('path'):
            return x['path']
        for v in x.values():
            p = first_path(v)
            if p:
                return p
    if isinstance(x, (list, tuple)):
        for v in x:
            p = first_path(v)
            if p and str(p).endswith('.glb'):
                return p
        for v in x:
            p = first_path(v)
            if p:
                return p
    return None

def run():
    tok = os.environ.get('HF_TOKEN')
    try:  # gradio_client >= 2 calls it `token`, older releases `hf_token`
        c = Client(a.space, verbose=False, **({'token': tok} if tok else {}))
    except TypeError:
        c = Client(a.space, verbose=False, **({'hf_token': tok} if tok else {}))
    eps = set(c.endpoints and [e.api_name for e in c.endpoints.values()] or [])
    t0 = time.time()
    img = c.predict(handle_file(a.image), api_name='/preprocess_image')
    img = first_path(img)
    print(f'preprocess ok ({time.time()-t0:.1f}s)', flush=True)
    seed_ep = '/start_generation' if '/start_generation' in eps else ('/get_seed' if '/get_seed' in eps else None)
    seed = a.seed if a.seed is not None else 0
    if seed_ep:
        r = c.predict(a.seed is None, seed, api_name=seed_ep)
        seed = r[0] if isinstance(r, (list, tuple)) else r
    print(f'seed {seed}', flush=True)
    common = [7.5, 0.7, 12, 5.0, 7.5, 0.5, 12, 3.0, 1.0, 0.0, 12, 3.0]
    if '/generate_glb' in eps:  # microsoft/TRELLIS.2
        glb = c.predict(handle_file(img), seed, a.resolution, *common, a.decimate, a.texture, api_name='/generate_glb')
    elif '/generate_3d' in eps:  # prithivMLmods/TRELLIS.2-Text-to-3D
        glb = c.predict(handle_file(img), seed, a.resolution, a.decimate, a.texture, *common, api_name='/generate_3d')
    elif '/image_to_3d' in eps:  # cpuai/TRELLIS-2 and the original TRELLIS.2 two-step flow
        c.predict(handle_file(img), seed, a.resolution, *common, api_name='/image_to_3d')
        glb = c.predict(a.decimate, a.texture, api_name='/extract_glb')
    else:
        raise RuntimeError(f'{a.space} exposes no known TRELLIS.2 endpoint: {sorted(eps)}')
    path = first_path(glb)
    if not path or not os.path.exists(path):
        raise RuntimeError(f'no GLB returned: {glb!r}')
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    shutil.copy(path, a.out)
    print(f'saved {a.out} ({os.path.getsize(a.out)/1024:.0f} KB) in {time.time()-t0:.1f}s, seed {seed}', flush=True)

last = None
for attempt in range(a.retries + 1):
    try:
        run(); sys.exit(0)
    except Exception as e:  # quota / queue / login errors are reported verbatim and not retried forever
        last = e
        print(f'attempt {attempt+1} failed: {type(e).__name__}: {e}', file=sys.stderr, flush=True)
        if attempt < a.retries:
            time.sleep(15)
sys.exit(f'TRELLIS.2 failed: {last}')
