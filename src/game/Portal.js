import * as THREE from 'three';
import { REALM, NEXT_REALM, REALMS, travelTo } from '../realms/realm.js';
import { showEnding } from '../ui/Ending.js';

// Cinemática de los trece dioses: un haz de luz sale de cada altar, cruza el
// cielo en arco y converge delante del héroe. En Grecia y Roma abre un portal
// al mundo siguiente; en el Norte, el fin del juego.
const COLORS = { roman: 0xffc870, norse: 0x6effd2 };

const beamVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const beamFS = `uniform float uProg; uniform float uFade; uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
void main(){
  if (vUv.x > uProg) discard;
  float head = smoothstep(uProg - 0.08, uProg, vUv.x);
  float pulse = 0.5 + 0.5 * sin(vUv.x * 60.0 - uTime * 8.0);
  float a = (0.1 + 0.12 * pulse + head * 0.8) * uFade;
  a *= 1.0 - 0.9 * smoothstep(0.82, 1.0, vUv.x); // sin deslumbrar donde convergen
  gl_FragColor = vec4(mix(uColor, vec3(1.0), head * 0.7 + 0.2), a);
}`;
const discFS = `uniform float uTime; uniform float uOpen; uniform vec3 uColor; varying vec2 vUv;
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
  float a = atan(p.y, p.x);
  float sw = 0.5 + 0.5 * sin(a * 5.0 + r * 16.0 - uTime * 3.5);
  float sw2 = 0.5 + 0.5 * sin(-a * 3.0 + r * 9.0 - uTime * 2.0);
  vec3 c = mix(uColor, vec3(1.0), smoothstep(0.55, 0.0, r) * 0.9) * (0.55 + 0.45 * sw * sw2);
  float alpha = (0.55 + 0.45 * sw) * smoothstep(1.0, 0.82, r) * uOpen;
  gl_FragColor = vec4(c * 1.4, alpha);
}`;

export class Portal {
  // mode: 'portal' (al siguiente mundo) | 'ending' (fin del juego)
  constructor(game, mode) {
    this.game = game;
    this.mode = mode;
    this.t = 0;
    this.color = new THREE.Color(COLORS[NEXT_REALM] ?? 0xd0b8ff);
    const g = game, scene = g.renderer.scene, p = g.player.pos;

    // Dónde: unos 12 m delante de la cámara, en tierra firme.
    const dir = new THREE.Vector3();
    g.renderer.camera.getWorldDirection(dir);
    dir.y = 0; dir.normalize();
    let x = p.x + dir.x * 12, z = p.z + dir.z * 12;
    if (g.terrain.heightAt(x, z) < 1) { x = p.x; z = p.z; }
    const y = Math.max(g.terrain.heightAt(x, z), 1);
    this.center = new THREE.Vector3(x, y + 3.4, z);
    if (mode === 'ending') this.center.set(p.x, p.y + 40, p.z); // convergen en el cielo, sobre ti

    // Trece haces en arco desde los altares.
    this.uni = { uProg: { value: 0 }, uFade: { value: 1 }, uTime: { value: 0 }, uColor: { value: this.color } };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: beamVS, fragmentShader: beamFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.beams = new THREE.Group();
    for (const a of g.props.altars) {
      const from = new THREE.Vector3(a.x, a.y + 4, a.z);
      const mid = from.clone().lerp(this.center, 0.5);
      mid.y += 120 + from.distanceTo(this.center) * 0.25;
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(from, mid, this.center), 64, 0.8, 6, false), mat);
      tube.frustumCulled = false;
      this.beams.add(tube);
    }
    scene.add(this.beams);
    g.cameraRig.shake(0.4);
    g.hud.toast('Los trece altares brillan', mode === 'ending' ? 'La luz de los dioses cruza el cielo hacia ti.' : 'La luz de los dioses cruza el cielo y se junta delante de ti.', 5);

    if (mode === 'portal') this.buildRing(scene, p);
  }

  buildRing(scene, p) {
    const grp = new THREE.Group();
    grp.position.copy(this.center);
    grp.rotation.y = Math.atan2(p.x - this.center.x, p.z - this.center.z); // de cara al héroe
    const gold = new THREE.MeshStandardMaterial({ color: this.color, emissive: this.color, emissiveIntensity: 1.8, metalness: 0.6, roughness: 0.3 });
    grp.add(new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.22, 12, 64), gold));
    // Piedras flotantes alrededor del aro.
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a8478, roughness: 0.9 });
    this.stones = [];
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + (i % 3) * 0.08, 0), stone);
      s.userData.a = (i / 9) * Math.PI * 2;
      grp.add(s);
      this.stones.push(s);
    }
    this.discUni = { uTime: { value: 0 }, uOpen: { value: 0 }, uColor: { value: this.color } };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.0, 48), new THREE.ShaderMaterial({ uniforms: this.discUni, vertexShader: beamVS, fragmentShader: discFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    grp.add(disc);
    this.light = new THREE.PointLight(this.color, 0, 30, 1.6);
    grp.add(this.light);
    grp.scale.setScalar(0.001);
    scene.add(grp);
    this.ring = grp;
  }

  // Objetivo para la brújula / el rastreador.
  target() { return this.mode === 'portal' && this.t > 5 ? this.center : null; }

  update(dt) {
    const g = this.game;
    this.t += dt;
    const t = this.t;
    this.uni.uTime.value = t;
    this.uni.uProg.value = Math.min(1, t / 3.5);
    if (t > 5) this.uni.uFade.value = Math.max(0, 1 - (t - 5) / 2.5);
    this.beams.visible = this.uni.uFade.value > 0;

    if (this.mode === 'ending') {
      if (t > 3.5 && !this.flashed) { this.flashed = true; g.cameraRig.shake(0.7); }
      if (t > 5 && !this.shown) { this.shown = true; showEnding(g); }
      return;
    }

    // El aro crece cuando llegan los haces.
    if (t > 3.5) {
      if (!this.flashed) { this.flashed = true; g.cameraRig.shake(0.8); g.effects.sparks(this.center, this.color.getHex(), 40); }
      const k = Math.min(1, (t - 3.5) / 1.5), e = 1 - Math.pow(1 - k, 3);
      this.ring.scale.setScalar(Math.max(0.001, e));
      this.discUni.uOpen.value = e;
      this.light.intensity = 40 * e;
    }
    this.discUni.uTime.value = t;
    for (const s of this.stones) {
      const a = s.userData.a + t * 0.4;
      s.position.set(Math.cos(a) * 3.9, Math.sin(a) * 3.9, Math.sin(t * 2 + s.userData.a) * 0.3);
      s.rotation.set(t * 0.7, a, 0);
    }
    if (t > 5.6 && !this.spoke) {
      this.spoke = true;
      const P = REALM.portal;
      g.hud.dialog(P.who, P.epithet, P.title, P.text, `Cruza el portal: ${P.dest}`, '');
    }

    // Atravesarlo: cerca del plano del aro y dentro del círculo.
    if (t > 5 && !this.entering) {
      const pp = g.player.pos, local = this.ring.worldToLocal(new THREE.Vector3(pp.x, pp.y + 1, pp.z));
      if (Math.abs(local.z) < 0.9 && Math.hypot(local.x, local.y) < 2.9) this.enter();
    }
  }

  enter() {
    this.entering = true;
    const P = REALM.portal, next = REALMS[NEXT_REALM];
    const el = document.createElement('div');
    el.className = 'realm-travel';
    el.innerHTML = `<div class="rt-in"><div class="rt-k">Mundo ${['greek', 'roman', 'norse'].indexOf(NEXT_REALM) + 1} de 3</div><h1>${next.title}</h1><h2>${P.dest}</h2><p>${P.sub}</p></div>`;
    document.body.appendChild(el);
    this.game.cameraRig.shake(1);
    try { document.exitPointerLock(); } catch { /* nada */ }
    setTimeout(() => travelTo(NEXT_REALM), 3200);
  }
}
