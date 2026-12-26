// Screen-space reflections for water. The scene is first drawn (without the water) into an off-screen
// buffer with depth. The water shader then marches its reflected ray through that depth buffer and,
// where the ray hits something, shows the colour found there.
// Anything that is not on screen can't be reflected; there the water just reflects the sky.
import * as THREE from 'three';

const declarations = `
uniform sampler2D uScene;
uniform sampler2D uDepth;
uniform mat4 uProj;
uniform float uNear, uFar, uStrength;

float sceneZ(vec2 uv) {
  return (uNear * uFar) / ((uFar - uNear) * texture2D(uDepth, uv).x - uFar);
}
vec2 toUv(vec3 p) {
  vec4 c = uProj * vec4(p, 1.0);
  return c.xy / c.w * 0.5 + 0.5;
}
vec4 traceReflection(vec3 origin, vec3 dir) {
  float stride = 0.25;
  vec3 prev, p = origin;
  for (int i = 0; i < 48; i++) {
    prev = p;
    p += dir * stride;
    stride *= 1.08;
    if (-p.z < uNear) break;
    vec2 uv = toUv(p);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
    float behind = sceneZ(uv) - p.z;
    if (behind > 0.0 && behind < stride + 0.6) {
      vec3 a = prev, b = p;
      for (int j = 0; j < 6; j++) {
        vec3 m = (a + b) * 0.5;
        if (sceneZ(toUv(m)) - m.z > 0.0) b = m; else a = m;
      }
      uv = toUv(b);
      vec2 edge = smoothstep(vec2(0.0), vec2(0.08), uv) * (1.0 - smoothstep(vec2(0.92), vec2(1.0), uv));
      return vec4(texture2D(uScene, uv).rgb, edge.x * edge.y);
    }
  }
  return vec4(0.0);
}
`;

const apply = `
{
  vec3 V = normalize(vViewPosition);
  vec4 hit = traceReflection(-vViewPosition, reflect(-V, normal));
  float fresnel = 0.45 + 0.55 * pow(1.0 - saturate(dot(normal, V)), 3.0);
  outgoingLight = mix(outgoingLight, hit.rgb, hit.a * fresnel * uStrength);
}
#include <opaque_fragment>`;

export function createReflections(renderer, scene, camera, particles, enabled) {
  const mirrors = [];
  const shared = {
    uScene: { value: null }, uDepth: { value: null }, uProj: { value: camera.projectionMatrix },
    uNear: { value: camera.near }, uFar: { value: camera.far },
  };
  let target = null;

  return {
    mirror(mesh, strength) {
      if (!enabled) return;
      const material = mesh.material.clone();
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared, { uStrength: { value: strength } });
        shader.fragmentShader = declarations + shader.fragmentShader.replace('#include <opaque_fragment>', apply);
      };
      material.customProgramCacheKey = () => 'mirror' + strength;
      mesh.material = material;
      mirrors.push(mesh);
    },

    resize() {
      if (!enabled) return;
      const size = renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(.5).floor();
      target?.dispose();
      target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(size.x, size.y) });
      shared.uScene.value = target.texture;
      shared.uDepth.value = target.depthTexture;
    },

    render() {
      if (!target) return renderer.render(scene, camera);
      mirrors.forEach((m) => { m.visible = false; });
      particles.scaleBy(.5);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      particles.scaleBy(2);
      mirrors.forEach((m) => { m.visible = true; });
      renderer.shadowMap.autoUpdate = false;   // shadows were just drawn, reuse them
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = true;
    },
  };
}
