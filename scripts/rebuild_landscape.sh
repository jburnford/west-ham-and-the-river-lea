#!/bin/sh
# Rebuild everything the drawn landscape depends on, in the order the hashes require. About 20 minutes; run it alone.
#   scripts/rebuild_landscape.sh                 the whole sequence
#   scripts/rebuild_landscape.sh main_landscape  from one step to the end
# Then: scripts/bake_yard_atlas.py, scripts/build_scene_manifest.py, npm test, scripts/bake_world.sh
cd "$(dirname "$0")/.." || exit 1
mkdir -p .world-bake/logs
go=${1:-infrastructure}
for s in infrastructure river_terrain river_network historic_elevation river_system regional_landscape main_landscape \
  landscape_flood factory_yards drainage_connections flood_demo wharf_cranes coal_traffic lite_meshes; do
  [ "$s" = "$go" ] && go=
  [ -n "$go" ] && continue
  t=$(date +%s)
  if ! python3 "scripts/build_$s.py" > ".world-bake/logs/$s.log" 2>&1; then
    tail -8 ".world-bake/logs/$s.log"
    echo "FAILED at $s"
    exit 1
  fi
  echo "$s $(($(date +%s) - t))s"
done
echo DONE
