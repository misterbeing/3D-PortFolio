import * as THREE from 'three';
import { buildWorld, makePlayer, box, mat, RADIUS } from './world.js';

const $ = (s) => document.querySelector(s);
const panel = $('#panel'), panelBody = $('#panelBody'), plain = $('#plain'), promptBtn = $('#prompt');
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- panels and text view (work even if WebGL doesn't) ----------

// all the words are in index.html; panels just borrow a copy of the matching <article>
const article = { about: 'about', work: 'job', multiplayer: 'multiplayer', skills: 'toolbox', school: 'study', contact: 'hello' };

// what each hidden cube says when you pick it up
const cubes = [
  'C#: the language I work in.',
  'Object pooling: reuse it instead of creating a new one.',
  'State machines: fewer mystery booleans.',
  'ScriptableObjects: keep the data out of the code.',
  'Unity Profiler: measure first, then optimise.',
  'FishNet: lobbies, rooms, RPCs, authority.',
  'WebRTC: live video with very little delay.',
  'Addressables: load what you need, when you need it.',
  'SOLID: so the next change doesn’t hurt.',
  'Git: commit before you “just try something”.',
];

function openPanel(id) {
  panelBody.innerHTML = document.getElementById(article[id] || id).innerHTML;
  panel.classList.remove('wide');
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

document.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => openPanel(b.dataset.open); });

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-embed]');
  if (!b) return;
  const f = document.createElement('iframe');
  f.className = 'player';
  f.src = b.dataset.embed;
  f.allow = 'autoplay; fullscreen; gamepad';
  f.title = 'game';
  const holder = b.closest('#panelBody, article');
  holder.querySelector('.media').replaceChildren(f);
  if (holder === panelBody) panel.classList.add('wide');
  b.remove();
  f.focus();
});

panel.querySelector('.close').onclick = () => panel.close();
panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
panel.addEventListener('close', () => { panelBody.innerHTML = ''; });  // also stops a running game

const reading = () => plain.classList.contains('show');
function showPlain(on) {
  plain.classList.toggle('show', on);
  if (on) plain.scrollTop = 0;
}
$('#backBtn').onclick = () => showPlain(false);
$('#plainBtn').onclick = () => showPlain(true);
$('#skipBtn').onclick = () => showPlain(true);

// ---------- 3D ----------

try {
  await start();
} catch (err) {
  console.error(err);
  $('#goBtn').textContent = '3D won’t run here';
  showPlain(true);
}

async function start() {
  // signs are drawn on canvas, so the font has to be there first
  await document.fonts.load('600 40px "Work Sans"').catch(() => {});

  const renderer = new THREE.WebGLRenderer({ canvas: $('#scene'), antialias: false });
  // draw small and let CSS scale it up with hard edges: that's the whole pixel look
  const PIXEL = innerWidth < 700 ? 1.5 : 2;
  renderer.setPixelRatio(1 / PIXEL);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb7d3d3);
  scene.fog = new THREE.Fog(0xb7d3d3, 45, 110);
  scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x8a7a55, 1.7));
  const sun = new THREE.DirectionalLight(0xfff0d6, 2);
  sun.position.set(12, 22, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, far: 90 });
  sun.shadow.bias = -.0005;
  scene.add(sun);

  const camera = new THREE.PerspectiveCamera(45, 1, .1, 300);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 1 ? 62 : 45;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const { colliders, spots, animated } = buildWorld(scene);
  const player = makePlayer(scene);
  const pos = player.root.position.set(0, 0, 9);

  // things you can shove around
  const loose = [[3, 4], [3.9, 4.6], [3.3, 5.4], [-4, -3]].map(([x, z], i) => {
    const m = i === 3
      ? new THREE.Mesh(new THREE.IcosahedronGeometry(.55, 1), mat(0x4f86c6))
      : box(new THREE.Group(), .8, .8, .8, 0xa87c4f, 0, 0, 0);
    m.castShadow = true;
    m.position.set(x, i === 3 ? .55 : .4, z);
    scene.add(m);
    return { m, vx: 0, vz: 0, r: i === 3 ? .55 : .48, ball: i === 3 };
  });

  // hidden cubes
  const cubeAt = [[0, 16], [-18, -4], [18, 2], [-5, -15.5], [14, -14], [-13, 6], [3, -5], [-14, -13], [13, 13], [0, -21]];
  const gems = cubeAt.map(([x, z], i) => {
    const m = box(scene, .5, .5, .5, i % 2 ? 0x4f86c6 : 0xd8433a, x, 1, z);
    return { m, x, z, text: cubes[i], got: false };
  });
  let found = 0, toastTimer;
  const toast = (msg, ms = 3500) => {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  };

  // ---------- input ----------
  const keys = new Set();
  let stick = { x: 0, y: 0 }, vy = 0, jumpQueued = false;
  let yaw = 0, dist = 15, playing = false, near = null;

  const interact = () => { if (near) openPanel(near.id); };
  promptBtn.onclick = interact;

  addEventListener('keydown', (e) => {
    if (!playing || panel.open || reading()) return;
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat && e.target === document.body) { e.preventDefault(); interact(); }
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const cv = renderer.domElement;
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag !== null) { yaw -= (e.clientX - drag) * .006; drag = e.clientX; } });
  cv.addEventListener('pointerup', () => { drag = null; });
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('wheel', (e) => { dist = THREE.MathUtils.clamp(dist + e.deltaY * .01, 8, 24); }, { passive: true });

  const pad = $('#stick'), knob = $('#knob');
  const moveStick = (e) => {
    const r = pad.getBoundingClientRect();
    let x = (e.clientX - r.x - r.width / 2) / 40, y = (e.clientY - r.y - r.height / 2) / 40;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    stick = { x, y };
    knob.style.translate = `${x * 30}px ${y * 30}px`;
  };
  const endStick = () => { stick = { x: 0, y: 0 }; knob.style.translate = ''; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); moveStick(e); });
  pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) moveStick(e); });
  pad.addEventListener('pointerup', endStick);
  pad.addEventListener('pointercancel', endStick);
  $('#jumpBtn').addEventListener('pointerdown', () => { jumpQueued = true; });

  // quick travel
  const order = ['about', 'p-fire', 'asteroid', 'multiplayer', 'work', 'skills', 'school', 'contact'];
  for (const id of order) {
    const s = spots.find((s) => s.id === id);
    const b = document.createElement('button');
    b.textContent = { asteroid: 'games', about: 'about me', 'p-fire': 'work projects' }[id] || id;
    b.onclick = () => { pos.set(s.x, 0, s.z); yaw = 0; player.root.rotation.y = Math.PI; b.blur(); };
    $('#places').append(b);
  }

  const go = $('#goBtn');
  go.disabled = false;
  go.textContent = 'walk in';
  go.onclick = () => {
    playing = true;
    go.blur();
    $('#start').hidden = true;
    $('#hud').hidden = $('#places').hidden = false;
    $('#touch').hidden = !touch;
  };

  // ---------- loop ----------
  const clock = new THREE.Clock();
  const look = new THREE.Vector3(0, 1, 2), want = new THREE.Vector3();
  let t = 0, walk = 0;

  function collide(p, r) {
    for (const c of colliders) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), min = c.r + r;
      if (d < min && d > 0) { p.x = c.x + dx / d * min; p.z = c.z + dz / d * min; }
    }
    const d = Math.hypot(p.x, p.z), max = RADIUS - 1;
    if (d > max) { p.x *= max / d; p.z *= max / d; }
  }

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), .05);
    t += dt;
    const active = playing && !panel.open && !reading();
    if (!active) { keys.clear(); jumpQueued = false; }

    // movement, relative to where the camera is facing
    const k = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
    let ix = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.x;
    let iz = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + stick.y;
    let len = Math.hypot(ix, iz);
    if (!active) len = 0;
    if (len > .1) {
      const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 10 : 6) * Math.min(len, 1);
      ix /= len; iz /= len;
      const dx = ix * Math.cos(yaw) + iz * Math.sin(yaw);
      const dz = -ix * Math.sin(yaw) + iz * Math.cos(yaw);
      pos.x += dx * speed * dt;
      pos.z += dz * speed * dt;
      let diff = Math.atan2(dx, dz) - player.root.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      player.root.rotation.y += diff * Math.min(1, dt * 12);
      walk += dt * speed * 1.7;
    } else walk = 0;

    if (jumpQueued && pos.y === 0) vy = 7.5;
    jumpQueued = false;
    vy -= 22 * dt;
    pos.y = Math.max(0, pos.y + vy * dt);
    if (pos.y === 0) vy = 0;
    collide(pos, .45);

    const swing = Math.sin(walk) * .7;
    player.legs[0].rotation.x = swing; player.legs[1].rotation.x = -swing;
    player.arms[0].rotation.x = -swing; player.arms[1].rotation.x = swing;
    player.body.position.y = walk ? Math.abs(Math.cos(walk)) * .07 : Math.sin(t * 2) * .015;

    for (const o of loose) {
      const p = o.m.position;
      const dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz), min = o.r + .45;
      if (d < min && d > 0 && pos.y < .8) {
        const push = o.ball ? 11 : 4;
        o.vx = dx / d * push; o.vz = dz / d * push;
        p.x = pos.x + dx / d * min; p.z = pos.z + dz / d * min;
      }
      p.x += o.vx * dt; p.z += o.vz * dt;
      const drag = Math.pow(o.ball ? .4 : .02, dt);
      o.vx *= drag; o.vz *= drag;
      if (o.ball) { o.m.rotation.x += o.vz * dt / o.r; o.m.rotation.z -= o.vx * dt / o.r; }
      else o.m.rotation.y += (o.vx - o.vz) * dt * .25;
      collide(p, o.r);
    }

    for (const g of gems) {
      if (g.got) continue;
      g.m.rotation.set(t, t * 1.3, 0);
      g.m.position.y = 1 + Math.sin(t * 2 + g.x) * .15;
      if (playing && Math.hypot(pos.x - g.x, pos.z - g.z) < .9) {
        g.got = true; g.m.visible = false; found++;
        $('#counter').textContent = `cubes ${found}/${gems.length}`;
        toast(found === gems.length ? 'That’s all ten. You explore like a QA tester. Come say hello at the mailbox!' : g.text, found === gems.length ? 7000 : 3500);
      }
    }

    near = active ? spots.find((s) => Math.hypot(pos.x - s.x, pos.z - s.z) < s.r) || null : null;
    promptBtn.hidden = !near;
    if (near) {
      const label = `${touch ? 'tap to ' : 'E · '}${near.verb} ${near.name}`;
      if (promptBtn.textContent !== label) promptBtn.textContent = label;
    }

    animated.forEach((f) => f(t, dt));

    // camera: slow drift on the title screen, follow afterwards
    const ease = 1 - Math.pow(.002, dt);
    if (playing) {
      want.set(pos.x + Math.sin(yaw) * dist * .78, dist * .62, pos.z + Math.cos(yaw) * dist * .78);
      camera.position.lerp(want, ease);
      look.lerp(want.set(pos.x, 1.2, pos.z), ease);
    } else {
      const a = Math.sin(t * .15) * .5;
      camera.position.set(Math.sin(a) * 40, 23, Math.cos(a) * 40);
    }
    camera.lookAt(look);
    renderer.render(scene, camera);
  });
}
