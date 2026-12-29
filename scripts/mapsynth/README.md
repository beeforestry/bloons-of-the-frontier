# Natural textures, grown with MapSynth

The ground, rock, stone and bark of El Morro and Isla de Cabras come from [MapSynth](https://github.com/xirtus/mapsynth) by Andreas Xirtus (MPL-2.0),
a program that grows a surface the way it forms. It is a desktop tool here: the game ships only the pictures in `public/assets/tex/ms/`, no Rust and no
WASM, and none of MapSynth's source is in this repository.

## Make them again

    git clone https://github.com/xirtus/mapsynth
    cd mapsynth && git checkout 8b407c5f54c63415d3c180255ff3d35b8b10f9b9
    cargo build --release --locked          # Rust 1.95 or newer, https://rustup.rs
    cd ../bloons-of-the-frontier
    pip install pillow numpy
    python3 scripts/mapsynth/generate.py --mapsynth ../mapsynth/target/release/mapsynth

Takes about a minute on four cores. `--only sand,rock` makes just those, `--png DIR` also keeps lossless copies.

- `materials.txt`: every recipe with its seed. Change numbers there, not in the pictures.
- `generate.py`: grows each recipe at 2048, scales it to 256, 512 and 1024, works ambient occlusion into the colour and writes WebP. It also writes
  `src/fps/mapsynthData.ts`, the few numbers the shader needs.

## How the game uses them

- `src/fps/mapsynth.ts` loads one size into two texture arrays (colour; slope + roughness + height) and works the normals out from the height.
  Texture quality in the Graphics menu picks the size: Low 256, Medium 512, High 1024 (fetched behind the 256 set). Terrain detail turns parallax on.
- `src/fps/groundTex.ts` blends the layers by the aerial photo, height above the sea, distance to the water and slope; `morro3d.ts` and `masonry.ts`
  put the stone on the fort.
- `src/render/groundDetail2d.ts` lays the 256 set's grain over the tactical map when it is zoomed in.
