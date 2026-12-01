"""t130: photographic first-person sky from a CC0 Poly Haven "pure sky" HDRI.

Inputs (download from Poly Haven, CC0):
  sky.jpg     the HDRI's tonemapped JPG  (https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky)
  sky_1k.hdr  the 1k .hdr of the same HDRI
Outputs:
  public/assets/tex/sky_photo.webp  upper 56 % of the equirect (zenith -> a little below the horizon), 3072 px wide
  public/assets/tex/sky_env.hdr     256x128 RGBE environment light (same sky, so lighting matches what you see)
  prints the sun's direction in the image (u = 0..1 across, elevation in degrees) for src/fps/Possess.ts SKY_PHOTO

Usage: python3 sky_t130.py <sky.jpg> <sky_1k.hdr> <repo root>
"""
import sys, math
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
CROP = 0.56  # fraction of the image height kept (0.5 = horizon)


def read_hdr(path):
    data = open(path, 'rb').read()
    i = data.index(b'\n\n') + 2
    j = data.index(b'\n', i)
    dims = data[i:j].split()
    h, w = int(dims[1]), int(dims[3])
    p = j + 1
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        if data[p] == 2 and data[p + 1] == 2:  # new-style RLE scanline
            p += 4
            for c in range(4):
                x = 0
                while x < w:
                    n = data[p]; p += 1
                    if n > 128:
                        n -= 128; img[y, x:x + n, c] = data[p]; p += 1
                    else:
                        img[y, x:x + n, c] = np.frombuffer(data[p:p + n], np.uint8); p += n
                    x += n
        else:  # flat
            img[y] = np.frombuffer(data[p:p + w * 4], np.uint8).reshape(w, 4); p += w * 4
    e = img[..., 3].astype(np.int32)
    f = np.where(e > 0, np.ldexp(1.0, e - 136), 0.0)
    return img[..., :3].astype(np.float64) * f[..., None]


def write_hdr(path, rgb):
    h, w, _ = rgb.shape
    m = rgb.max(axis=2)
    mant, ex = np.frexp(m)
    sc = np.where(m > 1e-32, mant * 256.0 / np.maximum(m, 1e-32), 0)
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = np.clip(rgb * sc[..., None], 0, 255).astype(np.uint8)
    out[..., 3] = np.where(m > 1e-32, ex + 128, 0).astype(np.uint8)
    with open(path, 'wb') as f:
        f.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {h} +X {w}\n'.encode())
        f.write(out.tobytes())


def main(jpg, hdr, root):
    # --- sky texture
    im = Image.open(jpg).convert('RGB')
    W, H = im.size
    im = im.crop((0, 0, W, int(H * CROP))).resize((3072, int(3072 / 2 * CROP)), Image.LANCZOS)
    im.save(f'{root}/public/assets/tex/sky_photo.webp', quality=80, method=6)
    # --- env light + sun position
    rgb = read_hdr(hdr)
    h, w, _ = rgb.shape
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    y, x = np.unravel_index(np.argmax(lum), lum.shape)
    u, elev = (x + 0.5) / w, 90 - (y + 0.5) / h * 180
    # area-average down to 256x128 (block mean keeps the sun's energy)
    k = w // 256
    env = rgb[: (h // k) * k, : 256 * k].reshape(h // k, k, 256, k, 3).mean(axis=(1, 3))
    write_hdr(f'{root}/public/assets/tex/sky_env.hdr', env.astype(np.float64))
    print(f'sun u={u:.4f} elevation={elev:.1f}deg  sky_photo {im.size}  env {env.shape[1]}x{env.shape[0]}')


if __name__ == '__main__':
    main(*sys.argv[1:4])
