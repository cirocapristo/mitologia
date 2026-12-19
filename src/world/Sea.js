import * as THREE from 'three';

// Mar: plano grande con oleaje en el shader y reflejos del cielo HDR.
// Lee la altura del fondo (textura de datos del terreno) para pintar bajíos
// turquesa y transparentes, aguas profundas oscuras y espuma en la orilla.
export class Sea {
  constructor(scene, terrain) {
    this.uniforms = {
      uTime: { value: 0 },
      uDim: { value: 1 },
      uData: { value: terrain.dataTexture },
      uWorld: { value: new THREE.Vector2(terrain.size, terrain.N) },
    };
    const geo = new THREE.PlaneGeometry(8000, 8000, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 0.08, metalness: 0.0, transparent: true, depthWrite: false,
    });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uTime;
          uniform float uDim;
          uniform sampler2D uData;
          uniform vec2 uWorld;
          varying vec3 vWPos;
          float seaFloor(vec2 xz) {
            vec2 f = (xz + uWorld.x * 0.5) / uWorld.x * uWorld.y;
            if (f.x < 0.0 || f.y < 0.0 || f.x > uWorld.y - 1.0 || f.y > uWorld.y - 1.0) return -40.0;
            ivec2 i = ivec2(floor(f));
            vec2 t = fract(f);
            float a = texelFetch(uData, i, 0).r, b = texelFetch(uData, i + ivec2(1, 0), 0).r;
            float c = texelFetch(uData, i + ivec2(0, 1), 0).r, d = texelFetch(uData, i + ivec2(1, 1), 0).r;
            return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
          }
          float hash12(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vnoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float depth = max(-seaFloor(vWPos.xz), 0.0);
          float shallow = 1.0 - smoothstep(0.0, 5.0, depth);
          vec3 deep = vec3(0.012, 0.07, 0.11), mid = vec3(0.02, 0.2, 0.25), reef = vec3(0.08, 0.32, 0.31);
          vec3 water = mix(deep, mid, smoothstep(30.0, 6.0, depth));
          water = mix(water, reef, shallow * shallow);
          // Espuma: bandas que avanzan hacia la orilla, rotas con ruido.
          float n = vnoise(vWPos.xz * 0.6 + uTime * 0.15) * 0.6 + vnoise(vWPos.xz * 2.3 - uTime * 0.3) * 0.4;
          float band = sin(depth * 6.0 - uTime * 1.6 + n * 3.0) * 0.5 + 0.5;
          float foam = smoothstep(0.9, 0.2, depth) * smoothstep(0.45, 0.85, band * 0.6 + n * 0.6);
          foam = max(foam, smoothstep(0.25, 0.02, depth) * 0.85);
          water *= mix(vec3(0.18, 0.17, 0.16), vec3(1.0), uDim * uDim); // aguas negras en el Hades
          diffuseColor.rgb = mix(water, vec3(0.85, 0.9, 0.9), foam);
          diffuseColor.a = mix(0.97, 0.45, shallow * shallow) + foam * 0.5;
          float seaFoam = foam;`)
        // Oleaje: normales de varias ondas + ruido fino de cerca.
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec2 p = vWPos.xz;
          float t = uTime;
          vec2 w = vec2(
            sin(p.x * 0.35 + t * 1.1) * 0.5 + sin(p.x * 0.9 - p.y * 0.6 + t * 1.7) * 0.3 + sin(p.y * 2.3 + t * 2.9) * 0.08,
            cos(p.y * 0.3 + t * 0.9) * 0.5 + cos(p.y * 1.1 + p.x * 0.5 + t * 1.5) * 0.3 + cos(p.x * 2.1 - t * 2.6) * 0.08);
          w += vec2(vnoise(p * 1.7 + t * 0.6), vnoise(p * 1.7 - t * 0.5 + 7.0)) - 0.5;
          float calm = 1.0 - shallow * 0.6; // cerca de la orilla el agua está más quieta
          normal = normalize(normal + (viewMatrix * vec4(w.x * 0.13 * calm, 0.0, w.y * 0.13 * calm, 0.0)).xyz);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.9, seaFoam);')
        // Fresnel: de lado el mar refleja el cielo; desde arriba se ve el agua.
        .replace('#include <opaque_fragment>', `
          float fres = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 4.0);
          outgoingLight = mix(outgoingLight, outgoingLight + reflectedLight.indirectSpecular * 1.2, fres);
          diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.7);
          #include <opaque_fragment>`);
    };
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.position.y = 0;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  update(time, dim = 1) {
    this.uniforms.uTime.value = time;
    this.uniforms.uDim.value = dim;
  }
}
