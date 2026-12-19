import * as THREE from 'three';
import { Enemy } from './Enemy.js';
import { Motor } from './Motor.js';
import { humanoid, animateHumanoid } from './models.js';
import { meleeSweep } from '../combat/melee.js';

// Σπαρτοί, "los sembrados": guerreros esqueléticos que brotan de la tierra.
// Llevan aspis: las flechas que les llegan de frente rebotan en el escudo.
export class Spartos extends Enemy {
  // variant: 'spartos' | 'shade' (sombra del Hades, translúcida) | 'automaton' (autómata de bronce de Hefesto)
  constructor(game, x, z, { emerge = true, variant = 'spartos' } = {}) {
    // (Norte) 'draugr': muertos vivientes de los túmulos · 'ember': hijos de Muspel, de roca y brasa.
    super(game, { x, z, maxHp: variant === 'automaton' || variant === 'ember' ? 90 : variant === 'shade' ? 35 : variant === 'bandit' ? 55 : variant === 'draugr' ? 60 : 45, aggroRange: 20 });
    this.variant = variant;
    this.radius = 0.35;
    const y = game.terrain.heightAt(x, z) + 0.95;
    this.motor = new Motor(game, this, { x, y, z, radius: 0.35, halfHeight: 0.55 });
    this.body = this.motor.body;
    this.rig = variant === 'bandit' ? banditRig() : humanoid('spartos');
    this.object3d = this.rig.root;
    if (variant === 'bandit') this.name = 'Bandido';
    if (variant !== 'spartos' && variant !== 'bandit') {
      // Materiales propios para este guerrero.
      const mats = new Map();
      this.object3d.traverse((o) => {
        if (!o.isMesh || this.rig.eyes.includes(o)) return;
        if (!mats.has(o.material)) {
          const m = o.material.clone();
          if (variant === 'shade') {
            m.transparent = true; m.opacity = 0.42; m.depthWrite = false;
            m.color?.set(0x9fb6c8); m.emissive?.set(0x1c2a3a);
          } else if (variant === 'draugr') {
            m.color?.set(0x5a6a72); m.metalness = 0.1; m.roughness = 0.85; m.emissive?.set(0x060c12);
          } else if (variant === 'ember') {
            m.color?.set(0x2a2220); m.metalness = 0.2; m.roughness = 0.9; m.emissive?.set(0x7a2a08); m.emissiveIntensity = 0.9;
          } else {
            m.color?.set(0xc98a4a); m.metalness = 1; m.roughness = 0.35;
          }
          mats.set(o.material, m);
        }
        o.material = mats.get(o.material);
        if (variant === 'shade') o.castShadow = false;
      });
      this.rig.materials = [...mats.values()];
      if (variant === 'automaton' || variant === 'ember') this.object3d.scale.setScalar(1.25);
      if (variant === 'draugr') this.object3d.scale.setScalar(1.12);
    }
    game.renderer.scene.add(this.object3d);
    this.yaw = Math.random() * Math.PI * 2;
    this.phase = 0;
    this.emerge = emerge ? 1 : 0;   // 1 = bajo tierra, va subiendo
    this.speed = (variant === 'shade' ? 4 : variant === 'automaton' || variant === 'ember' ? 2.6 : variant === 'draugr' ? 2.9 : 3.2) + Math.random() * 0.6;
    this.snapshot();
  }

  modifyDamage(hit) {
    if (hit.kind === 'arrow' && hit.dir) {
      // ¿La flecha viene de frente? dir = sentido del proyectil.
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      if (hit.dir.x * fx + hit.dir.z * fz < -0.5) {
        this.game.hud.floatText(this.pos, '¡Bloqueado!');
        return hit.amount * 0.2;
      }
    }
    if (hit.kind === 'melee' && hit.dir) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const dot = hit.dir.x * fx + hit.dir.z * fz;
      if (dot > 0.5) return hit.amount * 1.5; // por la espalda
      // De frente y en guardia, a veces bloquean con la aspis… salvo un hacha.
      const guarding = this.state === 'chase' || this.state === 'idle' || this.state === 'recover';
      if (dot < -0.5 && guarding && !hit.guardBreak && Math.random() < 0.35) {
        this.game.hud.floatText(this.pos, '¡Bloqueado!');
        this.game.effects.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.3, this.pos.z), 0xffd27a, 5);
        hit.stun = 0;
        return hit.amount * 0.15;
      }
    }
    return hit.amount;
  }

  think(dt) {
    const m = this.motor;
    if (this.emerge > 0) {
      this.emerge = Math.max(0, this.emerge - dt * 0.7);
      m.vel.x = m.vel.z = 0;
      m.move(dt);
      return;
    }
    let want = { x: 0, z: 0 }, speed = 0;
    this.target = this.pickTarget();

    switch (this.state) {
      case 'idle':
        if (this.target) { this.setState('chase'); break; }
        if (this.stateT > this.wanderT) {
          this.wanderTo = { x: this.home.x + (Math.random() - 0.5) * 14, z: this.home.z + (Math.random() - 0.5) * 14 };
          this.wanderT = 2 + Math.random() * 4;
          this.stateT = 0;
        }
        if (this.wanderTo) {
          const dx = this.wanderTo.x - this.pos.x, dz = this.wanderTo.z - this.pos.z, d = Math.hypot(dx, dz);
          if (d > 0.8) { want = { x: dx / d, z: dz / d }; speed = 1.4; this.yaw = Math.atan2(dx, dz); }
        }
        break;
      case 'chase': {
        if (!this.target) { this.setState('idle'); break; }
        const d = this.distTo(this.target);
        this.faceTarget(dt);
        if (d < 3.2 && !this.mayAttack()) { want = { x: -Math.cos(this.yaw) * 0.6, z: Math.sin(this.yaw) * 0.6 }; speed = 1.6; break; } // espera su turno rodeando
        if (d < 1.9) { this.setState('windup'); this.restUntil = performance.now() / 1000 + 1.2; break; }
        want = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
        speed = this.speed;
        break;
      }
      case 'windup':
        this.faceTarget(dt, 4);
        if (this.stateT > 0.55) this.setState('strike');
        break;
      case 'strike':
        if (this.stateT > 0.12 && !this.struck) {
          this.struck = true;
          meleeSweep(this.game, this, {
            range: 1.7, arcDeg: 100, damage: 12, knockback: 7,
            filter: (a) => a === this.target || (a.team === 'hero'),
          });
        }
        if (this.stateT > 0.3) { this.struck = false; this.setState('recover'); }
        break;
      case 'recover':
        if (this.stateT > 0.7) this.setState('chase');
        break;
      case 'stunned':
        if (this.stateT > this.stunT) this.setState('chase');
        break;
    }
    if (this.hurtAnim > 0.5 && this.state === 'windup') this.setState('recover'); // golpe interrumpe

    m.vel.x = want.x * speed + this.knock.x;
    m.vel.z = want.z * speed + this.knock.z;
    m.move(dt);
    this.phase += Math.hypot(m.vel.x, m.vel.z) * dt * 1.8;
    this.moveAmount = Math.min(1, speed / 5);
  }

  sync(alpha) {
    super.sync(alpha);
    this.object3d.position.y -= this.emerge * 1.9; // emerge de la tierra
    if (this.dead && this.deadT > 1.5) this.object3d.position.y -= (this.deadT - 1.5) * 0.8; // vuelve a la tierra
    const atk = this.state === 'windup' ? { t: Math.min(0.3, this.stateT / 0.55 * 0.3), variant: 2 }
      : this.state === 'strike' ? { t: 0.3 + this.stateT / 0.3 * 0.7, variant: 2 } : null;
    animateHumanoid(this.rig, {
      move: this.moveAmount ?? 0, phase: this.phase, air: false, attack: atk,
      dodge: 0, hurt: this.hurtAnim, dead: this.dead ? Math.min(1, this.deadT * 2) : 0,
    });
    // Brasas en las cuencas: avisan del ataque.
    const glow = this.state === 'windup' ? 1 + this.stateT * 4 : this.dead ? 0 : 0.25;
    if (this.variant === 'draugr') for (const e of this.rig.eyes) e.material.emissive.setRGB(glow * 0.3, glow * 0.8, glow * 1.4); // ojos de hielo
    else if (this.variant !== 'bandit') for (const e of this.rig.eyes) e.material.emissive.setRGB(glow, glow * 0.25, 0);
  }

  updateDead() {
    this.motor.vel.x = this.motor.vel.z = 0;
    this.motor.move(1 / 60);
  }
}

// Bandidos de los caminos, como los de Sinis el «doblador de pinos» o Escirón,
// que obligaba a los viajeros a lavarle los pies y luego los tiraba al mar.
const CLOTHS = [0x5a4a32, 0x4a3a2a, 0x6a3a22, 0x3a3a30, 0x5a2a1e, 0x4a4a3a];
function banditRig() {
  const r = Math.random, pick = (a) => a[Math.floor(r() * a.length)];
  const rig = humanoid('hero', {
    model: pick(['hombre', 'hombre', 'joven', 'diomedes']),
    skin: pick([0x9a6a4a, 0xa87454, 0x8a5a3c, 0xb08060]), cloth: pick(CLOTHS), cape: pick(CLOTHS),
    hair: pick(['curls', 'short', 'long', 'pilos']), hairColor: pick([0x1e140c, 0x3a2414, 0x2a1a10, 0x5a3a1a]),
    beard: pick(['short', 'full', 'full', 'none']), build: 0.95 + r() * 0.2,
  });
  const P = rig.parts;
  const helmet = r() < 0.3;
  for (const m of [...(P.helm ?? []), ...(P.crest ?? [])]) m.visible = helmet;
  for (const m of P.hair ?? []) m.visible = !helmet;
  for (const m of [...(P.greaves ?? []), ...(P.shoulders ?? [])]) m.visible = false;
  rig.bow.visible = false;
  rig.axe.visible = r() < 0.35;
  rig.weapon.visible = !rig.axe.visible;
  rig.shield.visible = rig.shieldArm.visible = r() < 0.5;
  return rig;
}
