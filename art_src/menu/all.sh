#!/bin/sh
# Every picture of the main menu, from nothing: sh all.sh renders_dir  (pip: bpy scipy pillow numpy; about 20 minutes on 4 cores, most of it the coast)
cd "$(dirname "$0")"; O=${1:?renders_dir}; mkdir -p "$O"
python3 coast.py "$O/coast.png" 1920 48        # El Morro across the water, and coast_mask.png
python3 calm.py front "$O/front.png" 1400 36   # the monkey, the lantern, the old wall
EXP=.95 python3 calm.py branch "$O/branch.png" 1100 24
python3 calm.py bloons "$O/bloons.png" 900 24
python3 logo.py "$O/logo.png" 1500 40
python3 boards.py "$O/board" 820 32
python3 pack.py "$O" ../../public/assets/menu
# A changed picture needs a new file name (index.html, menu.css, mainMenu.ts), or browsers show old art with new code for about 10 minutes.
