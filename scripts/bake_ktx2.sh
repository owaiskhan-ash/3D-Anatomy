#!/usr/bin/env bash
set -euo pipefail
# Converts high-res 4K PNG/EXR sculpted bone normal & roughness maps into GPU-compressed KTX2 (UASTC + Zstd)
# Requires: KTX-Software (`toktx`) and `@gltf-transform/cli`
mkdir -p assets/ktx2
for img in assets/raw_4k/*_normal.png; do
  [ -e "$img" ] || continue
  base=$(basename "$img" .png)
  toktx --t2 --encode uastc --uastc_quality 2 --zcmp 18 --normal_mode --genmipmap "assets/ktx2/${base}.ktx2" "$img"
  echo "Baked 4K KTX2 normal map: assets/ktx2/${base}.ktx2"
done
