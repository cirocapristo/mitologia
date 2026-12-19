import * as THREE from 'three';

// Lago de lava en el cráter de Hefesto: shader animado y luz cálida.
export class Lava {
  constructor(scene, terrain) {
    const v = terrain.volcano;
    // Altura: unos metros por encima del fondo del cráter.
    v.lavaY = terrain.heightAt(v.x, v.z) + 12;
    this.v = v;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */`
        varying vec2 vP;
        void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec2 vP;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 p = vP * 0.18;
          float a = n(p + vec2(uTime * 0.05, uTime * 0.03)) * 0.6 + n(p * 2.3 - uTime * 0.08) * 0.4;
          float crust = smoothstep(0.55, 0.7, a);
          vec3 hot = mix(vec3(1.6, 0.55, 0.08), vec3(2.2, 1.3, 0.3), n(p * 4.0 + uTime * 0.2));
          vec3 col = mix(hot, vec3(0.08, 0.04, 0.03), crust);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(v.r, 48), this.mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(v.x, v.lavaY, v.z);
    scene.add(this.mesh);
    this.light = new THREE.PointLight(0xff6a20, 600, 90, 1.6);
    this.light.position.set(v.x, v.lavaY + 8, v.z);
    scene.add(this.light);
  }

  update(t) {
    this.mat.uniforms.uTime.value = t;
    this.light.intensity = 550 + Math.sin(t * 2.3) * 60 + Math.sin(t * 7.1) * 30;
  }

  // ¿Está el punto dentro de la lava?
  inside(p) {
    return Math.hypot(p.x - this.v.x, p.z - this.v.z) < this.v.r && p.y - 0.9 < this.v.lavaY + 0.2;
  }
}
