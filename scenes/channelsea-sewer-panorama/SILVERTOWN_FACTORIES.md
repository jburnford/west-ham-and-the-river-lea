# Silvertown factory reconstruction evidence

The May 1900 Goad insurance plans provide the layout and process divisions for
the first Silvertown factory study. John Knight and Sons is the first modelling
site. Its soap houses, oil and tallow processing buildings, candle ranges,
glycerine plant and yards should form a connected works with different building
heights and roof treatments. The engraving supplies architectural comparisons;
the plan governs which buildings and open spaces belong in the scene.

The [source register](../../data/maps/silvertown-factory-research.json) records
24 industrial locations, 27 sources and the twenty supplied plan screenshots.
John Knight and Abram Lyle now have native models; the other 22 locations remain research records. Source scans and
photographs are archived locally under
`reference/silvertown-factories-2026-10-10/`; the archive remains outside the
published scene and Git history.

## Insurance plan coverage

The scans are British Library material available through the
[Wikimedia Commons Goad East District collection](https://commons.wikimedia.org/wiki/Category:Goad_fire_insurance_maps_of_London_East_District).
Six sheet parts are archived as original TIFFs. Seven more are archived as the
largest catalogue previews retrieved, with dimensions and checksums in the
register. The original TIFF requests for those seven returned HTTP 429; fine
lettering should be checked against a native scan before tracing small details.

| Sheet | Industrial coverage | Printed scale |
| --- | --- | --- |
| G34 and G35 | Anglo-Continental Guano Works and Abram Lyle at Plaistow Wharf | 40 feet per inch |
| G36 parts 1 and 2 | John Knight, W Simpson at Manhattan Wharf, Charles Turner varnish works | 40 feet per inch |
| G38 parts 1 and 2 | Richard Moreland, Brunner Mond at Crescent Wharf, Mineral Oils at Minoco Wharf | 80 feet per inch |
| G39 | British Alizarine, Burt Boulton and Haywood, Spencer Chapman and Messel | 80 feet per inch |
| G40 part 1 | Cooperative Wholesale Society flour mill and Keiller confectionery works | 40 feet per inch |
| G41 | Henry Tate and Sons Thames Sugar Refinery | 40 feet per inch |
| G42 | W T Henley cable works and Foster bottle stores | 40 feet per inch |
| G43 parts 1 to 3 | Silver's rubber works, gas works, sewage pumping station, Cairn Mills, Griffiths, District Chemical and generating works | 80 feet per inch on the scale-bearing G43 continuation |

Goad block numbers identify insurance-plan subdivisions, not individual
buildings. Keiller occupies G184/G185; Silver's rubber and telegraph works is
G196. Henley is G190, with Foster's bottle stores at G191. Brunner Mond's
waterfront is labelled Crescent Wharf. These replace the tentative readings of
the translucent screenshots.

Lyle's plan records refused admission. Tate's records access to the yard only,
with other details supplied from a plan and verbally. Silver's records refused
admission and details taken from a plan. The drawings remain useful evidence,
but their internal detail is not uniformly an eyewitness survey.

## John Knight buildings and placement

[G36 part 1](https://commons.wikimedia.org/wiki/File:Insurance_Plan_of_London_East_District_Vol._G%3B_sheet_36-1_%28BL_152189%29.tiff)
distinguishes the boiling soap house from the frames, cutting and packing house.
It also separates the melting house, fat drying, toilet soap and hot rooms,
barrel yards, candle production, acid house and glycerine buildings. The covered
yard is an open passage with a roof; the barrel and resin yards remain open.

The main chimney is annotated 250 feet, equivalent to 76.2 metres. Separate
glycerine and mechanics shafts carry 60-foot and 50-foot annotations. The
register preserves these reported heights separately from roof-height
estimates. Storey labels such as `1=2` must retain their original notation until
the complete contemporary legend is checked; the partial Leeds Libraries key
does not explain that notation.

The [circa 1880 company illustration](https://commons.wikimedia.org/wiki/File:John_Knight_%26_Sons_Silvertown_factory.png)
shows tall arched openings, pilasters, a strong cornice and prominent signage.
Attaching that treatment to a particular May 1900 compartment is still an
architectural interpretation. The river photograph supplied separately has no
verified date. Its foreground timber should not become a Knight coal stockpile.

The [Knight registration record](../../data/maps/silvertown-knight-registration.json)
contains a provisional affine fit to the author's OS outlines. Four corners of
the fat and toilet house supply the fit; the melting house and office provide
separate checks. A small residual at the fitted rectangle is not evidence of
equal accuracy across the whole works. The industry parcel carries the later
Royal Primrose name and is an approximate extent. A whole OS polygon that
intersects it is not automatically a Knight building.

Use **John Knight and Sons** for May 1900 signage. The family memoir's printed
page 9 places incorporation in 1906; contemporary Goad and Crouch both use
John Knight and Sons. The later corporate name in the industry GIS should not
replace that period name.

## Period appearance and later changes

Crouch's [1900 Silvertown history](https://upload.wikimedia.org/wikipedia/commons/d/d2/Silvertown_and_neighbourhood_%28including_East_and_West_Ham%29_-_a_retrospect_%28IA_silvertownneighb00crourich%29.pdf),
printed pages 86 to 87, describes Knight's soap, candle, glycerine and cotton-seed
oil production. This supports the process distinctions in Goad. Printed page 87
also describes Cory's floating coal unloading derrick and travelling cranes
transferring weighed coal into barges. That is useful period evidence for the
coal-transfer scene, without establishing the precise berth of every vessel.

The [1887 Telegraphist article and works illustration](https://atlantic-cable.com/CableCos/Silvertown/index.htm)
provide an additional early comparison for Silver's plant. Publication in 1887
does not independently date every building in the illustration. Compare it
with the supplied 1869 engraving and the May 1900 G196 plan compartment by
compartment.

[EPW006149](https://www.britainfromabove.org.uk/en/image/EPW006149) is dated
April 1921. A second useful aerial,
[EPW007186](https://britainfromabove.org.uk/en/image/EPW007186), is dated October
1921 and covers the Plaistow refinery and surrounding industry. Both are later
comparisons. The latest Google thumbnail shows the Henry Tate and Sons Thames
Sugar Refinery sign, but its original archive and photographic date are
unverified. Tate and Lyle remain separate businesses in the May 1900 scene.

Goad explicitly marks unfinished or proposed buildings and plant at Keiller,
Knight, Henley and the West Ham generating works. At Knight, the pits east of
the cotton-seed cake store are under construction. Preserve these states when modelling.
Henley's plan also marks ruins after fire. Cairn Mills was rebuilt after a 1909
fire according to the [Victoria County History](https://www.british-history.ac.uk/vch/essex/vol6/pp76-89),
so later photographs require particular care there. The same history places
Brunner Mond's soda factory in 1893 to 1895; its wartime explosives use belongs
to a later phase.

## First native model

John Knight is integrated through `docs/silvertown-factories.js` and its own
`silvertown-factories` scene layer. The model contains 36 individually traced
compartments, five mapped chimney bases, eight outdoor tanks, one open-sided covered yard, two
raised tramways, two open stock yards, estimated compacted working ground and low edges around the pits labelled under
construction in May 1900. It does not extend into Simpson's adjoining works or
the residential Marine Terrace. Resin barrels and empties use estimated
quantities and human-scale dimensions.

The [native traces](../../data/maps/silvertown-knight-traces.json) preserve the
source compartment labels, unexplained storey notation and reported chimney
heights. `scripts/build_silvertown_factories.py` applies the Goad registration
and produces [public geometry](../../docs/data/silvertown-factories.json).
Its `--check` mode verifies reproducibility, valid non-overlapping ranges,
open canopy space and feet-to-metres conversions. Independent OS intersections
cover approximately 98–99% of the traced boiling, packing, office and melting
house envelopes. This supports placement; it does not measure the elevations.

The boiling house receives nine arched window bays, pilasters, cornice and
John Knight and Sons rooftop lettering based on the circa 1880 engraving.
Its attachment to this May 1900 envelope is explicitly provisional. Eaves,
roof pitches, opening dimensions, barrel quantities and two minor chimney
heights remain estimates. The three annotated chimney heights are preserved:
76.2, 18.288 and 15.24 metres. The main shaft is octagonal, interpreting its
plan symbol. Roofs cover the machinery; internal boiling pans are not
presented as exterior rooftop tanks.

Select **Silvertown → John Knight** in the destination menu. Four views show
the complete works, the arched soap house, the soap/glycerine yard and the
works from the Thames. The direct local
preview is `http://127.0.0.1:4173/?quality=lite&view=knight-overview`.
The browser review script is `scripts/review_silvertown_factories.py`; its
screenshots and report are retained locally under
`scenes/channelsea-sewer-panorama/review/silvertown-factories/`.

Abram Lyle’s neighbouring refinery is now built in the `silvertown-lyle` worktree
branch. See [the Lyle report](../silvertown/REPORT-2026-10-12.md).
Anglo-Continental is the next unmodelled works on these sheets.
Each subsequent sheet needs its own registration; differing printed scales
and screenshot transformations prevent one common pixel-to-metre conversion
for the corridor.

## Knight continuation, 12 October 2026

The northern wheel and barrel stores are now separate single-storey ranges,
traced from the native G36 part 1 scan. Their eaves and roof pitches are estimates.
Eight outdoor tank outlines are preserved: two small tanks behind the melting
house, two round and two rectangular tanks beside the old glycerine house, and
two long water tanks at the river edge. Only three tanks have explicit water
labels; the other five retain unspecified contents. The open metal walls and
1.5 m heights are interpretations. No internal boiling or melting vessels have
been exposed through the factory roofs.

Yard surfaces now subdivide their original footprints and follow the drawn
ground through the quay slope, including the visible flat regional plane
where its outline includes land. Its Thames water cut remains open.
The former corner-only triangles sank beneath
parts of that slope. The bank-crest check in
`scripts/check_silvertown_ground.mjs` verifies clearance, upward-facing triangles
and preservation of a concave yard outline. The public factory builder also
checks tank outlines against buildings, canopies and other tanks.

The original `knight-riverfront` destination remains available under the more
precise label **John Knight — arched soap house**. The additional
`knight-thames-frontage` destination looks towards the works from across the
quay and shows the river setting. This camera may sit outside the plan image;
traced feature coordinates must still lie inside the native scan.

The continuation passes the source builder, the bank-crest check, Thames ground
and shoreline checks, and navigation, tide and coal-fleet checks. Final browser
reviews of scene revision `81cce2e41665` pass in both lite and full quality,
with four saved views, destination navigation and the narrow viewport checked.
All 26 automated JavaScript checks pass. Screenshots and reports remain in the
local review directory.

## Walmsley continuation, 14 October 2026

The original G33 TIFF (BL 152183), archived under
`reference/silvertown-factories-2026-10-10/goad-g33.tiff`, supplies G150,
H B Walmsley and Sons Limited Plaistow Malt Factory. Independent registration
uses six corners across two earlier OS envelopes, with a 0.424 m control RMS.
Two other long malt-house outlines give 91.8% and 97.3% coverage within the
older OS envelopes. These are placement comparisons, not survey accuracy.

The model adds 17 ranges, a reported 180-foot (54.864 m) octagonal shaft,
two interpreted kiln roof hoods, two iron gangways and a roof-level tank of
unspecified contents above its metal-clad support range. Admission was refused
according to Goad. Raw storey notation, estimated elevations, architecture and
original draft coordinates remain separately recorded. The inherited duplicate
Anglo construction was removed; existing Knight, Lyle and Anglo records remain
unchanged. Select **Silvertown → Walmsley — complete malt works**.

See [the source traces](../../data/maps/silvertown-walmsley-traces.geojson),
[registration](../../data/maps/silvertown-walmsley-registration.json) and
[review report](../silvertown/WALMSLEY_REPORT.md). Farmer's adjoining chemical
works is the next property west of Walmsley; it is mapped on the same G33 sheet
but requires independent source traces before modelling.
