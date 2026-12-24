#!/usr/bin/env bash
# Raw TRELLIS bodies (raw/) -> the four troop skins in public/assets/glb (about 4 minutes, 2 GB of memory).
# bake.sh WORKDIR PYTHON MODULES   (PYTHON with numpy scipy pillow xatlas fast-simplification; MODULES: a dir whose node_modules has @gltf-transform/*, meshoptimizer, sharp)
set -euo pipefail; W=$(realpath -m "$1"); PY=$2; M=$3; D=$(cd "$(dirname "$0")" && pwd); R=$(cd "$D/../.." && pwd); export OMP_NUM_THREADS=1
mkdir -p "$W/raw" "$W/rig" "$W/v3"; cp "$D"/raw/*.glb "$W/raw/"; cp "$R"/public/assets/v3/{paladin_1,paladin_2,ranger_2,line_watch_0}.webp "$W/v3/"
cp "$D/../glb_t207/scripts/"{lib.py,s1.py,optimize.mjs} "$W/rig/"; cp "$D"/scripts/*.py "$W/rig/"; cd "$W/rig"
for n in paladin_1 ranger_2 line_watch_0; do "$PY" rig.py "$W" $n; "$PY" geo.py "$W" $n 9000 1024 .5 .8; "$PY" fit.py "$W" $n; done
"$PY" paint.py "$W" paladin_1 paladin_1 paladin_2; "$PY" paint.py "$W" ranger_2; "$PY" paint.py "$W" line_watch_0
"$PY" export.py "$W" paladin_1=paladin_1 paladin_2=paladin_1 ranger_2=ranger_2 line_watch_0=line_watch_0
node optimize.mjs "$M" . "$R/public/assets/glb" .35 paladin_1 paladin_2 ranger_2 line_watch_0
