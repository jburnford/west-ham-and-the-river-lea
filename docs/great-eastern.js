// Mapped plan alignment; railway levels and construction details are interpreted.
import { plainMesh, railMeshes } from './south-transport.js';

export function greatEastern({ THREE, scene, m, railway: r, box, surface, ballast }) {
  const earth = m.ground.clone();
  earth.userData = { surface: 'grass' };
  earth.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 railGround;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nrailGround=(modelMatrix*vec4(position,1.0)).xyz;'
    );
    shader.fragmentShader =
      `varying vec3 railGround;
      float railHash(vec2 p) {
        vec3 q=fract(vec3(p.xyx)*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float railNoise(vec2 p) {
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(railHash(i),railHash(i+vec2(1,0)),f.x),
          mix(railHash(i+vec2(0,1)),railHash(i+vec2(1,1)),f.x),f.y);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      diffuseColor.rgb*=.73+.20*railNoise(railGround.xz*.12)
        +.12*railNoise(railGround.xz*.73)+.05*railNoise(railGround.xz*3.1);`
    );
  };
  earth.customProgramCacheKey = () => 'railway-earth';
  surface(r.embankment, earth, 0, true);
  const stations = r.stations,
    // The stretches drawn here; elsewhere another layer has the line.
    pieces = r.pieces ?? [[0, r.length]],
    drawn = (s) => pieces.some(([a, b]) => s >= a - 0.01 && s <= b + 0.01);
  const point = (s, offset, dy) => [s[0] + s[3] * offset, s[2] + dy, s[1] + s[4] * offset];
  function strip(rows, left, right, low, high, material) {
    const triangles = [];
    const quad = (a, b, c, d) => triangles.push([a, b, c], [a, c, d]);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1],
        b = rows[i];
      if (!drawn(a[5]) || !drawn(b[5])) continue;
      quad(point(a, left, high), point(a, right, high), point(b, right, high), point(b, left, high));
      if (high !== low) {
        quad(point(a, left, low), point(b, left, low), point(b, left, high), point(a, left, high));
        quad(point(a, right, high), point(b, right, high), point(b, right, low), point(a, right, low));
      }
    }
    // Unlike a terrain triangle, these include vertical faces. Preserve winding
    // and render both sides so side webs remain visible from below the bridge.
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(triangles.flat(2), 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);
  }
  const ballastMaterial = ballast.clone();
  ballastMaterial.side = THREE.DoubleSide;
  const railMaterial = m.iron.clone();
  railMaterial.side = THREE.DoubleSide;
  const half = r.crestHalfWidth - 0.2,
    bridgeHalf = r.crestHalfWidth - 0.1;
  strip(stations, -half, half, 0, 0.18, ballastMaterial);
  function at(distance) {
    const i = Math.min(stations.length - 2, Math.max(0, Math.floor((distance / r.length) * (stations.length - 1))));
    const a = stations[i],
      b = stations[i + 1],
      t = Math.min(1, Math.max(0, (distance - a[5]) / (b[5] - a[5])));
    return a.map((v, j) => v + (b[j] - v) * t);
  }
  // Rails and sleepers as everywhere else: along the line, x, z and the height of the rail top.
  const rails = [],
    sleepers = [],
    offsets = Array.from({ length: r.tracks }, (_, k) => (k - (r.tracks - 1) / 2) * r.trackSpacing);
  for (const offset of offsets) {
    const place = (s, high) => {
      const [x, y, z] = point(s, offset, high);
      return [x, z, y];
    };
    for (let i = 1; i < stations.length; i++)
      if (drawn(stations[i - 1][5]) && drawn(stations[i][5]))
        rails.push(...place(stations[i - 1], 0.46), ...place(stations[i], 0.46));
    for (let d = 0.5; d < r.length; d += 1) {
      const s = at(d);
      if (drawn(s[5])) sleepers.push(...place(s, 0.27), Math.atan2(-s[3], s[4]));
    }
  }
  railMeshes(THREE, m, plainMesh(THREE, scene), r.name, new Float32Array(rails), new Float32Array(sleepers));
  const walls = [];
  for (const [a, b] of r.retainingEdges) {
    const lowA = [a[0], -0.1, a[2]],
      lowB = [b[0], -0.1, b[2]];
    walls.push([a, lowA, b], [b, lowA, lowB]);
  }
  const brick = m.brick.clone();
  brick.side = THREE.DoubleSide;
  // surface() fixes upward winding only; DoubleSide also exposes vertical cuts.
  surface(walls, brick, 0, true);
  for (const bridge of r.bridges.filter((b) => drawn(b.start) && drawn(b.end))) {
    const rows = [
      at(bridge.start),
      ...stations.filter((s) => s[5] > bridge.start && s[5] < bridge.end),
      at(bridge.end),
    ];
    strip(rows, -bridgeHalf, bridgeHalf, -0.65, -0.02, railMaterial);
    for (const side of [-1, 1]) {
      strip(rows, side * (half - 0.05) - 0.09, side * (half - 0.05) + 0.09, -0.6, 0.75, railMaterial);
      strip(rows, side * (half - 0.05) - 0.22, side * (half - 0.05) + 0.22, 0.72, 0.8, railMaterial);
    }
    for (let distance = bridge.start + 1; distance < bridge.end; distance += 3) {
      const s = at(distance),
        girder = box(scene, s[0], s[2] - 0.63, s[1], 0.22, 0.32, half * 2, m.iron);
      girder.rotation.y = Math.atan2(s[3], s[4]);
    }
  }
  // The northern channel context at the approach (r.northernWater) is not drawn here: the river system draws that
  // water, still or with the tide (river-system.js). A tidal-water copy here at 0.06 rose with the tide over the
  // bridge decks, and the still copy stood over the tidal back rivers at low water (task E, F2).
  surface(
    r.northernBanks.flatMap(([a, b, c, d]) => [
      [a, b, c],
      [a, c, d],
    ]),
    earth,
    0,
    true
  );
  return {
    id: r.id,
    length: r.length,
    tracks: r.tracks,
    bridges: r.bridges.length,
    sleepers: sleepers.length / 4,
    sewerCrossing: r.sewerCrossing,
  };
}
