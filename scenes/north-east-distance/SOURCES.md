# Beyond the borough on the north and east: sources and choices

Leyton, Leytonstone, Cann Hall, Manor Park, Little Ilford and East Ham, about 1893 to 1896, two to three kilometres beyond West Ham. This is
background: plain houses on mapped ground, fading into the haze. Nothing here is a study of a particular house.

- What is mapped by eye: `data/maps/north-east-1893.txt` (roads, railways, rows of the six-inch map, land left clear).
- What is built from it: `docs/world/distance/`, a set of tiles of its own. `docs/world/stream.js` asks for it after the opening view is complete.

## Making it again

Needs the maps and outlines in `reference/`. The order matters.

1. `node scripts/sample_built.mjs -3700 5600 Z Z+2100 1 .world-bake/ne/builtN` for N = 0 to 3 and Z = -5900 + 2100 N: what the published landscape holds
2. `python3 scripts/build_north_east_distance.py read`: the traced outlines and the lettering of the plan
3. `python3 scripts/trace_north_east_streets.py plan 0` to `plan 5`, then `lines`
4. `python3 scripts/find_missing_outlines.py`
5. `python3 scripts/trace_north_east_streets.py join`
6. `python3 scripts/build_north_east_distance.py build`
7. `node scripts/bake_north_east_distance.mjs`, then `node scripts/check_north_east_distance.mjs`

If the borough's own landscape is baked again and its surfaces or colours change, the check says so: run steps 1 and 5 to 7.

## Evidence

- **Houses and other buildings.** The traced outlines of the Ordnance Survey five-foot plan of 1893-96 used in the rest of the model
  (moved into the frame of the map by `scripts/footprint_frame.py`). 13 buildings that the outlines leave out were found by the tint of the plan and chosen by eye.
- **East Ham east of about x = 3250**, where nobody has traced the outlines: 228 rows and buildings read by eye from the six-inch map (second edition).
- **Streets.** Read by program from the five-foot plan where it prints a name or a level, and by eye elsewhere.
- **Railways.** Read by eye. The five-foot plan prints "Viaduct" along the Tottenham and Forest Gate line, opened in 1894.
- **Ground.** The ground already drawn. Nothing was changed.
- Ordnance Survey maps reproduced with the permission of the National Library of Scotland (CC-BY). No picture of a map is published.

## Guesses

- All heights: two storeys to the eaves (5.7 m), three on the High Roads of Leyton and Leytonstone and High Street North (8.2 m), and more for schools, churches and chapels.
- All roofs, chimney stacks and windows. They are evenly spaced and copy no particular house. Bricks and slates vary from row to row by rule.
- The height of the viaduct, 4 to 6 m, from the streets that pass beneath it.
- The bank of the Northern Outfall Sewer is carried on at the height it has where the modelled part ends.
- The width of streets read by eye.

## Left out, or not known

- **West Ham Union Workhouse, Leytonstone.** Built separately. The land inside its walls is clear; its outline is in the register.
- **Wanstead Flats and the ponds.** Built separately. The rectangle given for it takes in some houses that stand off the Flats, about Hartley Road,
  Leybourne Road and Bush Road in Leytonstone, and touches the bakery by Harrow Road: 273 outlines in all are left out for that reason.
- No outlines were traced for Wanstead village east of about x = 2100, Aldersbrook, Ilford or Barking, and nothing is drawn there.
- Bridges over the Great Eastern's Loughton branch, its cutting north of Leytonstone station, stations, goods yards, sidings and signals.
- Gardens, fences, trees, glasshouses, ponds, sheds under 18 square metres, the Lea Bridge waterworks and the Beckton tar works.
- The ground is coarser out here than in the borough. By the levels printed near the Green Man at Leytonstone it is drawn too low there.
- Some short streets the program could not follow are missing, mostly side streets in Leyton and Cann Hall.

## Outlines left out in the workhouse grounds

Number in the wide cut of the outlines (`footprints-wide.pickle`, in order of the source), then x, z and square metres.

161734 (132, -2642; 14); 161740 (137, -2677; 395); 161741 (95, -2678; 433); 161742 (116, -2679; 173); 161744 (71, -2680; 146); 161748 (60, -2688; 11); 161749 (130, -2639; 6); 161751 (51, -2673; 5); 161752 (78, -2680; 3); 161864 (145, -2653; 52); 161865 (147, -2705; 23); 161866 (151, -2688; 11); 161868 (156, -2674; 36); 161869 (184, -2686; 427); 161870 (162, -2679; 48); 161873 (169, -2704; 331); 161884 (186, -2701; 49); 161885 (185, -2696; 18); 161898 (203, -2712; 33); 161901 (148, -2683; 9); 161902 (143, -2712; 7); 161903 (188, -2708; 6); 161904 (155, -2678; 5); 161906 (147, -2681; 2); 161907 (147, -2685; 2); 161908 (147, -2680; 2); 161909 (150, -2657; 2); 161961 (-46, -2757; 161); 162019 (151, -2719; 179); 162020 (181, -2716; 29); 162022 (197, -2736; 327); 162024 (164, -2721; 16); 162025 (182, -2724; 16); 162027 (164, -2724; 14); 162029 (209, -2730; 9); 162030 (145, -2731; 89); 162031 (201, -2732; 9); 162032 (189, -2733; 13); 162033 (194, -2738; 39); 162034 (194, -2740; 32); 162035 (156, -2741; 36); 162036 (174, -2746; 17); 162037 (167, -2746; 70); 162038 (157, -2746; 16); 162039 (160, -2746; 17); 162040 (149, -2747; 17); 162041 (154, -2746; 31); 162042 (144, -2746; 11); 162043 (208, -2750; 20); 162045 (159, -2751; 6); 162046 (163, -2750; 21); 162048 (154, -2750; 5); 162049 (148, -2745; 5); 162050 (147, -2745; 5); 162051 (196, -2732; 3); 162052 (163, -2718; 3); 162053 (197, -2734; 3); 162054 (163, -2717; 2); 162055 (185, -2726; 2); 162056 (163, -2716; 2); 162141 (53, -2818; 438); 162142 (139, -2810; 161); 162143 (42, -2804; 9); 162144 (101, -2829; 802); 162145 (78, -2813; 5); 162146 (138, -2820; 12); 162147 (146, -2828; 340); 162148 (162, -2827; 29); 162149 (60, -2825; 7); 162150 (86, -2826; 6); 162151 (63, -2834; 28); 162152 (70, -2844; 4); 162153 (146, -2852; 342); 162154 (162, -2852; 32); 162155 (41, -2850; 9); 162156 (44, -2853; 12); 162157 (138, -2861; 11); 162159 (185, -2807; 39); 162191 (193, -2807; 30); 162789 (63, -2706; 314); 162790 (16, -2698; 50); 162791 (109, -2721; 1043); 162792 (43, -2736; 449); 162793 (91, -2714; 12); 162794 (126, -2724; 95); 162795 (68, -2720; 10); 162796 (127, -2732; 91); 162797 (81, -2730; 20); 162798 (98, -2737; 35); 162799 (84, -2754; 480); 162800 (98, -2742; 8); 162801 (26, -2746; 72); 162802 (141, -2747; 27); 162803 (135, -2746; 17); 162804 (30, -2751; 69); 162805 (109, -2750; 10); 162806 (131, -2758; 155); 162807 (118, -2755; 123); 162808 (31, -2764; 88); 162809 (106, -2759; 150); 162810 (35, -2757; 29); 162811 (119, -2762; 8); 162812 (44, -2768; 151); 162813 (96, -2768; 9); 162814 (29, -2768; 13); 162815 (104, -2782; 203); 162816 (70, -2782; 35); 162817 (60, -2789; 54); 162818 (39, -2694; 6); 162819 (94, -2769; 6); 162820 (94, -2771; 5); 162855 (155, -2759; 115); 162858 (196, -2766; 329); 162861 (160, -2760; 7); 162862 (162, -2760; 7); 162863 (165, -2764; 15); 162865 (162, -2765; 21); 162867 (158, -2779; 274); 162872 (148, -2789; 17); 162873 (158, -2792; 23); 162877 (146, -2804; 15); 162878 (206, -2806; 9); 162879 (159, -2766; 5); 162880 (181, -2754; 2); 162881 (182, -2756; 2); 162882 (180, -2757; 2); 162883 (180, -2754; 2); 162886 (92, -2872; 672); 162888 (140, -2871; 167); 162889 (95, -2867; 22); 162893 (91, -2877; 23); 162895 (90, -2882; 13); 162898 (88, -2888; 45); 162906 (127, -2908; 142); 162908 (115, -2910; 140); 162921 (122, -2914; 4); 162922 (120, -2914; 3); 162935 (7, -2797; 143); 162965 (-24, -2758; 149); 162967 (-16, -2768; 32); 162969 (5, -2767; 534); 162970 (8, -2746; 131); 162971 (-14, -2772; 6); 162972 (-6, -2743; 142); 162973 (-10, -2758; 8); 162974 (-8, -2756; 5); 162975 (-5, -2768; 5); 162976 (-2, -2761; 18); 162977 (-2, -2786; 27); 162978 (-4, -2766; 3); 162979 (0, -2788; 12); 162980 (3, -2754; 30); 162981 (13, -2728; 144); 162982 (7, -2741; 10); 162983 (9, -2743; 11); 162984 (9, -2770; 4); 162985 (13, -2749; 17); 162986 (12, -2693; 3); 162987 (16, -2771; 32); 162988 (17, -2765; 3); 162989 (21, -2740; 29); 162990 (24, -2763; 17); 162991 (28, -2705; 15); 162992 (-7, -2768; 2).
