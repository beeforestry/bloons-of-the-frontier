#!/bin/sh
# Every picture of the main menu, from nothing: sh all.sh renders_dir  (pip: bpy scipy pillow numpy; about 20 minutes on 4 cores, most of it the coast)
cd "$(dirname "$0")"; O=${1:?renders_dir}; mkdir -p "$O"
export GLB="$O/glb"; node unglb.mjs "$GLB" $(grep -oh "'\(line_watch\|marine\|odst\|paladin\|ranger\|spartan\|monkey_soldier\|bulwark\|unsc_[a-z]*\|tidebreaker\)_[0-9]'\|'b\(oss\|ug\)_[a-z_]*'" coast.py calm.py | tr -d "'" | sort -u) # the troops, mobs and bosses of the battle (needs npm install)
python3 coast.py "$O/coast.png" 1920 32        # El Morro and the battle across the water, coast_mask.png and coast_points.json
python3 calm.py front "$O/front.png" 1400 36   # the monkey, the lantern, the old wall
python3 calm.py trooper "$O/trooper.png" 1100 48 # the Anti-Tank Trooper on his rocky point
python3 calm.py dragon "$O/dragon.png" 1600 32 # Cinderwyrm, one wing beat: only for devices that can't draw the flying one
python3 wyrm.py ../../public/assets/menu      # the one that flies: a small model and its picture
EXP=.95 python3 calm.py branch "$O/branch.png" 1100 24
python3 calm.py bloons "$O/bloons.png" 900 24
python3 logo.py "$O/logo.png" 1500 40
python3 boards.py "$O/board" 820 32
python3 pack.py "$O" ../../public/assets/menu
# A changed picture needs a new file name (index.html, menu.css, mainMenu.ts), or browsers show old art with new code for about 10 minutes.
# Only the lighthouse's corner again (1 minute): REGION=.235,.54,.345,.74 python3 coast.py O/coast.png 1920 32, then python3 patch.py O/coast.png old.webp new.webp. faro.obj is the game's own lighthouse (src/fps/faro.ts, light version) written out.
