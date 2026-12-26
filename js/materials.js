// PBR materials. The normal maps are generated here, so there are still no texture files to download.
import * as THREE from 'three';

// turns a height function (u, v in 0..1, must tile) into a tangent space normal map
function normalMap(height, repeat = 1, size = 128) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = (i, j) => height(((i + size) % size) / size, ((j + size) % size) / size);
      const n = new THREE.Vector3(h(x - 1, y) - h(x + 1, y), h(x, y - 1) - h(x, y + 1), 1).normalize();
      data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * size + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const TAU = Math.PI * 2;
// smooth value noise that wraps every `cells`
function noise(cells) {
  const grid = Array.from({ length: cells * cells }, (_, i) => Math.abs(Math.sin(i * 127.1 + cells * 311.7) * 43758.5453) % 1);
  const at = (x, y) => grid[(y % cells) * cells + (x % cells)];
  return (u, v) => {
    const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y);
    const fx = (x - xi) ** 2 * (3 - 2 * (x - xi)), fy = (y - yi) ** 2 * (3 - 2 * (y - yi));
    const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx;
    const bottom = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}
const fine = noise(32), coarse = noise(8);
const grain = (u, v) => Math.sin(u * TAU * 6 + coarse(u, v) * 7) * .9 + fine(u, v) * .6;
const rough = (u, v) => coarse(u, v) * 3 + fine(u, v) * 1.5;
const weave = (u, v) => (Math.sin(u * TAU * 24) + Math.sin(v * TAU * 24)) * .35;
const ripple = (u, v) => Math.sin((u * 3 + v) * TAU) * .8 + Math.sin((v * 4 - u) * TAU) * .6 + coarse(u, v) * 2;

const maps = {
  wood: normalMap(grain), stone: normalMap(rough), fabric: normalMap(weave), leaf: normalMap(rough, 3),
  grass: normalMap(rough, 14), sand: normalMap(fine, 24), water: normalMap(ripple, 90),
};
export const water = maps.water;
export const stoneNormal = maps.stone;

const surfaces = {
  wood: { roughness: .7, normalMap: maps.wood },
  paint: { roughness: .35 },
  metal: { roughness: .38, metalness: .45 },
  gold: { roughness: .25, metalness: 1 },
  plastic: { roughness: .28 },
  glass: { roughness: .05, metalness: .6 },
  stone: { roughness: .9, normalMap: maps.stone },
  fabric: { roughness: .95, normalMap: maps.fabric },
  leaf: { roughness: .8, normalMap: maps.leaf },
  grass: { roughness: .95, normalMap: maps.grass, normalScale: new THREE.Vector2(.35, .35) },
  sand: { roughness: 1, normalMap: maps.sand, normalScale: new THREE.Vector2(.45, .45) },
  water: { roughness: .12, metalness: .1, normalMap: maps.water, normalScale: new THREE.Vector2(.5, .5) },
  matte: { roughness: .8 },
};

// which surface each colour on the island is made of
const byColour = {
  wood: [0x7a5636, 0x8d6841, 0x6f4e31, 0xa87c4f],
  paint: [0xb5533f, 0xc4553d, 0x6e7f8d, 0x3f4568, 0xc4332d, 0xd8433a, 0x3f7d55, 0x5fbf63],
  metal: [0x4a5058, 0x66703f, 0x545d34],
  gold: [0xe0b23c],
  plastic: [0x2f3033, 0x2b2a28, 0x222222, 0x1c1c1f, 0x4f86c6, 0x1f3a2c, 0x4f8a5e],
  glass: [0x9cc9d6, 0x6fd0e8],
  stone: [0xa39c8e, 0x8a8178, 0xcdbb92, 0x77726c, 0x9a8c66, 0x7b7396, 0x6f8796],
  fabric: [0x7d8456, 0x3d4a63, 0x231b17],
  leaf: [0x55804f, 0x66925a, 0x7fa152, 0x6f934d],
  grass: [0x8faf68],
  sand: [0xd9c08a],
  water: [0x6fa6b4],
};

const mats = new Map();
export function mat(colour) {
  if (!mats.has(colour)) {
    const kind = Object.keys(byColour).find((k) => byColour[k].includes(colour)) || 'matte';
    mats.set(colour, new THREE.MeshStandardMaterial({ color: colour, flatShading: true, ...surfaces[kind] }));
  }
  return mats.get(colour);
}
