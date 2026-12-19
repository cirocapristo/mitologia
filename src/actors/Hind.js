import { Actor } from './Actor.js';
import { Motor } from './Motor.js';
import { deerModel } from './models.js';

// La cierva de cornamenta dorada, consagrada a Ártemis. Corre más que tú.
// Herirla tiene consecuencias.
export class Hind extends Actor {
  constructor(game, x, z) {
    super(game, { team: 'neutral', maxHp: 1 });
    this.radius = 0.45;
    this.height = 1.3;
    const y = game.terrain.heightAt(x, z) + 0.85;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.4, halfHeight: 0.45 });
    this.body = this.motor.body;
    this.rig = deerModel();
    this.object3d = this.rig.root;
    this.object3d.children.forEach((c) => (c.position.y -= 0.2)); // pezuñas al suelo
    game.renderer.scene.add(this.object3d);
    this.home = { x, z };
    this.fleeing = 0;
    this.chaseTime = 0;
    this.phase = 0;
    this.snapshot();
  }

  takeDamage() {
    if (this.dead) return false;
    this.dead = true;
    this.game.onHindHurt(this);
    return true;
  }

  update(dt) {
    if (this.dead) return;
    const pl = this.game.player;
    const p = this.pos, q = pl.pos;
    const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
    let speed = 0;
    if (d < 18 && !pl.dead) {
      this.fleeing = 2;
      this.chaseTime += dt;
      if (this.chaseTime > 25 && !this.game.flags.hindChase) {
        this.game.flags.hindChase = true;
        this.game.hud.toast('Paciencia', 'Al último que la persiguió le llevó un año entero.', 5);
      }
    }
    if (this.fleeing > 0) {
      this.fleeing -= dt;
      // Huye en dirección opuesta, con una curva hacia su hogar para no salir del bosque.
      const hx = this.home.x - p.x, hz = this.home.z - p.z, hd = Math.hypot(hx, hz) || 1;
      const pull = Math.min(1, hd / 60);
      let fx = dx / (d || 1) * (1 - pull) + hx / hd * pull, fz = dz / (d || 1) * (1 - pull) + hz / hd * pull;
      const fl = Math.hypot(fx, fz) || 1;
      this.yaw = Math.atan2(fx / fl, fz / fl);
      speed = 11;
    } else {
      this.chaseTime = Math.max(0, this.chaseTime - dt);
    }
    this.motor.vel.x = Math.sin(this.yaw) * speed;
    this.motor.vel.z = Math.cos(this.yaw) * speed;
    this.motor.move(dt);
    this.phase += speed * dt * 1.2;
    this.running = speed > 0;
  }

  sync(alpha) {
    super.sync(alpha);
    this.rig.legs.forEach((l, i) => (l.rotation.x = this.running ? Math.sin(this.phase + (i < 2 ? 0 : Math.PI)) * 0.7 : 0));
    this.rig.head.rotation.x = this.running ? -0.2 : 0.3 + Math.sin(performance.now() / 500) * 0.1;
  }
}
