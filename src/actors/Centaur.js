import * as THREE from 'three';
import { hideRealLegs } from './realHuman.js';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { humanoid, animateHumanoid, collectMaterials } from './models.js';
import { horseModel } from './horse.js';
import { Projectile } from '../combat/Projectile.js';
import { CONFIG } from '../config.js';

const ARROW_SPEED = 34;

// Centauros salvajes (no todos son Quirón). Guardan la distancia y disparan;
// si te acercas demasiado, se encabritan y te pisotean; a media distancia, embisten.
// Flechas: se ve cómo tensan el arco (≈0,8 s) — rueda o cúbrete.
export class Centaur extends Enemy {
  constructor(game, x, z) {
    super(game, { x, z, maxHp: 120, aggroRange: 34, leashRange: 90, drops: { obol: [5, 9], ambrosia: 0.4 } });
    this.name = 'Centauro';
    this.radius = 0.6;
    const y = game.terrain.heightAt(x, z) + 1.25;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.6, halfHeight: 0.6 });
    this.body = this.motor.body;
    this.rig = centaurModel();
    this.object3d = this.rig.root;
    game.renderer.scene.add(this.object3d);
    this.phase = 0;
    this.speed = 0;
    this.shotCd = 1 + Math.random() * 2;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.yaw = Math.random() * Math.PI * 2;
    this.snapshot();
  }

  stagger(t) { if (t >= 0.8) super.stagger(t * 0.6); }

  think(dt) {
    const m = this.motor, g = this.game;
    const had = this.target;
    this.target = this.pickTarget();
    if (this.target && !had && !g.flags.centaur) {
      g.flags.centaur = true;
      g.hud.toast('Centauros', 'Hijos de Ixión y de una nube. El vino los vuelve locos. Cúbrete de sus flechas.', 5);
    }
    let speed = 0;
    this.shotCd -= dt;
    const d = this.target ? this.distTo(this.target) : Infinity;
    const to = this.target ? Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z) : this.yaw;
    switch (this.state) {
      case 'idle':
        if (this.target) { this.setState('chase'); break; }
        this.wanderT -= dt;
        if (this.wanderT <= 0) { this.wanderT = 4 + Math.random() * 6; this.wanderTo = Math.random() < 0.5 ? { x: this.home.x + (Math.random() - 0.5) * 24, z: this.home.z + (Math.random() - 0.5) * 24 } : null; }
        if (this.wanderTo) {
          const dx = this.wanderTo.x - this.pos.x, dz = this.wanderTo.z - this.pos.z;
          if (Math.hypot(dx, dz) > 2) { this.turnTo(Math.atan2(dx, dz), dt, 2); speed = 1.8; } else this.wanderTo = null;
        }
        break;
      case 'chase':
        if (!this.target) { this.setState('idle'); break; }
        if (d < 3.6) { this.setState('rear'); break; }
        if (this.shotCd <= 0 && d < 32 && this.mayAttack(1.2)) { this.setState('draw'); break; }
        if (d > 11 && d < 20 && Math.random() < dt * 0.25 && this.mayAttack(2)) { this.hit = false; this.setState('charge'); break; }
        if (d > 22) { this.turnTo(to, dt, 3); speed = 9; } // acercarse
        else if (d < 10) { this.turnTo(to + Math.PI * 0.8 * this.side, dt, 3); speed = 8; } // alejarse
        else { this.turnTo(to + Math.PI * 0.5 * this.side, dt, 2.5); speed = 6; } // trotar en círculo
        if (Math.random() < dt * 0.15) this.side *= -1;
        break;
      case 'draw': // tensa el arco: el aviso
        this.turnTo(to, dt, 6);
        if (!this.target) { this.setState('idle'); break; }
        if (this.stateT > 0.8) { this.shoot(); this.shotCd = 2 + Math.random() * 1.5; this.setState('chase'); }
        break;
      case 'charge': {
        speed = this.stateT < 0.4 ? 4 : 15;
        this.turnTo(to, dt, this.stateT < 0.4 ? 6 : 0.8);
        const pl = g.player;
        if (!this.hit && !pl.dead && this.distTo(pl) < 1.9) {
          this.hit = true;
          pl.takeDamage({ amount: 18, from: this, dir: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, knockback: 16, kind: 'melee' });
        }
        if (this.stateT > 1.6) this.setState('chase');
        break;
      }
      case 'rear': { // se encabrita y pisotea
        this.turnTo(to, dt, 4);
        if (this.stateT > 0.6 && !this.hit) {
          this.hit = true;
          const pl = g.player;
          if (!pl.dead && this.distTo(pl) < 3.4) pl.takeDamage({ amount: 16, from: this, dir: { x: Math.sin(this.yaw), z: Math.cos(this.yaw) }, knockback: 14, kind: 'melee' });
          g.effects.shockwave?.(new THREE.Vector3(this.pos.x + Math.sin(this.yaw) * 1.2, g.terrain.heightAt(this.pos.x, this.pos.z), this.pos.z + Math.cos(this.yaw) * 1.2), 2.5);
        }
        if (this.stateT > 1.1) { this.hit = false; this.setState('chase'); }
        break;
      }
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    m.vel.x = Math.sin(this.yaw) * speed + this.knock.x * 0.4;
    m.vel.z = Math.cos(this.yaw) * speed + this.knock.z * 0.4;
    m.move(dt, { collideActors: this.state !== 'charge' });
    this.speed += (speed - this.speed) * Math.min(1, dt * 6);
    this.phase += dt * (1.5 + this.speed * 0.9);
  }

  shoot() {
    const t = this.target;
    if (!t) return;
    const p = this.pos, yaw = this.yaw;
    const from = new THREE.Vector3(p.x + Math.sin(yaw) * 0.9, p.y + 1.45, p.z + Math.cos(yaw) * 0.9);
    const aim = new THREE.Vector3(t.pos.x, t.pos.y + 0.3, t.pos.z);
    const dist = from.distanceTo(aim), time = dist / ARROW_SPEED;
    aim.y += -0.5 * CONFIG.physics.gravity * 0.35 * time * time; // compensa la caída
    aim.x += (Math.random() - 0.5) * 1.2; aim.z += (Math.random() - 0.5) * 1.2; // no son infalibles
    const dir = aim.sub(from).normalize();
    this.game.spawnProjectile(new Projectile(this.game, { kind: 'arrow', owner: this, pos: from, vel: dir.multiplyScalar(ARROW_SPEED), damage: 9 }));
  }

  turnTo(a, dt, rate) {
    let dd = a - this.yaw;
    dd = Math.atan2(Math.sin(dd), Math.cos(dd));
    this.yaw += Math.max(-rate * dt, Math.min(rate * dt, dd));
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }

  sync(alpha) {
    super.sync(alpha);
    const r = this.rig, h = r.horse, st = this.state;
    const gallop = Math.min(1, this.speed / 7), walk = Math.min(1, this.speed / 2);
    const ph = this.phase;
    for (const L of h.legs) {
      const off = (L.front ? 0 : Math.PI * 0.9) + (L.side > 0 ? (gallop > 0.5 ? 0.35 : Math.PI) : 0);
      const s = Math.sin(ph + off);
      L.hip.rotation.x = s * (0.25 * walk + 0.35 * gallop);
      L.knee.rotation.x = (L.front ? Math.max(0, -Math.cos(ph + off)) * 1.2 : -Math.max(0, Math.cos(ph + off)) * 0.6) * Math.max(walk * 0.5, gallop);
    }
    // Encabritarse: el cuerpo se levanta sobre las patas traseras.
    const rear = st === 'rear' ? Math.sin(Math.min(1, this.stateT / 1.1) * Math.PI) : 0;
    h.body.rotation.x = -rear * 0.6;
    h.body.position.y = r.bodyY + Math.abs(Math.sin(ph)) * 0.08 * gallop + rear * 0.35;
    if (rear) for (const L of h.legs) if (L.front) { L.hip.rotation.x = -1.1 + Math.sin(this.stateT * 14) * 0.4; L.knee.rotation.x = 1.4; }
    for (const [i, t] of h.tail.entries()) t.rotation.x = (i ? 0.12 : 0.55) + Math.sin(ph * 0.5 + i) * 0.08 * (0.3 + gallop);
    const draw = st === 'draw';
    animateHumanoid(r.man, { move: 0, phase: 0, aim: draw, attack: st === 'charge' && this.stateT > 0.4 ? { t: 0.3, variant: 0 } : null, hurt: this.hurtAnim * 0.4, dead: 0 });
    r.man.legL.visible = r.man.legR.visible = false;
    r.man.root.rotation.x = rear * 0.5 - gallop * 0.12;
    if (this.dead) r.root.rotation.z = Math.min(1, this.deadT * 2) * Math.PI / 2;
  }
}

function centaurModel() {
  const root = new THREE.Group();
  // Cuerpo de caballo bayo, sin cuello (ahí nace el torso humano), con cabos negros.
  const horse = horseModel({ coat: 0x7a4a2c, points: 0x1c140e, muzzle: 0x2a1c14, mane: 0x24180f, neck: false, saddle: false,
    hoof: new THREE.MeshStandardMaterial({ color: 0x1e1712, roughness: 0.6 }) });
  horse.root.position.y = -1.25; // origen del actor = centro de la cápsula
  root.add(horse.root);
  // Torso humano sobre la cruz.
  // Quirón y los suyos: torso de hombre maduro, barbudo (el modelo de Heracles).
  const man = humanoid('hero', { model: 'heracles', skin: 0x9a6a4a, cloth: 0x5a3a22, cape: 0x3a2414, hair: 'long', hairColor: 0x1e140c, beard: 'full', build: 1.08 });
  const P = man.parts;
  if (man.real) { hideRealLegs(man); if (man.skirt) man.skirt.visible = false; for (const s of P.pteruges ?? []) if (s) s.visible = false; }
  for (const k of ['helm', 'crest', 'greaves', 'shoulders', 'skirt']) for (const m of P[k] ?? []) m.visible = false;
  man.weapon.visible = man.axe.visible = man.shield.visible = man.shieldArm.visible = false;
  man.bow.visible = true;
  man.root.position.set(0, man.real ? 0.3 : 0.42, man.real ? 0.6 : 0.55); // la cintura se funde con la cruz
  horse.body.add(man.root);
  return { root, horse, man, bodyY: horse.body.position.y, materials: collectMaterials(root) };
}
