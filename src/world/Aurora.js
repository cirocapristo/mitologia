import * as THREE from 'three';

// Aurora boreal (solo en el Norte). Tres cortinas de luz al norte del cielo
// que ondulan despacio; aparecen al caer la noche. En las sagas se decía que
// eran los reflejos de las armaduras de las valquirias.
const VS = `uniform float uTime; varying vec2 vUv; varying float vWave;
void main(){
  vUv = uv;
  vec3 p = position;
  float w = sin(p.x * 0.006 + uTime * 0.15) * 60.0 + sin(p.x * 0.017 - uTime * 0.23) * 25.0;
  p.z += w; vWave = w;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const FS = `uniform float uTime; uniform float uK; varying vec2 vUv; varying float vWave;
void main(){
  float rays = 0.55 + 0.45 * sin(vUv.x * 90.0 + sin(vUv.x * 13.0 + uTime * 0.4) * 4.0 + uTime * 0.6);
  rays *= 0.6 + 0.4 * sin(vUv.x * 23.0 - uTime * 0.3);
  float base = smoothstep(0.0, 0.12, vUv.y);
  float top = 1.0 - smoothstep(0.35, 1.0, vUv.y);
  float ends = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
  vec3 green = vec3(0.25, 1.0, 0.55), violet = vec3(0.7, 0.3, 0.9);
  vec3 c = mix(green, violet, smoothstep(0.45, 1.0, vUv.y));
  float a = base * top * ends * rays * uK * 0.85;
  gl_FragColor = vec4(c * a, a);
}`;

export class Aurora {
  constructor(game) {
    this.game = game;
    this.uni = { uTime: { value: 0 }, uK: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.group = new THREE.Group();
    for (const [x, z, y, w, h, ry] of [[-150, -900, 380, 1800, 380, 0.12], [250, -1150, 470, 1600, 440, -0.18], [-50, -750, 330, 1200, 280, 0.3]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 96, 1), mat);
      m.position.set(x, y + h / 2, z);
      m.rotation.y = ry;
      m.frustumCulled = false;
      m.renderOrder = -998;
      this.group.add(m);
    }
    this.group.visible = false;
    game.renderer.scene.add(this.group);
  }

  update(dt) {
    const g = this.game, dn = g.daynight;
    const k = (dn?.nightK ?? 0) * (1 - (dn?.uni?.uStorm?.value ?? 0));
    this.uni.uK.value += (k - this.uni.uK.value) * Math.min(1, dt * 0.5);
    this.group.visible = this.uni.uK.value > 0.01;
    if (!this.group.visible) return;
    this.uni.uTime.value += dt;
    const c = g.renderer.camera.position;
    this.group.position.set(c.x, c.y, c.z); // siempre en el cielo del norte, sobre las montañas
  }
}
