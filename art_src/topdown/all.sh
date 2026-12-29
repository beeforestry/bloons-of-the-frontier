#!/bin/bash
# bash all.sh out_dir key...   renders with four workers
O=$1; shift; H=$(dirname "$0"); export THREADS=1; for k in "$@"; do case $k in dart*) n=3;; marine*) n=4;; bulwark*) n=2;; bug_scav*) n=3;; *) n=4;; esac; for ((i=0;i<n;i++)); do echo "$k $i/$n"; done; done | xargs -P 4 -L 1 python3 $H/make.py $O | grep --line-buffered DONE\\\|Error
