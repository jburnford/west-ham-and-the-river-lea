// The tide flood in the open world: water surfaces worked out beforehand (scripts/build_tide_flood.py), drawn as one sheet
// that runs on past its own edge, so that the ground itself makes the shoreline.
export async function createFlood({ THREE, scene, renderer, fetchData, config, odn, onWater, onShow, cover }) {
  const packed = await fetchData(config.file);
  const raw = new Uint8Array(
    await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  );
  const { width: w, height: h, cell } = config,
    size = w * h,
    bed = raw.subarray(0, size),
    keep = raw.subarray(size, size * 2),
    frames = config.hours.map((_, n) => raw.subarray(size * (n + 2), size * (n + 3)));
  for (let n = 1; n < frames.length; n++) for (let i = 0; i < size; i++) frames[n][i] += frames[n - 1][i];
  const metres = (v) => config.base + v * config.unit - odn;

  const vertex = new Int32Array(size).fill(-1),
    cells = [],
    index = [];
  const use = (i) => (vertex[i] < 0 ? ((vertex[i] = cells.length), cells.push(i), vertex[i]) : vertex[i]);
  for (let z = 0; z < h - 1; z++)
    for (let x = 0; x < w - 1; x++) {
      const a = z * w + x;
      if (!(keep[a] || keep[a + 1] || keep[a + w] || keep[a + w + 1])) continue;
      const [p, q, r, s] = [use(a), use(a + 1), use(a + w), use(a + w + 1)];
      index.push(p, r, q, q, r, s);
    }
  const position = new Float32Array(cells.length * 3),
    depth = new Float32Array(cells.length);
  cells.forEach((c, i) => {
    position[i * 3] = config.x0 + (c % w) * cell;
    position[i * 3 + 2] = config.z0 + Math.floor(c / w) * cell;
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('depth', new THREE.BufferAttribute(depth, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute(
    'normal',
    new THREE.BufferAttribute(
      new Float32Array(cells.length * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3
    )
  );
  geometry.setIndex(index);

  // One reflection plane at the height of the water in front of the reader. Other levels are close enough for muddy water.
  const target = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType }),
    mirror = new THREE.PerspectiveCamera(),
    matrix = new THREE.Matrix4(),
    clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
    time = { value: 0 };
  const water = (onLand) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x5d5648, roughness: 0.35, transparent: onLand });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { mirrored: { value: target.texture }, mirrorMatrix: { value: matrix }, time });
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          ${onLand ? 'attribute float depth;' : ''} varying float vDepth; varying vec4 vMirror; varying vec3 vPlace; uniform mat4 mirrorMatrix;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vPlace=(modelMatrix*vec4(position,1.)).xyz; vMirror=mirrorMatrix*vec4(vPlace,1.); vDepth=${onLand ? 'depth' : '3.'};`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vDepth; varying vec4 vMirror; varying vec3 vPlace; uniform sampler2D mirrored; uniform float time;
          float fHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
          float fNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
            return mix(mix(fHash(i),fHash(i+vec2(1,0)),f.x),mix(fHash(i+vec2(0,1)),fHash(i+vec2(1,1)),f.x),f.y);}`
        )
        .replace(
          '#include <opaque_fragment>',
          `vec2 p=vPlace.xz;
          float range=length(cameraPosition-vPlace),near=1./(1.+range*.012);
          vec2 swell=vec2(fNoise(p*.35+time*.25)-.5,fNoise(p*.35+17.-time*.21)-.5);
          vec2 chop=vec2(fNoise(p*1.9-time*.6)-.5,fNoise(p*1.9+31.+time*.5)-.5);
          vec2 uvm=vMirror.xy/vMirror.w+(swell*.02+chop*.012*near);
          vec3 seen=texture2D(mirrored,clamp(uvm,vec2(.002),vec2(.998))).rgb;
          vec3 look=normalize(cameraPosition-vPlace);
          float facing=clamp(look.y+dot(chop,look.xz)*.25*near,0.,1.);
          float fresnel=.06+.6*pow(1.-facing,3.);
          seen*=vec3(.93,.88,.78);
          // Silt and street dirt: paler where thin, streaked where the water has drawn it out.
          float streak=fNoise(p*vec2(.05,.05)+swell*.6)*.6+fNoise(p*.21)*.4;
          vec3 mud=mix(vec3(.135,.112,.078),vec3(.066,.058,.044),smoothstep(.1,1.6,vDepth));
          mud*=.8+.45*streak;
          outgoingLight=mix(mix(outgoingLight*.55,mud,.7),seen,fresnel);
          ${
            // A film of water has no hard edge: it breaks up over the grass, so the flat facets of the ground do not show.
            onLand
              ? `float film=vDepth+(fNoise(p*.45)*.6+fNoise(p*1.7)*.4-.5)*.09;
          diffuseColor.a=mix(.72,.985,smoothstep(.02,.5,vDepth))*smoothstep(.0,.13,film);`
              : ''
          }
          #include <opaque_fragment>`
        );
    };
    material.customProgramCacheKey = () => `tide-flood-${onLand}`;
    return material;
  };
  const sheet = new THREE.Mesh(geometry, water(true)),
    river = water(false);
  sheet.frustumCulled = false;
  sheet.receiveShadow = true;
  sheet.visible = false;
  scene.add(sheet);

  // The same surface as a small picture, for hiding what distant tiles raise above it (materials.js).
  const map = new Uint8Array(size * 2),
    picture = new THREE.DataTexture(map, w, h, THREE.RGFormat);
  picture.minFilter = picture.magFilter = THREE.LinearFilter;

  let level = 0,
    hour = null;
  function set(at) {
    hour = Math.max(config.hours[0], Math.min(config.hours.at(-1), at));
    let n = config.hours.findIndex((v) => v >= hour);
    n = Math.max(1, n);
    const f = (hour - config.hours[n - 1]) / (config.hours[n] - config.hours[n - 1]),
      a = frames[n - 1],
      b = frames[n];
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i],
        y = a[c] + (b[c] - a[c]) * f;
      position[i * 3 + 1] = metres(y);
      depth[i] = Math.max(0, (y - bed[c]) * config.unit);
      map[c * 2] = Math.round(y);
      map[c * 2 + 1] = Math.max(0, Math.round(y - bed[c]));
    }
    picture.needsUpdate = true;
    geometry.attributes.position.needsUpdate = geometry.attributes.depth.needsUpdate = true;
    level = config.river[n - 1] + (config.river[n] - config.river[n - 1]) * f;
    onWater(level, river);
  }
  // Water height at a place, or the river's where the land is dry.
  function heightAt(x, z) {
    const i = Math.round((x - config.x0) / cell),
      j = Math.round((z - config.z0) / cell);
    if (i < 0 || j < 0 || i >= w || j >= h || vertex[j * w + i] < 0) return level - odn;
    const v = vertex[j * w + i];
    return depth[v] > 0.02 ? position[v * 3 + 1] : level - odn;
  }
  const layer = {
    set,
    river,
    config,
    heightAt,
    get hour() {
      return hour;
    },
    get riverLevel() {
      return level;
    },
    show(open) {
      sheet.visible = open;
      cover.floodOn.value = open ? 1 : 0;
      // More than one flood can have been opened: the one on show has the picture.
      if (open) {
        cover.floodMap.value = picture;
        cover.floodPlace.value.set(config.x0 - cell / 2, config.z0 - cell / 2, 1 / (w * cell), 1 / (h * cell));
        cover.floodHeight.value.set(metres(0), 255 * config.unit);
        onShow(layer);
      }
      if (!open) onWater(null, null);
    },
    tick(seconds) {
      time.value = seconds;
    },
    reflect(camera, hide) {
      if (!sheet.visible) return;
      const forward = camera.getWorldDirection(new THREE.Vector3()),
        reach = Math.min(400, forward.y < -0.05 ? -camera.position.y / forward.y : 120),
        plane = heightAt(camera.position.x + forward.x * reach, camera.position.z + forward.z * reach);
      const hidden = [sheet, ...hide].map((o) => [o, o.visible]);
      for (const [o] of hidden) o.visible = false;
      mirror.copy(camera);
      mirror.position.y = 2 * plane - camera.position.y;
      forward.y *= -1;
      mirror.up.set(0, -1, 0);
      mirror.lookAt(mirror.position.clone().add(forward));
      mirror.updateMatrixWorld();
      matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      matrix.multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      clip.constant = -plane - 0.01;
      const before = [renderer.getRenderTarget(), renderer.clippingPlanes];
      renderer.clippingPlanes = [clip];
      renderer.setRenderTarget(target);
      renderer.render(scene, mirror);
      renderer.setRenderTarget(before[0]);
      renderer.clippingPlanes = before[1];
      for (const [o, visible] of hidden) o.visible = visible;
    },
    dispose() {
      scene.remove(sheet);
      geometry.dispose();
      target.dispose();
      picture.dispose();
      cover.floodOn.value = 0;
    },
  };
  return layer;
}
