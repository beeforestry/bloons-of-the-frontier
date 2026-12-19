#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
if [ "$#" -ne 1 ]; then
  echo 'Pass a staging directory for the KTX2 textures' >&2
  exit 2
fi
output="$1"
input="$root/public/assets/tex"
mkdir -p "$output"
scratch="$(mktemp -d)"
trap 'rm -r "$scratch"' EXIT
basis="${BASISU_BIN:-basisu}"
for texture in mr_brick mr_plaster; do
  # KTX2Loader uploads compressed images without Three's default Texture.flipY.
  convert "$input/$texture.webp" -flip -alpha off "$scratch/$texture.png"
  "$basis" -ktx2 -q 210 -comp_level 2 -mipmap \
    -file "$scratch/$texture.png" -output_file "$output/$texture.ktx2"
done
