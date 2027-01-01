// The streamed landscape: opens on a still, brings in the light tiles around the reader, then sharpens.
// Everything here can be torn down and built again, which is how it recovers from a lost graphics context.
import * as THREE from '../vendor/three/three.module.js';
import { lighting } from '../lighting.js';
import { realism } from '../realism.js';
import { tideControls } from '../tides.js';
import { districtBounds, viewPose } from '../district-navigation.js';
import { floodCover, worldMaterials } from './materials.js';
import { createStream, fetchRetry } from './stream.js';
import { chimneySmoke, cornerShade, dressMaterials, paneSizes, smokyLight, smokyLook } from './smoky.js';
import { createTrack } from './track.js';
import { STORIES } from './stories.js';
import { createLabels } from './labels.js';
import { createStarts } from './starts.js';
import { BODY, createSolidWorld, landingNear, surfaceAt, walk as stride } from './walk.js';
import { feedback } from './feedback.js';
import { count } from './count.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const smoky = params.get('look') !== 'plain'; // the clear-day look this replaced: ?look=plain
const host = $('#view'),
  rad = Math.PI / 180;

/* ---------- What this device is asked to do ---------- */
// near0 / near1: how far full-detail and light tiles reach (m). loads: downloads at once.
// horizon: how far anything is loaded; the haze closes there. ceiling: how high the reader can fly. From higher up more
// ground shows at once, so a phone stays low enough for the landscape to arrive ahead of it.
const LEVELS = {
  full: {
    near0: 550,
    near1: 1500,
    horizon: 2900,
    ceiling: districtBounds.height[1],
    loads: 6,
    dpr: 1.75,
    antialias: true,
    shadow: 2048,
    reflection: [512, 384],
    reach: 900,
    contact: 2048,
    yards: 4096,
  },
  phone: {
    near0: 0,
    near1: 350,
    horizon: 1600,
    ceiling: 200,
    loads: 4,
    dpr: 1.5,
    antialias: false,
    shadow: 1024,
    reflection: [256, 192],
    reach: 350,
    contact: 1024,
    yards: 2048,
  },
  light: {
    near0: 0,
    near1: 250,
    horizon: 1100,
    ceiling: 120,
    loads: 2,
    dpr: 1,
    antialias: false,
    shadow: 0,
    reflection: [128, 96],
    reach: 0,
    contact: 1024,
    yards: 2048,
  },
};
// A page the phone kills for memory never says goodbye. If the last visit in this tab ended that way, start lighter.
const memory = {
  get(key) {
    try {
      return JSON.parse(sessionStorage.getItem(`world-${key}`));
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      sessionStorage.setItem(`world-${key}`, JSON.stringify(value));
    } catch {}
  },
};
const crashed = memory.get('open') === true;
memory.set('open', true);
addEventListener('pagehide', () => memory.set('open', false));
addEventListener('pageshow', () => memory.set('open', true));
const small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
let tier = params.get('quality');
if (!LEVELS[tier]) tier = small || navigator.deviceMemory <= 4 ? 'phone' : 'full';
if (crashed && !params.get('quality')) tier = tier === 'full' ? 'phone' : 'light';

/* ---------- State that outlives a rebuild ---------- */
const state = { yaw: 184, pitch: -8, fov: 62 };
// The page opens in flight. world/poster.jpg is this view: render it again (scripts/review_world.py) if this moves.
const OPENING = { position: [70, 110, 130], target: [-185, 0, -13], fov: 62 };
const BRIDGE = { yaw: 184, pitch: -8, fov: 62 };
let world, walker, engine, labels, starts, little;
const views = new Map();

/* ---------- The reader: flying freely, or walking on the ground ---------- */
function createTraveller() {
  const solid = createSolidWorld({
    world,
    fetchTile: async (tile) => (await fetchRetry(`./data/${tile.file}`)).arrayBuffer(),
  });
  const clamp = (n, [low, high]) => Math.max(low, Math.min(high, n));
  let mode = 'fly',
    eye = [...OPENING.position],
    feet = null, // where the walker stands; the eye follows it smoothly over kerbs and steps
    visit = 0;
  const lift = () => engine?.lift() ?? 0;
  return {
    solid,
    get mode() {
      return mode;
    },
    world: () => [...eye],
    feet: () => feet && [...feet],
    flyTo(point) {
      visit++;
      mode = 'fly';
      feet = null;
      eye = ['x', 'height', 'z'].map((k, i) => clamp(point[i], districtBounds[k]));
      eye[1] = Math.min(eye[1], LEVELS[tier].ceiling);
    },
    // Comes down at the nearest open ground, or at `height` on a deck there. False if there is none.
    async land(x, z, height = null) {
      const mine = ++visit,
        w = await solid.enter(x, z);
      if (mine !== visit) return null; // the reader went elsewhere meanwhile
      const deck = height === null ? null : surfaceAt(w, x, z, height + BODY.step).floor,
        spot = deck !== null && Math.abs(deck - height) < 1 ? [x, deck, z] : landingNear(w, x, z, lift());
      if (!spot) return false;
      mode = 'walk';
      feet = spot;
      eye = [spot[0], spot[1] + BODY.eye, spot[2]];
      return true;
    },
    move(dx, dz, dy = 0) {
      if (mode === 'fly') return this.flyTo([eye[0] + dx, eye[1] + dy, eye[2] + dz]);
      feet = stride(solid.window, feet, dx, dz, lift());
      const rise = feet[1] + BODY.eye - eye[1];
      eye = [
        feet[0],
        eye[1] + Math.sign(rise) * Math.min(Math.abs(rise), Math.max(0.03, Math.abs(rise) * 0.35)),
        feet[2],
      ];
      solid.follow(feet[0], feet[2]);
    },
    // True while the eye is still settling after the last step.
    settle() {
      if (mode !== 'walk') return false;
      const rise = feet[1] + BODY.eye - eye[1];
      if (Math.abs(rise) < 0.005) return false;
      eye[1] += rise * 0.35;
      return true;
    },
  };
}

/* ---------- Loading messages ---------- */
function report(text, fraction) {
  $('#loading-text').textContent = text;
  if (fraction !== undefined) $('#loading-fill').style.width = `${Math.max(3, Math.round(fraction * 100))}%`;
}
function stall(text) {
  $('#loading').classList.add('is-stalled');
  $('#loading-text').textContent = text;
  $('#retry').hidden = false;
}
$('#retry').addEventListener('click', () => location.reload());

async function loadImage(url) {
  for (let attempt = 1; ; attempt++) {
    const image = new Image();
    image.src = attempt > 1 ? `${url}#${attempt}` : url;
    try {
      await image.decode();
      return image;
    } catch (error) {
      if (attempt >= 4) throw Error(`${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
}

function halved(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth / 2;
  canvas.height = image.naturalHeight / 2;
  const to = canvas.getContext('2d');
  to.imageSmoothingQuality = 'high';
  to.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/* ---------- Engine ---------- */
async function build() {
  const settings = { ...LEVELS[tier] };
  const surfacing = smoky && smokyLook({ full: tier === 'full' });
  if (surfacing) surfacing.catch(() => {}); // reported where it is awaited, below
  const puffs = new Set(world.smoke.map((s) => s.map.file.replace('.png', '')));
  // The other pictures come with the tiles that wear them (materials.js).
  const names = Object.entries(world.images).filter(
    ([n]) =>
      (!n.startsWith('contact') || n === `contact-${settings.contact}`) && (!n.startsWith('picture-') || puffs.has(n))
  );
  const [yardAtlas, ...loadedImages] = await Promise.all([
    loadImage(`../data/factory-yards-atlas-${settings.yards}.webp`).then((i) => (tier === 'light' ? halved(i) : i)),
    ...names.map(([, file]) => loadImage(`./data/${file}`)),
  ]);
  const images = Object.fromEntries(names.map(([n], i) => [n, loadedImages[i]]));

  // A phone sees these smaller than they are drawn, and they are the largest pictures it holds.
  if (tier !== 'full') images.mud = halved(images.mud);
  const renderer = new THREE.WebGLRenderer({
    antialias: settings.antialias,
    alpha: false,
    powerPreference: tier === 'full' ? 'high-performance' : 'default',
  });
  let ratio = Math.min(devicePixelRatio, settings.dpr);
  renderer.setPixelRatio(ratio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(state.fov, 1, 0.15, 9000);
  const anisotropy = Math.min(tier === 'full' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()),
    shade = { shadowMapSize: settings.shadow || 256, softShadows: tier === 'full' };
  const look = smoky && (await surfacing);
  if (look) smokyLight(renderer, scene, look, shade);
  else lighting(THREE, renderer, scene, shade);
  let thickness = 1, // a stop of a story can bring down a fog
    thickening = 1;
  const haze = (scene.fog.density * LEVELS.full.horizon) / settings.horizon;
  renderer.shadowMap.enabled = settings.shadow > 0;
  const key = scene.children.find((o) => o.isDirectionalLight),
    keyOffset = key.position.clone().sub(key.target.position);
  const tide = { low: world.tide.low, high: world.tide.high, cycleSeconds: world.tide.cycleSeconds, polygons: [1] };
  const [rw, rh] = settings.reflection;
  const surfaces = realism(
    THREE,
    renderer,
    scene,
    {
      terrain: { mudImage: images.mud, bounds: world.bed.bounds },
      riverNetwork: { waterLevel: world.waterLevel, tide },
      coalTraffic: world.coalTraffic,
    },
    {
      reflectionWidth: rw,
      reflectionHeight: rh,
      contactImage: images[`contact-${settings.contact}`],
      bedImage: images.bed,
      anisotropy, // the same as in materials.js, or each surface is held twice
    }
  );
  surfaces.excludeBargeHolds(world.barges);
  const yards = Object.assign(new THREE.Texture(yardAtlas), {
    colorSpace: THREE.SRGBColorSpace,
    anisotropy: 4,
    needsUpdate: true,
  });
  const { materials, pictures } = worldMaterials({
    world,
    surfaces,
    loadPicture: (name) => loadImage(`./data/${world.images[name]}`),
    yardAtlas: yards,
    anisotropy,
  });
  if (look) dressMaterials({ materials, world, surfaces, look, anisotropy });

  let dead = false,
    frame = 0,
    shadowTimer = 0,
    lastFrame = 0,
    slow = 0,
    reflectAge = 99,
    // Lines drawn to explain something (goods.js) are not in the landscape, so the water does not show them.
    unreflected = (draw) => {
      const drawn = scene.getObjectByName('explanation');
      if (drawn) drawn.visible = false;
      if (wantBombed) bombed?.hide(true); // the changed streets stand away from the water
      try {
        draw();
      } finally {
        if (drawn) drawn.visible = true;
        if (wantBombed) bombed?.hide(false);
      }
    },
    settle = 0,
    streamedFrom = null,
    streamedAt = 0,
    streamedYaw = 0,
    shadowFrom = null,
    tracking = false,
    flooded = false,
    bombed = null,
    bombedAsked = null,
    wantBombed = false,
    holding = 0;
  const invalidate = () => {
    if (!dead && !frame) frame = requestAnimationFrame(draw);
  };
  // Shadows are drawn once and kept; new tiles or a move to a new place ask for them again, in one go.
  const reshade = () => {
    if (!settings.shadow || shadowTimer) return;
    shadowTimer = setTimeout(() => {
      shadowTimer = 0;
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    }, 350);
  };
  const stream = createStream({
    scene,
    world,
    materials,
    pictures,
    settings,
    onMesh: look ? paneSizes : undefined,
    onChange() {
      if (wantBombed) dressStreets();
      reflectAge = 99;
      reshade();
      invalidate();
    },
  });

  const track =
    look &&
    createTrack({
      scene,
      look,
      reach: { full: 140, phone: 80, light: 45 }[tier],
      lift: settings.near0 ? 0 : 0.11, // the tiles underfoot are then the lighter ones
      onChange: () => invalidate(),
    });
  let corners = look && tier === 'full' && cornerShade(renderer);
  const drift = look && chimneySmoke(scene, look, tier === 'full' ? 26 : 15);
  const smoke = world.smoke.map((s) => {
    const map = new THREE.Texture(images[s.map.file.replace('.png', '')]);
    map.needsUpdate = true;
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s.positions, 3));
    const points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        map,
        size: s.size,
        opacity: s.opacity,
        color: new THREE.Color(...s.color),
        transparent: true,
        depthWrite: false,
      })
    );
    points.userData.tidal = s.tidalFloat;
    scene.add(points);
    return points;
  });

  // Plain ground beneath everything, so a tile still on its way leaves a misty field and not a hole.
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#8d9775', roughness: 1 })
  );
  field.position.y = -14; // below the deepest dock
  scene.add(field);

  // Barrels, heaps and laden lighters about a works (stock.js), fetched as the reader comes near and hidden beyond.
  const lift = () => (floodLevel ?? tideControl.snapshot().level) - world.tide.low,
    furnished = [{ id: 'knight', at: [1345, 3325] }];
  // Wanstead Flats and its ponds (wanstead.js), which a stop of a story may show in another state.
  const flats = { at: [2050, -3600], made: null, asked: null, state: undefined };
  // The West Ham Union workhouse at Leytonstone (workhouse.js)
  const workhouse = { at: [110, -2790], made: null, asked: false };
  function openWorkhouse() {
    workhouse.asked = true;
    import('./workhouse.js')
      .then(({ raiseWorkhouse }) => raiseWorkhouse({ engine: { THREE, scene }, wanted: () => !dead }))
      .then((made) => {
        if (!made) return;
        if (dead) return made.dispose();
        workhouse.made = made;
        if (!workhouse.solid) walker.solid.stand(made.solid);
        workhouse.solid = true;
        reshade();
        invalidate();
      })
      .catch((error) => console.warn('The workhouse is not loaded:', error)); // the streets round it stand without it
  }
  function openFlats() {
    flats.asked ??= import('./wanstead.js')
      .then(({ layOutWanstead }) =>
        layOutWanstead({
          THREE,
          scene,
          invalidate,
          reshade,
          land: surfaces.materials.land,
          tier,
          still: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
        })
      )
      .then((made) => {
        if (dead) return made.dispose();
        flats.made = made;
        made.show(flats.state);
      })
      .catch((error) => {
        flats.asked = null;
        flats.failed = true;
        console.warn('Wanstead Flats not loaded:', error); // the plain ground stands without it
      });
    return flats.asked;
  }
  // The farm at South Ockendon (farm.js), far beyond this landscape: a stop of a story shows it in place of all the rest.
  let farm = null,
    atFarm = false;
  async function showFarm(on) {
    atFarm = on;
    document.body.classList.toggle('is-elsewhere', on);
    if (!on) reshade(); // tiles may have come meanwhile
    invalidate();
    if (!on) return;
    if (farm) {
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    try {
      const { layOutFarm } = await import('./farm.js');
      if (dead || farm) return;
      farm = layOutFarm({ THREE, tier, environment: scene.environment, shadowSize: settings.shadow });
    } catch (error) {
      console.warn('Farm not loaded:', error); // the words stand without it
      atFarm = false;
      document.body.classList.remove('is-elsewhere');
    }
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  // Canning Town in 1946 (bombed.js): a stop of a story leaves out the buildings that had gone.
  async function showBombed(on) {
    wantBombed = on;
    if (on && !bombed) {
      bombedAsked ??= import('./bombed.js').then(({ clearStreets }) => clearStreets({ THREE, scene }));
      try {
        bombed = await bombedAsked;
      } finally {
        bombedAsked = null;
      }
      if (dead) return bombed.dispose();
    }
    bombed?.show(wantBombed);
    dressStreets();
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  // The streets of 1900 stand until all the ground in view has arrived. The changed surfaces are then made ready in the
  // background, while the last picture stays and the page goes on working.
  let dressing = false;
  async function dressStreets() {
    if (dressing || !bombed) return;
    dressing = true;
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      until = performance.now() + 15000;
    await pause(300);
    while (!dead && wantBombed && stream.stats().waiting && performance.now() < until) await pause(250);
    dressing = false;
    if (dead || !wantBombed || !bombed.dress()) return;
    holding++;
    try {
      await (corners ? corners.prepare(scene, camera) : renderer.compileAsync(scene, camera));
    } catch (error) {
      console.warn('Surfaces not made ready ahead:', error); // they are then made ready as they are drawn
    }
    holding--;
    if (dead) return;
    reshade();
    invalidate();
  }
  function furnish(eye) {
    if (!flats.asked && !flats.failed && Math.hypot(eye[0] - flats.at[0], eye[2] - flats.at[1]) < 700 + settings.horizon * 0.45)
      openFlats();
    const toWorkhouse = Math.hypot(eye[0] - workhouse.at[0], eye[2] - workhouse.at[1]) < { full: 1900, phone: 1100, light: 800 }[tier];
    if (workhouse.made) workhouse.made.group.visible = toWorkhouse;
    else if (toWorkhouse && !workhouse.asked) openWorkhouse();
    for (const y of furnished) {
      const near = Math.hypot(eye[0] - y.at[0], eye[2] - y.at[1]) < { full: 900, phone: 550, light: 350 }[tier];
      if (y.stock) y.stock.group.visible = near;
      else if (near && !y.asked) {
        y.asked = true;
        import('./stock.js')
          .then(({ layOutStock }) => layOutStock({ THREE, scene, invalidate, lift }, y.id, tier))
          .then((stock) => {
            if (dead) return stock.dispose();
            y.stock = stock;
            reshade();
          })
          .catch((error) => console.warn('Yard stock not loaded:', error)); // the works stands without it
      }
    }
  }

  /* Trains and barges (traffic.js). The landscape is otherwise drawn only when something changes, so while they are in
     sight they ask for drawings themselves, at a modest rate; out of sight they are only reckoned, twice a second. */
  let traffic = null,
    trafficTimer = 0,
    trafficAt = 0,
    trafficRate = { full: 30, phone: 20, light: 12 }[tier],
    trafficSeen = false,
    trafficAsked = false, // this drawing is for the traffic alone, not for the reader
    trafficSlow = 0;
  const lastView = [0, 0, 0, 0, 0, 0];
  // Says whether anything has moved that the reader can see.
  function moveTraffic(now, eye) {
    const seconds = Math.max(0, now - trafficAt) / 1000;
    trafficAt = now;
    const water = !flooded && tideIsFree() && tideControl.drift(Math.min(seconds, 2) / TIDE_SECONDS);
    trafficSeen = traffic.advance(flooded ? 0 : seconds, eye, camera) > 0;
    return trafficSeen || water;
  }
  function awaitTraffic() {
    clearTimeout(trafficTimer);
    if (dead || !traffic || flooded || document.hidden) return;
    trafficTimer = setTimeout(
      () => {
        // What is in sight is moved on as it is drawn.
        if (!trafficSeen && !moveTraffic(performance.now())) return awaitTraffic();
        trafficAsked = !frame;
        invalidate();
      },
      trafficSeen ? 1000 / trafficRate - 8 : 500
    );
  }
  const onVisible = () => {
    trafficAt = performance.now();
    awaitTraffic();
  };
  document.addEventListener('visibilitychange', onVisible);
  // Drawing the traffic must never make a device struggle: draw it less often, and in the end not at all.
  function spareDevice(gap) {
    trafficSlow = gap > Math.max(90, 2200 / trafficRate) ? trafficSlow + 1 : Math.max(0, trafficSlow - 0.5);
    if (trafficSlow < 20 || params.get('traffic') === 'on') return;
    trafficSlow = 0;
    if (trafficRate > 10) trafficRate *= 0.6;
    else showTraffic(false, 'Moving traffic is switched off: it was too much for this device.');
  }

  const forward = new THREE.Vector3();
  function draw(now) {
    frame = 0;
    if (dead) return;
    if (!held.size && walker.settle()) requestAnimationFrame(invalidate);
    const eye = walker.world(),
      followed = watching && followVehicle(eye);
    camera.position.fromArray(eye);
    camera.near = Math.max(0.15, eye[1] / 100);
    camera.fov = state.fov;
    camera.updateProjectionMatrix();
    forward.set(
      Math.sin(state.yaw * rad) * Math.cos(state.pitch * rad),
      Math.sin(state.pitch * rad),
      -Math.cos(state.yaw * rad) * Math.cos(state.pitch * rad)
    );
    camera.lookAt(forward.add(camera.position));
    camera.updateMatrixWorld();
    if (atFarm) {
      // Until it is ready the last picture stays.
      const place = farm?.within(eye);
      if (place?.some((v, i) => v !== eye[i])) {
        walker.flyTo(place);
        camera.position.fromArray(place);
        camera.updateMatrixWorld();
      }
      if (farm && corners) corners.render(farm.scene, camera);
      else if (farm) renderer.render(farm.scene, camera);
      lastFrame = now;
      return readouts();
    }
    const pose = [...eye, state.yaw, state.pitch, state.fov],
      still = followed || pose.every((v, i) => v === lastView[i]),
      forTraffic = trafficAsked && still;
    pose.forEach((v, i) => (lastView[i] = v));
    trafficAsked = false;
    if (traffic) moveTraffic(now, eye);
    field.position.x = eye[0];
    field.position.z = eye[2];
    if (drift) drift(now);
    if (thickness !== thickening) {
      thickness += Math.sign(thickening - thickness) * Math.min(0.25, Math.abs(thickening - thickness));
      invalidate();
    }
    scene.fog.density = (haze * thickness) / (1 + Math.max(0, eye[1] - 400) / 260);
    const turned = Math.abs(((state.yaw - streamedYaw + 540) % 360) - 180) > 25;
    if (!streamedFrom || turned || Math.hypot(...eye.map((v, i) => v - streamedFrom[i])) > 12) {
      // While the reader travels, load for where they will be in a moment, not for where they are.
      const seconds = (now - streamedAt) / 1000,
        lead = (v) => Math.max(-120, Math.min(120, v));
      stream.look(
        streamedFrom && seconds < 1
          ? [0, 1, 2].map((i) => eye[i] + (i === 1 ? 0 : lead(((eye[i] - streamedFrom[i]) / seconds) * 1.5)))
          : eye,
        [Math.sin(state.yaw * rad), -Math.cos(state.yaw * rad)]
      );
      streamedYaw = state.yaw;
      streamedFrom = eye;
      streamedAt = now;
    }
    // Rails and sleepers wait for the ground they lie on, so they do not hold up the opening.
    if (track && (tracking ||= stream.progress(260) >= 1)) track.look(eye);
    furnish(eye);
    // The shadowed square follows the reader in steps, so shadows do not swim.
    const spot = [Math.round(eye[0] / 60) * 60, Math.round(eye[2] / 60) * 60];
    if (settings.shadow && (!shadowFrom || Math.hypot(spot[0] - shadowFrom[0], spot[1] - shadowFrom[1]) > 110)) {
      shadowFrom = spot;
      key.target.position.set(spot[0], 0, spot[1] + 40);
      key.position.copy(key.target.position).add(keyOffset);
      reshade();
    }
    if (holding) {
      lastFrame = now;
      return readouts();
    }
    const moving = now - lastFrame < 120 || forTraffic,
      reflectEvery = forTraffic ? (tier === 'full' ? 4 : 8) : 3;
    // Each reflection is another drawing of the scene: while moving, refresh it every third frame.
    if (!flooded && (!moving || ++reflectAge >= reflectEvery)) {
      stream.whileReflecting(eye, settings.reach, () => unreflected(() => surfaces.reflect(camera)));
      reflectAge = 0;
    }
    if (flooded && floodLayer && (!moving || ++reflectAge >= reflectEvery)) {
      floodLayer.tick(now / 1000);
      stream.whileReflecting(eye, settings.reach, () =>
        unreflected(() => floodLayer.reflect(camera, stream.waterMeshes()))
      );
      reflectAge = 0;
    }
    clearTimeout(settle);
    if (moving && reflectAge) settle = setTimeout(invalidate, 160);
    if (corners) corners.render(scene, camera);
    else renderer.render(scene, camera);
    const walking = walker.mode === 'walk',
      taken = starts?.place(camera);
    labels?.place(camera, walking, little ? little.place(camera, walking, taken) : taken);
    // If the device cannot keep up, give up the corner shading, then spend fewer pixels, rather than drop frames.
    if (forTraffic) spareDevice(now - lastFrame);
    else if (moving) slow = now - lastFrame > 48 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 24 && corners) {
      corners.dispose();
      corners = null;
      slow = 0;
    } else if (slow > 24 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.8);
      slow = 0;
      renderer.setPixelRatio(ratio);
      resize();
    }
    lastFrame = now;
    readouts();
    if (traffic) awaitTraffic();
  }
  function resize() {
    if (dead) return;
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    invalidate();
  }
  const observer = new ResizeObserver(resize);

  /* Tide and flood share one water level. */
  await stream.loadWater();
  let floodLevel = null;
  function applyLevel(level) {
    stream.setLift(level - world.tide.low);
    for (const p of smoke) if (p.userData.tidal) p.position.y = level - world.tide.low;
    for (const y of furnished) y.stock?.ride();
    surfaces.setTideLevel(level);
    reflectAge = 99;
  }
  const tideControl = tideControls({
    config: tide,
    render: invalidate,
    apply: (s) => {
      if (floodLevel === null) applyLevel(s.level);
    },
  });
  let floodLayer = null; // the flood on show
  const floods = new Map();
  function setWater(levelODN, material = null) {
    if (tideControl.snapshot().playing) tideControl.pause();
    flooded = levelODN !== null;
    floodLevel = flooded ? levelODN - world.odnMinusSceneY : null;
    stream.setFloodMaterial(material);
    applyLevel(floodLevel ?? tideControl.snapshot().level);
    invalidate();
  }

  renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (!dead) recover();
  });
  host.prepend(renderer.domElement);
  observer.observe(host);
  resize();

  return {
    THREE,
    scene,
    stream,
    settings,
    renderer,
    invalidate,
    lift,
    showFarm,
    showBombed,
    get atFarm() {
      return atFarm;
    },
    showFog(times = 1) {
      thickening = times;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) thickness = times;
      invalidate();
    },
    async showFlats(state) {
      flats.state = state;
      flats.failed = false;
      if (flats.made) flats.made.show(state);
      else if (state) await openFlats();
    },
    async openTideFlood(name) {
      if (floods.has(name)) return floods.get(name);
      const { createFlood } = await import('./flood-water.js');
      const config = await (await fetchRetry(`../data/${name}.json`)).json();
      const layer = await createFlood({
        THREE,
        scene,
        renderer,
        config,
        odn: world.odnMinusSceneY,
        fetchData: async (file) => (await fetchRetry(`../data/${file}`)).arrayBuffer(),
        onWater: setWater,
        onShow: (shown) => (floodLayer = shown),
        cover: floodCover,
      });
      floods.set(name, layer);
      return layer;
    },
    tide: tideControl,
    async runTraffic(on) {
      if (on && !traffic) {
        const { createTraffic } = await import('./traffic.js');
        const made = await createTraffic({
          THREE,
          scene,
          tier,
          raise: settings.near0 ? 0 : 0.11, // as for the track itself, above
          water: () => floodLevel ?? tideControl.snapshot().level,
        });
        if (dead || traffic) return made.dispose();
        traffic = made;
      }
      if (!traffic) return;
      traffic.show(on);
      trafficAt = performance.now();
      trafficSeen = false;
      if (!on) clearTimeout(trafficTimer);
      invalidate();
    },
    get traffic() {
      return traffic;
    },
    stats: () => ({
      tier,
      pixelRatio: Math.round(ratio * 100) / 100,
      canvas: `${renderer.domElement.width}x${renderer.domElement.height}`,
      ...stream.stats(),
      drawnTriangles: renderer.info.render.triangles,
      drawCalls: renderer.info.render.calls,
      programs: renderer.info.programs.length,
      textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries,
    }),
    dispose() {
      dead = true;
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      clearTimeout(shadowTimer);
      clearTimeout(trafficTimer);
      document.removeEventListener('visibilitychange', onVisible);
      traffic?.dispose();
      observer.disconnect();
      tideControl.pause();
      stream.dispose();
      if (corners) corners.dispose();
      if (track) track.dispose();
      for (const y of furnished) y.stock?.dispose();
      flats.made?.dispose();
      workhouse.made?.dispose();
      farm?.dispose();
      bombed?.dispose();
      document.body.classList.remove('is-elsewhere');
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/* ---------- Opening and recovering ---------- */
let recovering = false,
  losses = 0;
async function open() {
  engine = await build();
  engine.stream.look(walker.world(), [Math.sin(state.yaw * rad), -Math.cos(state.yaw * rad)]);
  // Reveal once the light tiles around the reader are up; the rest arrives while they look.
  await new Promise((resolve) => {
    const started = performance.now(),
      timer = setInterval(() => {
        // Never wait for finer tiles further off than this level asks for: they would not come.
        const part = engine.stream.progress(Math.min(260, LEVELS[tier].near1 - 1));
        report('Bringing in the landscape', 0.15 + 0.85 * part);
        if (part >= 1 || performance.now() - started > 45000) {
          clearInterval(timer);
          resolve();
        }
      }, 120);
  });
  document.body.classList.add('is-ready');
  enable(true);
  goods?.restore();
  engine.invalidate();
  // The traffic comes last, so that it holds up nothing the reader is waiting for.
  if (trafficBox.checked) setTimeout(() => showTraffic(trafficBox.checked), 1500);
}
const enable = (on) =>
  document
    .querySelectorAll('#destination,#stories button,#fly,#walk,#flood,[data-move]')
    .forEach((b) => (b.disabled = !on));

async function recover() {
  if (recovering) return;
  recovering = true;
  losses++;
  enable(false);
  document.body.classList.remove('is-ready');
  $('#loading').classList.remove('is-stalled');
  report('Restoring the landscape', 0.05);
  closeFlood();
  flood = null;
  document.querySelector('.flood-panel')?.remove();
  engine?.dispose();
  engine = null;
  // The device took the graphics memory back: ask for less of it this time.
  if (tier === 'full') tier = 'phone';
  else tier = 'light';
  if (walker.mode === 'fly') walker.flyTo(walker.world()); // its ceiling is lower
  try {
    if (losses > 3) throw Error('graphics context lost repeatedly');
    await new Promise((resolve) => setTimeout(resolve, 600));
    await open();
  } catch (error) {
    fail(error);
  }
  recovering = false;
}
function fail(error) {
  console.warn('3D view unavailable:', error.stack || error.message);
  document.body.classList.remove('is-ready');
  stall(
    navigator.onLine === false
      ? 'You seem to be offline. The landscape will open when you reconnect and try again.'
      : 'The 3D view could not open on this device. You can try again, or read the stories on the home page.'
  );
}

/* ---------- Flood: a layer of this world, fetched when first asked for ---------- */
let flood = null,
  floodLoading = false;
async function toggleFlood() {
  if (floodLoading || !engine) return;
  if (flood) return flood.open ? closeFlood() : openFlood();
  floodLoading = true;
  const button = $('#flood');
  button.textContent = 'Loading…';
  try {
    const { floodPanel } = await import('./flood-panel.js');
    const on = engine,
      layer = await on.openTideFlood('tide-flood-1897');
    if (on !== engine) return;
    flood = { api: floodPanel({ layer, travel, render: on.invalidate, close: closeFlood }), open: true };
    openFlood();
  } catch (error) {
    console.warn('Flood layer not loaded:', error);
    document.querySelector('.flood-panel')?.remove();
    document.body.classList.remove('is-flood-view');
    button.title = 'The flood data did not load. Try again.';
  } finally {
    floodLoading = false;
    button.textContent = 'Flood';
  }
}
function openFlood() {
  flood.open = true;
  flood.api.show(true);
  $('#flood').setAttribute('aria-pressed', 'true');
}
function closeFlood() {
  if (!flood?.open) return;
  flood.open = false;
  flood.api.show(false);
  $('#flood').setAttribute('aria-pressed', 'false');
  $('#flood').focus({ preventScroll: true });
}
$('#flood').addEventListener('click', toggleFlood);

/* ---------- Trains and barges, and the slow tide that carries the barges ---------- */
const TIDE_SECONDS = 720, // one tide, low water to low water
  trafficBox = $('#traffic');
trafficBox.checked = params.has('traffic')
  ? params.get('traffic') !== 'off'
  : (memory.get('traffic') ?? (tier !== 'light' && !matchMedia('(prefers-reduced-motion: reduce)').matches));
// The tide moves by itself only while nobody else has hold of it: the reader, a recording, the flood or a story, whose views
// were chosen at low water.
const tideIsFree = () =>
  trafficBox.checked && !ownTide && !document.body.classList.contains('has-goods') && !STORIES[stop]?.tide && !engine?.tide.snapshot().playing;
async function showTraffic(on, why) {
  trafficBox.checked = on;
  if (why) say(why, 9000);
  const mine = engine;
  try {
    await mine?.runTraffic(on);
  } catch (error) {
    console.warn('Traffic not loaded:', error); // the landscape stands without it
    if (mine === engine) trafficBox.checked = false;
  }
  for (const id of ['#see-train', '#see-barge']) $(id).disabled = !(on && engine?.traffic);
}
// The view follows a train or barge the reader has asked to see, until they look or move for themselves.
let watching = null;
function followVehicle(eye) {
  const at = watching.at(),
    own = state.yaw !== watching.yaw || state.pitch !== watching.pitch || eye.some((v, i) => v !== watching.eye[i]);
  if (!at || own || !trafficBox.checked) {
    watching = null;
    return false;
  }
  Object.assign(state, viewPose(eye, at));
  watching.yaw = state.yaw = ((state.yaw % 360) + 360) % 360;
  watching.pitch = state.pitch;
  return true;
}
trafficBox.addEventListener('change', () => {
  memory.set('traffic', trafficBox.checked);
  if (trafficBox.checked) ownTide = false;
  showTraffic(trafficBox.checked);
});
for (const what of ['train', 'barge'])
  $(`#see-${what}`).addEventListener('click', () => {
    if (!engine?.traffic) return;
    const { position, at, fov } = engine.traffic.vantage(what);
    travel({ position, target: at(), fov });
    watching = { at, yaw: state.yaw, pitch: state.pitch, eye: walker.world() };
    foldExplore();
  });

/* ---------- Moving and looking ---------- */
function changed() {
  state.yaw = ((state.yaw % 360) + 360) % 360;
  state.pitch = Math.max(-85, Math.min(75, state.pitch));
  state.fov = Math.max(30, Math.min(90, state.fov));
  engine?.invalidate();
}
let remembered = 0;
function readouts() {
  const flying = walker.mode === 'fly',
    compass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(state.yaw / 45) % 8];
  $('#place').textContent =
    `${flying ? `Flying · ${Math.round(walker.world()[1])} m up` : 'Walking'} · facing ${compass}`;
  for (const [id, on] of [
    ['#fly', flying],
    ['#walk', !flying],
  ])
    $(id).setAttribute('aria-pressed', String(on));
  $('#speed-row').hidden = !flying;
  for (const b of document.querySelectorAll('[data-move=up],[data-move=down]')) b.hidden = !flying;
  const now = performance.now();
  if (now - remembered > 1000) {
    remembered = now;
    memory.set('pose', { ...state, position: walker.world(), feet: walker.feet() });
  }
  if (params.has('stats')) {
    $('#stats').hidden = false;
    $('#stats').textContent = Object.entries(engine?.stats() || {})
      .map(([k, v]) => `${k}: ${v.toLocaleString()}`)
      .join('\n');
  }
}
// A view from above this device's ceiling is taken from nearer in, along the same line of sight.
function underCeiling({ position, target }) {
  const over = position[1] - LEVELS[tier].ceiling;
  if (over <= 0 || !target) return position;
  const part = over / (position[1] - target[1]);
  if (part < 0 || part > 0.85) return position; // a nearly level view: come straight down instead
  return position.map((v, i) => v + (target[i] - v) * part);
}
function travel(view) {
  stopTurning();
  if (view.portrait && host.clientWidth < host.clientHeight) {
    const { eyeFromTarget, fov, target = view.target } = view.portrait;
    view = { ...view, target, position: target.map((v, i) => v + eyeFromTarget[i]), fov };
  }
  walker.flyTo(underCeiling(view));
  Object.assign(state, view.target ? viewPose(walker.world(), view.target) : { pitch: -35, fov: 62 });
  if (view.fov) state.fov = view.fov;
  changed();
}
// A panel covers the lower half of an upright phone: open the view out and lift the place clear of it.
function clearOfPanel() {
  if (host.clientWidth >= 700 || host.clientWidth >= host.clientHeight) return false;
  state.fov = Math.min(84, state.fov * 1.3);
  state.pitch -= state.fov * 0.22;
  changed();
  return true;
}
function goHome() {
  $('#destination').value = '';
  travel(OPENING);
}
$('#home').addEventListener('click', goHome);
const foldExplore = () => {
  if (matchMedia('(max-width: 700px)').matches) $('#explore').open = false;
};
let notice = 0;
function say(text, time = 5000) {
  $('#notice').textContent = text;
  $('#notice').hidden = !text;
  clearTimeout(notice);
  if (text) notice = setTimeout(() => say(''), time);
}
let landing = false;
async function goWalking(x, z, height, pose) {
  if (landing || !engine || engine.atFarm) return;
  stopTurning();
  landing = true;
  letGo();
  $('#walk').textContent = 'Landing…';
  try {
    const landed = await walker.land(x, z, height);
    if (landed) {
      Object.assign(state, { pitch: -2, fov: 62 }, pose);
      foldExplore();
      changed();
    } else if (landed === false) say('No open ground near there to stand on. Fly on a little and try again.');
  } catch (error) {
    console.warn('Walking not available:', error);
    say('The ground here did not load. Try again in a moment.');
  } finally {
    landing = false;
    $('#walk').textContent = 'Walk';
  }
}
// Come down where the reader is looking, if that is close; otherwise straight below.
$('#walk').addEventListener('click', () => {
  if (walker.mode === 'walk') return;
  const [x, y, z] = walker.world(),
    reach = state.pitch < -3 ? Math.min(300, y / Math.tan(-state.pitch * rad)) : 0;
  goWalking(x + Math.sin(state.yaw * rad) * reach, z - Math.cos(state.yaw * rad) * reach, null);
});
$('#fly').addEventListener('click', () => {
  if (walker.mode === 'fly') return;
  const [x, y, z] = walker.world();
  walker.flyTo([x, y + 45, z]);
  state.pitch = Math.min(state.pitch, -18);
  foldExplore();
  changed();
});
$('#destination').addEventListener('change', (e) => {
  if (e.target.value === 'sewer-bridge') return goWalking(0, 0, world.sewer.height, BRIDGE);
  const view = views.get(e.target.value);
  if (!view) return;
  travel(view);
  foldExplore();
  const tale = little?.find(view.id.replace('little-', ''));
  if (tale && view.id.startsWith('little-')) {
    clearOfPanel();
    return openCard(tale, false);
  }
  // The list reaches the same cards as the names do, for readers using a keyboard or a screen reader.
  const name = labels?.find(view.id.replace('factory-', ''));
  if (name && named.checked)
    openCard(name, false); // the list keeps the keyboard
  else closeCard();
});

/* ---------- Names over the landscape ---------- */
const named = $('#show-names');
try {
  named.checked = localStorage.getItem('world-names') !== 'no';
} catch {}
if (params.has('names')) named.checked = params.get('names') !== 'off';
named.addEventListener('change', () => {
  try {
    localStorage.setItem('world-names', named.checked ? 'yes' : 'no');
  } catch {}
  labels?.show(named.checked);
  if (!named.checked) closeCard();
  engine?.invalidate();
});
// The story markers have their own switch. (A page kept from before it has none, and shows them.)
const storied = $('#show-stories') || { checked: true, addEventListener() {} };
try {
  storied.checked = localStorage.getItem('world-stories') !== 'no';
} catch {}
if (params.has('stories')) storied.checked = params.get('stories') !== 'off';
storied.addEventListener('change', () => {
  try {
    localStorage.setItem('world-stories', storied.checked ? 'yes' : 'no');
  } catch {}
  starts?.show(storied.checked);
  little?.show(storied.checked);
  if (!storied.checked && reading?.little) closeCard();
  engine?.invalidate();
});
// Press a name to read about it.
let cards = null,
  records = {},
  reading = null;
const KINDS = { works: 'Works', place: 'Landmark', street: 'Street', water: 'River' };
function openCard(item, focus = true) {
  if (item.little) count(`little-${item.little.id}`, `Little story: ${item.little.title}`);
  const card = item.little || cards?.cards[item.id] || {
      text: [
        'The Ordnance Survey named this works on its plan of the 1890s. We have not yet found out who ran it, or who worked here.',
      ],
      sources: ['os'],
    },
    make = (tag, props) => Object.assign(document.createElement(tag), props),
    n = STORIES.findIndex((s) => s.id === card.stop);
  if (item.kind === 'goods') return goods?.press(item.id);
  if (!cards) return;
  starts?.close();
  reading = item;
  labels.choose(item);
  if (document.body.clientWidth < 700) $('#explore').open = false;
  $('#card-kind').textContent = item.little
    ? `A little story · ${card.when}`
    : item.text.includes('Railway')
    ? 'Railway'
    : item.text.endsWith('Cut')
      ? 'Canal'
      : /(Dock|Basin)$/.test(item.text)
        ? 'Dock'
        : KINDS[item.kind];
  $('#card-title').textContent = item.text;
  $('#card-words').replaceChildren(...card.text.map((textContent) => make('p', { textContent })));
  if (card.picture) {
    const { file, alt, caption } = card.picture,
      figure = make('figure', {});
    figure.append(
      make('img', { src: `../goods/little/${file}`, alt, width: 800, height: 400 }),
      make('figcaption', { textContent: caption })
    );
    $('#card-words').prepend(figure);
  }
  // Our own maps page opens at this very place: above the library's sheet where one is cited, otherwise last.
  const cited = card.sources.map((s) => (Array.isArray(s) ? s : cards.sources[s])),
    sheet = cited.findIndex(([, href]) => href?.startsWith('https://maps.nls.uk/view/')),
    spot = item.little ? '' : item.kind !== 'street' ? `place=${item.id}` : sheet >= 0 && card.more && `street=${card.more}`;
  if (spot && !cited.some(([, href]) => href?.startsWith('../maps/')))
    cited.splice(sheet < 0 ? cited.length : sheet, 0, [
      `This place on ${card.sources.includes('os') ? 'the 1893 plan, on ' : ''}our Maps page`,
      // The five-foot plan stops short of Beckton; the six-inch map goes on.
      `../maps/?${spot}${item.at.x > 5400 ? '#///on:six-inch-2nd' : ''}`,
    ]);
  $('#card-sources').replaceChildren(
    ...cited.map(([textContent, href]) => {
      const li = make('li', {});
      li.append(href ? make('a', { textContent, href, target: '_blank', rel: 'noopener' }) : textContent);
      return li;
    })
  );
  // Directories, newspapers and notices that name the firm: records.json, from scripts/build_factory_records.py.
  const found = (!item.little && records[item.id]) || [];
  $('#card-records').hidden = !found.length;
  $('#card-records ul').replaceChildren(
    ...found.map(([textContent, href]) => {
      const li = make('li', {});
      li.append(make('a', { textContent, href, target: '_blank', rel: 'noopener' }));
      return li;
    })
  );
  $('#card-tell').href = feedback(item.text);
  for (const d of document.querySelectorAll('#card details')) d.open = false;
  const sound = card.audio,
    player = $('#card-audio');
  player.pause();
  $('#card-sound').hidden = !sound;
  if (sound) {
    player.src = `../audio/${sound.file}`;
    player.setAttribute('aria-label', `Recording about ${item.text}`);
    $('#card-credit').textContent = sound.credit;
    $('#card-transcript').replaceChildren(...sound.transcript.map((textContent) => make('p', { textContent })));
  }
  $('#card-go').hidden = !views.has(`factory-${item.id}`);
  $('#card-stop').hidden = n < 0 || n === stop;
  if (n >= 0) $('#card-stop').textContent = `Tour stop ${n + 1}: ${STORIES[n].name}`;
  $('#card-more').hidden = !card.more;
  if (card.more) $('#card-more').href = `../streets/${card.more}.html`;
  $('#card-goods').hidden = !card.goods || Boolean(goods?.active);
  if (card.goods) $('#card-goods').textContent = card.goods.question;
  $('.card-row').hidden = $('#card-go').hidden && $('#card-stop').hidden && $('#card-goods').hidden && !card.more;
  $('#card').hidden = false;
  longerStory(card);
  document.body.classList.add('is-reading');
  $('.card-text').scrollTop = 0;
  if (focus) $('.card-text').focus({ preventScroll: true });
  engine?.invalidate();
}
// A little story says which longer one it comes from, in one quiet line under its words.
function longerStory({ story, asks }) {
  let line = $('#card-from');
  if (!line) {
    line = Object.assign(document.createElement('p'), { id: 'card-from' });
    $('#card').append(line);
  }
  line.hidden = !story;
  if (!story) return;
  const begin = Object.assign(document.createElement('button'), { type: 'button', textContent: asks });
  begin.addEventListener('click', () => openGoods(story, 0));
  line.replaceChildren('Part of a longer story: ', begin);
}
function closeCard() {
  if (!reading) return;
  const inside = $('#card').contains(document.activeElement);
  $('#card-audio').pause();
  reading = null;
  labels.choose(null);
  $('#card').hidden = true;
  document.body.classList.remove('is-reading');
  if (inside) host.focus({ preventScroll: true });
  engine?.invalidate();
}
$('#card-close').addEventListener('click', closeCard);
$('#card-go').addEventListener('click', () => {
  travel(views.get(`factory-${reading.id}`));
  if (document.body.clientWidth < 700) closeCard();
});
$('#card-stop').addEventListener('click', () => {
  const n = STORIES.findIndex((s) => s.id === cards.cards[reading.id].stop);
  closeCard();
  visitStop(n);
  $('.tour-text').focus();
});
$('#card-goods').addEventListener('click', () => openGoods(cards.cards[reading.id].goods.id));
const controls = () => [
  ...document.querySelectorAll(
    'header, #explore, #tour, #goods, #goods-inset, #card, #start, #notice, .move, .tools, .flood-panel, #loading'
  ),
];
// The landscape works without its names, so a failed download is not worth stopping for.
async function loadNames() {
  try {
    const [list, words] = await Promise.all(
      ['./labels.json', './cards.json'].map(async (f) => (await fetchRetry(f)).json())
    );
    cards = words;
    fetchRetry('./records.json')
      .then(async (r) => (records = await r.json()))
      .catch(() => {});
    // Every street with a page of its own: a name to press, a short card, and the way to the page.
    const streets = await fetchRetry('./streets.json')
      .then((r) => r.json())
      .catch(() => []);
    for (const { id, name, text, at, words: brief, sources, more } of streets) {
      const card = cards.cards[name];
      if (card) {
        card.text = [...card.text, ...brief];
        card.sources = [...card.sources, ...sources];
        card.more = more;
      } else {
        cards.cards[id] = { text: brief, sources, more };
        list.push({ id, text, kind: 'street', at, rank: 3 });
      }
    }
    labels = createLabels({ host, list, horizon: () => LEVELS[tier].horizon, avoid: controls });
    labels.show(named.checked);
    goods?.restore();
    engine?.invalidate();
  } catch (error) {
    console.warn('Names not loaded:', error);
  }
}

// Small dots at street level, each with a story of a few sentences. They come last, and the landscape does without them.
async function loadLittle() {
  try {
    const [{ createLittle }, list] = await Promise.all([
        import('./little.js'),
        fetchRetry('./little.json').then((r) => r.json()),
      ]),
      group = Object.assign(document.createElement('optgroup'), { label: 'Little stories' });
    little = createLittle({ host, list, avoid: controls });
    little.show(storied.checked && params.get('names') !== 'off');
    for (const { id, title, view } of list) {
      views.set(`little-${id}`, { id: `little-${id}`, ...view });
      group.append(new Option(title, `little-${id}`));
    }
    $('#destination').append(group);
    const asked = !goods?.active && little.find(params.get('little'));
    if (asked) {
      travel(asked.view);
      clearOfPanel();
      openCard(asked, false);
    }
    engine?.invalidate();
  } catch (error) {
    console.warn('Little stories not loaded:', error);
  }
}

/* ---------- Where the stories start (starts.js) ---------- */
function markStarts() {
  starts = createStarts({
    host,
    stage: $('.stage'),
    list: $('#stories'),
    avoid: controls,
    travel,
    begin(id, n) {
      foldExplore();
      if (id !== 'tour') return openGoods(id, n);
      visitStop(n);
      $('.tour-text').focus();
    },
    onOpen() {
      closeCard();
      foldExplore();
      engine?.invalidate();
    },
    onClose(inside) {
      if (inside) host.focus({ preventScroll: true });
      engine?.invalidate();
    },
  });
  starts.show(storied.checked && params.get('names') !== 'off');
}

/* ---------- The guided tour ---------- */
let stop = -1;
let turning = 0,
  listening = false; // carries on to the next stop's recording
const audio = $('#tour-audio');
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const stopTurning = () => {
  cancelAnimationFrame(turning);
  turning = 0;
};
// The view follows the recording, until the reader looks or moves for themselves. Pressing play takes it up again.
// Readers whose device asks for less motion start with this switched off, and can switch it on.
const follow = $('#tour-follow');
follow.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  const chosen = localStorage.getItem('tour-follow');
  if (chosen) follow.checked = chosen === 'yes';
} catch {}
// A link can ask for it either way: ?story=boulevard&motion=on
if (params.has('motion')) follow.checked = params.get('motion') !== 'off';
follow.addEventListener('change', () => {
  try {
    localStorage.setItem('tour-follow', follow.checked ? 'yes' : 'no');
  } catch {}
  if (!follow.checked) stopTurning();
  else if (!audio.paused) followAudio();
});
function followAudio() {
  stopTurning();
  const views = STORIES[stop]?.views;
  if (!views?.length || !follow.checked) return;
  const ease = (t) => t * t * (3 - 2 * t),
    from = { yaw: state.yaw, pitch: state.pitch };
  let begun = 0;
  const frame = (time) => {
    begun ||= time;
    const now = audio.currentTime,
      next = views.findIndex(([t]) => t > now),
      [t1, yaw1, pitch1] = views[next < 0 ? views.length - 1 : next],
      [t0, yaw0, pitch0] = views[next < 0 ? views.length - 1 : Math.max(0, next - 1)],
      k = t1 > t0 ? ease((now - t0) / (t1 - t0)) : 1,
      yaw = yaw0 + (yaw1 - yaw0) * k,
      join = ease(Math.min(1, (time - begun) / 3000)), // from wherever the reader was looking
      turn = ((yaw - from.yaw + 540) % 360) - 180;
    const was = [state.yaw, state.pitch];
    state.yaw = from.yaw + turn * join;
    state.pitch = from.pitch + (pitch0 + (pitch1 - pitch0) * k - from.pitch) * join;
    if (Math.abs(state.yaw - was[0]) + Math.abs(state.pitch - was[1]) > 0.002) changed();
    turning = audio.paused ? 0 : requestAnimationFrame(frame);
  };
  turning = requestAnimationFrame(frame);
}
function showAudio() {
  const { audio: sound } = STORIES[stop] || {};
  if (!sound) return;
  $('#tour').classList.toggle('is-playing', !audio.paused);
  $('#tour-listen').textContent = audio.paused ? (audio.currentTime ? 'Resume' : 'Listen') : 'Pause';
  $('#tour-time').textContent = `${clock(audio.currentTime)} / ${clock(sound.seconds)}`;
  $('#tour-seek').value = (100 * audio.currentTime) / sound.seconds;
}
// The tide comes in with the recording, so winding forward moves the water too. A reader who takes hold of the tide
// or opens the flood keeps it.
let ownTide = false;
function tideWithAudio() {
  const story = STORIES[stop];
  if (!story?.tide || ownTide || !engine || document.body.classList.contains('is-flood-view')) return;
  const t = Math.min(1, audio.currentTime / story.audio.seconds),
    [from, to] = story.tide;
  engine.tide.set(from + (to - from) * t * t * (3 - 2 * t));
}
audio.addEventListener('timeupdate', tideWithAudio);
for (const [id, type] of [
  ['#tide-level', 'input'],
  ['#tide-play', 'click'],
])
  $(id).addEventListener(type, () => (ownTide = true));
const play = () => audio.play().catch(() => showAudio()); // the browser may want a press first
$('#tour-listen').addEventListener('click', () => {
  listening = audio.paused;
  if (audio.paused) play();
  else audio.pause();
});
$('#tour-seek').addEventListener('input', (e) => {
  const { audio: sound } = STORIES[stop];
  audio.currentTime = (e.target.value / 100) * sound.seconds;
});
audio.addEventListener('play', followAudio);
// One voice at a time.
audio.addEventListener('play', () => $('#card-audio').pause());
$('#card-audio').addEventListener('play', () => audio.pause());
$('#card-audio').addEventListener('error', () => {
  if ($('#card-audio').getAttribute('src')) say('The recording did not load. The words are under “Read along”.');
});
for (const type of ['play', 'pause', 'timeupdate', 'ended']) audio.addEventListener(type, showAudio);
audio.addEventListener('error', () => {
  if (audio.getAttribute('src')) say('The recording did not load. The words are under “Read along”.');
});
function visitStop(n) {
  stopTurning();
  closeCard();
  audio.pause();
  ownTide = false;
  stop = n;
  const story = STORIES[n];
  if (story) goods?.close();
  if (story) starts?.close();
  if (story) starts?.reached('tour', n, STORIES.length);
  document.body.classList.toggle('is-touring', Boolean(story));
  $('#tour').hidden = !story;
  if (!story) return;
  $('#explore').open = false;
  $('#tour-audio-row').hidden = $('#tour-read').hidden = !story.audio;
  if (story.audio) {
    audio.src = `../audio/${story.audio.file}`;
    $('#tour-seek').value = 0;
    $('#tour-words').replaceChildren(
      ...story.transcript.map((words) => Object.assign(document.createElement('p'), { textContent: words }))
    );
    $('#tour-read').open = false;
  } else audio.removeAttribute('src');
  $('#tour-stop').textContent = `Stop ${n + 1} of ${STORIES.length} · ${story.name}`;
  $('#tour-title').textContent = story.title;
  $('#tour-text').textContent = story.text;
  $('#tour-back').disabled = n === 0;
  $('#tour-next').textContent = n + 1 < STORIES.length ? 'Next stop' : 'Finish the tour';
  $('.tour-text').scrollTop = 0;
  $('#destination').value = '';
  travel(story.pose);
  showAudio();
  if (story.tide) engine?.tide.set(story.tide[0]);
  if (story.audio && listening) play();
}
const stopTour = () => {
  listening = false;
  visitStop(-1);
  welcome();
};
$('#tour-back').addEventListener('click', () => visitStop(Math.max(0, stop - 1)));
$('#tour-next').addEventListener('click', () => {
  if (stop + 1 < STORIES.length) visitStop(stop + 1);
  else {
    stopTour();
    goHome();
  }
});
$('#tour-close').addEventListener('click', stopTour);
$('#help-open').addEventListener('click', () => $('#help').showModal());
$('#help-close').addEventListener('click', () => $('#help').close());
/* ---------- Following a factory's goods (goods.js, fetched when first asked for) ---------- */
let goods = null;
async function openGoods(id, at) {
  try {
    const { createGoods } = await import('./goods.js');
    goods ||= await createGoods({
      stage: $('.stage'),
      labels: () => labels,
      engine: () => engine,
      travel(view) {
        travel(view);
        if (!clearOfPanel()) {
          // Elsewhere it stands on the left: turn a little, so the place is in the middle of what is left.
          const { clientHeight: h } = host;
          state.yaw -= (Math.atan((390 / h) * Math.tan((state.fov * Math.PI) / 360)) * 180) / Math.PI;
        }
        changed();
      },
      onVisit: (story, n, stops) => {
        starts?.reached(story, n, stops);
        count(`story-${story}`, `Story opened: ${story}`);
        if (n === stops - 1) count(`story-${story}-finished`, `Story finished: ${story}`);
      },
      onClose(inside) {
        if (inside) host.focus({ preventScroll: true });
        welcome();
      },
    });
    visitStop(-1);
    starts?.close();
    closeFlood();
    $('#explore').open = false;
    $('#destination').value = '';
    if (!ownTide) engine?.tide.set(0);
    await goods.open(id, at);
    return true;
  } catch (error) {
    console.warn('Goods not loaded:', error);
    say('That story did not load. Try again in a moment.');
    return false;
  }
}
// One line of help, the first time a reader has the controls to themselves.
function welcome() {
  if (memory.get('welcomed')) return;
  memory.set('welcomed', true);
  say('Drag to look around. Hold the arrows to move. The round markers show where stories start.', 9000);
}

const zoom = (by) => {
  state.fov += by;
  changed();
};
$('#zoom-in').addEventListener('click', () => zoom(-8));
$('#zoom-out').addEventListener('click', () => zoom(8));

const held = new Set();
let hurrying = false;
let toldCeiling = false;
let walking = 0,
  lastStep = 0;
function step(distance) {
  const f = Number(held.has('forward')) - Number(held.has('back')),
    r = Number(held.has('right')) - Number(held.has('left')),
    v = Number(held.has('up')) - Number(held.has('down')),
    n = Math.max(1, Math.hypot(f, r)),
    a = state.yaw * rad;
  walker.move(
    ((Math.sin(a) * f + Math.cos(a) * r) * distance) / n,
    ((-Math.cos(a) * f + Math.sin(a) * r) * distance) / n,
    v * distance
  );
  const { ceiling } = LEVELS[tier];
  if (v > 0 && !toldCeiling && ceiling < districtBounds.height[1] && walker.world()[1] >= ceiling) {
    toldCeiling = true;
    say(`${ceiling} metres is as high as you can fly on this device, so the landscape can keep up with you.`);
  }
  changed();
}
function walk(time) {
  walking = 0;
  if (!held.size) return;
  step(
    Math.min((time - lastStep) / 1000, 0.15) *
      (walker.mode === 'fly' ? Number($('#speed').value) : hurrying ? 5.5 : 2.4)
  );
  lastStep = time;
  walking = requestAnimationFrame(walk);
}
function hold(direction) {
  stopTurning();
  if (!engine || held.has(direction) || (walker.mode === 'walk' && ['up', 'down'].includes(direction))) return;
  held.add(direction);
  $(`[data-move="${direction}"]`).dataset.held = 'true';
  if (!walking) {
    lastStep = performance.now();
    walking = requestAnimationFrame(walk);
  }
}
function letGo(direction) {
  for (const d of direction ? [direction] : [...held]) {
    held.delete(d);
    $(`[data-move="${d}"]`).dataset.held = 'false';
  }
}
for (const b of document.querySelectorAll('[data-move]')) {
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    hold(b.dataset.move);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(type, () => letGo(b.dataset.move));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  // Keyboard and screen-reader activation takes one step.
  b.addEventListener('click', (e) => {
    if (e.detail !== 0 || !engine) return;
    held.add(b.dataset.move);
    step(walker.mode === 'fly' ? 15 : 1.5);
    held.delete(b.dataset.move);
  });
}
const keys = { KeyW: 'forward', KeyA: 'left', KeyS: 'back', KeyD: 'right', KeyE: 'up', KeyQ: 'down' };
addEventListener('keydown', (e) => {
  if ($('#help').open || e.target.closest?.('select, input') || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') return starts?.reading ? starts.close() : closeCard();
  hurrying = e.shiftKey;
  if (keys[e.code]) {
    e.preventDefault();
    return hold(keys[e.code]);
  }
  if (e.target !== host) return;
  const act = {
    ArrowLeft: () => (state.yaw -= 5),
    ArrowRight: () => (state.yaw += 5),
    ArrowUp: () => (state.pitch += 4),
    ArrowDown: () => (state.pitch -= 4),
    '+': () => (state.fov -= 5),
    '=': () => (state.fov -= 5),
    '-': () => (state.fov += 5),
    Home: goHome,
    Enter: () => starts?.nearest() && starts.open(starts.nearest()),
  }[e.key];
  if (!act) return;
  stopTurning();
  e.preventDefault();
  act();
  changed();
});
addEventListener('keyup', (e) => {
  hurrying = e.shiftKey;
  if (keys[e.code]) letGo(keys[e.code]);
});
addEventListener('blur', () => letGo());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) letGo();
  else engine?.invalidate();
});

function nameAt(e) {
  const r = host.getBoundingClientRect();
  const spot = [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'mouse' ? 0 : 12];
  return starts?.at(...spot) || little?.at(...spot) || labels?.at(...spot) || null;
}
// One finger or the mouse looks; two fingers zoom.
const fingers = new Map();
let spread = 0,
  tap = null; // a press that has not become a drag
host.addEventListener('pointerdown', (e) => {
  tap = e.button === 0 && !fingers.size ? { x: e.clientX, y: e.clientY, time: e.timeStamp, turning } : null;
  stopTurning();
  if (e.button !== 0) return;
  host.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  spread = 0;
});
host.addEventListener('pointermove', (e) => {
  const from = fingers.get(e.pointerId);
  if (!from) {
    if (e.pointerType !== 'mouse') return;
    const over = nameAt(e);
    labels?.hover(over?.start ? null : over);
    starts?.hover(over?.start ? over : null);
    host.classList.toggle('is-over-name', Boolean(over));
    return;
  }
  // A press that hardly moves is a tap, and does not nudge the view.
  if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < (e.pointerType === 'mouse' ? 4 : 9)) return;
  tap = null;
  const dx = e.clientX - from[0],
    dy = e.clientY - from[1];
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 1) {
    const scale = state.fov / 62;
    state.yaw -= dx * 0.14 * scale;
    state.pitch += dy * 0.12 * scale;
  } else {
    const [a, b] = [...fingers.values()],
      now = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (spread) state.fov *= spread / now;
    spread = now;
  }
  changed();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
  host.addEventListener(type, (e) => {
    const tapped = type === 'pointerup' && tap && e.timeStamp - tap.time < 600 && tap;
    fingers.delete(e.pointerId);
    spread = 0;
    tap = null;
    if (!tapped) return;
    const name = nameAt(e);
    if (name?.start && name !== starts.reading) starts.open(name);
    else if (name && !name.start && name !== reading) openCard(name);
    else {
      closeCard();
      starts?.close();
    }
    if (tapped.turning && !audio.paused) followAudio(); // a tap is not a turn of the head
  });
host.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoom(Math.sign(e.deltaY) * 3);
  },
  { passive: false }
);

/* ---------- Start ---------- */
window.worldReview = {
  state,
  travel: (v) => travel(v),
  goWalking,
  get walker() {
    return walker;
  },
  stats: () => engine?.stats(),
  get flood() {
    return flood?.api;
  },
  get engine() {
    return engine;
  },
  get labels() {
    return labels;
  },
  get starts() {
    return starts;
  },
  get crashed() {
    return crashed;
  },
};
if (matchMedia('(max-width: 700px)').matches) $('#explore').open = false;
// Arriving at a story: hold its own picture until the place itself is ready.
const arriving = STORIES.find((s) => s.id === params.get('story'));
if (arriving) $('#poster').src = `../home/${arriving.arrival || arriving.id}.webp`;
const following = params.get('goods')?.match(/^[a-z-]+$/)?.[0];
if (following) $('#poster').src = `../goods/${following}/arrival.webp`;
try {
  report('Opening the landscape', 0.03);
  world = await (await fetchRetry('./data/world.json')).json();
  walker = createTraveller();
  const list = $('#destination');
  markStarts();
  list.append(
    new Option('Choose a place…', ''),
    new Option('Sewer bridge over the Channelsea (on foot)', 'sewer-bridge')
  );
  for (const view of world.views) {
    if (view.position[1] > 1000 && LEVELS[tier].ceiling < 1000) continue; // the whole region at once: too much for a phone
    views.set(view.id, view);
    list.append(new Option(view.name, view.id));
  }
  // The eastern end by the Thames. Each id is the name's own in labels.json, so its card opens as well.
  for (const [id, name, position, target] of [
    ['north-woolwich', 'North Woolwich', [4420, 70, 3560], [4480, 5, 3250]],
    ['woolwich-free-ferry', 'Woolwich Free Ferry', [4180, 45, 3680], [4310, 4, 3500]],
    ['beckton-gasworks', 'Beckton Gasworks', [6060, 75, 2090], [5700, 5, 1560]],
    ['northern-outfall-works', 'Northern Outfall sewage works', [6420, 70, 1840], [6230, 5, 1460]],
    ['creekmouth', 'Creekmouth', [6640, 60, 1660], [6850, 4, 1390]],
  ]) {
    views.set(id, { id, name, position, target });
    list.append(new Option(name, id));
  }
  // A street page links to its own spot: ?at=eye x,y,z,target x,y,z in scene metres.
  const spot = (params.get('at') || '').split(',').map(Number);
  const place = spot.length === 6 &&
    spot.every(Number.isFinite) && { position: spot.slice(0, 3), target: spot.slice(3), fov: 62 };
  const asked = place || views.get(params.get('view')),
    story = STORIES.findIndex((s) => s.id === params.get('story')),
    pose = crashed && memory.get('pose');
  if (following && (await openGoods(following, params.get('stop'))));
  else if (asked) travel(asked);
  else if (story >= 0) visitStop(story);
  else if (pose) {
    if (pose.position) walker.flyTo(pose.position);
    Object.assign(state, { yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov });
  } else travel(OPENING);
  await open();
  loadNames().then(loadLittle);
  if (story < 0 && !place && !goods?.active && !params.has('little')) welcome();
  if (place && params.get('name')) say(params.get('name').slice(0, 60));
  if (pose?.feet && !asked && story < 0 && !goods?.active)
    await goWalking(pose.feet[0], pose.feet[2], pose.feet[1], { yaw: pose.yaw, pitch: pose.pitch, fov: pose.fov });
} catch (error) {
  fail(error);
}
