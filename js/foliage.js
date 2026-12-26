// Procedural grass, flowers, bushes and hillside pines. Everything is instanced, so it is only a few draw calls.
import * as THREE from 'three';

let seed = 41;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const wind = { value: 0 };

// sways vertices more the higher they are above the root
function breeze(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = wind;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float gust = sin(uTime * 1.7 + instanceMatrix[3][0] * .35 + instanceMatrix[3][2] * .25)
                 + .4 * sin(uTime * 3.9 + instanceMatrix[3][0] * 1.3);
      transformed.x += gust * ${strength.toFixed(3)} * position.y;
      transformed.z += gust * ${(strength * .4).toFixed(3)} * position.y;`);
  };
  material.customProgramCacheKey = () => 'breeze' + strength;
  return material;
}

// a tuft of thin blades. Both windings, with normals pointing up, so neither side goes black.
function tuft(blades, height) {
  const pos = [], col = [], nor = [];
  const base = new THREE.Color(0x5d8040), tip = new THREE.Color(0xc3dc80);
  for (let i = 0; i < blades; i++) {
    const a = rand() * Math.PI * 2, d = rand() * .16;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, h = height * (.6 + rand() * .7);
    const w = .035, sx = Math.sin(a) * w, sz = -Math.cos(a) * w, lean = (rand() - .5) * .18;
    const p = [[x - sx, 0, z - sz], [x + sx, 0, z + sz], [x + lean, h, z + lean]];
    for (const order of [[0, 1, 2], [1, 0, 2]]) {
      for (const k of order) {
        pos.push(...p[k]);
        nor.push(0, 1, 0);
        const c = k === 2 ? tip : base;
        col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const dummy = new THREE.Object3D(), tint = new THREE.Color();
function instances(scene, geometry, material, items, shadows) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y || 0, it.z);
    dummy.rotation.set(0, it.turn ?? rand() * Math.PI * 2, 0);
    dummy.scale.setScalar(it.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, tint.set(it.colour));
  });
  mesh.castShadow = shadows;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// free(x, z, margin) says whether a spot is clear of paths and buildings
export function buildFoliage(scene, { radius, free, hillHeight }) {
  const scatter = (count, margin, make) => {
    const out = [];
    for (let tries = 0; out.length < count && tries < count * 6; tries++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * (radius - 1);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (free(x, z, margin)) out.push(make(x, z, out.length));
    }
    return out;
  };
  const pick = (list) => list[Math.floor(rand() * list.length)];

  // grass grows in patches: clumps are placed around a few hundred centres
  const patches = scatter(330, .1, (x, z) => ({ x, z }));
  const grass = [];
  for (const p of patches) {
    for (let i = 0; i < 12; i++) {
      const x = p.x + (rand() - .5) * 2.2, z = p.z + (rand() - .5) * 2.2;
      if (Math.hypot(x, z) < radius - .8 && free(x, z, .1)) grass.push({ x, z, s: .7 + rand() * .7, colour: pick([0xffffff, 0xe4f0c8, 0xd2e6b4, 0xfff4c4]) });
    }
  }
  const blades = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
  instances(scene, tuft(7, .34), breeze(blades, .22), grass, false);

  // flowers: a stem tuft with a head on top, a few of one colour together
  const flowers = [];
  for (const p of scatter(32, .4, (x, z) => ({ x, z }))) {
    const colour = pick([0xf6f0e2, 0xf2a0a8, 0xf1cf4c, 0xb9a1e8, 0xee7b5a]);
    for (let i = 0; i < 6; i++) {
      const x = p.x + (rand() - .5) * 1.4, z = p.z + (rand() - .5) * 1.4;
      if (free(x, z, .2)) flowers.push({ x, z, s: .8 + rand() * .5, colour });
    }
  }
  const head = new THREE.IcosahedronGeometry(.085, 0).translate(0, .34, 0);
  instances(scene, head, breeze(new THREE.MeshStandardMaterial({ roughness: .6, flatShading: true }), .22), flowers, false);
  instances(scene, tuft(3, .32), blades, flowers.map((f) => ({ ...f, colour: 0xffffff })), false);

  // bushes: each is a heap of lumpy balls
  const bushes = [];
  for (const p of scatter(34, .9, (x, z) => ({ x, z }))) {
    const colour = pick([0x6f9a4c, 0x55804f, 0x86a855, 0x4f7a46]);
    for (let i = 0; i < 4; i++) {
      const s = i ? .22 + rand() * .16 : .42 + rand() * .14;
      bushes.push({ x: p.x + (i ? (rand() - .5) * .8 : 0), y: s * .6, z: p.z + (i ? (rand() - .5) * .8 : 0), s, colour });
    }
  }
  const leaves = new THREE.MeshStandardMaterial({ roughness: .85, flatShading: true });
  instances(scene, new THREE.IcosahedronGeometry(1, 1), breeze(leaves, .025), bushes, true);

  // pines up the lower slopes of the ridges
  const pines = [];
  for (let tries = 0; pines.length < 330 && tries < 3000; tries++) {
    const a = rand() * Math.PI * 2, r = radius + 1 + rand() * 11;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = hillHeight(x, z);
    if (y > -.1 && y < 4) pines.push({ x, y: y - .15, z, s: .55 + rand() * .7, colour: pick([0x3f6b42, 0x4f7a46, 0x5d8a4a]) });
  }
  const cone = (r, h, y) => new THREE.ConeGeometry(r, h, 7).translate(0, y, 0);
  const trunk = new THREE.CylinderGeometry(.1, .14, .6, 5).translate(0, .3, 0);
  instances(scene, trunk, new THREE.MeshStandardMaterial({ roughness: .8 }), pines.map((p) => ({ ...p, colour: 0x6f4e31 })), false);
  instances(scene, cone(.75, 1.3, 1.1), breeze(leaves.clone(), .02), pines, true);
  instances(scene, cone(.55, 1.1, 1.8), breeze(leaves.clone(), .02), pines, false);

  return (t) => { wind.value = t; };
}
