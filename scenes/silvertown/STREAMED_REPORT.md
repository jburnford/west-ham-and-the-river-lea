# Silvertown in the streamed world

23 December 2026 · `silvertown-streamed` from unpublished `coherent-paths` at `f5b0ae8`.

## What changed

Go to, floating names and sourced cards cover John Knight’s soap works, Abram Lyle’s sugar refinery, Anglo-Continental Guano Works and Walmsley’s malt factory. Four river views follow the Thames to Barking. The [October notes](README.md) distinguish reported heights from estimates. Surveyors were refused entry at Lyle and Walmsley.

I used the four works and five-foot OS quay corrections in `silvertown-walmsley` (521f65a). They keep Lyle’s warehouse clear of the water and put Anglo’s unfinished pier over the foreshore. `silvertown-section` (e2c96d3) supplied the newer `.u32.bin` convention but lacks three works and both corrections.

## Cost before and after

Settled `?stats` in headless Chromium with SwiftShader, 390 × 844 on light and phone, 1280 × 720 on full. Each session flew from Abbey Mills to the same Knight camera (1444.26, 160, 3385.76). MB columns measure tile geometry including shared water. Downloads are cumulative compressed tile MB. Browser overhead and textures are excluded.

| Tier | Opening MB | Opening tiles | Opening download | Knight MB | Knight tiles | Download through Knight |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Light | 80 → 79 | 156 → 122 | 11.9 → 11.8 | 34 → 20 | 144 → 118 | 11.9 → 13.5 |
| Phone | 84 → 83 | 168 → 134 | 12.3 → 12.2 | 34 → 20 | 152 → 126 | 12.3 → 13.9 |
| Full | 231 → 231 | 274 → 240 | 29.6 → 29.5 | 37 → 23 | 218 → 212 | 30.2 → 32.8 |

Phone destinations used 20–24 MB. Across 713 simulated standing positions at 100 m intervals in the original label area, peak geometry fell from 83.27 to 82.92 MB on light and 127.36 to 127.03 MB on phone. At 228 southern positions costs rose by up to 3.53 MB as the works came into range. Physical phones remain untested.

## Structural differences

- The drawn-ground sampler seats 133 ranges (36, 41, 39, 17), 19 chimneys and yards. Ten new assets leave all borough ground, river, infrastructure, drainage and flood data and builders intact.
- The separate Thames layer keeps October’s high-water line. It clips the retired bank at assembly. Denser bed samples and a 5 m estimated allowance along the sides of Bow Creek keep the join open at low tide. The 144 tidal pieces stream with the banks.
- World data retains all 183 views and extends the palette and materials. It adds eight views and one sign image. Labels rose from 139 to 158 and cards from 84 to 89. Regeneration also refreshed the old `world/labels.js` fingerprint.
- Active tiles rose from 928 to 1,318 (394/394/140 to 559/559/200 by level). Compressed size rose from 47.64 to 50.72 MB excluding shared water. 769 tiles stayed byte-identical. At low altitude the stream unloads distant tiles when both their square and geometry clear 2.9 km. Visibility increases with altitude.

## Verification

The initial suite passed 28/29. Linking the missing ignored spot-height mosaic fixed drainage. The locked meshoptimizer 0.22.0 was linked from the load worktree.

The final `node scripts/run_checks.mjs --quiet` passed 35/35. All five data builders passed `--check`. Rebuilding reproduced the ten assets, scene manifest and labels byte for byte. Prettier passed on 21 changed JavaScript files. ESLint reported one existing unused `beam` argument and no errors.

The final desktop and phone tours had no page errors or failed tiles. `scripts/check_world_recovery.py` opened the world despite 30 dropped requests, recovered from graphics context loss, reopened the same view after a simulated crash and confirmed that closing the flood view restored the tide.

The label check preserves the core limit except at the four works and inside the low-water Thames. The world check exempts distant tiles beyond visibility. The new check decodes range corners, chimney tops and tidal samples, verifies all four destinations and rules out factory tiles at opening. The distant size filter drops short crown rings and some thin shafts.

## Visual review and flood limits

See ignored `scenes/silvertown/review/final-{full,phone}-*.png`, `before-*-opening.png`, `before.log` and `final.log`.

- `opening` retains Abbey Mills. `john-knight` shows the arched façade on phone, `abram-lyle` the chimney row, `anglo-continental` the hall and acid plant. The revised `walmsley` portrait view includes the previously cropped shaft.
- `front` and `front-high` show the changing foreshore. `mouth` shows continuous water. A faint line remains on land beside the retired bank. `barking` looks into the creek. The banks are approximate and surroundings sparse.
- `flood` and `restored` show the plain blue river at flood stage and the return of tide and reflections. The old 10 m grid ends at z = 3209 and x = 3100. It covers some northern works on the old ground. It cannot model the new buildings or channel. Blue water alone does not indicate inundation here.

## After the ground changes

Once the borough outputs are ready, verify the old mouth identifier, mesh groups and vertical datum still agree with the extension. Rebuild the sparse cuts and all dependent hashes, then take **fresh** dumps so the yards and buildings reseat.

```sh
python3 scripts/build_thames_barking.py
python3 scripts/build_silvertown_factories.py
python3 scripts/build_silvertown_lyle.py
python3 scripts/build_silvertown_anglo.py
python3 scripts/build_silvertown_walmsley.py
python3 scripts/build_scene_manifest.py
scripts/bake_world.sh
python3 scripts/build_labels.py
node scripts/run_checks.mjs --quiet
```

Run the bake alone. Under the December machine limits, run `df -h /mnt/c` and `free -m` before each dump and bake step inside the shell script. Stop below 15 GB free on C: or 16 GB available memory. Repeat the checks before each browser run with an 8 GB memory minimum. Review the join, quay and flood views again. If the rebuilt river already includes the Thames, retire the separate cuts and sheet at integration to avoid double water.

The bake leaves old files in place. No files were deleted. The first trial’s untracked superseded outputs were moved into the ignored review folder. The author can inspect the remaining 160 superseded paths in `.world-bake/stale.txt` and, only if desired, run `xargs -d '\n' rm -- < .world-bake/stale.txt` in this checkout.
