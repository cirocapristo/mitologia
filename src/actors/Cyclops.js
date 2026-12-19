import * as THREE from 'three';
import { RAPIER } from '../physics/Physics.js';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { humanoid, animateHumanoid } from './models.js';
import { meleeSweep } from '../combat/melee.js';
import { REALM_ID } from '../realms/realm.js';

const SCALE = 2.8;

// Polifemo. Lento y devastador: maza con onda de choque en área.
// Su único ojo es un punto débil (triple de daño y lo aturde).
export class Cyclops extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 400, aggroRange: 24, leashRange: 60, drops: { obol: [15, 20], ambrosia: 1 } });
    this.isBoss = true;
    // En Roma es Caco, el hijo de Vulcano que robó los bueyes de Hércules; en el Norte, un trol.
    this.name = REALM_ID === 'roman' ? 'Caco' : REALM_ID === 'norse' ? 'Trol de las montañas' : 'Polifemo';
    this.radius = 0.35 * SCALE;
    this.height = 1.8 * SCALE;
    const y = game.terrain.heightAt(x, z) + 0.95 * SCALE;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.35 * SCALE, halfHeight: 0.55 * SCALE });
    this.body = this.motor.body;

    // Cuerpo de gigante (MakeHuman) con la cabeza esculpida de un solo ojo.
    this.rig = humanoid('cyclops', { model: 'gigante', keepHead: true, barefoot: true, skin: REALM_ID === 'norse' ? 0x7a8a78 : REALM_ID === 'roman' ? 0x8a5a44 : 0x9c7a5c, skinTint: 0.35, cloth: REALM_ID === 'norse' ? 0x5a4a3a : 0xcabd9c });
    this.rig.root.scale.setScalar(SCALE);
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);

    // Collider del ojo: se recoloca cada paso siguiendo la cabeza.
    this.eyeBody = game.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y, z));
    const eye = game.physics.world.createCollider(RAPIER.ColliderDesc.ball(0.1 * SCALE), this.eyeBody);
    game.physics.register(eye, this, 'eye');
    this.phase = 0;
    this.stunT = 0;
    this.snapshot();
  }

  // Demasiado grande para aturdirlo a golpes: solo el ojo lo detiene.
  stagger() {}

  modifyDamage(hit) {
    if (hit.part === 'eye') {
      hit.crit = true;
      this.stunT = 2;
      this.setState('stunned');
      this.game.onCyclopsEyeHit(this);
      return hit.amount * 3;
    }
    return hit.amount;
  }

  think(dt) {
    const m = this.motor;
    this.target = this.pickTarget();
    let speed = 0;
    switch (this.state) {
      case 'idle':
        if (this.target) {
          this.setState('chase');
          if (this.target === this.game.player && !this.announced) { this.announced = true; this.game.hud.toast('Polifemo', 'El cíclope ha olido carne humana'); }
        } else speed = this.goHome(dt, 1.8);
        break;
      case 'chase':
        if (!this.target) { this.setState('idle'); break; }
        this.faceTarget(dt, 2.5);
        speed = 2.6;
        if (this.distTo(this.target) < 4.2) this.setState('windup');
        break;
      case 'windup':
        this.faceTarget(dt, 1.2);
        if (this.stateT > 1.0) this.setState('strike');
        break;
      case 'strike':
        if (this.stateT > 0.15 && !this.struck) {
          this.struck = true;
          meleeSweep(this.game, this, { range: 4.5, arcDeg: 140, damage: 30, knockback: 16, height: 3 });
          this.game.cameraRig.shake(0.6);
          this.game.effects.shockwave(this.strikePoint(), 5);
        }
        if (this.stateT > 0.45) { this.struck = false; this.setState('recover'); }
        break;
      case 'recover':
        if (this.stateT > 1.1) this.setState('chase');
        break;
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    m.vel.x = fx * speed + this.knock.x * 0.2;
    m.vel.z = fz * speed + this.knock.z * 0.2;
    m.move(dt, { collideActors: false });
    this.phase += speed * dt * 0.9;
    this.moveAmount = speed / 3;
    this.placeEye();
  }

  strikePoint() {
    const p = this.pos;
    return new THREE.Vector3(p.x + Math.sin(this.yaw) * 3.5, this.game.terrain.heightAt(p.x + Math.sin(this.yaw) * 3.5, p.z + Math.cos(this.yaw) * 3.5), p.z + Math.cos(this.yaw) * 3.5);
  }

  placeEye() {
    const p = this.pos;
    const headY = p.y + (this.rig.hips.position.y + 0.72 + 0.14 + 0.04) * SCALE;
    const f = 0.2 * SCALE;
    this.eyeBody.setNextKinematicTranslation({ x: p.x + Math.sin(this.yaw) * f, y: headY, z: p.z + Math.cos(this.yaw) * f });
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  sync(alpha) {
    super.sync(alpha);
    const atk = this.state === 'windup' ? { t: this.stateT / 1.0 * 0.3, variant: 2 }
      : this.state === 'strike' ? { t: 0.3 + this.stateT / 0.45 * 0.7, variant: 2 } : null;
    animateHumanoid(this.rig, {
      move: this.moveAmount ?? 0, phase: this.phase, air: false, attack: atk, dodge: 0,
      hurt: Math.max(this.hurtAnim * 0.3, this.state === 'stunned' ? 0.8 : 0), dead: this.dead ? Math.min(1, this.deadT) : 0,
    });
    const glow = this.state === 'windup' ? 1.5 : 0;
    this.rig.eyes[0].material.emissive.setRGB(glow, glow * 0.3, 0);
  }

  destroy() {
    this.game.physics.remove(this.eyeBody);
    super.destroy();
  }
}
