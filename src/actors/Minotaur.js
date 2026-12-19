import * as THREE from 'three';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { humanoid, animateHumanoid } from './models.js';
import { meleeSweep } from '../combat/melee.js';

const SCALE = 1.75;

// Asterión, "el Minotauro". Embiste en línea recta: si lo esquivas y se
// estrella contra una roca, un árbol o un muro, se le clavan los cuernos y
// queda aturdido (y recibe el doble de daño). De cerca, labrys.
export class Minotaur extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 340, aggroRange: 30, leashRange: 90, drops: { obol: [12, 18], ambrosia: 1 } });
    this.isBoss = true;
    this.name = 'Asterión';
    this.radius = 0.35 * SCALE;
    const y = game.terrain.heightAt(x, z) + 0.95 * SCALE;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.35 * SCALE, halfHeight: 0.55 * SCALE });
    this.body = this.motor.body;
    // Cuerpo de hombre (Asterión era hijo de una reina) y cabeza de toro.
    this.rig = humanoid('minotaur', { model: 'gigante', keepHead: true, barefoot: true, skin: 0x7a5038, skinTint: 0.85, cloth: 0x5a1e14 });
    this.rig.root.scale.setScalar(SCALE);
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.phase = 0;
    this.stunT = 0;
    this.chargeDir = { x: 0, z: 1 };
    this.chargeHit = false;
    this.announced = false;
    this.snapshot();
  }

  stagger(t) {
    // Solo una parada o el hacha lo frenan un instante.
    if (t >= 1.4 && this.state !== 'charge') super.stagger(0.6);
  }

  modifyDamage(hit) {
    if (this.state === 'stuck') { hit.crit = true; return hit.amount * 2; }
    return hit.amount;
  }

  think(dt) {
    const m = this.motor, g = this.game;
    this.target = this.pickTarget();
    let speed = 0;
    const d = this.target ? this.distTo(this.target) : Infinity;
    switch (this.state) {
      case 'idle':
        speed = this.wander(dt);
        if (this.target) {
          this.setState('chase');
          if (!this.announced) {
            this.announced = true;
            g.hud.toast('Asterión', 'Lo llamaban Minotauro. Su madre, Pasífae, lo llamaba por su nombre.', 5);
          }
        }
        break;
      case 'chase':
        if (!this.target) { this.setState('idle'); break; }
        this.faceTarget(dt, 3);
        speed = 4.2;
        if (d < 3.6) this.setState('windup');
        else if (d > 9 && d < 28 && this.stateT > 1.2) this.setState('paw');
        break;
      case 'paw': // escarba el suelo y resopla: aviso de embestida
        this.faceTarget(dt, 4);
        if (this.stateT > 1.0) {
          this.chargeDir = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
          this.chargeHit = false;
          this.setState('charge');
          g.cameraRig.shake(0.2);
        }
        break;
      case 'charge': {
        speed = 17;
        this.yaw = Math.atan2(this.chargeDir.x, this.chargeDir.z);
        const pl = g.player;
        if (!this.chargeHit && !pl.dead && this.distTo(pl) < 2.2) {
          this.chargeHit = true;
          pl.takeDamage({ amount: 32, from: this, dir: this.chargeDir, knockback: 26, kind: 'melee' });
        }
        // ¿Contra un obstáculo? Rayo corto al frente a la altura del pecho.
        const p = this.pos;
        const hit = g.physics.raycast({ x: p.x, y: p.y + 0.4, z: p.z }, { x: this.chargeDir.x, y: 0, z: this.chargeDir.z }, this.radius + 1.0, {
          excludeCollider: m.collider,
          predicate: (c) => { const o = g.physics.ownerOf(c); return o?.part === 'prop' || (o?.part === 'ground'); },
        });
        if (hit && hit.normal.y < 0.6) {
          this.setState('stuck');
          g.effects.sparks(new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z), 0xd8c8a8, 18);
          g.cameraRig.shake(0.5);
          g.hud.floatText(p, '¡Cuernos atascados!');
          if (!g.flags.ariadna) {
            g.flags.ariadna = true;
            g.hud.toast('¡Ahora!', 'Teseo no tuvo tanta suerte: él tuvo que buscarlo en la oscuridad.', 4);
          }
          break;
        }
        if (this.stateT > 1.6) this.setState('recover');
        break;
      }
      case 'stuck':
        if (this.stateT > 3.2) this.setState('recover');
        break;
      case 'windup':
        this.faceTarget(dt, 2.5);
        if (this.stateT > 0.65) this.setState('strike');
        break;
      case 'strike':
        if (this.stateT > 0.12 && !this.struck) {
          this.struck = true;
          meleeSweep(g, this, { range: 3.6, arcDeg: 170, damage: 26, knockback: 14, height: 2.5 });
          g.cameraRig.shake(0.35);
        }
        if (this.stateT > 0.4) { this.struck = false; this.setState('recover'); }
        break;
      case 'recover':
        if (this.stateT > 0.9) this.setState('chase');
        break;
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    m.vel.x = Math.sin(this.yaw) * speed + this.knock.x * 0.3;
    m.vel.z = Math.cos(this.yaw) * speed + this.knock.z * 0.3;
    m.move(dt, { collideActors: this.state !== 'charge' });
    this.phase += speed * dt * 0.75;
    this.moveAmount = Math.min(1, speed / 5);
  }

  wander(dt) {
    this.wanderT -= dt;
    if (this.wanderT <= 0) {
      this.wanderT = 3 + Math.random() * 4;
      this.wanderTo = Math.random() < 0.6 ? { x: this.home.x + (Math.random() - 0.5) * 30, z: this.home.z + (Math.random() - 0.5) * 30 } : null;
    }
    if (!this.wanderTo) return 0;
    const p = this.pos;
    this.yaw = Math.atan2(this.wanderTo.x - p.x, this.wanderTo.z - p.z);
    return Math.hypot(this.wanderTo.x - p.x, this.wanderTo.z - p.z) > 2 ? 1.6 : 0;
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  sync(alpha) {
    super.sync(alpha);
    const st = this.state;
    const atk = st === 'windup' ? { t: this.stateT / 0.65 * 0.3, variant: 3 }
      : st === 'strike' ? { t: 0.3 + this.stateT / 0.4 * 0.7, variant: 3 } : null;
    animateHumanoid(this.rig, {
      move: st === 'charge' ? 1 : this.moveAmount ?? 0, phase: this.phase, air: false, attack: atk, dodge: 0,
      hurt: Math.max(this.hurtAnim * 0.3, st === 'stuck' || st === 'stunned' ? 0.7 : 0), dead: this.dead ? Math.min(1, this.deadT) : 0,
    });
    const r = this.rig;
    if (st === 'charge' || st === 'paw') {
      // Cabeza baja, cuernos al frente.
      r.torso.rotation.x = 0.55;
      r.neck.rotation.x = 0.5;
      if (st === 'paw') r.legR.rotation.x = Math.sin(this.stateT * 14) * 0.5;
    } else r.neck.rotation.x = 0;
    if (st === 'stuck') r.body.rotation.z = Math.sin(this.stateT * 20) * 0.04;
    const glow = st === 'paw' || st === 'windup' ? 2 : st === 'charge' ? 1.2 : 0.3;
    for (const e of r.eyes) e.material.emissive.setRGB(glow, glow * 0.1, 0);
  }
}
