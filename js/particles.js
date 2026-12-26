// A small CPU particle simulation drawn as soft round points.
import * as THREE from 'three';

const vertex = `
  attribute float size; attribute float alpha; attribute vec3 tint;
  uniform float scale;
  varying float vAlpha; varying vec3 vTint;
  void main() {
    vAlpha = alpha; vTint = tint;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * scale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const fragment = `
  varying float vAlpha; varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vAlpha * smoothstep(1.0, 0.55, d);
    if (a < 0.01) discard;
    gl_FragColor = vec4(vTint, a);
    #include <colorspace_fragment>
  }`;

const from = new THREE.Color(), to = new THREE.Color();

class Pool {
  constructor(scene, max, blending) {
    this.live = [];
    this.max = max;
    this.geo = new THREE.BufferGeometry();
    for (const [name, n] of [['position', 3], ['tint', 3], ['size', 1], ['alpha', 1]]) {
      this.geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage));
    }
    this.mat = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false, blending });
    const points = new THREE.Points(this.geo, this.mat);
    points.frustumCulled = false;
    scene.add(points);
  }

  update(dt) {
    const { position, tint, size, alpha } = this.geo.attributes;
    let n = 0;
    for (const p of this.live) {
      p.age += dt;
      if (p.age >= p.life) continue;
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag; p.vz *= drag;
      p.vy = p.vy * drag - p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.floor !== null && p.y < p.floor) { p.y = p.floor; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      const k = p.age / p.life;
      from.set(p.colour).lerp(to.set(p.fadeTo ?? p.colour), k);
      position.setXYZ(n, p.x, p.y, p.z);
      tint.setXYZ(n, from.r, from.g, from.b);
      size.setX(n, p.size + (p.endSize - p.size) * k);
      alpha.setX(n, p.opacity * Math.min(1, k * 8) * (1 - k * k));
      this.live[n++] = p;
    }
    this.live.length = n;
    this.geo.setDrawRange(0, n);
    position.needsUpdate = tint.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
  }
}

const rnd = (spread) => (Math.random() - .5) * spread;

export function createParticles(scene) {
  const soft = new Pool(scene, 1600, THREE.NormalBlending);
  const glow = new Pool(scene, 700, THREE.AdditiveBlending);
  const sources = [];

  function emit(o) {
    const pool = o.glow ? glow : soft;
    if (pool.live.length >= pool.max) return;
    const s = o.spread || 0, j = o.jitter || 0;
    pool.live.push({
      x: o.at.x + rnd(s), y: o.at.y + rnd(s * .4), z: o.at.z + rnd(s),
      vx: (o.vx || 0) + rnd(j), vy: (o.vy || 0) + rnd(j), vz: (o.vz || 0) + rnd(j),
      gravity: o.gravity || 0, drag: o.drag || 0, floor: o.floor ?? null,
      life: o.life * (.7 + Math.random() * .6), age: 0,
      size: o.size, endSize: o.endSize ?? o.size, colour: o.colour, fadeTo: o.fadeTo, opacity: o.opacity ?? 1,
    });
  }

  return {
    emit,
    burst(count, make) { for (let i = 0; i < count; i++) emit(make(i)); },
    // a steady stream: `rate` particles a second
    stream(rate, make) { sources.push({ rate, make, owed: 0 }); },
    update(dt, t) {
      for (const s of sources) {
        for (s.owed += s.rate * dt; s.owed >= 1; s.owed--) { const o = s.make(t); if (o) emit(o); }
      }
      soft.update(dt);
      glow.update(dt);
    },
    // for drawing into a smaller buffer
    scaleBy(k) { soft.mat.uniforms.scale.value *= k; glow.mat.uniforms.scale.value *= k; },
    resize(renderer, camera) {
      const h = renderer.getDrawingBufferSize(new THREE.Vector2()).y;
      soft.mat.uniforms.scale.value = glow.mat.uniforms.scale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    },
  };
}

// recipes used in more than one place
export function fire(fx, at, width) {
  fx.stream(70, () => ({ at, spread: width, vy: 1.3, jitter: .35, drag: .4, life: .7, size: .5, endSize: .08, colour: 0xffd23f, fadeTo: 0xd8361c, opacity: .9 }));
  fx.stream(14, () => ({ at, spread: width * .6, vy: 2.2, jitter: 1, gravity: -.3, life: 1.1, size: .09, colour: 0xffb347, glow: true }));
}
export function smoke(fx, at, rate, size) {
  fx.stream(rate, () => ({ at, spread: .2, vx: .35, vy: .9, jitter: .25, drag: .15, life: 2.6, size, endSize: size * 3.2, colour: 0x77726c, fadeTo: 0xd9d6cf, opacity: .55 }));
}
