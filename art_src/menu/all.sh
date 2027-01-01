#!/bin/sh
# Every picture of the main menu, from nothing: sh all.sh renders_dir  (pip: bpy scipy pillow numpy opencv-python-headless; about 3 minutes on 4 cores)
cd "$(dirname "$0")"; O=${1:?renders_dir}; mkdir -p "$O"
h() { python3 hero.py "$O/$1_$2_$3.png" "$@"; } # key pose yaw px samples pitch
h antitank_1 6 162 1000 32 3; h dart_monkey_2 1 168 900 32 3; h boss_zeppelin 0 205 640 32 -5; h ship_6 0 165 600 32 6
for c in red yellow blue green pink; do h bloon_$c 0 250 260 32 0; done
h marine_1 6 180 260 32 2; h ranger_2 6 175 260 32 2; h line_watch_2 6 185 260 32 2; h paladin_2 6 200 260 32 2
SKY=0.5 EXP=0.9 python3 hero.py "$O/front_b.png" antitank_1 6 225 640 40 4
python3 logo.py "$O/logo2.png" 1500 40
python3 scene.py "$O" ../../public/assets/menu
# A changed picture needs a new file name (index.html, menu.css, mainMenu.ts), or browsers show old art with new code for about 10 minutes.
