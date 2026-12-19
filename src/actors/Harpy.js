import { RAPIER } from '../physics/Physics.js';
import { Enemy } from './Enemy.js';
import { harpyModel } from './models.js';
import { meleeSweep } from '../combat/melee.js';

// Harpía: vuela en círculos sobre la presa, chilla (aviso) y se lanza en picado.
// Tras el picado queda baja y aturdida un momento: la ventana para la espada.
export class Harpy extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 28, aggroRange: 30, leashRange: 70, drops: { obol: [1, 2], ambrosia: 0.35 } });
    this.radius = 0.5;
    this.height = 1;
    const y = game.terrain.heightAt(x, z) + 8;
    this.body = game.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const col = game.physics.world.createCollider(RAPIER.ColliderDesc.ball(0.5), this.body);
    game.physics.register(col, this, 'actor');
    this.rig = harpyModel();
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.p = { x, y, z };
    this.v = { x: 0, y: 0, z: 0 };
    this.orbit = Math.random() * Math.PI * 2;
    this.flap = Math.random() * 10;
    this.snapshot();
  }

  think(dt) {
    const T = this.game.terrain;
    this.target = this.pickTarget();
    let goal;
    const tp = this.target?.pos;

    switch (this.state) {
      case 'idle':
        if (this.target) { this.setState('circle'); break; }
        this.orbit += dt * 0.4;
        goal = { x: this.home.x + Math.cos(this.orbit) * 10, z: this.home.z + Math.sin(this.orbit) * 10, h: 9 };
        break;
      case 'circle':
        if (!this.target) { this.setState('idle'); break; }
        this.orbit += dt * 0.9;
        goal = { x: tp.x + Math.cos(this.orbit) * 7, z: tp.z + Math.sin(this.orbit) * 7, h: 5.5 };
        if (this.stateT > 2.5 + Math.random() * 2 && this.mayAttack(1.8)) this.setState('screech');
        break;
      case 'screech':
        // Se queda suspendida y chilla: aviso para esquivar.
        this.v.x *= 0.9; this.v.y *= 0.9; this.v.z *= 0.9;
        if (this.stateT > 0.7 && this.target) {
          const p = this.pos;
          const dx = tp.x - p.x, dy = tp.y + 0.3 - p.y, dz = tp.z - p.z, d = Math.hypot(dx, dy, dz);
          this.v = { x: dx / d * 19, y: dy / d * 19, z: dz / d * 19 };
          this.setState('dive');
        }
        break;
      case 'dive':
        if (!this.struck && this.target && this.distTo(this.target) < 1.6 && Math.abs(tp.y - this.pos.y) < 2) {
          this.struck = true;
          meleeSweep(this.game, this, { range: 1.5, arcDeg: 360, damage: 10, knockback: 9, filter: (a) => a === this.target });
        }
        if (this.stateT > 0.75) { this.struck = false; this.setState('stunned'); }
        break;
      case 'stunned':
        this.v.x *= 0.92; this.v.z *= 0.92;
        this.v.y = 0;
        if (this.stateT > Math.max(1.4, this.stunT ?? 0)) this.setState(this.target ? 'circle' : 'idle');
        break;
    }

    if (goal) {
      const gy = T.heightAt(goal.x, goal.z) + goal.h;
      const p = this.pos;
      const ax = goal.x - p.x, ay = gy - p.y, az = goal.z - p.z;
      this.v.x += (ax * 1.5 - this.v.x) * dt * 2;
      this.v.y += (ay * 1.5 - this.v.y) * dt * 2;
      this.v.z += (az * 1.5 - this.v.z) * dt * 2;
    }
    const p = this.pos;
    let nx = p.x + (this.v.x + this.knock.x) * dt, ny = p.y + this.v.y * dt, nz = p.z + (this.v.z + this.knock.z) * dt;
    ny = Math.max(ny, T.heightAt(nx, nz) + 0.7);
    this.body.setNextKinematicTranslation({ x: nx, y: ny, z: nz });
    const hs = Math.hypot(this.v.x, this.v.z);
    if (hs > 0.5) this.yaw = Math.atan2(this.v.x, this.v.z);
    if (this.state === 'screech' && this.target) this.faceTarget(dt, 10);
  }

  updateDead(dt) {
    // Cae al suelo.
    const p = this.pos;
    this.v.y -= 20 * dt;
    const ny = Math.max(this.game.terrain.heightAt(p.x, p.z) + 0.3, p.y + this.v.y * dt);
    this.body.setNextKinematicTranslation({ x: p.x, y: ny, z: p.z });
  }

  sync(alpha) {
    super.sync(alpha);
    const dt = 1 / 60;
    const rate = this.state === 'dive' ? 0 : this.state === 'screech' ? 22 : this.dead ? 0 : 12;
    this.flap += dt * rate;
    const fold = this.state === 'dive' ? 1.2 : 0;
    this.rig.wings[0].rotation.z = -Math.sin(this.flap) * 0.7 - fold;
    this.rig.wings[1].rotation.z = Math.sin(this.flap) * 0.7 + fold;
    this.rig.body.rotation.x = this.state === 'dive' ? 0.9 : this.state === 'stunned' ? -0.4 : 0.15;
    if (this.dead) this.rig.body.rotation.z = Math.min(1.5, this.deadT * 3);
    const glow = this.state === 'screech' ? 2 : 0;
    for (const e of this.rig.eyes) e.material.emissive.setRGB(glow, 0, 0);
  }
}
