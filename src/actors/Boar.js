import * as THREE from 'three';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { boarModel } from './models.js';

// El jabalí de Calidón: lo envió Ártemis porque el rey Eneo olvidó su ofrenda.
// Embiste una y otra vez; esquívalo y golpéale el costado mientras frena.
export class Boar extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 180, aggroRange: 24, leashRange: 80, drops: { obol: [6, 10], ambrosia: 0.7 } });
    this.isBoss = true;
    this.name = 'Jabalí de Calidón';
    this.radius = 0.6;
    const y = game.terrain.heightAt(x, z) + 0.9;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.6, halfHeight: 0.3 });
    this.body = this.motor.body;
    this.rig = boarModel();
    this.rig.root.scale.setScalar(1.6);
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.phase = 0;
    this.dir = { x: 0, z: 1 };
    this.snapshot();
  }

  think(dt) {
    const m = this.motor, g = this.game;
    this.target = this.pickTarget();
    let speed = 0;
    switch (this.state) {
      case 'idle':
        if (this.target) {
          this.setState('paw');
          if (!g.flags.calidon) { g.flags.calidon = true; g.hud.toast('El jabalí de Calidón', 'Ártemis no perdona una ofrenda olvidada. Ni la de un rey.', 5); }
        }
        break;
      case 'paw':
        this.faceTarget(dt, 5);
        if (!this.target) { this.setState('idle'); break; }
        if (this.stateT > 0.8) { this.dir = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }; this.hit = false; this.setState('charge'); }
        break;
      case 'charge': {
        speed = 15;
        this.yaw = turnSoft(this.yaw, this.target ? Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z) : this.yaw, 0.6 * dt);
        const pl = g.player;
        if (!this.hit && !pl.dead && this.distTo(pl) < 1.9) {
          this.hit = true;
          pl.takeDamage({ amount: 22, from: this, dir: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, knockback: 20, kind: 'melee' });
        }
        if (this.stateT > 1.3) this.setState('skid');
        break;
      }
      case 'skid': // frena derrapando: momento para golpear
        speed = Math.max(0, 15 - this.stateT * 22);
        if (this.stateT > 1.4) this.setState(this.target ? 'paw' : 'idle');
        break;
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('paw');
        break;
    }
    m.vel.x = Math.sin(this.yaw) * speed + this.knock.x * 0.5;
    m.vel.z = Math.cos(this.yaw) * speed + this.knock.z * 0.5;
    m.move(dt, { collideActors: this.state !== 'charge' });
    this.phase += speed * dt * 1.4;
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  onDeath() {
    super.onDeath();
    this.game.hud.toast('Cae el jabalí', 'Atalanta lo hirió primero. Que conste.', 4);
  }

  sync(alpha) {
    super.sync(alpha);
    const r = this.rig, sw = Math.sin(this.phase) * (this.state === 'charge' ? 0.8 : this.state === 'skid' ? 0.2 : 0);
    r.legs.forEach((l, i) => { l.rotation.x = (i % 2 ? sw : -sw) * (i < 2 ? 1 : -1); });
    r.head.rotation.x = this.state === 'paw' ? Math.sin(this.stateT * 12) * 0.15 + 0.2 : this.state === 'charge' ? 0.3 : 0;
    if (this.dead) r.root.rotation.z = Math.min(1, this.deadT * 2) * Math.PI / 2;
  }
}

function turnSoft(a, b, max) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + Math.max(-max, Math.min(max, d));
}
