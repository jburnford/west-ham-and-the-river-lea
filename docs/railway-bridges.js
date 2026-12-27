// Railway bridges about 1900, and the railway earthworks the main landscape adds or removes.
// Register: data/maps/railway-bridge-forms.json, copied here as railwayBridgeForms
// (scripts/check_railway_embankments.mjs fails if the copies differ). The earthworks themselves
// (embankment kept off drawn water and building footprints, brick abutment, wing and retaining
// faces, earth ends) are built by scripts/build_main_landscape.py into main-landscape-1900.json
// railwaySlopes[].works; this module only draws them. Bridge decks, girders and piers are drawn
// from the register; their forms and dimensions are estimates (see each record's evidence).
import { createTriangleBatcher } from './lib/geometry.js';

export const railwayBridgeForms = /* REGISTER */ {
  description:
    'Railway bridges whose openings the main landscape keeps clear of embankment (scripts/build_main_landscape.py RAIL_OPENINGS; main-landscape-1900.json railwayWorks), and the treatment of each raised railway line end, about 1900. The railway routes and formation heights in docs/data/infrastructure.json are not changed here. docs/railway-bridges.js carries an identical copy as railwayBridgeForms, and scripts/check_railway_embankments.mjs fails if the two differ.',
  frame:
    "route-start bridges: stations are metres along the straight line from the railway route's first point through its second, negative before the first point; offsets are metres across it, positive on the left (the normal (-uz, ux)). An abutment face is given by its stations on the centreline (centre) and on the left and right main girder lines (offset +girderOffset and -girderOffset); a pier line by its centreline station and its skew, the shift of its station per metre of offset. chainage bridges: start and end are metres along the railway route, as in that railway's own bridges list. Heights are scene y metres; the static water is y 0.06. Measured stations are on the centreline and at offsets +-4.15 m (LT&SR girder lines) or +-4.5 m (North London crest edges).",
  sources: [
    {
      id: 'os-five-foot',
      citation:
        'OS London five-foot plan, 1893-96 revision, NLS tiles read with scripts/factory_map_sources.py mosaic() at zoom 18 (about 0.38 m per pixel)',
      use: "The railway alignments across Bow Creek and the Hackney Cut, the creek and canal edges, the embankment hachures, and the lines continuing beyond the model's route ends. The deck structure, piers and abutment faces under a deck cannot be read in plan at this scale.",
    },
    {
      id: 'os-25-inch',
      citation: 'OS 25-inch London sheets, 1890s revision, NLS tiles at zoom 17, read the same way',
      use: 'Cross-check of the Bow Creek crossing (high- and low-water marks, BOW CREEK lettering) and the Hackney Cut crossing.',
    },
    {
      id: 'drawn-water',
      citation:
        'Low-water polygons as the main landscape builder masks them: river-system water polygons, ground-plan rivers and marsh ditches',
      use: 'Abutment faces stand at the drawn water edge (0.4 m back from it). The stations below are model measurements of the walls the builder draws, not surveyed abutments.',
    },
    {
      id: 'photo-catalogue',
      citation: 'reference/photo-review-2026-10-03/reports/photo-catalogue.md',
      use: 'No archive image of either bridge is used; no detail is copied from a photograph.',
    },
  ],
  bridges: {
    'ltsr-bow-creek': {
      railway: 'London, Tilbury and Southend Railway',
      frame: 'route-start',
      replacesCrossing: 0,
      form: 'half-through-plate-girder',
      spans: 2,
      girderOffset: 4.15,
      girderDepth: 1.9,
      girderAboveFormation: 0.65,
      bearing: 0.6,
      abutments: {
        west: {
          centre: -8.3,
          left: -13.04,
          right: -3.07,
        },
        east: {
          centre: 36.36,
          left: 32.46,
          right: 40.26,
        },
      },
      piers: [
        {
          centre: 12.98,
          skew: -1.08,
          thickness: 1.6,
        },
      ],
      approach: {
        from: 0,
        to: -16.8,
      },
      waterEdges: {
        centre: [-7.66, 33.62],
        left: [-12.51, 29.72],
        right: [-2.44, 37.51],
      },
      evidence:
        "Mapped (OS five-foot and 25-inch): the LT&SR crossing Bow Creek on a continuous structure, the rails unbroken from bank to bank with a footbridge (F.B.) alongside on the north, the line continuing west past Bow Pottery on embankment, and the creek's high- and low-water marks. Measured in the model: the traced route begins in the creek, 7.7 m east of the drawn west water edge on the centreline; the drawn water spans stations -7.7 to 33.6 on the centreline, the banks crossing the line at about 50 degrees. Interpreted: brick abutments with in-line wings on both drawn banks, two half-through wrought-iron plate-girder spans of about 21 and 23 m on one brick river pier set parallel to the banks, girders 1.9 m deep standing 0.65 m above the formation. No pier is visible on the OS plan, where a pier under the deck would not show; the pier, spans and girder depth are estimates. West of the abutment the fill is carried at formation level to station -16.8, where the added route west of Bow Creek (data/maps/railway-levels.json, task A) continues the line through Bromley.",
    },
    'nl-hackney-cut': {
      railway: 'North London / Victoria Park branch connection',
      frame: 'chainage',
      start: 54.0,
      end: 73.5,
      waterEdges: {
        centre: [55.74, 72.07],
        left: [56.66, 72.98],
        right: [54.81, 71.15],
      },
      abutments: {
        west: {
          centre: 55.34,
          left: 56.26,
        },
        east: {
          centre: 72.48,
          left: 73.39,
          right: 71.56,
        },
      },
      evidence:
        "Mapped (OS five-foot): the Victoria Park branch crossing the Lee Navigation (Hackney Cut) on a bridge beside Hackney Wick Works, the canal running on under the line, and the line continuing west on embankment. The traced embankment ran unbroken over the drawn canal (77 triangles over its water). Measured in the model: the drawn canal spans chainage 54.8 to 73.0 across the crest (55.7 to 72.1 on the centreline); the abutment faces stand at 55.3 and 72.5 on the centreline (re-measured in task E after the Hackney Cut passage was moved onto the canal's line: it had run 9 m east of it, and the bridge with it). On the right-hand crest edge the traced fill already stopped at chainage 51.3, where it had been cut back from the branch's northern water; that notch now has the same brick face. Interpreted: brick abutments with in-line wings at the canal edges and the same iron girder deck the model draws at this railway's other bridges, at the traced 3.0 m formation, which leaves only about 2.3 m under the girders; the formation height is the traced, unmeasured value and is not changed here.",
    },
  },
  lineEnds: {
    'london-tilbury-and-southend-west': {
      railway: 'London, Tilbury and Southend Railway',
      point: [-605.37, 605.86],
      treatment:
        "west abutment on the drawn bank and a level approach to station -16.8, where the register's added route carries the line on west (no earth end since task A, October 2026)",
      osShowsLineContinuing: true,
      evidence:
        "OS five-foot: the line continues west across Bow Creek past Bow Pottery towards Bromley. Since task A (5 October 2026) data/maps/railway-levels.json adds that route (London, Tilbury and Southend Railway, west of Bow Creek), starting at the end of this approach; the two embankments meet on the approach's last cross-section.",
    },
    'london-tilbury-and-southend-bromley': {
      railway: 'London, Tilbury and Southend Railway, west of Bow Creek',
      point: [-834.0, 690.9],
      treatment:
        "line stops at grade 3 m east of the St Leonard's Street bridge; no earth end (the formation is within 0.5 m of the drawn ground)",
      osShowsLineContinuing: true,
      evidence:
        "OS five-foot: the line passes under the St Leonard's Street bridge (deck 47.3 ft, sh_538059_182513, on hatched ramps) into Bromley Station. The street, its bridge and the station are not drawn here, so the added route stops short of the street's east kerb line.",
    },
    'north-london-connection-west': {
      railway: 'North London / Victoria Park branch connection',
      point: [-1700.0, -1376.09],
      treatment: 'earth end at the side slope',
      osShowsLineContinuing: true,
      evidence:
        "OS five-foot: the Victoria Park branch continues west on embankment past Hackney Wick Works and the Phoenix Chemical Works beyond the traced route's clip at x -1700 (north-london-connection westClipX). The model's ground runs on to about x -2700, so this is not the model edge; carrying the line there needs route data, not changed here.",
    },
    'great-eastern-mainline-west': {
      railway: 'Great Eastern Railway — main line',
      point: [-1483.61, -26.01],
      treatment: 'earth end at the side slope',
      osShowsLineContinuing: true,
      evidence:
        'OS five-foot: the main line continues west-south-west on embankment through Bow Junction. Not the model edge; route data not changed here.',
    },
    'great-eastern-mainline-east': {
      railway: 'Great Eastern Railway — main line',
      point: [-316.36, -1277.9],
      treatment: 'earth end at the side slope',
      osShowsLineContinuing: true,
      evidence:
        'OS five-foot: the main line continues north-east into Stratford Station. Not the model edge; route data not changed here.',
    },
  },
}; /* END REGISTER */

// The embankment triangles to draw for a railway, its brick faces and a summary, after the main
// landscape's railway works (none without the main landscape).
export function railwayWorks(railway, mainLandscape) {
  const profile = mainLandscape?.meta.railwaySlopes?.find((p) => p.name === railway.name),
    works = profile?.works;
  if (!works) return { embankment: railway.embankment, walls: [], removed: 0, added: 0 };
  const removed = new Set(works.removedTriangles);
  return {
    embankment: [...railway.embankment.filter((_, i) => !removed.has(i)), ...works.addedTriangles],
    walls: works.walls,
    removed: removed.size,
    added: works.addedTriangles.length,
  };
}

// Whether a point of an older line's banks and walls belongs to a stretch that is still drawn.
export function onPieces(railway) {
  if (!railway.pieces) return () => true;
  const s = railway.stations;
  return (x, z) => {
    let best = [Infinity, 0];
    for (let i = 1; i < s.length; i++) {
      const [a, b] = [s[i - 1], s[i]],
        [dx, dz] = [b[0] - a[0], b[1] - a[1]],
        t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))),
        d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
      if (d < best[0]) best = [d, a[5] + (b[5] - a[5]) * t];
    }
    return railway.pieces.some(([a, b]) => best[1] >= a && best[1] <= b);
  };
}

// A detailed railway's own bridges list with the register's chainage bridges added (great-eastern.js
// draws its standard girder deck over each). Where the builder already opens the line over the same
// water (the Hackney Cut since task E), the two intervals are merged so only one deck is drawn.
export function bridgeIntervals(railway) {
  const out = railway.bridges.map((b) => ({ ...b }));
  for (const [id, b] of Object.entries(railwayBridgeForms.bridges)) {
    if (b.railway !== railway.name || b.frame !== 'chainage') continue;
    const own = out.find((o) => o.start < b.end && b.start < o.end);
    if (own) Object.assign(own, { start: Math.min(own.start, b.start), end: Math.max(own.end, b.end), register: id });
    else out.push({ start: b.start, end: b.end, sewer: false, register: id });
  }
  return out;
}

export function replacedCrossings(railway) {
  return new Set(
    Object.values(railwayBridgeForms.bridges)
      .filter((b) => b.railway === railway.name && b.frame === 'route-start')
      .map((b) => b.replacesCrossing)
  );
}

// Station of an abutment face or pier line at offset o, from its centre/left/right stations.
export function faceStation(face, o, g) {
  if (face.skew !== undefined) return face.centre + face.skew * o;
  const side = o >= 0 ? face.left : face.right;
  return face.centre + ((side - face.centre) * Math.abs(o)) / g;
}

// Formation level at chainage s along a railway: its OS level profile (data/maps/railway-levels.json,
// built into infrastructure.json levelProfile), flat beyond the ends; else its single formation height.
export function formationAt(railway, s) {
  const p = railway.levelProfile;
  if (!p) return railway.formationHeight;
  const c = p.chainage,
    f = p.formation;
  if (s <= c[0]) return f[0];
  for (let i = 1; i < c.length; i++)
    if (s <= c[i]) return f[i - 1] + ((f[i] - f[i - 1]) * (s - c[i - 1])) / (c[i] - c[i - 1]);
  return f[f.length - 1];
}

export function bridgeFrame(railway) {
  const [a, b] = railway.route,
    length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    u = [(b[0] - a[0]) / length, (b[1] - a[1]) / length],
    n = [-u[1], u[0]];
  return { a, u, n, at: (s, o, y) => [a[0] + u[0] * s + n[0] * o, y, a[1] + u[1] * s + n[1] * o] };
}

export function railwayBridges({ THREE, scene, materials: m, railways, level, box, ballast, rails, sleepers }) {
  const batch = createTriangleBatcher(),
    iron = m.iron,
    brick = m.brick.clone(),
    review = [];
  brick.side = THREE.DoubleSide;
  // A plan quad a-b-c-d (each [x, z]) extruded from y0 to y1, all faces, uv in metres.
  function prism(material, quad, y0, y1) {
    // Order the corners so the top faces up (and the sides out).
    const [a, b, c] = quad,
      up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]),
      corners = up >= 0 ? quad : [...quad].reverse();
    const top = corners.map(([x, z]) => [x, y1, z]),
      bottom = corners.map(([x, z]) => [x, y0, z]),
      plan = (p) => [p[0], p[2]];
    batch.quad(material, top[0], top[1], top[2], top[3], top.map(plan));
    batch.quad(material, bottom[3], bottom[2], bottom[1], bottom[0], bottom.map(plan));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4,
        run = Math.hypot(corners[j][0] - corners[i][0], corners[j][1] - corners[i][1]);
      batch.quad(material, bottom[i], bottom[j], top[j], top[i], [
        [0, y0],
        [run, y0],
        [run, y1],
        [0, y1],
      ]);
    }
  }
  for (const [id, form] of Object.entries(railwayBridgeForms.bridges)) {
    if (form.frame !== 'route-start') continue;
    const railway = railways.find((r) => r.name === form.railway);
    if (!railway) continue;
    // One level deck at the measured formation level midway between the abutment faces (the route-start
    // frame's stations are route chainages on the first segment).
    const f = bridgeFrame(railway),
      h = formationAt(railway, (form.abutments.west.centre + form.abutments.east.centre) / 2),
      g = form.girderOffset,
      top = h + form.girderAboveFormation,
      soffit = top - form.girderDepth,
      west = (o) => faceStation(form.abutments.west, o, g),
      east = (o) => faceStation(form.abutments.east, o, g),
      xz = (s, o) => {
        const p = f.at(s, o, 0);
        return [p[0], p[2]];
      };
    let girders = 0,
      stiffeners = 0;
    // Main girders: one per span on each side, from bearing to bearing; web, flanges, stiffeners.
    for (const side of [1, -1]) {
      const o = side * g,
        stops = [west(o) - form.bearing, ...form.piers.map((p) => faceStation(p, o, g)), east(o) + form.bearing];
      for (let k = 1; k < stops.length; k++) {
        const s0 = stops[k - 1] + (k > 1 ? 0.03 : 0),
          s1 = stops[k] - (k < stops.length - 1 ? 0.03 : 0),
          plate = (half, y0, y1) =>
            prism(iron, [xz(s0, o - half), xz(s1, o - half), xz(s1, o + half), xz(s0, o + half)], y0, y1);
        plate(0.06, soffit + 0.04, top - 0.04);
        plate(0.25, top - 0.04, top);
        plate(0.25, soffit, soffit + 0.04);
        girders++;
        for (let s = s0 + 0.75; s < s1 - 0.3; s += 1.5) {
          prism(
            iron,
            [xz(s - 0.05, o - 0.2), xz(s + 0.05, o - 0.2), xz(s + 0.05, o + 0.2), xz(s - 0.05, o + 0.2)],
            soffit,
            top
          );
          stiffeners++;
        }
      }
    }
    // Deck plate between the girders, ends on the abutment faces; cross girders beneath it.
    const d = g - 0.06;
    // In two halves, so each end follows the abutment face through its centreline station.
    for (const side of [d, -d])
      prism(iron, [xz(west(0), 0), xz(east(0), 0), xz(east(side), side), xz(west(side), side)], h - 0.3, h);
    let crossGirders = 0;
    for (let s = Math.max(west(d), west(-d)) + 1; s < Math.min(east(d), east(-d)) - 0.5; s += 2) {
      prism(iron, [xz(s - 0.12, -d), xz(s + 0.12, -d), xz(s + 0.12, d), xz(s - 0.12, d)], soffit + 0.35, h - 0.3);
      crossGirders++;
    }
    // River piers parallel to the banks: brick shaft and a stone cap under the girder bearings.
    for (const pier of form.piers) {
      const reach = g + 0.9,
        corner = (o, t) => xz(faceStation(pier, o, g) + t, o),
        foot = Math.min(level(...xz(pier.centre, 0)), -1.2) - 0.3,
        t = pier.thickness / 2;
      prism(brick, [corner(-reach, -t), corner(-reach, t), corner(reach, t), corner(reach, -t)], foot, soffit - 0.35);
      prism(
        m.stone,
        [
          corner(-reach - 0.2, -t - 0.15),
          corner(-reach - 0.2, t + 0.15),
          corner(reach + 0.2, t + 0.15),
          corner(reach + 0.2, -t - 0.15),
        ],
        soffit - 0.35,
        soffit
      );
    }
    // Track on the bridge and the approach west of the traced route's first point.
    const [s0, s1] = [form.approach.to, form.approach.from],
      group = new THREE.Group(),
      length = s1 - s0,
      mid = f.at((s0 + s1) / 2, 0, 0);
    group.position.set(mid[0], 0, mid[2]);
    group.rotation.y = -Math.atan2(f.u[1], f.u[0]);
    scene.add(group);
    box(group, 0, h, 0, length, 0.24, 8.6, ballast);
    for (const track of [-1.8, 1.8]) {
      const on = (t) => [mid[0] + f.u[0] * t - f.u[1] * track, mid[2] + f.u[1] * t + f.u[0] * track];
      rails.push(...on(-length / 2), h + 0.46, ...on(length / 2), h + 0.46);
      for (let t = 0.5 - length / 2; t < length / 2; t += 1)
        sleepers.push(...on(t), h + 0.27, Math.atan2(f.u[1], f.u[0]));
    }
    review.push({
      id,
      railway: railway.name,
      form: form.form,
      deck: { from: [west(g), west(0), west(-g)], to: [east(g), east(0), east(-g)], height: h },
      girders,
      stiffeners,
      crossGirders,
      piers: form.piers.length,
    });
  }
  const meshes = batch.build(THREE, scene, { name: 'railway-bridge-structure' });
  return { bridges: review, meshes: meshes.length };
}

// Brick faces from main-landscape railway works: quads [top a, top b, foot b, foot a].
export function railwayWalls({ THREE, scene, materials: m, walls, name }) {
  if (!walls.length) return null;
  const batch = createTriangleBatcher(),
    brick = m.brick.clone();
  brick.side = THREE.DoubleSide;
  for (const [a, b, c, d] of walls) {
    const run = Math.hypot(b[0] - a[0], b[2] - a[2]);
    batch.quad(brick, d, c, b, a, [
      [0, d[1]],
      [run, c[1]],
      [run, b[1]],
      [0, a[1]],
    ]);
  }
  return batch.build(THREE, scene, { name });
}
