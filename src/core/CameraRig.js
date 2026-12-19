import * as THREE from 'three';
import { CONFIG } from '../config.js';

// Cámara en tercera persona orbitando al héroe con el ratón / stick derecho.
// Al apuntar se acerca sobre el hombro. Evita atravesar terreno y ruinas.
export class CameraRig {
  constructor(camera, game) {
    this.camera = camera;
    this.game = game;
    this.yaw = 0;      // 0 = cámara al sur (+z) mirando al norte
    this.pitch = 0.25;
    this.dist = CONFIG.camera.distance;
    this.focus = new THREE.Vector3();
    this.shakeAmt = 0;
    this.aimBlend = 0;
  }

  shake(amount) {
    this.shakeAmt = Math.min(1, this.shakeAmt + amount);
  }

  snapTo(p) {
    this.focus.set(p.x, p.y + CONFIG.camera.height, p.z);
  }

  update(dt, look, padLook, target, aiming) {
    const C = CONFIG.camera;
    this.yaw -= look.x * C.sensitivity + padLook.x * 2.6 * dt;
    this.pitch += (look.y * C.sensitivity + padLook.y * 2.0 * dt) * (C.invertY ? -1 : 1);
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.6, 1.2);

    this.aimBlend += ((aiming ? 1 : 0) - this.aimBlend) * Math.min(1, dt * 12);
    const k = 1 - Math.exp(-18 * dt);
    this.focus.x += (target.x - this.focus.x) * k;
    this.focus.y += (target.y + C.height - this.focus.y) * (1 - Math.exp(-10 * dt));
    this.focus.z += (target.z - this.focus.z) * k;

    // Hombro derecho al apuntar.
    const sh = C.aimShoulder * this.aimBlend;
    const pivot = this.focus.clone().add(new THREE.Vector3(Math.cos(this.yaw) * sh, -0.1 * this.aimBlend, -Math.sin(this.yaw) * sh));
    const wantDist = THREE.MathUtils.lerp(C.distance, C.aimDistance, this.aimBlend) + (this.game.player?.riding ? 3 : 0);
    const dir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    // Colisión: solo contra terreno y decorado (no contra criaturas).
    const hit = this.game.physics.raycast(pivot, dir, wantDist + 0.3, {
      predicate: (c) => {
        const part = this.game.physics.ownerOf(c)?.part;
        return part === 'ground' || part === 'prop';
      },
    });
    const d = hit ? Math.max(0.6, hit.distance - 0.3) : wantDist;
    this.dist += (d - this.dist) * (d < this.dist ? 1 : Math.min(1, dt * 4)); // acercar ya, alejar suave
    const pos = pivot.clone().addScaledVector(dir, this.dist);
    const ground = this.game.terrain.heightAt(pos.x, pos.z) + 0.4;
    if (pos.y < ground) pos.y = ground;

    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    const s = this.shakeAmt * this.shakeAmt * 0.4;
    pos.x += (Math.random() - 0.5) * s;
    pos.y += (Math.random() - 0.5) * s;

    this.camera.position.copy(pos);
    this.camera.lookAt(pivot);
    const fov = THREE.MathUtils.lerp(C.fov, C.aimFov, this.aimBlend);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
