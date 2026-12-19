import * as THREE from 'three';
import { itemModel } from '../actors/craftModels.js';

// Material que salta al talar un árbol o romper una roca: cae, rebota, gira un
// poco en el suelo y vuela hacia el héroe cuando se acerca (como en Minecraft).
export class ItemDrop {
  constructor(game, item, pos, n = 1) {
    this.game = game;
    this.item = item;
    this.n = n;
    this.alive = true;
    this.t = 0;
    this.pos = new THREE.Vector3(pos.x, pos.y, pos.z);
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
    this.vel = new THREE.Vector3(Math.cos(a) * s, 4 + Math.random() * 3, Math.sin(a) * s);
    this.spin = new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10);
    this.object3d = itemModel(item) ?? new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), new THREE.MeshStandardMaterial());
    this.object3d.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    this.rest = false;
    game.renderer.scene.add(this.object3d);
  }

  update(dt) {
    this.t += dt;
    const pl = this.game.player, pp = pl.pos;
    const to = new THREE.Vector3(pp.x - this.pos.x, pp.y + 0.6 - this.pos.y, pp.z - this.pos.z);
    const d = to.length();
    if (!pl.dead && d < 0.9 && this.t > 0.5) {
      this.game.inventory.add(this.item, this.n);
      return this.destroy();
    }
    if (!pl.dead && d < 4.5 && this.t > 0.8) {
      this.rest = false;
      this.vel.lerp(to.normalize().multiplyScalar(12), 0.18); // imán
      this.pos.addScaledVector(this.vel, dt);
      return;
    }
    if (this.t > 120 && !this.persist) return this.destroy(); // nadie lo recogió (los de misión se quedan)
    if (this.rest) return;
    this.vel.y -= 18 * dt;
    this.pos.addScaledVector(this.vel, dt);
    const ground = this.game.terrain.heightAt(this.pos.x, this.pos.z) + 0.08;
    if (this.pos.y < ground) {
      this.pos.y = ground;
      if (this.vel.y < -2.5) { this.vel.y *= -0.35; this.vel.x *= 0.6; this.vel.z *= 0.6; this.spin.multiplyScalar(0.5); }
      else { this.vel.set(0, 0, 0); this.rest = true; }
    }
  }

  sync() {
    const o = this.object3d;
    o.position.copy(this.pos);
    if (!this.rest) {
      o.rotation.x += this.spin.x * 0.016; o.rotation.y += this.spin.y * 0.016; o.rotation.z += this.spin.z * 0.016;
    } else {
      // En el suelo: tumbado, con un leve brillo que late para que se vea.
      o.rotation.x += (0 - o.rotation.x) * 0.2;
      o.rotation.z += (0 - o.rotation.z) * 0.2;
      o.rotation.y += 0.01;
      o.position.y += 0.02 + Math.sin(this.t * 3) * 0.015;
    }
  }

  destroy() {
    this.alive = false;
    this.object3d.removeFromParent();
  }
}
