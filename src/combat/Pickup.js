import * as THREE from 'three';

// Botín: óbolos (monedas) y ambrosía (cura). Atraído por el héroe al acercarse.
const DEF = {
  obol: { color: 0xe0b040, emissive: 0x6a4a00, geo: () => new THREE.CylinderGeometry(0.12, 0.12, 0.025, 16) },
  ambrosia: { color: 0xffe39a, emissive: 0xffb020, geo: () => new THREE.CapsuleGeometry(0.07, 0.14, 4, 8) },
};

export class Pickup {
  constructor(game, kind, pos) {
    this.game = game;
    this.kind = kind;
    this.alive = true;
    this.t = Math.random() * 10;
    this.pos = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.vel = new THREE.Vector3((Math.random() - 0.5) * 4, 5 + Math.random() * 2, (Math.random() - 0.5) * 4);
    const d = DEF[kind];
    this.object3d = new THREE.Mesh(d.geo(), new THREE.MeshStandardMaterial({
      color: d.color, emissive: d.emissive, emissiveIntensity: 0.8, metalness: kind === 'obol' ? 1 : 0, roughness: 0.3,
    }));
    if (kind === 'obol') this.object3d.rotation.x = Math.PI / 2;
    game.renderer.scene.add(this.object3d);
  }

  update(dt) {
    this.t += dt;
    const player = this.game.player;
    const pp = player.pos;
    const to = new THREE.Vector3(pp.x - this.pos.x, pp.y - this.pos.y, pp.z - this.pos.z);
    const d = to.length();
    if (!player.dead && d < 1.2) {
      this.game.collect(this.kind);
      return this.destroy();
    }
    if (!player.dead && d < 5 && this.t > 0.6) {
      this.vel.lerp(to.normalize().multiplyScalar(14), 0.15); // imán
    } else {
      this.vel.y -= 20 * dt;
    }
    this.pos.addScaledVector(this.vel, dt);
    const ground = this.game.terrain.heightAt(this.pos.x, this.pos.z) + 0.3;
    if (this.pos.y < ground) {
      this.pos.y = ground;
      this.vel.multiplyScalar(0.3);
      this.vel.y = 0;
    }
  }

  sync() {
    this.object3d.position.copy(this.pos);
    this.object3d.position.y += Math.sin(this.t * 3) * 0.06;
    this.object3d.rotation.z = this.t * 3;
  }

  destroy() {
    this.alive = false;
    this.object3d.removeFromParent();
  }
}
