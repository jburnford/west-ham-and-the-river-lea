#!/bin/sh
# Rebuild the streamed world (docs/world/data) from the assembled scene. About three minutes; run nothing heavy beside it.
#   scripts/bake_world.sh           dump both tiers and bake
#   scripts/bake_world.sh --tiles   bake again from the last dump
set -e
cd "$(dirname "$0")/.."
if [ "$1" != "--tiles" ]; then
  python3 scripts/dump_scene.py lite .world-bake/lite
  python3 scripts/dump_scene.py full .world-bake/full
fi
python3 scripts/bake_world_images.py .world-bake docs/world/data
node --max-old-space-size=14000 scripts/bake_tiles.mjs .world-bake docs/world/data
python3 scripts/build_track.py .world-bake/full docs/world/track
