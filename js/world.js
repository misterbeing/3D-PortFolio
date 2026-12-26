// Builds the island. Everything is boxes, cylinders and canvas textures, no model files.
//
// Layout, seen from where you start (looking north):
//   middle: reflecting pool
//   north:  the four work projects       west: my games
//   east:   multiplayer and skills       south (behind you): about, school, contact
import * as THREE from 'three';
import { mat, water } from './materials.js';
import { buildRidges, ridgeHeight } from './terrain.js';
import { buildFoliage } from './foliage.js';
import { fire, smoke } from './particles.js';
import { createHolograms } from './hologram.js';

export const RADIUS = 40;
export const SPAWN = { x: 0, z: 16 };
const POOL = { x: 0, z: -1, r: 5 };

export { mat };

function add(parent, geo, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (p, w, h, d, c, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const cyl = (p, rt, rb, h, c, x, y, z, seg = 8) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
const ball = (p, r, c, x, y, z) => add(p, new THREE.SphereGeometry(r, 8, 6), c, x, y, z);
const flat = (color) => new THREE.MeshBasicMaterial({ color });

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.redraw = (next) => { next(g, w, h); t.needsUpdate = true; };
  return t;
}

const lettering = (lines, bg, fg) => (g, W, H) => {
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = H / (lines.length + 0.4);
  lines.forEach((line, i) => {
    let size = step * (i ? 0.8 : 1);
    do { g.font = `${size}px "Patrick Hand", cursive`; size -= 2; } while (g.measureText(line).width > W - 30);
    g.fillText(line, W / 2, step * (i + 0.72));
  });
};

// a flat panel with hand lettering on it
function board(parent, lines, w, h, x, y, z, bg = '#f6f0e2', fg = '#2b2a28') {
  const tex = canvasTexture(512, Math.round(512 * h / w), lettering(lines, bg, fg));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, y, z);
  m.write = (next) => tex.redraw(lettering(next, bg, fg));
  parent.add(m);
  return m;
}

function signpost(parent, lines, x, z, rot = 0, y = 2, w = 2.5) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rot;
  cyl(g, .09, .11, y, 0x7a5636, 0, y / 2, 0);
  box(g, w, 1, .14, 0x8d6841, 0, y, .02);
  board(g, lines, w - .16, .86, 0, y, .1);
  parent.add(g);
  return g;
}

// same "random" island every visit
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function buildWorld(scene, fx, reflections) {
  const colliders = [];   // {x, z, r}
  const spots = [];       // {id, x, z, r, verb, name}
  const animated = [];    // (t, dt) => void
  const keepClear = [];   // rectangles where nothing grows: {x, z, w, d}
  const solid = (x, z, r) => colliders.push({ x, z, r });
  // a point inside a group, in world space, for particles to start from
  const at = (g, x, y, z) => { g.updateMatrixWorld(); return g.localToWorld(new THREE.Vector3(x, y, z)); };
  const group = (x, z, rot = 0, parent = scene) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rot;
    parent.add(g);
    return g;
  };
  // signs: holograms that appear when you come close to `focus`
  const holograms = createHolograms(scene);
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const sign = (lines, w, h, x, y, z, focus, range, beam) => holograms.add(lines, w, h, vec(x, y, z), focus, range, beam);
  // solid circles along a rotated object's local x axis
  const solidRow = (x, z, rot, offsets, r) => offsets.forEach((o) => solid(x + o * Math.cos(rot), z - o * Math.sin(rot), r));

  // ---- ground and water ----
  cyl(scene, RADIUS + 1.2, RADIUS - 1, 2, 0xd9c08a, 0, -1.05, 0, 40).castShadow = false;
  cyl(scene, RADIUS - .6, RADIUS - .4, .2, 0x8faf68, 0, -.1, 0, 40).castShadow = false;
  const sea = add(scene, new THREE.CircleGeometry(400, 48), 0x6fa6b4, 0, -1.3, 0);
  sea.rotation.x = -Math.PI / 2; sea.castShadow = false;
  reflections.mirror(sea, .7);
  scene.add(buildRidges(RADIUS - .5, RADIUS + 19));

  // ---- the pool in the middle ----
  const ripples = water.clone();
  ripples.repeat.set(3, 3);
  const pond = add(scene, new THREE.CircleGeometry(POOL.r, 48), new THREE.MeshStandardMaterial({ color: 0x2f6675, roughness: .08, metalness: .25, normalMap: ripples, normalScale: new THREE.Vector2(.14, .14) }), POOL.x, .05, POOL.z);
  pond.rotation.x = -Math.PI / 2; pond.castShadow = false;
  reflections.mirror(pond, 1);
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * Math.PI * 2;
    box(scene, .62, .32, .5, i % 2 ? 0xa39c8e : 0xcdbb92, POOL.x + Math.cos(a) * (POOL.r + .2), .12, POOL.z + Math.sin(a) * (POOL.r + .2)).rotation.y = -a + Math.PI / 2;
  }
  solid(POOL.x, POOL.z, POOL.r + .45);
  // a giant headset on a plinth, with a little fountain
  const plinth = group(POOL.x, POOL.z - .6);
  cyl(plinth, .9, 1.15, .7, 0x8a8178, 0, .35, 0, 10);
  cyl(plinth, .14, .18, .4, 0x4a5058, 0, .85, 0);
  const visor = group(0, 0, 0, plinth);
  box(visor, 1.9, .85, .7, 0xf6f0e2, 0, 0, 0);
  box(visor, 1.65, .6, .06, 0x2f3033, 0, 0, .37);
  box(visor, 1.3, .12, .04, flat(0x6fd0e8), 0, 0, .41);
  [-1.02, 1.02].forEach((x) => box(visor, .14, .28, .9, 0x2f3033, x, 0, -.3));
  visor.scale.setScalar(.75);
  animated.push((t) => { visor.position.y = 1.25 + Math.sin(t * 1.3) * .06; visor.rotation.y = Math.sin(t * .4) * .5; });
  [-3, 3].forEach((x) => {
    const jet = { x: POOL.x + x, y: .1, z: POOL.z + .4 };
    fx.stream(45, () => ({ at: jet, vy: 3.6, jitter: .55, gravity: 6.5, life: 1, size: .13, endSize: .07, colour: 0xeafaff, opacity: .8 }));
  });
  // the headline numbers, projected around the far side of the pool as you get close
  [['50+', 'Unity apps'], ['10,000+', 'users at once'], ['25–40%', 'better fps'], ['~30%', 'shorter loads']].forEach((lines, i) => {
    const x = (i - 1.5) * 3.1;
    sign(lines, 2.2, 1.1, x, 2.5, POOL.z - 6.6 + x * x * .05, POOL, 11);
  });

  // ---- paths from the pool out to each place ----
  const paths = [];
  const path = (x2, z2) => {
    const a = Math.atan2(z2 - POOL.z, x2 - POOL.x);
    const x1 = POOL.x + Math.cos(a) * (POOL.r + 1), z1 = POOL.z + Math.sin(a) * (POOL.r + 1);
    paths.push([x1, z1, x2, z2]);
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (let d = 0; d < len; d += .95) {
      const k = d / len;
      const s = box(scene, .75 + rand() * .25, .06, .6 + rand() * .2, 0xcdbb92,
        x1 + (x2 - x1) * k + (rand() - .5) * .25, .01, z1 + (z2 - z1) * k + (rand() - .5) * .25);
      s.rotation.y = Math.atan2(x2 - x1, z2 - z1) + (rand() - .5) * .5;
      s.castShadow = false;
    }
  };
  [[-21.5, -9], [-8.5, -21.5], [8.5, -21.5], [21.5, -9], [-21, 10], [19, 10], [26, 8], [0, 14], [-18, 26], [-7, 32], [11, 30]].forEach(([x, z]) => path(x, z));

  sign(['walk up to things', 'work ahead ↑   ← games'], 3.6, 1.2, -3.4, 2.4, 13, SPAWN, 5.5);

  // ---- arcade cabinets ----
  const loader = new THREE.TextureLoader();
  sign(['my games'], 3.2, .9, -23, 5.2, 6, { x: -23, z: 8 }, 10, false);
  [['knight', -29, 8.4, 0x6e7f8d], ['asteroid', -23, 6.5, 0x3f4568], ['ball', -17, 4.6, 0xb5533f]].forEach(([id, x, z, color]) => {
    const rot = .28;
    const g = group(x, z, rot);
    box(g, 2.3, 1.5, 1.5, color, 0, .75, 0);
    box(g, 2.3, 2, .9, color, 0, 2.4, -.3);
    box(g, 2.5, .7, 1.35, color, 0, 3.7, -.1);
    box(g, 2.3, .15, .8, 0x2b2a28, 0, 1.55, .45).rotation.x = .18;
    cyl(g, .05, .05, .35, 0x222222, -.5, 1.8, .5);
    ball(g, .13, 0xd8433a, -.5, 2, .5);
    [0.2, .55].forEach((bx, i) => cyl(g, .12, .12, .1, i ? 0x4f86c6 : 0xe0b23c, bx, 1.68, .52));
    box(g, 2.1, 1.45, .05, 0x1c1c1f, 0, 2.55, .17);
    const art = document.querySelector(`#${id} img`), name = document.querySelector(`#${id} h3`).textContent;
    const tex = loader.load(art.getAttribute('src'));
    tex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.3), new THREE.MeshBasicMaterial({ map: tex }));
    screen.position.set(0, 2.55, .21);
    g.add(screen);
    board(g, [name], 2.3, .5, 0, 3.7, .59);
    solid(x, z, 1.4);
    spots.push({ id, x: x + Math.sin(rot) * 1.9, z: z + Math.cos(rot) * 1.9, r: 1.7, name, verb: 'play' });
  });

  // ---- multiplayer: two terminals wired together, packets going back and forth ----
  {
    const rot = -.3;
    const g = group(19, 7, rot);
    const lights = [];
    [-1.6, 1.6].forEach((x) => {
      box(g, 1, 2, .9, 0x4a5058, x, 1, 0);
      for (let i = 0; i < 4; i++) lights.push(box(g, .12, .08, .05, flat(0x8fe388), x - .25, .6 + i * .35, .47));
    });
    box(g, 2.2, .07, .07, 0x2b2a28, 0, 1.2, 0);
    const packets = [0xd8433a, 0x4f86c6].map((c) => box(g, .25, .25, .25, c, 0, 1.2, 0));
    sign(['FishNet rooms and lobby', 'join by ID · own scene per room'], 3.4, 1.15, 19, 3.4, 7, { x: 19, z: 8 }, 7, false);
    animated.push((t) => {
      packets.forEach((p, i) => { p.position.x = Math.sin(t * 1.8 + i * Math.PI) * 1; p.rotation.y = t * 3; });
      lights.forEach((l, i) => { l.visible = Math.sin(t * 5 + i * 2.3) > -.4; });
    });
    solidRow(19, 7, rot, [-1.6, 0, 1.6], .75);
    spots.push({ id: 'multiplayer', x: 18.4, z: 9.3, r: 1.9, name: 'the lobby framework', verb: 'check' });
  }

  // ---- skills: chalkboard ----
  {
    const rot = -.45;
    const g = group(28, 4, rot);
    box(g, 4.3, 2.9, .2, 0x8d6841, 0, 2.2, 0);
    board(g, ['things I use', 'C#  ·  Unity  ·  FishNet', 'WebRTC  ·  Addressables', 'cloud anchors  ·  XR', 'Profiler  ·  Git'], 4, 2.6, 0, 2.2, .12, '#2f4a3f', '#eef3e8');
    [-1.8, 1.8].forEach((x) => box(g, .2, 1, .2, 0x6f4e31, x, .4, 0));
    solidRow(28, 4, rot, [-1.5, 0, 1.5], .8);
    spots.push({ id: 'skills', x: 26.9, z: 6.4, r: 2, name: 'the chalkboard', verb: 'read' });
  }

  // ---- about: a little house (behind the start) ----
  {
    const g = group(-21, 23, .35);
    box(g, 4.4, 2.6, 3.4, 0xe8dcc0, 0, 1.3, 0);
    const roof = cyl(g, 0, 3.6, 1.9, 0xb5533f, 0, 3.5, 0, 4);
    roof.rotation.y = Math.PI / 4; roof.scale.z = .82;
    box(g, .9, 1.6, .12, 0x6f4e31, -.9, .8, 1.72);
    box(g, 1.1, .9, .1, 0x9cc9d6, 1, 1.5, 1.72);
    box(g, .1, .9, .14, 0x6f4e31, 1, 1.5, 1.73);
    box(g, .5, 1.2, .5, 0x8a8178, 1.3, 3.6, -.6);
    smoke(fx, at(g, 1.3, 4.3, -.6), 6, .35);
    sign(['about me'], 2.2, .8, -18.2, 3, 24.6, { x: -20, z: 25 }, 8);
    solidRow(-21, 23, .35, [-1.4, 0, 1.4], 1.9);
    spots.push({ id: 'about', x: -19.9, z: 26, r: 2, name: 'about me', verb: 'knock' });
  }

  // ---- school: stack of books ----
  {
    const g = group(-7.5, 30, .2);
    [0x4f6d8f, 0xb5533f, 0x5f8260, 0xc99a3f].forEach((c, i) => {
      const b = new THREE.Group();
      box(b, 2.6 - i * .2, .5, 1.8, c, 0, 0, 0);
      box(b, 2.5 - i * .2, .34, 1.82, 0xf2ead6, .12, 0, 0);
      b.position.y = .26 + i * .52; b.rotation.y = (rand() - .5) * .5;
      g.add(b);
    });
    box(g, 1.3, .12, 1.3, 0x2b2a28, 0, 2.55, 0).rotation.y = .5;
    cyl(g, .4, .45, .35, 0x2b2a28, 0, 2.35, 0);
    sign(['school', 'BCA → MCA'], 2.4, 1.1, -7.5, 4.1, 30, { x: -7, z: 32 }, 7, false);
    solid(-7.5, 30, 1.6);
    spots.push({ id: 'school', x: -7, z: 32.4, r: 1.9, name: 'school days', verb: 'flip through' });
  }

  // ---- contact: mailbox ----
  {
    const g = group(11, 29, -.2);
    box(g, .18, 1.2, .18, 0x6f4e31, 0, .6, 0);
    box(g, .8, .6, 1.2, 0xc4553d, 0, 1.45, 0);
    const top = cyl(g, .4, .4, 1.2, 0xc4553d, 0, 1.75, 0, 10);
    top.rotation.x = Math.PI / 2;
    const flag = box(g, .08, .7, .12, 0xe0b23c, .46, 1.9, -.2);
    animated.push((t) => { flag.rotation.x = Math.sin(t * 2) * .12; });
    sign(['say hello'], 2.2, .8, 11, 3.2, 29, { x: 11, z: 31 }, 7, false);
    solid(11, 29, .7);
    spots.push({ id: 'contact', x: 10.8, z: 30.8, r: 1.8, name: 'the mailbox', verb: 'open' });
  }

  // ---- day job: tent and campfire in front of the projects ----
  {
    const g = group(0, -17);
    const tent = cyl(g, 0, 2.6, 2.4, 0x7d8456, 0, 1.2, -.6, 4);
    tent.rotation.y = Math.PI / 4;
    fire(fx, at(g, 2.6, .2, 1), .45);
    smoke(fx, at(g, 2.6, 1.3, 1), 3, .3);
    for (let i = 0; i < 6; i++) add(g, new THREE.DodecahedronGeometry(.18), 0x8a8178, 2.6 + Math.cos(i) * .55, .1, 1.05 + Math.sin(i) * .55);
    sign(['day job', 'XR @ Simulanis'], 2.6, 1.1, 0, 3.7, -16, { x: 0, z: -14 }, 7, false);
    solid(0, -17.5, 2); solid(2.6, -16, .7);
    spots.push({ id: 'work', x: 0, z: -13.9, r: 1.8, name: 'work stuff', verb: 'look at' });
  }

  // ---------- work projects ----------
  const headset = (parent, x, y, z) => {
    box(parent, .46, .2, .18, 0x2f3033, x, y, z);
    box(parent, .34, .1, .03, 0x6fd0e8, x, y, z + .1);
  };
  const person = (parent, x, z, shirt, rot = 0) => {
    const p = group(x, z, rot, parent);
    p.position.y = .2;
    [-.13, .13].forEach((k) => box(p, .16, .42, .18, 0x3d4a63, k, .21, 0));
    box(p, .48, .5, .3, shirt, 0, .67, 0);
    box(p, .38, .36, .34, 0xc58c62, 0, 1.11, 0);
    box(p, .42, .12, .38, 0x231b17, 0, 1.33, 0);
    headset(p, 0, 1.15, .2);
    return p;
  };
  const stage = (id, x, z, label, color) => {
    const g = group(x, z);
    box(g, 8.4, .2, 5.2, color, 0, .1, 0);
    sign([label], 3.4, .85, x, 4.4, z - 1.8, { x, z }, 9.5, false);
    [-2.8, 0, 2.8].forEach((k) => solid(x + k, z - .2, 1.65));
    keepClear.push({ x, z, w: 8.4, d: 5.2 });
    spots.push({ id, x, z: z + 3.6, r: 2.1, name: label, verb: 'see' });
    return g;
  };

  // fire simulator: place things in edit mode, then raise the alarm and beat the timer
  {
    const g = stage('p-fire', -24, -12, 'fire simulator', 0x8a8178);
    box(g, 1.3, .9, 1, 0x6f4e31, 1.4, .65, -.2);
    fire(fx, at(g, 1.4, 1.15, -.15), .95);
    smoke(fx, at(g, 1.4, 2.3, -.15), 7, .45);
    const nozzle = at(g, -1.25, 1.05, .6);
    fx.stream(90, (t) => ({ at: nozzle, spread: .08, vx: 3.3 + Math.sin(t * 3) * .5, vy: 1.5, vz: -1.05 + Math.sin(t * 2.1) * .5, jitter: .5, gravity: 4, drag: .6, life: .75, size: .12, endSize: .5, colour: 0xffffff, fadeTo: 0xdfe6ee, opacity: .85 }));
    person(g, -1.7, .6, 0xc4553d, Math.PI / 2);
    person(g, -1, -.9, 0xe0b23c, 1.2);
    box(g, .22, .5, .22, 0xc4332d, -1.35, .9, .6);
    // alarm
    cyl(g, .07, .07, 1.3, 0x4a5058, -3.5, .85, -1);
    box(g, .5, .6, .24, 0xc4332d, -3.5, 1.6, -1);
    const lamp = ball(g, .17, flat(0xff5a3c), -3.5, 2.05, -1);
    // exit
    [2.95, 3.85].forEach((x) => box(g, .12, 1.9, .16, 0xf6f0e2, x, 1.15, -1.6));
    box(g, 1.02, .12, .16, 0xf6f0e2, 3.4, 2.1, -1.6);
    box(g, .78, 1.82, .06, 0x3f7d55, 3.4, 1.11, -1.6);
    board(g, ['EXIT'], .9, .36, 3.4, 2.42, -1.52, '#2f7d4a', '#ffffff');
    // a cloud anchor over everything that was placed
    const pins = [[1.4, 3.2, -.2], [-3.5, 2.75, -1], [3.4, 3.1, -1.6]].map(([x, y, z]) => {
      const pin = cyl(g, .24, 0, .46, 0x4f86c6, x, y, z, 4);
      pin.userData.y = y;
      return pin;
    });
    sign(['cloud anchors'], 1.7, .45, -27, 1, -9.6, { x: -24, z: -12 }, 8, false);
    const timer = sign(['0:45'], 1.3, .7, -21, 1.1, -9.6, { x: -24, z: -12 }, 8, false);
    let shown = 45;
    animated.push((t) => {
      lamp.visible = (t * 2.5) % 1 < .6;
      pins.forEach((p, i) => { p.rotation.y = t * 2; p.position.y = p.userData.y + Math.sin(t * 3 + i * 2) * .1; });
      const left = 45 - Math.floor(t % 46);
      if (left !== shown) { shown = left; timer.write([`0:${String(left).padStart(2, '0')}`]); }
    });
  }

  // helmet: tank cameras feeding two floating screens, switched by voice
  {
    const g = stage('p-helmet', -9.5, -26, 'military helmet', 0x9a8c66);
    // tank
    [-.62, .62].forEach((z) => {
      box(g, 2.3, .42, .36, 0x2f3033, -2.4, .42, z - .4);
      for (let i = 0; i < 4; i++) cyl(g, .19, .19, .4, 0x4a5058, -3.3 + i * .6, .42, z - .4).rotation.x = Math.PI / 2;
    });
    box(g, 2.1, .46, 1.2, 0x66703f, -2.4, .8, -.4);
    box(g, 1.05, .4, .9, 0x545d34, -2.55, 1.22, -.4);
    cyl(g, .09, .09, 1.4, 0x545d34, -1.4, 1.22, -.4).rotation.z = Math.PI / 2;
    box(g, .24, .2, .24, 0x2f3033, -2.55, 1.52, -.15);
    ball(g, .07, flat(0x6fd0e8), -2.55, 1.52, 0);
    // the wearer's helmet
    cyl(g, .1, .16, 1, 0x4a5058, -.1, .7, 1.3);
    add(g, new THREE.SphereGeometry(.55, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x66703f, -.1, 1.25, 1.3);
    cyl(g, .62, .62, .08, 0x545d34, -.1, 1.23, 1.3, 10);
    box(g, .8, .2, .1, 0x2f3033, -.1, 1.2, 1.85);
    const feed = (label, sky) => canvasTexture(256, 176, (c, W, H) => {
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      c.fillStyle = '#7f9a5a'; c.fillRect(0, H * .6, W, H * .4);
      c.fillStyle = '#4f6b3c';
      [[30, 70], [80, 45], [190, 80], [225, 50]].forEach(([x, h]) => { c.beginPath(); c.moveTo(x - 18, H * .65); c.lineTo(x, H * .65 - h); c.lineTo(x + 18, H * .65); c.fill(); });
      c.strokeStyle = '#eef3e8'; c.lineWidth = 2; c.strokeRect(W / 2 - 22, H / 2 - 22, 44, 44);
      c.fillStyle = '#10211a'; c.fillRect(0, 0, W, 30);
      c.fillStyle = '#8fe388'; c.font = '22px "Patrick Hand", cursive'; c.fillText(label, 10, 22);
    });
    const screens = [['CAM 1 · front', '#a9cdd6', 1.15, .25], ['CAM 2 · rear', '#d9c7a0', 3.05, -.25]].map(([label, sky, x, turn]) => {
      const v = group(x, -.1, turn, g);
      v.position.y = 2;
      const frame = box(v, 1.8, 1.3, .06, flat(0x4a5058), 0, 0, 0);
      const picture = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 1.16), new THREE.MeshBasicMaterial({ map: feed(label, sky) }));
      picture.position.z = .04;
      v.add(picture);
      return { v, frame };
    });
    const voice = sign(['“show rear camera”'], 2.5, .6, -7.9, .9, -23.6, { x: -9.5, z: -26 }, 8, false);
    const bits = Array.from({ length: 6 }, () => box(g, .13, .13, .13, flat(0x6fd0e8)));
    let view = 0;
    animated.push((t) => {
      const now = Math.floor(t / 2.5) % 2;
      if (now !== view) { view = now; voice.write([view ? '“show front camera”' : '“show rear camera”']); }
      screens.forEach(({ v, frame }, i) => {
        const on = i === view;
        v.position.y = 2 + Math.sin(t * 1.6 + i * 2) * .07;
        v.scale.setScalar(on ? 1.08 : .92);
        frame.material.color.set(on ? 0x6fd0e8 : 0x4a5058);
      });
      const to = view ? 3.05 : 1.15;
      bits.forEach((b, i) => { const k = (t * .7 + i / 6) % 1; b.position.set(-2.5 + k * (to + 2.5), 1.6 + Math.sin(k * Math.PI) * 1.4 + k * .3, -.15); b.rotation.set(t * 3, t * 2, 0); });
    });
  }

  // metaverse: a huge world (city and plant), teleport pads, chat, 10,000+ people
  {
    const g = stage('p-meta', 9.5, -26, 'metaverse app', 0x7b7396);
    // city on the left
    [[-3.7, 1.5], [-3, 2.3], [-2.3, 1.1], [-1.6, 1.8]].forEach(([x, h]) => {
      box(g, .6, h, .6, h > 1.7 ? 0x6f8796 : 0xe8dcc0, x, .2 + h / 2, -1.6);
      for (let y = .5; y < h; y += .4) box(g, .4, .14, .03, flat(0xffe6a0), x, y, -1.28);
    });
    // plant on the right
    [2.2, 3].forEach((x) => { cyl(g, .36, .36, 1.3, 0xa39c8e, x, .85, -1.6, 10); ball(g, .36, 0xa39c8e, x, 1.5, -1.6); });
    box(g, 1.2, .1, .1, 0x4a5058, 2.6, 1.1, -1.2);
    cyl(g, .16, .22, 2.2, 0xc4553d, 3.8, 1.3, -1.6);
    smoke(fx, at(g, 3.8, 2.5, -1.6), 4, .28);
    // two teleport pads and someone hopping between them
    const pads = [[-2.6, .7], [2.6, .7]].map(([x, z]) => {
      cyl(g, .62, .7, .12, 0x2f3033, x, .26, z, 16);
      const ring = add(g, new THREE.TorusGeometry(.55, .05, 6, 24), flat(0x6fd0e8), x, .36, z);
      ring.rotation.x = Math.PI / 2;
      return { x, z, world: at(g, x, .5, z) };
    });
    const traveller = person(g, pads[0].x, pads[0].z, 0x4f86c6);
    let pad = 0;
    animated.push((t) => {
      const now = Math.floor(t / 2.2) % 2;
      if (now === pad) return;
      pad = now;
      traveller.position.set(pads[pad].x, .3, pads[pad].z);
      pads.forEach((p) => fx.burst(28, () => ({ at: p.world, spread: .7, vy: 2.4, jitter: .5, drag: 1, life: .8, size: .16, endSize: .04, colour: 0x8fe8f4, glow: true })));
    });
    const crowd = [[-.8, .3, 0xc4553d, .5], [0, -.6, 0xe0b23c, 0], [.8, .3, 0x5f8260, -.5], [-.3, 1.2, 0xb9a1e8, .2], [.6, -.9, 0xee7b5a, -.2]].map(([x, z, c, r]) => {
      const p = person(g, x, z, c, r);
      p.scale.setScalar(.85);
      return p;
    });
    const bubbles = [['hi!', -.8, .3], ['follow me', .1, -.6], ['wow', .9, .3]].map(([text, x, z]) => sign([text], 1, .45, 9.5 + x, 2.05, -26 + z, { x: 9.5, z: -26 }, 8, false));
    animated.push((t) => {
      crowd.forEach((p, i) => { p.position.y = .2 + Math.max(0, Math.sin(t * 2.5 + i * 1.7)) * .22; });
      bubbles.forEach((b, i) => { b.on = Math.floor(t * .8 + i * 1.3) % 3 === 0; });
    });
    sign(['10,000+ users at once'], 3, .7, 9.5, 1, -23.2, { x: 9.5, z: -26 }, 8, false);
  }

  // training: welding, chemical handling, and a score at the end
  {
    const g = stage('p-train', 24, -12, 'VR training', 0x6f8796);
    person(g, -3.2, .6, 0x4f86c6, 1.3);
    box(g, 1.1, .5, .8, 0x4a5058, -1.9, .45, .8);
    [-2.1, -1.7].forEach((x) => box(g, .36, .06, .55, 0x8a8178, x, .74, .8));
    box(g, .07, .42, .07, 0x2b2a28, -2.08, 1, .8).rotation.z = .7;
    const weld = at(g, -1.9, .8, .8);
    const arc = ball(g, .08, flat(0xdff6ff), -1.9, .8, .8);
    const welding = (t) => (t % 3.2) < 2.2;   // short pauses, like real tacking
    fx.stream(110, (t) => welding(t) && { at: weld, vy: 1.8, jitter: 3.4, gravity: 9, floor: .22, life: .7, size: .08, endSize: .03, colour: 0xfff3b0, fadeTo: 0xff6a1a, glow: true });
    fx.stream(30, (t) => welding(t) && { at: weld, spread: .05, life: .1, size: .7, colour: 0x9fd8ff, opacity: .8, glow: true });
    // chemical bench
    person(g, .2, -.4, 0xf6f0e2, .7);
    box(g, 2, .12, .9, 0xf6f0e2, 1.4, .95, .5);
    [.55, 2.25].forEach((x) => box(g, .12, .8, .7, 0x4a5058, x, .55, .5));
    [[.8, 0x5fbf63], [1.4, 0xb9a1e8], [2, 0xe0b23c]].forEach(([x, c]) => {
      cyl(g, .09, .24, .36, c, x, 1.19, .5);
      cyl(g, .08, .08, .26, 0x9cc9d6, x, 1.48, .5);
      const mouth = at(g, x, 1.65, .5);
      fx.stream(7, () => ({ at: mouth, spread: .06, vy: .8, jitter: .2, life: 1.1, size: .1, endSize: .24, colour: c, opacity: .7 }));
    });
    sign(['chemical handling'], 2, .5, 25.4, .9, -9.6, { x: 24, z: -12 }, 8, false);
    sign(['welding'], 1.3, .5, 22.1, .9, -9.6, { x: 24, z: -12 }, 8, false);
    const score = sign(['score 0'], 1.8, .8, 27, 2.5, -13.4, { x: 24, z: -12 }, 8, false);
    let value = -1;
    animated.push((t) => {
      arc.visible = welding(t);
      const next = Math.min(96, Math.floor((t % 7) * 24));
      if (next !== value) { value = next; score.write([`score ${value}`]); }
    });
    sign(['Quest 2 · 3 · 3S · Vive'], 2.8, .55, 24, 3.3, -13.6, { x: 24, z: -12 }, 8, false);
  }

  // ---------- scenery ----------
  const paved = (x, z, margin) => paths.some(([x1, z1, x2, z2]) => {
    const dx = x2 - x1, dz = z2 - z1;
    const k = THREE.MathUtils.clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1);
    return Math.hypot(x - x1 - dx * k, z - z1 - dz * k) < .65 + margin;
  });
  // is this spot clear of paths, buildings and platforms?
  const free = (x, z, margin) =>
    colliders.every((c) => Math.hypot(x - c.x, z - c.z) > c.r + margin) &&
    !paved(x, z, margin) &&
    !keepClear.some((r) => Math.abs(x - r.x) < r.w / 2 + margin && Math.abs(z - r.z) < r.d / 2 + margin);

  // a ring of trees near the shore
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2 + rand() * .12, d = 35 + rand() * 3.5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (!free(x, z, 1.4)) continue;
    const g = group(x, z, rand() * 6);
    const s = .8 + rand() * .5;
    g.scale.setScalar(s);
    cyl(g, .18, .28, 1.4, 0x7a5636, 0, .7, 0, 6);
    if (i % 3) {
      cyl(g, 0, 1.3, 1.8, 0x55804f, 0, 2.1, 0, 7);
      cyl(g, 0, 1, 1.5, 0x66925a, 0, 2.9, 0, 7);
    } else {
      add(g, new THREE.IcosahedronGeometry(1.25, 0), 0x7fa152, 0, 2.3, 0);
    }
    solid(x, z, .5 * s);
  }
  for (let i = 0; i < 22; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (RADIUS - 1.5);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (free(x, z, .3)) add(scene, new THREE.DodecahedronGeometry(.15 + rand() * .3), 0xa39c8e, x, .08, z).rotation.set(rand(), rand(), 0);
  }
  animated.push(buildFoliage(scene, { radius: RADIUS, free, hillHeight: (x, z) => ridgeHeight(x, z, RADIUS - .5, RADIUS + 19) }));

  // water movement
  animated.push((t) => { water.offset.set(t * .06, t * .035); ripples.offset.set(t * .035, t * .02); });

  // clouds
  for (let i = 0; i < 6; i++) {
    const g = group(0, 0);
    for (let j = 0; j < 3; j++) add(g, new THREE.IcosahedronGeometry(1.4 - j * .25, 0), 0xf7f4ec, j * 1.5, j % 2 * .4, rand()).castShadow = false;
    const off = rand() * 90, z = -44 - rand() * 20, y = 10 + rand() * 8;
    animated.push((t) => g.position.set(((t * .35 + off) % 90) - 45, y, z));
  }

  return { colliders, spots, animated, holograms };
}

export function makePlayer(scene) {
  // smooth materials here, so the face reads as round rather than faceted
  const soft = (color, roughness = .75) => new THREE.MeshStandardMaterial({ color, roughness });
  const skin = soft(0xc58c62), hair = soft(0x231b17, .9), shirt = soft(0x3f6f8f, .85), frame = soft(0x17171a, .3);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const capsule = (p, r, len, m, x, y, z) => add(p, new THREE.CapsuleGeometry(r, len, 6, 14), m, x, y, z);
  const orb = (p, r, m, x, y, z, sx = 1, sy = 1, sz = 1) => {
    const o = add(p, new THREE.SphereGeometry(r, 24, 18), m, x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };

  const legs = [-.17, .17].map((x) => {
    const hip = new THREE.Group();
    hip.position.set(x, .55, 0);
    capsule(hip, .11, .28, soft(0x3d4a63), 0, -.24, 0);
    orb(hip, .14, soft(0x2b2a28), 0, -.48, .06, 1, .65, 1.35);
    body.add(hip);
    return hip;
  });
  capsule(body, .31, .22, shirt, 0, .9, 0);
  // shirt pocket with pens, and a backpack for the laptop
  box(body, .16, .15, .03, 0xf6f0e2, .13, .98, .3);
  [[.09, 0xd8433a], [.14, 0x4f86c6], [.19, 0x2b2a28]].forEach(([x, c]) => box(body, .025, .14, .025, c, x, 1.08, .31));
  box(body, .46, .5, .22, 0x6f4e31, 0, .92, -.34);
  const arms = [-.4, .4].map((x) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 1.12, 0);
    capsule(shoulder, .085, .28, shirt, 0, -.2, 0);
    orb(shoulder, .095, skin, 0, -.47, 0);
    body.add(shoulder);
    return shoulder;
  });

  // head
  const head = new THREE.Group();
  head.position.set(0, 1.68, 0);
  body.add(head);
  orb(head, .44, skin, 0, 0, 0);
  [-.43, .43].forEach((x) => orb(head, .09, skin, x, -.02, 0, .7, 1, 1));
  orb(head, .075, skin, 0, -.07, .44);
  // hair: a cap tipped back, a fringe and one tuft that won't sit down
  add(head, new THREE.SphereGeometry(.465, 28, 16, 0, Math.PI * 2, 0, Math.PI * .52), hair, 0, .03, -.02).rotation.x = -.42;
  [[-.2, .34, .3, .14], [0, .38, .31, .16], [.2, .33, .29, .13]].forEach(([x, y, z, r]) => orb(head, r, hair, x, y, z, 1.1, .7, .8));
  const tuft = add(head, new THREE.ConeGeometry(.08, .24, 10), hair, .08, .52, .02);
  tuft.rotation.z = -.6;
  // eyes behind big round glasses
  [-.165, .165].forEach((x) => {
    orb(head, .048, frame, x, .03, .405);
    orb(head, .014, new THREE.MeshBasicMaterial({ color: 0xffffff }), x + .016, .048, .45);
    add(head, new THREE.TorusGeometry(.135, .022, 10, 32), frame, x, .025, .475);
    const lens = add(head, new THREE.CircleGeometry(.13, 32), new THREE.MeshStandardMaterial({ color: 0xbfe8f5, roughness: .05, metalness: .3, transparent: true, opacity: .22, depthWrite: false }), x, .025, .473);
    lens.castShadow = false;
    box(head, .11, .028, .03, 0x231b17, x, .2, .415);
    // arm of the glasses, back to the ear
    const side = Math.sign(x);
    box(head, .03, .03, .46, 0x17171a, side * .43, .04, .25).rotation.y = side * -.22;
  });
  box(head, .075, .025, .025, 0x17171a, 0, .055, .48);
  // a small smile
  const smile = add(head, new THREE.TorusGeometry(.09, .016, 8, 20, Math.PI), soft(0x6e3328), 0, -.17, .405);
  smile.rotation.z = Math.PI;
  smile.rotation.x = .2;

  scene.add(root);
  return { root, body, legs, arms };
}
