// Footpaths formed on the flood banks (data/maps/paths.json), as scripts/build_main_landscape.py levelled them.
// Each station is [x, z, y, nx, nz]: a point on the path, its level and the direction across it. The track over the
// sewer also gives the level at each edge, because it lies on the bank's slope instead of on formed ground.
// A worn track rides over small hollows: each level is the mean of the 4 m around it, never under the ground itself.
export function easeTrack(stations, reach = 2) {
  const levels = [2, 5, 6].map((k) =>
    stations.map(([x, z, ...rest], i) => {
      let sum = 0,
        n = 0;
      stations.forEach((o) => {
        if (Math.hypot(o[0] - x, o[1] - z) <= reach) {
          sum += o[k];
          n++;
        }
      });
      return i === 0 || i === stations.length - 1 ? rest[k - 2] : Math.max(rest[k - 2], sum / n);
    })
  );
  return stations.map((s, i) => [s[0], s[1], levels[0][i], s[3], s[4], levels[1][i], levels[2][i]]);
}
export function footpaths({ THREE, scene, materials: m, data }) {
  if (!data) return null;
  const worn = m.ground.clone();
  worn.color.set('#b5aa94');
  const verge = m.ground.clone();
  verge.side = THREE.DoubleSide;
  const tops = [],
    sides = [];
  const quad = (list, a, b, c, d) => {
    for (const tri of [
      [a, b, c],
      [a, c, d],
    ]) {
      const up = (tri[1][2] - tri[0][2]) * (tri[2][0] - tri[0][0]) - (tri[1][0] - tri[0][0]) * (tri[2][2] - tri[0][2]);
      for (const p of up > 0 ? tri : [tri[0], tri[2], tri[1]]) list.push(...p);
    }
  };
  let length = 0;
  for (const path of data.paths) {
    const half = path.width / 2,
      // Sink the edges into the formed ground so no gap shows under them.
      rows = (path.formed ? path.stations : easeTrack(path.stations)).map(([x, z, y, nx, nz, left = y, right = y]) => {
        const at = (offset, level) => [x + nx * offset, level, z + nz * offset];
        return [
          at(half + 0.35, left - 0.22),
          at(half, left + 0.05),
          at(0, y + 0.07),
          at(-half, right + 0.05),
          at(-half - 0.35, right - 0.22),
        ];
      });
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]];
      length += Math.hypot(b[2][0] - a[2][0], b[2][2] - a[2][2]);
      quad(sides, a[0], a[1], b[1], b[0]);
      quad(tops, a[1], a[2], b[2], b[1]);
      quad(tops, a[2], a[3], b[3], b[2]);
      quad(sides, a[3], a[4], b[4], b[3]);
    }
  }
  for (const [positions, material, name] of [
    [tops, worn, 'Footpaths on the flood banks'],
    [sides, verge, 'Footpath verges'],
  ]) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  return { paths: data.paths.length, metres: Math.round(length) };
}
// Where the track crosses the sewer's edge rails they are left open.
export function nearSewerTrack(data, [ax, az], [bx, bz], gap = 1.3) {
  const track = data?.paths.find((p) => p.id === 'over-sewer');
  if (!track) return false;
  const dx = bx - ax,
    dz = bz - az,
    l = dx * dx + dz * dz || 1;
  return track.stations.some(([x, z]) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < gap;
  });
}
