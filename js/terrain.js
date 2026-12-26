// Ridged fractal mountains around the rim. The playable middle stays flat.
import * as THREE from 'three';
import { stoneNormal } from './materials.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(hash(xi, yi), hash(xi + 1, yi), u),
    THREE.MathUtils.lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}

// ridged multifractal: fold the noise to get sharp crests, and let each octave add detail mostly on ridges
function ridged(x, y, octaves = 5) {
  let sum = 0, amp = .55, weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise(x, y) * 2 - 1);
    n *= n * weight;
    weight = Math.min(1, n * 2);
    sum += n * amp;
    amp *= .5;
    x = x * 2.03 + 17.1; y = y * 2.03 + 9.2;
  }
  return sum;
}

export function ridgeHeight(x, z, inner, outer) {
  const k = (Math.hypot(x, z) - inner) / (outer - inner);
  // tall behind the games (north), low behind the player (south) so the camera can see
  const side = THREE.MathUtils.lerp(.22, 1, THREE.MathUtils.smoothstep(-z / Math.hypot(x, z), -.7, .7));
  const rise = THREE.MathUtils.smoothstep(k, 0, .45);
  const fall = THREE.MathUtils.smoothstep(k, .68, 1);
  return -.06 + rise * (1 - fall) * (.5 + ridged(x * .11, z * .11) * 12) * side - fall * 1.8;
}

export function buildRidges(inner, outer) {
  const around = 260, across = 30;
  const positions = [], colours = [], uvs = [], index = [];
  const bands = [[0, 0xd9c08a], [.6, 0x8faf68], [2.6, 0x66925a], [4.6, 0x8a8178], [7, 0xa39c8e], [9, 0xe9e4d8]]
    .map(([h, c]) => [h, new THREE.Color(c)]);

  for (let j = 0; j <= across; j++) {
    const k = j / across, r = inner + (outer - inner) * k;
    for (let i = 0; i <= around; i++) {
      const a = (i % around) / around * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = ridgeHeight(x, z, inner, outer);
      positions.push(x, h, z);
      uvs.push(x / 8, z / 8);
      const jitter = h + (noise(x * .8, z * .8) - .5) * .9;
      let b = bands.length - 1;
      while (b > 0 && jitter < bands[b][0]) b--;
      colours.push(bands[b][1].r, bands[b][1].g, bands[b][1].b);
    }
  }
  const row = around + 1;
  for (let j = 0; j < across; j++) {
    for (let i = 0; i < around; i++) {
      const p = j * row + i;
      index.push(p, p + 1, p + row, p + 1, p + row + 1, p + row);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: .92, normalMap: stoneNormal,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
