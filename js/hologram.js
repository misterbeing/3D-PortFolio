// Signs that are projected as holograms only when you walk up to them.
import * as THREE from 'three';

const vertex = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const fragment = `
  uniform sampler2D map; uniform float show, time;
  varying vec2 vUv;
  void main() {
    if (vUv.y > show) discard;                       // wipes in from the bottom
    float tear = step(0.985, fract(sin(floor(time * 9.0) * 91.7 + floor(vUv.y * 18.0)) * 43758.5));
    vec4 c = texture2D(map, vUv + vec2(tear * 0.02, 0.0));
    float scan = 0.88 + 0.12 * sin(vUv.y * 190.0 - time * 7.0);
    float edge = smoothstep(0.06, 0.0, show - vUv.y) * step(show, 0.999);
    float flicker = 0.96 + 0.04 * sin(time * 31.0);
    gl_FragColor = vec4(c.rgb * scan + edge * vec3(0.4, 0.9, 1.0), c.a * flicker * min(1.0, show * 1.5));
    #include <colorspace_fragment>
  }`;

function paint(g, W, H, lines) {
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(6, 42, 58, 0.82)'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(120, 235, 255, 0.55)'; g.lineWidth = 3; g.strokeRect(4, 4, W - 8, H - 8);
  g.strokeStyle = '#8ff3ff'; g.lineWidth = 9;
  for (const [x, y, dx, dy] of [[5, 5, 1, 1], [W - 5, 5, -1, 1], [5, H - 5, 1, -1], [W - 5, H - 5, -1, -1]]) {
    g.beginPath(); g.moveTo(x + dx * 28, y); g.lineTo(x, y); g.lineTo(x, y + dy * 28); g.stroke();
  }
  g.fillStyle = '#e2fdff'; g.shadowColor = '#3fd8ff'; g.shadowBlur = 10;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const step = H / (lines.length + 0.4);
  lines.forEach((line, i) => {
    let size = step * (i ? 0.78 : 0.98);
    do { g.font = `${size}px "Patrick Hand", cursive`; size -= 2; } while (g.measureText(line).width > W - 44);
    g.fillText(line, W / 2, step * (i + 0.72));
  });
  g.shadowBlur = 0;
}

export function createHolograms(scene) {
  const list = [];
  const time = { value: 0 };
  const beamMaterial = new THREE.MeshBasicMaterial({ color: 0x6fe6ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });

  // `at` is where the panel floats. It appears when the player is within `range` of `focus`.
  function add(lines, w, h, at, focus, range, beam = true) {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = Math.round(512 * h / w);
    const g = canvas.getContext('2d');
    paint(g, canvas.width, canvas.height, lines);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const show = { value: 0 };
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms: { map: { value: texture }, show, time },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    panel.position.copy(at);
    panel.renderOrder = 5;
    panel.visible = false;
    scene.add(panel);

    let cone = null;
    if (beam) {
      const height = Math.max(.2, at.y - h / 2);
      cone = new THREE.Mesh(new THREE.CylinderGeometry(w * .34, .07, height, 16, 1, true), beamMaterial.clone());
      cone.position.set(at.x, height / 2, at.z);
      cone.scale.z = .12;
      cone.visible = false;
      scene.add(cone);
      const pad = new THREE.Mesh(new THREE.RingGeometry(.2, .32, 24), new THREE.MeshBasicMaterial({ color: 0x6fe6ff, transparent: true, opacity: .55, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(at.x, .08, at.z);
      scene.add(pad);
    }

    const item = {
      on: true,
      write(next) { paint(g, canvas.width, canvas.height, next); texture.needsUpdate = true; },
      update(dt, player, camera) {
        const near = item.on && Math.hypot(player.x - focus.x, player.z - focus.z) < range;
        show.value = THREE.MathUtils.clamp(show.value + (near ? dt * 2.2 : -dt * 3.5), 0, 1);
        panel.visible = show.value > 0;
        if (cone) { cone.visible = panel.visible; cone.material.opacity = show.value * .13; }
        if (!panel.visible) return;
        panel.position.y = at.y + Math.sin(time.value * 1.5 + at.x) * .05;
        panel.rotation.y = Math.atan2(camera.position.x - at.x, camera.position.z - at.z);
        if (cone) cone.rotation.y = panel.rotation.y;
      },
    };
    list.push(item);
    return item;
  }

  return {
    add,
    update(t, dt, player, camera) {
      time.value = t;
      for (const item of list) item.update(dt, player, camera);
    },
  };
}
