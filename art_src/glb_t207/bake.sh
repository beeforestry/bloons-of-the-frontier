#!/usr/bin/env bash
# t207: rebuild public/assets/glb/*_skin.glb (nine soldiers + the Futuristic Beekeeper) from the two TRELLIS bodies in raw/ and our own 2D sprites.
# Usage: art_src/glb_t207/bake.sh WORKDIR PYTHON MODULES
#   PYTHON  with numpy, scipy, pillow, xatlas, fast-simplification      MODULES  a folder where @gltf-transform/{core,extensions,functions}, meshoptimizer and sharp are installed
# Takes about 3 minutes. Steps: cut the slab TRELLIS put under the figure (s1/b1/b2) -> bones, weights, the sprite's stance (s2/b3) -> brim-less helmet, grenades,
# launcher (var) -> soles, 9k triangles, atlas, AO (geo) -> project the sprite, mirror it to the hidden side, recolour the rest (fit.json, paint/ap) -> metres + skeleton (export) -> light mesh, meshopt, WebP (optimize).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../.." && pwd); W=$1; PY="$2 -I"; MODS=$3
mkdir -p "$W/rig/glb"; cp "$HERE"/scripts/* "$W/rig/"; cp -r "$HERE/raw" "$W/"; cp -r "$ROOT/public/assets/v3" "$W/"; cd "$W/rig"
$PY s1.py "$W"; $PY s2.py "$W"; $PY var.py "$W"; $PY b1.py "$W" -90; $PY b2.py "$W"; read -r SC X Y < <($PY b3.py "$W" 22 8 | sed -n 's/^SC \([0-9.]*\) LO \[\([-0-9.]*\), \([-0-9.]*\)\]/\1 \2 \3/p')
for v in sp spB spC spD; do $PY geo.py "$W" $v 9000 1024; done; $PY geo.py "$W" ap 9500 1024 .29 .55
$PY paint.py "$W" marine_0 marine_1 marine_2 odst_0 odst_1 odst_2 spartan_0 spartan_1 spartan_2; $PY ap_run.py "$W" "$SC" "$X" "$Y"
ALL="marine_0 marine_1 marine_2 odst_0 odst_1 odst_2 spartan_0 spartan_1 spartan_2 bug_apiarist"; $PY export.py "$W" $ALL; node optimize.mjs "$MODS" "$W/rig" "$W/rig/glb" 0.33 $ALL; cp glb/*_skin.glb "$ROOT/public/assets/glb/"
