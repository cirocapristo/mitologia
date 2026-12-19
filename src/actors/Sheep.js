import { Actor } from './Actor.js';
import { Motor } from './Motor.js';
import { sheepModel } from './models.js';

// El rebaño de Polifemo. Pasta tranquilamente.
export class Sheep extends Actor {
  constructor(game, x, z) {
    super(game, { team: 'neutral', maxHp: 1e9 });
    this.isSheep = true; // cencerro (Ambience)
    this.radius = 0.4;
    this.height = 0.9;
    const y = game.terrain.heightAt(x, z) + 0.5;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.35, halfHeight: 0.1 });
    this.body = this.motor.body;
    this.rig = sheepModel();
    this.object3d = this.rig.root;
    this.object3d.children.forEach((c) => (c.position.y -= 0.05)); // pies sobre el suelo
    game.renderer.scene.add(this.object3d);
    this.home = { x, z };
    this.t = Math.random() * 5;
    this.dir = Math.random() * Math.PI * 2;
    this.walking = false;
    this.snapshot();
  }

  takeDamage() {
    this.game.hud.floatText(this.pos, '¡Beee!');
    return false;
  }

  update(dt) {
    this.t -= dt;
    if (this.t < 0) {
      this.walking = Math.random() < 0.4;
      this.t = 2 + Math.random() * 4;
      const toHome = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z);
      this.dir = Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > 10 ? toHome : Math.random() * Math.PI * 2;
    }
    const v = this.walking ? 0.8 : 0;
    this.motor.vel.x = Math.sin(this.dir) * v;
    this.motor.vel.z = Math.cos(this.dir) * v;
    this.motor.move(dt);
    this.yaw = this.dir;
  }

  sync(alpha) {
    super.sync(alpha);
    this.rig.head.rotation.x = this.walking ? 0 : 0.5 + Math.sin(performance.now() / 400) * 0.1; // pastando
    this.rig.legs.forEach((l, i) => (l.rotation.x = this.walking ? Math.sin(performance.now() / 120 + i * Math.PI) * 0.4 : 0));
  }
}
