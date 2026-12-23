// Builds the island. Everything is boxes, cylinders and canvas textures, no model files.
import * as THREE from 'three';

export const RADIUS = 31;

const mats = new Map();
export function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  return mats.get(color);
}

function add(parent, geo, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (p, w, h, d, c, x, y, z) => add(p, new THREE.BoxGeometry(w, h, d), c, x, y, z);
const cyl = (p, rt, rb, h, c, x, y, z, seg = 8) => add(p, new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// a flat panel with hand lettering on it
function board(parent, lines, w, h, x, y, z, bg = '#f6f0e2', fg = '#2b2a28') {
  const tex = canvasTexture(512, Math.round(512 * h / w), (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = H / (lines.length + 0.4);
    lines.forEach((line, i) => {
      let size = step * (i ? 0.8 : 1);
      do { g.font = `600 ${size}px "Work Sans", sans-serif`; size -= 2; } while (g.measureText(line).width > W - 30);
      g.fillText(line, W / 2, step * (i + 0.72));
    });
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function signpost(parent, lines, x, z, rot = 0, y = 2) {
  const g = new THREE.Group();
  g.position.set(x, 0, z); g.rotation.y = rot;
  cyl(g, .09, .11, y, 0x7a5636, 0, y / 2, 0);
  box(g, 2.5, 1, .14, 0x8d6841, 0, y, .02);
  board(g, lines, 2.34, .86, 0, y, .1);
  parent.add(g);
  return g;
}

// same "random" island every visit
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function buildWorld(scene) {
  const colliders = [];   // {x, z, r}
  const spots = [];       // {id, x, z, r, verb, name}
  const animated = [];    // (t, dt) => void
  const solid = (x, z, r) => colliders.push({ x, z, r });
  const group = (x, z, rot = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = rot;
    scene.add(g);
    return g;
  };

  // ground
  cyl(scene, RADIUS + 1.2, RADIUS - 1, 2, 0xd9c08a, 0, -1.05, 0, 40).castShadow = false;
  cyl(scene, RADIUS - .6, RADIUS - .4, .2, 0x8faf68, 0, -.1, 0, 40).castShadow = false;
  const sea = add(scene, new THREE.CircleGeometry(400, 48), 0x6fa6b4, 0, -1.3, 0);
  sea.rotation.x = -Math.PI / 2; sea.castShadow = false;

  // paths from the middle out to each place
  const path = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    for (let d = 0; d < len; d += .95) {
      const k = d / len;
      const s = box(scene, .75 + rand() * .25, .06, .6 + rand() * .2, 0xcdbb92,
        x1 + (x2 - x1) * k + (rand() - .5) * .25, .01, z1 + (z2 - z1) * k + (rand() - .5) * .25);
      s.rotation.y = Math.atan2(x2 - x1, z2 - z1) + (rand() - .5) * .5;
      s.castShadow = false;
    }
  };
  [[0, -8], [-11, -1], [11, -1], [-10, -10], [10, -10], [-9, 9], [8, 10], [0, 20]].forEach(([x, z]) => path(0, 1, x, z));

  signpost(scene, ['games up ahead ↑', 'work is behind you ↓'], -2.8, 5.5, .25, 1.5);
  solid(-2.8, 5.5, .35);

  // ---- arcade cabinets ----
  const loader = new THREE.TextureLoader();
  board(group(0, -15.2), ['my games'], 6, 1.4, 0, 5, 0, '#c4553d', '#fff8ee');
  [-3.3, 3.3].forEach((x) => { cyl(scene, .14, .14, 5.8, 0x7a5636, x, 2.9, -15.3); solid(x, -15.3, .3); });
  [['knight', -5.5, -10.8, .3, 0x6e7f8d], ['asteroid', 0, -12, 0, 0x3f4568], ['ball', 5.5, -10.8, -.3, 0xb5533f]]
    .forEach(([id, x, z, rot, color]) => {
      const g = group(x, z, rot);
      box(g, 2.3, 1.5, 1.5, color, 0, .75, 0);
      box(g, 2.3, 2, .9, color, 0, 2.4, -.3);
      box(g, 2.5, .7, 1.35, color, 0, 3.7, -.1);
      box(g, 2.3, .15, .8, 0x2b2a28, 0, 1.55, .45).rotation.x = .18;
      cyl(g, .05, .05, .35, 0x222222, -.5, 1.8, .5);
      add(g, new THREE.SphereGeometry(.13, 8, 6), 0xd8433a, -.5, 2, .5);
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
      spots.push({ id, x: x + Math.sin(rot) * 1.7, z: z + Math.cos(rot) * 1.7, r: 1.7, name, verb: 'play' });
    });

  // ---- about: a little house ----
  {
    const g = group(-14, -1, Math.PI / 2);
    box(g, 4.4, 2.6, 3.4, 0xe8dcc0, 0, 1.3, 0);
    const roof = cyl(g, 0, 3.6, 1.9, 0xb5533f, 0, 3.5, 0, 4);
    roof.rotation.y = Math.PI / 4; roof.scale.z = .82;
    box(g, .9, 1.6, .12, 0x6f4e31, -.9, .8, 1.72);
    box(g, 1.1, .9, .1, 0x9cc9d6, 1, 1.5, 1.72);
    box(g, .1, .9, .14, 0x6f4e31, 1, 1.5, 1.73);
    box(g, .5, 1.2, .5, 0x8a8178, 1.3, 3.6, -.6);
    for (let i = 0; i < 3; i++) {
      const puff = add(g, new THREE.IcosahedronGeometry(.28, 0), 0xf4f1ea, 1.3, 4.4, -.6);
      puff.castShadow = false;
      animated.push((t) => {
        const k = (t * .25 + i / 3) % 1;
        puff.position.set(1.3 + k * .8, 4.3 + k * 2, -.6);
        puff.scale.setScalar(.4 + Math.sin(k * Math.PI));
      });
    }
    signpost(scene, ['about me'], -11, 2.2, .7, 1.4);
    solid(-14, -1, 2.3); solid(-14, -2.2, 2); solid(-14, .4, 2); solid(-11, 2.2, .35);
    spots.push({ id: 'about', x: -11.6, z: -.4, r: 1.9, name: 'about me', verb: 'knock' });
  }

  // ---- work: tent, headset on a table, a fire you can't stop looking at ----
  {
    const g = group(13.5, -1.5, -Math.PI / 2);
    const tent = cyl(g, 0, 3, 2.6, 0x7d8456, 0, 1.3, -.8, 4);
    tent.rotation.y = Math.PI / 4;
    box(g, 2, .12, 1, 0x8d6841, 0, 1, 1.7);
    [[-.85, 1.3], [.85, 1.3], [-.85, 2.1], [.85, 2.1]].forEach(([x, z]) => box(g, .12, 1, .12, 0x6f4e31, x, .5, z));
    box(g, .75, .38, .42, 0x2f3033, -.35, 1.25, 1.7);
    box(g, .6, .2, .04, 0x4f86c6, -.35, 1.27, 1.93);
    const flames = [0xe8742c, 0xf2b23a, 0xd9482b].map((c, i) =>
      cyl(g, 0, .28 - i * .05, .8, c, 2.1 + (i - 1) * .18, .45, 1.2 + (i % 2) * .15, 5));
    animated.push((t) => flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 9 + i * 2) * .25; }));
    for (let i = 0; i < 6; i++) add(g, new THREE.DodecahedronGeometry(.18), 0x8a8178, 2.1 + Math.cos(i) * .55, .1, 1.25 + Math.sin(i) * .55);
    signpost(scene, ['day job', 'XR @ Simulanis'], 11, -4.3, -.5);
    solid(13.5, -1.5, 2.2); solid(11.8, -1.5, 1.1); solid(12.3, .6, .7); solid(11, -4.3, .35);
    spots.push({ id: 'work', x: 10.5, z: -1.5, r: 1.8, name: 'work stuff', verb: 'look at' });
  }

  // ---- multiplayer: two terminals wired together, packets going back and forth ----
  {
    const g = group(-10, 10, .5);
    const lights = [];
    [-1.6, 1.6].forEach((x) => {
      box(g, 1, 2, .9, 0x4a5058, x, 1, 0);
      for (let i = 0; i < 4; i++) lights.push(box(g, .12, .08, .05, new THREE.MeshBasicMaterial({ color: 0x8fe388 }), x - .25, .6 + i * .35, .47));
    });
    box(g, 2.2, .07, .07, 0x2b2a28, 0, 1.2, 0);
    const packets = [0xd8433a, 0x4f86c6].map((c) => box(g, .25, .25, .25, c, 0, 1.2, 0));
    board(g, ['multiplayer', 'FishNet rooms + lobby'], 2.6, .9, 0, 2.75, 0);
    animated.push((t) => {
      packets.forEach((p, i) => { p.position.x = Math.sin(t * 1.8 + i * Math.PI) * 1; p.rotation.y = t * 3; });
      lights.forEach((l, i) => { l.visible = Math.sin(t * 5 + i * 2.3) > -.4; });
    });
    [-1.6, 0, 1.6].forEach((x) => solid(-10 + x * Math.cos(.5), 10 - x * Math.sin(.5), .75));
    spots.push({ id: 'multiplayer', x: -9, z: 8.2, r: 1.9, name: 'the lobby framework', verb: 'check' });
  }

  // ---- skills: chalkboard ----
  {
    const g = group(-11, -11.5, .65);
    box(g, 4.3, 2.7, .2, 0x8d6841, 0, 2.1, 0);
    board(g, ['things I use', 'C#  ·  Unity', 'FishNet  ·  WebRTC', 'Profiler  ·  Git'], 4, 2.4, 0, 2.1, .12, '#2f4a3f', '#eef3e8');
    [-1.8, 1.8].forEach((x) => box(g, .2, 1, .2, 0x6f4e31, x, .4, 0));
    [-1.5, 0, 1.5].forEach((x) => solid(-11 + x * Math.cos(.65), -11.5 - x * Math.sin(.65), .8));
    spots.push({ id: 'skills', x: -9.7, z: -9.8, r: 2, name: 'the chalkboard', verb: 'read' });
  }

  // ---- school: stack of books ----
  {
    const g = group(11.5, -11, -.6);
    [0x4f6d8f, 0xb5533f, 0x5f8260, 0xc99a3f].forEach((c, i) => {
      const b = new THREE.Group();
      box(b, 2.6 - i * .2, .5, 1.8, c, 0, 0, 0);
      box(b, 2.5 - i * .2, .34, 1.82, 0xf2ead6, .12, 0, 0);
      b.position.y = .26 + i * .52; b.rotation.y = (rand() - .5) * .5;
      g.add(b);
    });
    box(g, 1.3, .12, 1.3, 0x2b2a28, 0, 2.55, 0).rotation.y = .5;
    cyl(g, .4, .45, .35, 0x2b2a28, 0, 2.35, 0);
    signpost(scene, ['school', 'BCA → MCA'], 8.8, -11.8, -.2);
    solid(11.5, -11, 1.6); solid(8.8, -11.8, .35);
    spots.push({ id: 'school', x: 10.3, z: -9.3, r: 1.9, name: 'school days', verb: 'flip through' });
  }

  // ---- contact: mailbox ----
  {
    const g = group(9, 10.5, -.6);
    box(g, .18, 1.2, .18, 0x6f4e31, 0, .6, 0);
    box(g, .8, .6, 1.2, 0xc4553d, 0, 1.45, 0);
    const top = cyl(g, .4, .4, 1.2, 0xc4553d, 0, 1.75, 0, 10);
    top.rotation.x = Math.PI / 2;
    const flag = box(g, .08, .7, .12, 0xe0b23c, .46, 1.9, -.2);
    animated.push((t) => { flag.rotation.x = Math.sin(t * 2) * .12; });
    signpost(scene, ['say hello'], 11.4, 9.6, -.6, 1.4);
    solid(9, 10.5, .7); solid(11.4, 9.6, .35);
    spots.push({ id: 'contact', x: 8.3, z: 9.4, r: 1.8, name: 'the mailbox', verb: 'open' });
  }

  // ---- work projects: a little scene for each, along the south shore ----
  const Z = 23;
  board(group(0, Z - 4.2), ['work projects'], 5, 1.1, 0, 4.4, 0, '#c4553d', '#fff8ee');
  [-2.8, 2.8].forEach((x) => { cyl(scene, .12, .12, 5, 0x7a5636, x, 2.5, Z - 4.3); solid(x, Z - 4.3, .3); });

  const headset = (parent, x, y, z) => {
    box(parent, .46, .2, .18, 0x2f3033, x, y, z);
    box(parent, .34, .1, .03, 0x6fd0e8, x, y, z + .1);
  };
  const person = (parent, x, z, shirt, rot = 0) => {
    const p = new THREE.Group();
    p.position.set(x, .2, z); p.rotation.y = rot;
    [-.13, .13].forEach((k) => box(p, .16, .42, .18, 0x3d4a63, k, .21, 0));
    box(p, .48, .5, .3, shirt, 0, .67, 0);
    box(p, .38, .36, .34, 0xc58c62, 0, 1.11, 0);
    box(p, .42, .12, .38, 0x231b17, 0, 1.33, 0);
    headset(p, 0, 1.15, .2);
    parent.add(p);
    return p;
  };
  const stage = (id, x, label, color) => {
    const g = group(x, Z);
    box(g, 6.4, .2, 4.2, color, 0, .1, 0);
    signpost(g, [label], 0, -1.9, 0, 3);
    [-2.2, 0, 2.2].forEach((k) => solid(x + k, Z - .2, 1.35));
    spots.push({ id, x, z: Z + 2.8, r: 2, name: label, verb: 'see' });
    return g;
  };

  // fire simulator: two people in headsets, one fire, one shared anchor
  {
    const g = stage('p-fire', -13.5, 'fire simulator', 0x8a8178);
    box(g, 1.3, .9, 1, 0x6f4e31, 1.5, .65, -.2);
    const flames = [0xe8742c, 0xf2b23a, 0xd9482b, 0xf2b23a].map((c, i) => cyl(g, 0, .34, 1, c, 1.1 + i * .27, 1.55, -.2 + (i % 2) * .25, 5));
    const smoke = [0, 1, 2].map(() => add(g, new THREE.IcosahedronGeometry(.3, 0), 0x77726c, 1.5, 2.4, -.2));
    person(g, -1.6, .5, 0xc4553d, Math.PI / 2);
    person(g, -.9, -.8, 0xe0b23c, 1.2);
    box(g, .22, .5, .22, 0xc4332d, -1.25, .9, .5);
    const spray = Array.from({ length: 9 }, () => add(g, new THREE.IcosahedronGeometry(.1, 0), 0xf4f6f8));
    const pin = cyl(g, .28, 0, .55, 0x4f86c6, .2, 2.3, .9, 4);
    animated.push((t) => {
      flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(t * 9 + i * 2) * .28; });
      smoke.forEach((s, i) => { const k = (t * .3 + i / 3) % 1; s.position.set(1.5 + k * .6, 2.1 + k * 1.7, -.2); s.scale.setScalar(.3 + Math.sin(k * Math.PI)); });
      spray.forEach((s, i) => { const k = (t * 1.4 + i / 9) % 1; s.position.set(-1.1 + k * 2.2, .95 + Math.sin(k * Math.PI) * .55, .5 - k * .65 + Math.sin(i * 5) * k * .2); s.scale.setScalar(.4 + k); });
      pin.rotation.y = t * 2; pin.position.y = 2.3 + Math.sin(t * 3) * .12;
    });
  }

  // helmet: camera on the helmet, live picture on the screen inside
  {
    const g = stage('p-helmet', -4.5, 'military helmet', 0x9a8c66);
    cyl(g, .12, .2, 1.1, 0x4a5058, -1.8, .75, .2);
    add(g, new THREE.SphereGeometry(.8, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0x66703f, -1.8, 1.45, .2);
    cyl(g, .9, .9, .1, 0x545d34, -1.8, 1.42, .2, 10);
    box(g, .34, .26, .34, 0x2f3033, -1.8, 2.3, .4);
    add(g, new THREE.SphereGeometry(.09, 8, 6), 0x6fd0e8, -1.8, 2.3, .62);
    box(g, 2.5, 1.7, .16, 0x2f3033, 1.6, 1.7, -.2);
    box(g, .2, .9, .2, 0x2f3033, 1.6, .6, -.2);
    box(g, 2.25, 1.45, .04, 0x1f3a2c, 1.6, 1.7, -.1);
    [[1, 1.35, .5], [1.6, 1.55, .9], [2.3, 1.4, .6]].forEach(([x, y, h]) => box(g, .45, h, .03, 0x4f8a5e, x, y, -.06));
    const scan = box(g, 2.2, .05, .02, new THREE.MeshBasicMaterial({ color: 0x8fe388 }), 1.6, 1.7, -.03);
    const bits = Array.from({ length: 6 }, () => box(g, .16, .16, .16, 0x6fd0e8));
    animated.push((t) => {
      scan.position.y = 1.02 + ((t * .5) % 1) * 1.36;
      bits.forEach((b, i) => { const k = (t * .7 + i / 6) % 1; b.position.set(-1.4 + k * 1.7, 2.3 + Math.sin(k * Math.PI) * .7 - k * .5, .4 - k * .4); b.rotation.set(t * 3, t * 2, 0); });
    });
  }

  // metaverse: headset, phone and desktop, all in one room
  {
    const g = stage('p-meta', 4.5, 'metaverse app', 0x7b7396);
    const ring = add(g, new THREE.TorusGeometry(1.15, .07, 6, 32), 0x6fd0e8, 0, .3, -.1);
    ring.rotation.x = Math.PI / 2;
    const avatars = [0xc4553d, 0xe0b23c, 0x5f8260].map((c, i) => person(g, Math.cos(i * 2.1 + .5) * .7, Math.sin(i * 2.1 + .5) * .7 - .1, c));
    headset(g, -2.4, 1.3, .9); box(g, .12, 1, .12, 0x6f4e31, -2.4, .7, .9);
    box(g, .55, 1, .09, 0x2b2a28, 2.4, .9, .9); box(g, .45, .8, .03, 0x6fd0e8, 2.4, .9, .96);
    box(g, 1.2, .8, .09, 0x2b2a28, 0, .95, 1.55).rotation.x = -.15; box(g, 1.05, .65, .03, 0x6fd0e8, 0, .96, 1.61).rotation.x = -.15;
    const ends = [[-2.4, .9], [2.4, .9], [0, 1.55]];
    const bits = ends.map(() => box(g, .14, .14, .14, 0xf6f0e2));
    animated.push((t) => {
      avatars.forEach((a, i) => { a.position.y = .3 + Math.abs(Math.sin(t * 2.5 + i)) * .22; a.rotation.y = Math.sin(t + i * 2) * .6; });
      bits.forEach((b, i) => { const k = (t * .8 + i / 3) % 1; b.position.set(ends[i][0] * (1 - k), 1.2 + Math.sin(k * Math.PI) * .9, ends[i][1] * (1 - k)); });
    });
  }

  // training: practise on a hologram instead of the real machine
  {
    const g = stage('p-train', 13.5, 'VR training', 0x6f8796);
    person(g, -1.6, .4, 0x4f86c6, 1.3);
    cyl(g, 1, 1.15, .35, 0x4a5058, 1.1, .37, 0, 10);
    const holo = new THREE.MeshBasicMaterial({ color: 0x8fe8f4, wireframe: true });
    const gear = add(g, new THREE.TorusGeometry(.75, .22, 6, 12), holo, 1.1, 1.65, 0);
    const core = add(g, new THREE.IcosahedronGeometry(.4, 0), holo, 1.1, 1.65, 0);
    const tick = new THREE.Group();
    box(tick, .14, .34, .08, 0x5fbf63, -.14, -.05, 0).rotation.z = .8;
    box(tick, .14, .66, .08, 0x5fbf63, .14, .05, 0).rotation.z = -.6;
    tick.position.set(-.2, 2.1, .3); g.add(tick);
    animated.push((t) => { gear.rotation.z = t * .8; core.rotation.set(t, t * 1.4, 0); tick.scale.setScalar((t % 3) < 2 ? 1 : .01); });
  }

  // trees, rocks, grass tufts
  const trees = [[-19, -8], [-17, -14], [-6, -19], [6, -20], [17, -13], [20, -5], [19, 7], [15, 14], [21, 17], [-22, 16], [-16, 14], [-20, 6], [-19, 1], [17, -9], [-4, -18], [-15, -9], [14, 8]];
  trees.forEach(([x, z], i) => {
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
  });
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (RADIUS - 1.5);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (i < 18) add(scene, new THREE.DodecahedronGeometry(.15 + rand() * .3), 0xa39c8e, x, .08, z).rotation.set(rand(), rand(), 0);
    else if (i < 50) add(scene, new THREE.IcosahedronGeometry(.11, 0), [0xf2ead6, 0xe7a0a0, 0xe8cd5a][i % 3], x, .12, z);
    else cyl(scene, 0, .07, .24 + rand() * .15, 0x6f934d, x, .1, z, 4).castShadow = false;
  }

  // clouds
  for (let i = 0; i < 6; i++) {
    const g = group(0, 0);
    for (let j = 0; j < 3; j++) add(g, new THREE.IcosahedronGeometry(1.4 - j * .25, 0), 0xf7f4ec, j * 1.5, j % 2 * .4, rand()).castShadow = false;
    const off = rand() * 90, z = -34 - rand() * 20, y = 1 + rand() * 9;
    animated.push((t) => g.position.set(((t * .6 + off) % 90) - 45, y, z));
  }

  return { colliders, spots, animated };
}

export function makePlayer(scene) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legs = [-.2, .2].map((x) => {
    const hip = new THREE.Group();
    hip.position.set(x, .55, 0);
    box(hip, .24, .55, .26, 0x3d4a63, 0, -.27, 0);
    box(hip, .26, .14, .36, 0x2b2a28, 0, -.5, .05);
    body.add(hip);
    return hip;
  });
  box(body, .72, .72, .45, 0xc4553d, 0, .91, 0);
  const arms = [-.47, .47].map((x) => {
    const sh = new THREE.Group();
    sh.position.set(x, 1.2, 0);
    box(sh, .18, .55, .22, 0xc4553d, 0, -.22, 0);
    box(sh, .16, .16, .18, 0xc58c62, 0, -.56, 0);
    body.add(sh);
    return sh;
  });
  box(body, .58, .52, .52, 0xc58c62, 0, 1.55, 0);
  box(body, .64, .18, .58, 0x231b17, 0, 1.86, -.01);
  box(body, .64, .34, .14, 0x231b17, 0, 1.66, -.25);
  [-.14, .14].forEach((x) => box(body, .07, .09, .02, 0x1b1b1b, x, 1.57, .27));
  box(body, .34, .09, .03, 0x231b17, 0, 1.36, .27);
  scene.add(root);
  return { root, body, legs, arms };
}
